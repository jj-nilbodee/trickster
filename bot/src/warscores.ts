// War scores (คะแนนวอร์): members post a screenshot of their war score in one channel.
// Supabase pg_cron calls api/warscore-cron every 5 minutes; the bot reads new pictures with Gemini,
// files each score under that weekend's war (Saturday = ตีปราสาท, Sunday = พิทักษ์หิน) and reacts
// under the message so the poster knows how it went. A button panel shows rankings and each member's history.
import { createHash } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { CHARACTERS, STAT_EMOJI } from "./jobs.js";
import { activeMembers, deferred, msg, type Deps, type Handled, type Interaction } from "./actions.js";
import { EPHEMERAL, InteractionType, ResponseType, type DiscordApi, type DiscordMessage } from "./discord.js";
import { thaiDate, thaiToday } from "./leave.js";
import type { Store } from "./db.js";

export type WarType = "castle" | "stone";
export const WAR_NAME: Record<WarType, string> = { castle: "วอร์ตีปราสาท", stone: "วอร์พิทักษ์หิน" };
const WAR_EMOJI: Record<WarType, string> = { castle: "🏰", stone: "🪨" };
/** Day of the week each war is on (0 = Sunday). */
const WAR_WEEKDAY: Record<WarType, number> = { castle: 6, stone: 0 };

/** counted: in the rankings · review: an admin should look · the rest never count */
export type ScoreStatus = "counted" | "review" | "duplicate" | "cancelled" | "rejected";

export interface WarScore {
  guild_id: string;
  channel_id: string;
  message_id: string;
  /** Position of the picture in the message (a message can hold several). */
  idx: number;
  user_id: string;
  image_url: string;
  image_hash: string;
  war_type: WarType | null;
  war_date: string | null; // YYYY-MM-DD, Thai date
  score: number | null;
  /** From the member's row on the results board: place among everyone, kills, deaths */
  rank: number | null;
  kills: number | null;
  deaths: number | null;
  /** War-specific columns, e.g. { stone_damage, stones_broken } */
  extra: Record<string, number>;
  status: ScoreStatus;
  note: string;
  posted_at: string; // ISO time of the Discord message
}

export interface ScoreChannel {
  guild_id: string;
  channel_id: string;
  last_message_id: string | null;
  /** Delete pictures once they're counted (or are repeats), leaving the bot's summary line in the channel. */
  delete_read: boolean;
}

export interface WarScoreStore {
  channels(): Promise<ScoreChannel[]>;
  setChannel(guildId: string, channelId: string, lastMessageId: string | null, deleteRead: boolean): Promise<void>;
  setLastMessage(guildId: string, messageId: string): Promise<void>;
  /** Message ids (of these) that already have rows. */
  processed(messageIds: string[]): Promise<Set<string>>;
  hashSeen(guildId: string, hash: string): Promise<boolean>;
  insert(rows: WarScore[]): Promise<void>;
  /** Rows of these messages that still count or wait for review. */
  live(messageIds: string[]): Promise<WarScore[]>;
  /** Live rows posted after this message id (snowflake), for spotting deleted messages and ❌. */
  liveSince(guildId: string, channelId: string, fromMessageId: string): Promise<WarScore[]>;
  setStatus(messageId: string, status: ScoreStatus, note: string, idx?: number): Promise<void>;
  setScore(messageId: string, idx: number, patch: Partial<Pick<WarScore, "score" | "war_type" | "war_date" | "status" | "note">>): Promise<void>;
  /** Counted rows from this date on (all members, or one). */
  counted(guildId: string, from: string, userId?: string): Promise<WarScore[]>;
  /** Rows that wait for an admin. */
  pending(guildId: string): Promise<WarScore[]>;
  get(messageId: string, idx: number): Promise<WarScore | null>;
}

const COLS = "guild_id,channel_id,message_id,idx,user_id,image_url,image_hash,war_type,war_date,score,rank,kills,deaths,extra,status,note,posted_at";

