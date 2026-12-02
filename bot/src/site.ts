// Discord login for the guide site (served from this same Vercel project) and the progress it saves: ticked quests,
// calculator inputs and the characters a member plays. The site keeps everything in localStorage;
// once logged in it sends those entries here so another device can pick them up.
//
// Flow: site -> GET /api/auth?return=<page> -> Discord -> GET /api/auth?code=… -> back to <page>#tt-auth=<token>.
// The site then calls POST /api/site with "Authorization: Bearer <token>".
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/** Where logins may send people back to. Anything else is refused, so the token can't leak to another site. */
// The guide now lives on the bot's own domain. The GitHub Pages address only redirects here, but pages
// already open there keep working until they are reloaded.
export const SITE_ORIGINS = ["https://upper-trickster.vercel.app", "https://jj-nilbodee.github.io"];
const DEV_ORIGIN = /^http:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?$/;

export const SESSION_DAYS = 90;
const STATE_MINUTES = 10;

/** One saved localStorage entry: its value (null once removed) and when it was set, in ms. */
export interface Entry {
  v: string | null;
  t: number;
}
export type Entries = Record<string, Entry>;

export const LIMITS = { keys: 300, valueBytes: 64 * 1024, totalBytes: 1024 * 1024 };
const KEY_RE = /^[A-Za-z0-9:_.-]{1,80}$/;

export class SiteError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

// ---------- signed tokens ----------

export function siteKey(botToken: string): Buffer {
  return createHash("sha256").update("trickster-site-login|" + botToken).digest();
}

const b64 = (b: Buffer | string) => Buffer.from(b).toString("base64url");
const mac = (key: Buffer, body: string) => b64(createHmac("sha256", key).update(body).digest()).slice(0, 32);

function checkMac(key: Buffer, body: string, sig: string): boolean {
  const want = Buffer.from(mac(key, body));
  const got = Buffer.from(sig);
  return got.length === want.length && timingSafeEqual(got, want);
}

/** Session token: "<discord user id>.<expiry base36>.<sig>". */
export function signSession(key: Buffer, userId: string, now = Date.now()): string {
  const exp = Math.floor(now / 1000) + SESSION_DAYS * 86400;
  const body = "s." + userId + "." + exp.toString(36);
  return body.slice(2) + "." + mac(key, body);
}

export function verifySession(key: Buffer, token: string | null | undefined, now = Date.now()): string | null {
  const p = (token ?? "").split(".");
  if (p.length !== 3 || !/^\d{1,25}$/.test(p[0]) || !/^[0-9a-z]{1,10}$/.test(p[1])) return null;
  if (!checkMac(key, "s." + p[0] + "." + p[1], p[2])) return null;
  if (!(parseInt(p[1], 36) * 1000 > now)) return null;
  return p[0];
}

/** OAuth state: carries the page to return to, signed so nobody can swap it. */
export function signState(key: Buffer, returnTo: string, now = Date.now()): string {
  const body = "r." + b64(returnTo) + "." + (Math.floor(now / 1000) + STATE_MINUTES * 60).toString(36);
  return body.slice(2) + "." + mac(key, body);
}

export function verifyState(key: Buffer, state: string | null | undefined, now = Date.now()): string | null {
  const p = (state ?? "").split(".");
  if (p.length !== 3 || !checkMac(key, "r." + p[0] + "." + p[1], p[2])) return null;
  if (!(parseInt(p[1], 36) * 1000 > now)) return null;
  const url = Buffer.from(p[0], "base64url").toString();
  return allowedReturn(url) ? url : null;
}

export function allowedOrigin(origin: string | null | undefined): boolean {
  return !!origin && (SITE_ORIGINS.includes(origin) || DEV_ORIGIN.test(origin));
}

export function allowedReturn(url: string | null | undefined): boolean {
  try {
    const u = new URL(url ?? "");
    return allowedOrigin(u.origin);
  } catch {
    return false;
  }
}

// ---------- progress merge ----------

/** Checks what the site sent and drops anything malformed or too big. */
export function cleanEntries(raw: unknown): Entries {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new SiteError(400, "ข้อมูลไม่ถูกต้อง");
  const out: Entries = {};
  const list = Object.entries(raw as Record<string, unknown>);
  if (list.length > LIMITS.keys) throw new SiteError(413, "ข้อมูลเยอะเกินไป");
  for (const [k, e] of list) {
    if (!KEY_RE.test(k) || !e || typeof e !== "object") continue;
    const { v, t } = e as { v?: unknown; t?: unknown };
    if (typeof t !== "number" || !Number.isFinite(t) || t < 0) continue;
    if (v !== null && typeof v !== "string") continue;
    if (typeof v === "string" && Buffer.byteLength(v) > LIMITS.valueBytes) throw new SiteError(413, "ข้อมูลเยอะเกินไป");
    out[k] = { v, t: Math.floor(t) };
  }
  return out;
}

/** Per key, the newer write wins. Ties go to the incoming one. */
export function mergeEntries(saved: Entries, incoming: Entries): Entries {
  const out: Entries = { ...saved };
  for (const [k, e] of Object.entries(incoming)) {
    if (!out[k] || e.t >= out[k].t) out[k] = e;
  }
  return out;
}

export function entriesSize(e: Entries): number {
  return Buffer.byteLength(JSON.stringify(e));
}