export class SupabaseWarScoreStore implements WarScoreStore {
  private sb: SupabaseClient;
  constructor(url: string, serviceKey: string) {
    this.sb = createClient(url, serviceKey, { auth: { persistSession: false } });
  }
  async channels() {
    const { data, error } = await this.sb.from("score_channels").select("guild_id,channel_id,last_message_id,delete_read");
    if (error) throw error;
    return (data ?? []) as ScoreChannel[];
  }
  async setChannel(guildId: string, channelId: string, lastMessageId: string | null, deleteRead: boolean) {
    const { error } = await this.sb
      .from("score_channels")
      .upsert({ guild_id: guildId, channel_id: channelId, last_message_id: lastMessageId, delete_read: deleteRead }, { onConflict: "guild_id" });
    if (error) throw error;
  }
  async setLastMessage(guildId: string, messageId: string) {
    const { error } = await this.sb.from("score_channels").update({ last_message_id: messageId }).eq("guild_id", guildId);
    if (error) throw error;
  }
  async processed(messageIds: string[]) {
    if (!messageIds.length) return new Set<string>();
    const { data, error } = await this.sb.from("war_scores").select("message_id").in("message_id", messageIds);
    if (error) throw error;
    return new Set((data ?? []).map((r) => r.message_id as string));
  }
  async hashSeen(guildId: string, hash: string) {
    const { count, error } = await this.sb
      .from("war_scores")
      .select("message_id", { count: "exact", head: true })
      .eq("guild_id", guildId)
      .eq("image_hash", hash)
      .neq("status", "duplicate");
    if (error) throw error;
    return (count ?? 0) > 0;
  }
  async insert(rows: WarScore[]) {
    if (!rows.length) return;
    const { error } = await this.sb.from("war_scores").upsert(rows, { onConflict: "message_id,idx", ignoreDuplicates: true });
    if (error) throw error;
  }
  async live(messageIds: string[]) {
    if (!messageIds.length) return [];
    const { data, error } = await this.sb.from("war_scores").select(COLS).in("message_id", messageIds).in("status", ["counted", "review"]);
    if (error) throw error;
    return (data ?? []) as WarScore[];
  }
  async liveSince(guildId: string, channelId: string, fromMessageId: string) {
    // Snowflakes grow with time, and so does posted_at: compare on the time the id encodes
    const { data, error } = await this.sb
      .from("war_scores")
      .select(COLS)
      .eq("guild_id", guildId)
      .eq("channel_id", channelId)
      .in("status", ["counted", "review"])
      .gte("posted_at", snowflakeTime(fromMessageId).toISOString())
      .limit(500);
    if (error) throw error;
    return (data ?? []) as WarScore[];
  }
  async setStatus(messageId: string, status: ScoreStatus, note: string, idx?: number) {
    let q = this.sb.from("war_scores").update({ status, note }).eq("message_id", messageId);
    if (idx !== undefined) q = q.eq("idx", idx);
    const { error } = await q;
    if (error) throw error;
  }
  async setScore(messageId: string, idx: number, patch: Partial<WarScore>) {
    const { error } = await this.sb.from("war_scores").update(patch).eq("message_id", messageId).eq("idx", idx);
    if (error) throw error;
  }
  async counted(guildId: string, from: string, userId?: string) {
    let q = this.sb.from("war_scores").select(COLS).eq("guild_id", guildId).eq("status", "counted").gte("war_date", from);
    if (userId) q = q.eq("user_id", userId);
    const { data, error } = await q.order("posted_at").limit(5000);
    if (error) throw error;
    return (data ?? []) as WarScore[];
  }
  async pending(guildId: string) {
    const { data, error } = await this.sb
      .from("war_scores")
      .select(COLS)
      .eq("guild_id", guildId)
      .eq("status", "review")
      .order("posted_at")
      .limit(25);
    if (error) throw error;
    return (data ?? []) as WarScore[];
  }
  async get(messageId: string, idx: number) {
    const { data, error } = await this.sb.from("war_scores").select(COLS).eq("message_id", messageId).eq("idx", idx).maybeSingle();
    if (error) throw error;
    return (data as WarScore | null) ?? null;
  }
}

// ---------- Dates ----------

const DISCORD_EPOCH = 1420070400000n;
export function snowflakeTime(id: string): Date {
  return new Date(Number((BigInt(id) >> 22n) + DISCORD_EPOCH));
}
/** The smallest snowflake for a moment in time (for "after" queries). */
export function snowflakeAt(t: Date): string {
  return String((BigInt(t.getTime()) - DISCORD_EPOCH) << 22n);
}
const weekday = (date: string) => new Date(date + "T00:00:00Z").getUTCDay();
function addDays(date: string, n: number): string {
  const d = new Date(date + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** The war of this type on or before the day the picture was posted (Thai time). */
export function warDateFor(type: WarType, postedAt: Date): string {
  const day = thaiToday(postedAt);
  const back = (weekday(day) - WAR_WEEKDAY[type] + 7) % 7;
  return addDays(day, -back);
}

/** Pictures posted before this hour (Thai time) belong to the day before: the war ends late at night. */
const LATE_NIGHT_HOURS = 6;

/** "13/12" on the board's tab → YYYY-MM-DD, the last such date on or before `day`. */
export function shownDate(text: string, day: string): string | null {
  const m = text.match(/(\d{1,2})\s*\/\s*(\d{1,2})/);
  if (!m) return null;
  const [dd, mm] = [Number(m[1]), Number(m[2])];
  if (dd < 1 || dd > 31 || mm < 1 || mm > 12) return null;
  let year = Number(day.slice(0, 4));
  const iso = (y: number) => `${y}-${String(mm).padStart(2, "0")}-${String(dd).padStart(2, "0")}`;
  if (iso(year) > day) year--;
  const d = iso(year);
  return thaiToday(new Date(d + "T12:00:00+07:00")) === d ? d : null; // rejects 31/02 and the like
}

/**
 * Which war a picture belongs to. In order: the date on the board's tab (if it's a recent Sat/Sun),
 * the war type Gemini saw, or else the day it was posted (a post just after midnight counts for the day before).
 */
export function resolveWar(seen: WarType | null, postedAt: Date, shown = ""): { type: WarType; date: string } | null {
  const day = thaiToday(new Date(postedAt.getTime() - LATE_NIGHT_HOURS * 3600_000));
  const onBoard = shown ? shownDate(shown, thaiToday(postedAt)) : null;
  if (onBoard && onBoard >= addDays(day, -14)) {
    const wd = weekday(onBoard);
    const type = wd === WAR_WEEKDAY.castle ? "castle" : wd === WAR_WEEKDAY.stone ? "stone" : null;
    if (type && (!seen || seen === type)) return { type, date: onBoard };
  }
  if (seen) return { type: seen, date: warDateFor(seen, postedAt) };
  const wd = weekday(day);
  if (wd === WAR_WEEKDAY.castle) return { type: "castle", date: day };
  if (wd === WAR_WEEKDAY.stone) return { type: "stone", date: day };
  return null;
}

// ---------- Reading the picture ----------

export interface Reading {
  war_type: WarType | null;
  /** The selected tab's date as shown, e.g. "13/12", or "" */
  war_date: string;
  score: number | null;
  rank: number | null;
  kills: number | null;
  deaths: number | null;
  extra: Record<string, number>;
  character_name: string;
  confident: boolean;
}

export type ScoreReader = (image: Uint8Array, mimeType: string) => Promise<Reading>;

/** Gemini said "too many requests" (free tier limit): stop for now, the next run carries on. */
export class RateLimited extends Error {}

export const READ_PROMPT = `This is a screenshot from the online game Trickster Online, posted by a guild member to report their guild war result.
The game has two guild wars:
- "castle": the castle siege war (วอร์ตีปราสาท), on Saturdays
- "stone": the guardian stone war (วอร์พิทักษ์หิน), on Sundays

The screen is usually the war results board. Its title reads like "ผลวอร์ย้อนหลัง · วอร์พิทักษ์หิน" (or วอร์ตีปราสาท).
Under the title are tabs for past wars such as "13/12 23:00"; the selected tab is filled blue.
The table lists the top 10 players, and the member's OWN row is highlighted with a solid blue background
(at the bottom after "...", or in place if they are in the top 10). The picture may also be just that one
highlighted row cropped out, with no title or column headers.
Columns, left to right: # (rank), ชื่อ (name), Title (badges, ignore), ฆ่า (kills), ตาย (deaths),
ดาเมจหิน (stone damage), หินแตก (stones broken, "-" means 0), คะแนน (score). Numbers use commas for thousands.
The castle war board may have other columns; put any extra numeric columns in the matching fields if they are
stone damage or stones broken, otherwise leave those null.

Read ONLY the highlighted row. Answer:
- war_type: "castle" or "stone" from the title, "unknown" if no title is visible, "not_score" if this is not a war result at all
- war_date: the selected tab's date exactly as shown, like "13/12", or "" if not visible
- rank, score, kills, deaths, stone_damage, stones_broken: whole numbers without commas, null if not visible
- character_name: the name in the highlighted row, exactly as written
- confident: true only if there is exactly one highlighted row and its score is clearly readable`;

const NUM = { type: "INTEGER", nullable: true };
const RESPONSE_SCHEMA = {
  type: "OBJECT",
  properties: {
    war_type: { type: "STRING", enum: ["castle", "stone", "unknown", "not_score"] },
    war_date: { type: "STRING" },
    rank: NUM,
    score: NUM,
    kills: NUM,
    deaths: NUM,
    stone_damage: NUM,
    stones_broken: NUM,
    character_name: { type: "STRING" },
    confident: { type: "BOOLEAN" },
  },
  required: ["war_type", "war_date", "rank", "score", "kills", "deaths", "character_name", "confident"],
};

const whole = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.round(v) : null);

export function parseReading(text: string): Reading {
  const j = JSON.parse(text) as Record<string, unknown>;
  const notScore = j.war_type === "not_score";
  const extra: Record<string, number> = {};
  for (const k of ["stone_damage", "stones_broken"]) {
    const v = whole(j[k]);
    if (v !== null) extra[k] = v;
  }
  return {
    war_type: j.war_type === "castle" || j.war_type === "stone" ? j.war_type : null,
    war_date: typeof j.war_date === "string" ? j.war_date.trim().slice(0, 20) : "",
    score: notScore ? null : whole(j.score),
    rank: whole(j.rank),
    kills: whole(j.kills),
    deaths: whole(j.deaths),
    extra,
    character_name: typeof j.character_name === "string" ? j.character_name.trim().slice(0, 40) : "",
    confident: !notScore && j.confident === true,
  };
}

export const DEFAULT_GEMINI_MODEL = "gemini-3.8-flash";

export function geminiReader(apiKey: string, model = DEFAULT_GEMINI_MODEL, fetcher: typeof fetch = fetch): ScoreReader {
  return async (image, mimeType) => {
    const res = await fetcher(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({
        contents: [{ parts: [{ text: READ_PROMPT }, { inline_data: { mime_type: mimeType, data: Buffer.from(image).toString("base64") } }] }],
        generationConfig: { temperature: 0, responseMimeType: "application/json", responseSchema: RESPONSE_SCHEMA },
      }),
      signal: AbortSignal.timeout(45000),
    });
    if (res.status === 429) throw new RateLimited(await res.text());
    if (!res.ok) throw new Error(`Gemini ${res.status}: ${(await res.text()).slice(0, 300)}`);
    const body = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
    const text = body.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
    if (!text) throw new Error("Gemini gave no answer");
    return parseReading(text);
  };
}

// ---------- The sweep ----------

export const REACT = { counted: "✅", review: "❓", duplicate: "🔁", rejected: "🚫", cancelled: "🗑️" } as const;
const CANCEL = "❌";
/** Pictures read per run, to stay under the free tier's per-minute limit and the function's time limit. */
export const MAX_IMAGES_PER_RUN = 8;
/** How far back ❌ and deleted messages still cancel a score. */
const WATCH_DAYS = 7;

const isImage = (a: { content_type?: string; filename: string }) =>
  (a.content_type ?? "").startsWith("image/") || /\.(png|jpe?g|webp|gif)$/i.test(a.filename);