// ---------- storage ----------

export interface SiteUser {
  user_id: string;
  username: string;
  global_name: string;
  avatar: string;
}

export interface GuildChar {
  name: string;
  char_id: string;
  job: string;
  level: number;
  build: string;
}

export interface SiteStore {
  saveUser(u: SiteUser): Promise<void>;
  getUser(userId: string): Promise<SiteUser | null>;
  /** Merges entries into the user's saved progress in one step, and returns the result. */
  merge(userId: string, entries: Entries): Promise<Entries>;
  /** Characters this Discord user registered with the guild bot. */
  guildChars(userId: string): Promise<GuildChar[]>;
}

export class SupabaseSiteStore implements SiteStore {
  private sb: SupabaseClient;
  constructor(url: string, serviceKey: string) {
    this.sb = createClient(url, serviceKey, { auth: { persistSession: false } });
  }

  async saveUser(u: SiteUser) {
    const { error } = await this.sb.from("site_users").upsert({ ...u, last_seen: new Date().toISOString() });
    if (error) throw error;
  }

  async getUser(userId: string) {
    const { data, error } = await this.sb
      .from("site_users")
      .select("user_id,username,global_name,avatar")
      .eq("user_id", userId)
      .maybeSingle();
    if (error) throw error;
    return data as SiteUser | null;
  }

  async merge(userId: string, entries: Entries) {
    const { data, error } = await this.sb.rpc("merge_site_progress", { p_user: userId, p_entries: entries });
    if (error) throw error;
    return (data ?? {}) as Entries;
  }

  async guildChars(userId: string) {
    const { data, error } = await this.sb
      .from("members")
      .select("name,char_id,job,level,build")
      .eq("user_id", userId)
      .limit(10);
    if (error) throw error;
    return (data ?? []) as GuildChar[];
  }
}

// ---------- request handlers ----------

export interface SiteDeps {
  store: SiteStore;
  key: Buffer;
  /** Fetches a Discord user from an OAuth code. */
  discordUser(code: string, redirectUri: string): Promise<SiteUser>;
  clientId: string;
}

/** GET /api/auth: starts a login, or finishes one when Discord sends the code back. */
export async function auth(deps: SiteDeps, url: URL, now = Date.now()): Promise<Response> {
  const redirectUri = url.origin + url.pathname;
  const code = url.searchParams.get("code");
  if (!code) {
    const back = url.searchParams.get("return");
    if (!allowedReturn(back)) return new Response("ลิงก์กลับไม่ถูกต้อง", { status: 400 });
    const q = new URLSearchParams({
      client_id: deps.clientId,
      response_type: "code",
      redirect_uri: redirectUri,
      scope: "identify",
      state: signState(deps.key, back!, now),
    });
    return Response.redirect("https://discord.com/oauth2/authorize?" + q, 302);
  }
  const back = verifyState(deps.key, url.searchParams.get("state"), now);
  if (!back) return new Response("ลิงก์เข้าสู่ระบบหมดอายุ ลองกดเข้าสู่ระบบใหม่อีกครั้ง", { status: 400 });
  const user = await deps.discordUser(code, redirectUri);
  await deps.store.saveUser(user);
  const to = new URL(back);
  to.hash = "tt-auth=" + signSession(deps.key, user.user_id, now);
  return Response.redirect(to.toString(), 302);
}

/** POST /api/site: sends this device's changed entries, gets back everything saved. */
export async function sync(deps: SiteDeps, authHeader: string | null, body: unknown, now = Date.now()) {
  const userId = verifySession(deps.key, authHeader?.replace(/^Bearer\s+/i, ""), now);
  if (!userId) throw new SiteError(401, "กรุณาเข้าสู่ระบบใหม่");
  const b = (body ?? {}) as { entries?: unknown; profile?: boolean };
  const entries = cleanEntries(b.entries ?? {});
  const data = await deps.store.merge(userId, entries);
  if (entriesSize(data) > LIMITS.totalBytes) console.warn("site progress over size limit", userId);
  const out: { data: Entries; user?: SiteUser | null; guildChars?: GuildChar[] } = { data };
  if (b.profile) {
    [out.user, out.guildChars] = await Promise.all([deps.store.getUser(userId), deps.store.guildChars(userId)]);
  }
  return out;
}

/** Discord's token exchange and /users/@me, for the real deployment. */
export function discordOAuth(clientId: string, clientSecret: string) {
  return async (code: string, redirectUri: string): Promise<SiteUser> => {
    const tok = await fetch("https://discord.com/api/v10/oauth2/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        redirect_uri: redirectUri,
        client_id: clientId,
        client_secret: clientSecret,
      }),
    });
    if (!tok.ok) throw new SiteError(400, "Discord ไม่ยอมรับการเข้าสู่ระบบ ลองใหม่อีกครั้ง");
    const { access_token } = (await tok.json()) as { access_token: string };
    const me = await fetch("https://discord.com/api/v10/users/@me", {
      headers: { Authorization: "Bearer " + access_token },
    });
    if (!me.ok) throw new SiteError(502, "อ่านข้อมูลจาก Discord ไม่ได้");
    const u = (await me.json()) as { id: string; username: string; global_name?: string | null; avatar?: string | null };
    return { user_id: u.id, username: u.username, global_name: u.global_name ?? "", avatar: u.avatar ?? "" };
  };
}