const normName = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

export interface SweepDeps {
  store: WarScoreStore;
  members: Store;
  discord: DiscordApi;
  read: ScoreReader;
  fetchImage?: (url: string) => Promise<{ data: Uint8Array; type: string }>;
  now?: () => Date;
}

async function defaultFetchImage(url: string) {
  const res = await fetch(url, { signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`image ${res.status}`);
  return { data: new Uint8Array(await res.arrayBuffer()), type: res.headers.get("content-type") ?? "image/png" };
}

const fmt = (n: number) => n.toLocaleString("en-US");

/** One picture → one row. Throws RateLimited when Gemini is out of quota. */
async function readOne(
  d: SweepDeps,
  m: DiscordMessage,
  idx: number,
  url: string,
  guildId: string,
  isMember: boolean,
): Promise<WarScore> {
  const posted = new Date(m.timestamp);
  const row: WarScore = {
    guild_id: guildId,
    channel_id: m.channel_id,
    message_id: m.id,
    idx,
    user_id: m.author.id,
    image_url: url,
    image_hash: "",
    war_type: null,
    war_date: null,
    score: null,
    rank: null,
    kills: null,
    deaths: null,
    extra: {},
    status: "review",
    note: "",
    posted_at: posted.toISOString(),
  };
  const img = await (d.fetchImage ?? defaultFetchImage)(url);
  row.image_hash = createHash("sha256").update(img.data).digest("hex");
  if (!isMember) return { ...row, status: "rejected", note: "ไม่มียศสมาชิกกิลด์" };
  if (await d.store.hashSeen(guildId, row.image_hash)) return { ...row, status: "duplicate", note: "รูปนี้เคยส่งแล้ว" };

  const r = await d.read(img.data, img.type);
  const war = resolveWar(r.war_type, posted, r.war_date);
  row.war_type = war?.type ?? null;
  row.war_date = war?.date ?? null;
  Object.assign(row, { score: r.score, rank: r.rank, kills: r.kills, deaths: r.deaths, extra: r.extra });
  const problems: string[] = [];
  if (r.score === null) problems.push("อ่านคะแนนไม่ออก");
  else if (!r.confident) problems.push("ไม่แน่ใจตัวเลข");
  if (!war) problems.push("ไม่รู้ว่าเป็นวอร์ไหน");
  if (r.character_name) {
    const me = await d.members.get(guildId, m.author.id).catch(() => null);
    if (me && normName(me.name) && normName(r.character_name) !== normName(me.name))
      problems.push(`ชื่อในรูป (${r.character_name}) ไม่ตรงกับที่ลงทะเบียน (${me.name})`);
  }
  return { ...row, status: problems.length ? "review" : "counted", note: problems.join(", ") };
}

/** " (ฆ่า 45 · ตาย 23 · อันดับ 11)" when the board showed them */
function kd(r: Pick<WarScore, "kills" | "deaths" | "rank">): string {
  const parts = [r.kills !== null ? `ฆ่า ${r.kills}` : "", r.deaths !== null ? `ตาย ${r.deaths}` : "", r.rank !== null ? `อันดับ ${r.rank}` : ""].filter(Boolean);
  return parts.length ? ` (${parts.join(" · ")})` : "";
}

function replyFor(rows: WarScore[]): string {
  return rows
    .map((r) => {
      const war = r.war_type && r.war_date ? `${WAR_EMOJI[r.war_type]} ${WAR_NAME[r.war_type]} ${thaiDate(r.war_date)}` : "";
      switch (r.status) {
        case "counted":
          return `${REACT.counted} บันทึก **${fmt(r.score!)}** คะแนน${kd(r)} · ${war}`;
        case "review":
          return `${REACT.review} รอแอดมินตรวจ${r.score !== null ? ` (อ่านได้ ${fmt(r.score)})` : ""}: ${r.note}`;
        case "duplicate":
          return `${REACT.duplicate} รูปนี้เคยส่งแล้ว ไม่นับซ้ำ`;
        default:
          return `${REACT.rejected} ไม่นับ: ${r.note}`;
      }
    })
    .join("\n");
}

async function safe(p: Promise<unknown>, what: string) {
  try {
    await p;
  } catch (e) {
    console.error(what, e);
  }
}

/** Read new pictures in one guild's score channel, and cancel scores whose message was deleted or got ❌ from its poster. */
export async function sweepChannel(d: SweepDeps, ch: ScoreChannel, budget: { images: number }) {
  const now = d.now ? d.now() : new Date();
  const result = { read: 0, cancelled: 0, limited: false };

  // 1. New messages, oldest first
  const after = ch.last_message_id ?? snowflakeAt(new Date(now.getTime() - 3600_000));
  const fresh = (await d.discord.listMessages(ch.channel_id, { after, limit: 100 }))
    .filter((m) => !m.author.bot)
    .sort((a, b) => (BigInt(a.id) < BigInt(b.id) ? -1 : 1));
  let members: Set<string> | null = null;
  const done = await d.store.processed(fresh.map((m) => m.id));
  let last = ch.last_message_id;
  for (const m of fresh) {
    const pics = m.attachments.filter(isImage);
    if (pics.length && !done.has(m.id)) {
      if (budget.images < pics.length) break;
      members ??= await d.discord.memberIdsWithRole(ch.guild_id, GUILD_ROLE()).catch(() => null);
      const rows: WarScore[] = [];
      try {
        for (const [idx, a] of pics.entries()) rows.push(await readOne(d, m, idx, a.url, ch.guild_id, !members || members.has(m.author.id)));
      } catch (e) {
        if (e instanceof RateLimited) {
          result.limited = true;
          break;
        }
        console.error("reading score failed", m.id, e);
        rows.length = 0;
        rows.push({
          guild_id: ch.guild_id, channel_id: ch.channel_id, message_id: m.id, idx: 0, user_id: m.author.id,
          image_url: pics[0].url, image_hash: "", war_type: null, war_date: null, score: null,
          rank: null, kills: null, deaths: null, extra: {}, status: "review", note: "บอทอ่านรูปไม่สำเร็จ", posted_at: new Date(m.timestamp).toISOString(),
        });
      }
      await d.store.insert(rows);
      budget.images -= pics.length;
      result.read += pics.length;
      // Counted and repeated pictures can go: the summary line stays as the record
      if (ch.delete_read && rows.every((r) => r.status === "counted" || r.status === "duplicate")) {
        try {
          await d.discord.deleteMessage(ch.channel_id, m.id);
          await safe(
            d.discord.createMessage(ch.channel_id, {
              content: `<@${m.author.id}> ${replyFor(rows)}`,
              allowed_mentions: { parse: [] },
              flags: 1 << 12, // silent
            }),
            "posting summary failed",
          );
          last = m.id;
          continue;
        } catch (e) {
          console.error("deleting picture failed (needs Manage Messages)", m.id, e);
        }
      }
      const emojis = [...new Set(rows.map((r) => REACT[r.status as keyof typeof REACT]))];
      for (const e of emojis) await safe(d.discord.addReaction(ch.channel_id, m.id, e), "reacting failed");
      await safe(
        d.discord.createMessage(ch.channel_id, {
          content: replyFor(rows),
          message_reference: { message_id: m.id, fail_if_not_exists: false },
          allowed_mentions: { parse: [] },
          flags: 1 << 12, // silent
        }),
        "replying failed",
      );
    }
    last = m.id;
  }
  if (last && last !== ch.last_message_id) await d.store.setLastMessage(ch.guild_id, last);

  // 2. Deleted messages and ❌ from the poster cancel the score
  const since = snowflakeAt(new Date(now.getTime() - WATCH_DAYS * 86400_000));
  // With delete_read the bot deleted counted pictures itself, so only pictures waiting for review are watched
  const watched = (await d.store.liveSince(ch.guild_id, ch.channel_id, since)).filter((w) => !ch.delete_read || w.status === "review");
  if (watched.length) {
    const recent = await d.discord.listMessages(ch.channel_id, { limit: 100 });
    const byId = new Map(recent.map((m) => [m.id, m]));
    const oldest = recent.length === 100 ? recent.reduce((a, m) => (BigInt(m.id) < BigInt(a) ? m.id : a), recent[0].id) : "0";
    for (const id of new Set(watched.map((w) => w.message_id))) {
      const m = byId.get(id);
      const poster = watched.find((w) => w.message_id === id)!.user_id;
      if (!m) {
        if (BigInt(id) >= BigInt(oldest)) {
          await d.store.setStatus(id, "cancelled", "ลบข้อความแล้ว");
          result.cancelled++;
        }
        continue;
      }
      if (!m.reactions?.some((r) => r.emoji.name === CANCEL)) continue;
      const who = await d.discord.reactionUsers(ch.channel_id, id, CANCEL).catch(() => [] as string[]);
      if (!who.includes(poster)) continue;
      await d.store.setStatus(id, "cancelled", "เจ้าของกด ❌");
      await safe(d.discord.addReaction(ch.channel_id, id, REACT.cancelled), "reacting failed");
      result.cancelled++;
    }
  }
  return result;
}

const GUILD_ROLE = () => process.env.GUILD_MEMBER_ROLE_ID || "1574339940320546857";

export async function runScoreSweep(d: SweepDeps) {
  const budget = { images: MAX_IMAGES_PER_RUN };
  const out: Record<string, unknown> = {};
  for (const ch of await d.store.channels()) {
    try {
      out[ch.guild_id] = await sweepChannel(d, ch, budget);
    } catch (e) {
      console.error("score sweep failed", ch.guild_id, e);
      out[ch.guild_id] = { error: String(e) };
    }
  }
  return out;
}

// ---------- Rankings and history ----------

/** One score per member per war: the newest counted picture wins (a new picture corrects the old one). */
export function effectiveScores(rows: WarScore[]): WarScore[] {
  const best = new Map<string, WarScore>();
  for (const r of rows) {
    if (r.status !== "counted" || r.score === null || !r.war_type || !r.war_date) continue;
    const k = `${r.user_id}|${r.war_type}|${r.war_date}`;
    const prev = best.get(k);
    if (!prev || prev.posted_at < r.posted_at || (prev.posted_at === r.posted_at && prev.idx < r.idx)) best.set(k, r);
  }
  return [...best.values()];
}

export interface Performance {
  type: WarType;
  /** Newest first: date and score */
  wars: { date: string; score: number; kills: number | null; deaths: number | null; rank: number | null }[];
  average: number;
  /** Newest score minus the one before, or null with fewer than two wars. */
  change: number | null;
}

export function performance(rows: WarScore[], userId: string, count = 8): Performance[] {
  const mine = effectiveScores(rows).filter((r) => r.user_id === userId);
  return (["castle", "stone"] as WarType[]).map((type) => {
    const wars = mine
      .filter((r) => r.war_type === type)
      .sort((a, b) => b.war_date!.localeCompare(a.war_date!))
      .slice(0, count)
      .map((r) => ({ date: r.war_date!, score: r.score!, kills: r.kills, deaths: r.deaths, rank: r.rank }));
    const average = wars.length ? Math.round(wars.reduce((s, w) => s + w.score, 0) / wars.length) : 0;
    return { type, wars, average, change: wars.length >= 2 ? wars[0].score - wars[1].score : null };
  });
}

// ---------- Panel ----------

const ACTION_ROW = 1,
  BUTTON = 2;
const PRIMARY = 1,
  SECONDARY = 2;

export function scorePanelMessage() {
  return {
    embeds: [
      {
        title: "⚔️ ส่งคะแนนวอร์",
        color: 0xc0392b,
        description: [
          "แปะรูปหน้าคะแนนวอร์ในช่องนี้ได้เลย ไม่ต้องพิมพ์อะไร",
          "บอทจะอ่านรูปทุก 5 นาที รูปที่บันทึกแล้วบอทอาจลบออก แล้วเหลือบรรทัดสรุปคะแนนไว้แทน",
          `${REACT.counted} บันทึกแล้ว · ${REACT.review} รอแอดมินตรวจ · ${REACT.duplicate} รูปซ้ำ · ${REACT.rejected} ไม่นับ`,
          "",
          `🏰 วันเสาร์ = ${WAR_NAME.castle} · 🪨 วันอาทิตย์ = ${WAR_NAME.stone}`,
          `ส่งหลายรูปในวอร์เดียวกัน ใช้รูปล่าสุด · บอทอ่านผิด ส่งรูปใหม่ได้เลย หรือกด ${CANCEL} ใต้รูปที่ยังรอตรวจ`,
        ].join("\n"),
      },
    ],
    components: [
      {
        type: ACTION_ROW,
        components: [
          { type: BUTTON, style: PRIMARY, label: "อันดับวอร์ตีปราสาท", emoji: { name: "🏰" }, custom_id: "ws:rank:castle" },
          { type: BUTTON, style: PRIMARY, label: "อันดับวอร์พิทักษ์หิน", emoji: { name: "🪨" }, custom_id: "ws:rank:stone" },
          { type: BUTTON, style: SECONDARY, label: "performance ของฉัน", emoji: { name: "👤" }, custom_id: "ws:me" },
        ],
      },
      {
        type: ACTION_ROW,
        components: [
          { type: BUTTON, style: SECONDARY, label: "สรุปคะแนนทั้งกิลด์ (หัวหน้า)", emoji: { name: "📊" }, custom_id: "ws:summary" },
          { type: BUTTON, style: SECONDARY, label: "รายการรอตรวจ (แอดมิน)", emoji: { name: "❓" }, custom_id: "ws:pending" },
        ],
      },
    ],
    allowed_mentions: { parse: [] },
  };
}

const MANAGE_GUILD = 1n << 5n,
  ADMINISTRATOR = 1n << 3n;
export const isAdmin = (p?: string) => !!p && ((BigInt(p) & MANAGE_GUILD) !== 0n || (BigInt(p) & ADMINISTRATOR) !== 0n);

function trimLines(lines: string[], max = 4000): string {
  let out = "";
  for (const l of lines) {
    if (out.length + l.length + 1 > max) return out + "\n…";
    out += (out ? "\n" : "") + l;
  }
  return out;
}

export async function rankingReply(d: Deps, store: WarScoreStore, guildId: string, type: WarType, today: string) {
  const rows = effectiveScores(await store.counted(guildId, addDays(today, -60))).filter((r) => r.war_type === type);
  if (!rows.length) return { content: `ยังไม่มีคะแนน${WAR_NAME[type]}` };
  const date = rows.map((r) => r.war_date!).sort().at(-1)!;
  const members = await activeMembers(d, guildId);
  const byUser = new Map(members.map((m) => [m.user_id, m]));
  const war = rows.filter((r) => r.war_date === date && byUser.has(r.user_id)).sort((a, b) => b.score! - a.score!);
  const missing = members.filter((m) => !war.some((r) => r.user_id === m.user_id));
  const leaves = d.leaves ? await d.leaves.list(guildId, date).catch(() => []) : [];
  const onLeave = new Set(leaves.filter((l) => l.war_date === date).map((l) => l.user_id));
  const medal = ["🥇", "🥈", "🥉"];
  const lines = war.map((r, n) => {
    const m = byUser.get(r.user_id)!;
    const k = r.kills !== null && r.deaths !== null ? ` · ${r.kills}/${r.deaths}` : "";
    return `${medal[n] ?? `\`${String(n + 1).padStart(2)}\``} ${STAT_EMOJI[CHARACTERS[m.char_id].stat]} **${m.name}** · ${fmt(r.score!)}${k}`;
  });
  const total = war.reduce((s, r) => s + r.score!, 0);
  const fields = [];
  const absent = missing.filter((m) => !onLeave.has(m.user_id)).map((m) => m.name);
  const leave = missing.filter((m) => onLeave.has(m.user_id)).map((m) => m.name);
  if (absent.length) fields.push({ name: `ยังไม่ส่ง (${absent.length})`, value: absent.join(", ").slice(0, 1024) });
  if (leave.length) fields.push({ name: `🏳️ ลา (${leave.length})`, value: leave.join(", ").slice(0, 1024) });
  return {
    content: "",
    embeds: [
      {
        title: `${WAR_EMOJI[type]} ${WAR_NAME[type]} ${thaiDate(date)}`,
        color: 0xc0392b,
        description: trimLines(lines) || "ยังไม่มีสมาชิกส่งคะแนน",
        fields,
        footer: { text: `ส่งแล้ว ${war.length} คน · รวม ${fmt(total)} คะแนน · ตัวเลขท้าย = ฆ่า/ตาย` },
      },
    ],
  };
}

export async function myPerformanceReply(store: WarScoreStore, guildId: string, userId: string, today: string) {
  const perf = performance(await store.counted(guildId, addDays(today, -120), userId), userId);
  if (perf.every((p) => !p.wars.length)) return { content: "คุณยังไม่มีคะแนนวอร์ ส่งรูปหน้าคะแนนในช่องนี้ได้เลย" };
  const fields = perf.map((p) => {
    if (!p.wars.length) return { name: `${WAR_EMOJI[p.type]} ${WAR_NAME[p.type]}`, value: "ยังไม่มีคะแนน" };
    const arrow = p.change === null ? "" : p.change > 0 ? ` · 📈 +${fmt(p.change)}` : p.change < 0 ? ` · 📉 ${fmt(p.change)}` : " · ➖ เท่าเดิม";
    const max = Math.max(...p.wars.map((w) => w.score));
    const list = p.wars.map((w) => `${thaiDate(w.date)} · **${fmt(w.score)}**${kd(w)}${w.score === max && p.wars.length > 1 ? " ⭐" : ""}`);
    return {
      name: `${WAR_EMOJI[p.type]} ${WAR_NAME[p.type]} (เฉลี่ย ${fmt(p.average)}${arrow})`,
      value: list.join("\n").slice(0, 1024),
    };
  });
  return { content: "", embeds: [{ title: "👤 performance วอร์ของฉัน (8 วอร์ล่าสุด)", color: 0xc0392b, fields }] };
}

/** How many past wars of each type the leader summary shows. */
export const SUMMARY_WARS = 4;

/** The last `n` war days of this type on or before today, newest first. */
export function pastWarDates(type: WarType, today: string, n = SUMMARY_WARS): string[] {
  const back = (weekday(today) - WAR_WEEKDAY[type] + 7) % 7;
  return Array.from({ length: n }, (_, i) => addDays(today, -back - 7 * i));
}

const short = (n: number) => (n >= 10000 ? `${(n / 1000).toFixed(1)}k` : fmt(n));

/**
 * For the guild leader: every member, one line per war type, with their score in each of the last 4 wars
 * ("–" didn't send, "ลา" on leave), average and kills/deaths, best average first.
 */
export async function leaderSummaryReply(d: Deps, store: WarScoreStore, guildId: string, today: string) {
  const types: WarType[] = ["castle", "stone"];
  const dates = Object.fromEntries(types.map((t) => [t, pastWarDates(t, today)])) as Record<WarType, string[]>;
  const from = [...dates.castle, ...dates.stone].sort()[0];
  const [rows, members, leaves] = await Promise.all([
    store.counted(guildId, from).then(effectiveScores),
    activeMembers(d, guildId),
    d.leaves ? d.leaves.list(guildId, from).catch(() => []) : Promise.resolve([]),
  ]);
  if (!members.length) return { content: "ยังไม่มีสมาชิกที่ลงทะเบียน", embeds: [] as object[] };
  const leave = new Set(leaves.map((l) => `${l.user_id}|${l.war_date}`));
  const score = new Map(rows.map((r) => [`${r.user_id}|${r.war_type}|${r.war_date}`, r]));
  const embeds = types.map((type) => {
    const lines = members
      .map((m) => {
        const got = dates[type].map((date) => score.get(`${m.user_id}|${type}|${date}`));
        const cells = got.map((r, i) => (r ? short(r.score!) : leave.has(`${m.user_id}|${dates[type][i]}`) ? "ลา" : "–"));
        const sent = got.filter((r): r is WarScore => !!r);
        const avg = sent.length ? Math.round(sent.reduce((s, r) => s + r.score!, 0) / sent.length) : -1;
        const withKd = sent.filter((r) => r.kills !== null && r.deaths !== null);
        const kd = withKd.length
          ? ` · ฆ่า/ตาย ${Math.round(withKd.reduce((s, r) => s + r.kills!, 0) / withKd.length)}/${Math.round(withKd.reduce((s, r) => s + r.deaths!, 0) / withKd.length)}`
          : "";
        const line = `**${m.name}** · ${cells.join(" | ")}${sent.length ? ` · เฉลี่ย **${fmt(avg)}**${kd}` : ""}`;
        return { avg, sent: sent.length, line };
      })
      .sort((a, b) => b.avg - a.avg);
    const sentLast = rows.filter((r) => r.war_type === type && r.war_date === dates[type][0] && members.some((m) => m.user_id === r.user_id)).length;
    return {
      title: `📊 ${WAR_EMOJI[type]} ${WAR_NAME[type]}`,
      color: type === "castle" ? 0xc0392b : 0x2980b9,
      description: `${dates[type].map((x) => thaiDate(x).replace(/^\S+ /, "")).join(" | ")} (ใหม่ → เก่า)\n\n` + trimLines(lines.map((l) => l.line), 3900),
      footer: { text: `วอร์ล่าสุดส่งแล้ว ${sentLast}/${members.length} คน · – = ไม่ได้ส่ง · ลา = แจ้งลาวอร์ · เฉลี่ยจากวอร์ที่ส่ง` },
    };
  });
  return { content: "", embeds };
}

/** The leaders' private channel that /warsummary posts to. */
export const SUMMARY_CHANNEL_ID = process.env.WAR_SUMMARY_CHANNEL_ID || "1581691355388842237";

/** /warsummary: post the leader summary (same as the 📊 button) to the leaders' private channel. */
export async function postSummaryAction(d: Deps, store: WarScoreStore, guildId: string, today: string) {
  const reply = await leaderSummaryReply(d, store, guildId, today);
  if (!reply.embeds?.length) return { content: reply.content };
  await d.discord.createMessage(SUMMARY_CHANNEL_ID, {
    content: `📊 สรุปคะแนนวอร์ (ณ ${thaiDate(today)})`,
    embeds: reply.embeds,
    allowed_mentions: { parse: [] },
  });
  return { content: `ส่งสรุปคะแนนวอร์ไปที่ <#${SUMMARY_CHANNEL_ID}> แล้ว ✅` };
}

function messageLink(r: WarScore) {
  return `https://discord.com/channels/${r.guild_id}/${r.channel_id}/${r.message_id}`;
}

export async function pendingReply(store: WarScoreStore, guildId: string) {
  const rows = await store.pending(guildId);
  if (!rows.length) return { content: "ไม่มีรายการรอตรวจ 🎉" };
  const lines = rows.map(
    (r) =>
      `<@${r.user_id}> [ดูรูป](${messageLink(r)}) · ${r.score !== null ? fmt(r.score) : "?"} · ${r.note}\n` +
      `  แก้: \`/warscore message:${r.message_id}${r.idx ? ` picture:${r.idx + 1}` : ""} score:...\``,
  );
  return { content: "", embeds: [{ title: `❓ รอตรวจ (${rows.length})`, color: 0xe67e22, description: trimLines(lines) }] };
}

export async function handleScores(i: Interaction, d: Deps): Promise<Handled> {
  const store = d.scores;
  if (!store) return { response: msg("ระบบคะแนนวอร์ยังไม่พร้อมใช้งาน") };
  const guildId = i.guild_id!;
  const userId = i.member!.user!.id;
  const id = i.data?.custom_id ?? "";
  const today = thaiToday(d.now ? d.now() : new Date());
  if (i.type === InteractionType.MESSAGE_COMPONENT) {
    if (id === "ws:rank:castle" || id === "ws:rank:stone") {
      const type = id.slice(8) as WarType;
      return deferred(i, d, () => rankingReply(d, store, guildId, type, today));
    }
    if (id === "ws:me") return deferred(i, d, () => myPerformanceReply(store, guildId, userId, today));
    if (id === "ws:summary") {
      if (!isAdmin(i.member!.permissions)) return { response: msg("สรุปคะแนนทั้งกิลด์ดูได้เฉพาะหัวหน้าและแอดมิน (Manage Server)") };
      return deferred(i, d, () => leaderSummaryReply(d, store, guildId, today));
    }
    if (id === "ws:pending") {
      if (!isAdmin(i.member!.permissions)) return { response: msg("ดูรายการรอตรวจได้เฉพาะแอดมิน (Manage Server)") };
      return deferred(i, d, () => pendingReply(store, guildId));
    }
  }
  return { response: msg("ปุ่มนี้เก่าแล้ว ลองกดใหม่อีกครั้ง") };
}

/** Pull the message id out of a link or a bare id. */
export function messageIdFrom(text: string): string | null {
  const m = text.trim().match(/(\d{17,20})\s*$/);
  return m ? m[1] : null;
}

/** /warscore: an admin sets a score by hand, or removes it. */
export async function fixScoreAction(
  store: WarScoreStore,
  input: { message: string; picture?: number; score?: number; war?: WarType; remove?: boolean },
) {
  const messageId = messageIdFrom(input.message);
  if (!messageId) return { content: "ใส่ลิงก์ข้อความหรือ id ข้อความที่มีรูป" };
  const idx = Math.max(0, (input.picture ?? 1) - 1);
  const row = await store.get(messageId, idx);
  if (!row) return { content: "ไม่เจอรูปนี้ในระบบ (บอทอาจยังไม่ได้อ่าน รอสัก 5 นาที)" };
  if (input.remove) {
    await store.setStatus(messageId, "cancelled", "แอดมินยกเลิก", idx);
    return { content: `ยกเลิกคะแนนของ <@${row.user_id}> แล้ว` };
  }
  const type = input.war ?? row.war_type ?? resolveWar(null, new Date(row.posted_at))?.type;
  if (!type) return { content: "ระบุ war ด้วย (โพสต์วันธรรมดา บอทไม่รู้ว่าเป็นวอร์ไหน)" };
  const score = input.score ?? row.score;
  if (score === null || score === undefined) return { content: "ระบุ score ด้วย" };
  const date = warDateFor(type, new Date(row.posted_at));
  await store.setScore(messageId, idx, { score, war_type: type, war_date: date, status: "counted", note: "แอดมินแก้" });
  return { content: `บันทึก ${fmt(score)} คะแนน ให้ <@${row.user_id}> · ${WAR_NAME[type]} ${thaiDate(date)} ✅` };
}
