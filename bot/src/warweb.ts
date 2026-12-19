// The war score web page (public/warscores.html): the leaders' summary, for a short list of Discord users.
// Login is the guide site's Discord login (src/site.ts); the page sends the session token to api/warscores.
// Who may look: Discord user ids in app_secrets "war_web_viewers" (comma or space separated).
import { activeMembers, type Deps } from "./actions.js";
import { thaiToday } from "./leave.js";
import { verifySession } from "./site.js";
import { effectiveScores, pastWarDates, type WarScore, type WarScoreStore, type WarType } from "./warscores.js";

export class WebError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export interface WebDeps {
  deps: Deps; // store, discord (for the member role) and leaves
  /** Discord user ids allowed to see the page. */
  viewers(): Promise<Set<string>>;
  scores: WarScoreStore;
  key: Buffer;
  now?: () => Date;
}

export interface WebWar {
  date: string;
  score: number | null;
  kills: number | null;
  deaths: number | null;
  /** ดาเมจหิน (stone damage) from the board */
  stone: number | null;
  leave: boolean;
}

export interface WebMember {
  name: string;
  wars: WebWar[];
  sent: number;
  avg: number | null;
  best: number | null;
  /** Averages over the wars where the board showed them */
  kills: number | null;
  deaths: number | null;
  stone: number | null;
}

export interface WebSummary {
  today: string;
  types: Record<WarType, { dates: string[]; sentLast: number; members: WebMember[] }>;
  pending: { name: string; score: number | null; war_type: WarType | null; war_date: string | null; note: string; link: string }[];
  memberCount: number;
}

/** GET /api/warscores: the summary for the last `wars` wars of each type. */
export async function warWebSummary(w: WebDeps, authHeader: string | null, wars = 8): Promise<WebSummary> {
  const userId = verifySession(w.key, authHeader?.replace(/^Bearer\s+/i, ""));
  if (!userId) throw new WebError(401, "กรุณาเข้าสู่ระบบด้วย Discord");
  if (!(await w.viewers()).has(userId)) throw new WebError(403, "บัญชี Discord นี้ยังไม่มีสิทธิ์ดูหน้านี้ ขอให้หัวหน้ากิลด์เพิ่มให้");
  const guildId = (await w.scores.channels())[0]?.guild_id;
  if (!guildId) throw new WebError(500, "ยังไม่ได้ตั้งช่องส่งคะแนนวอร์");

  const today = thaiToday(w.now ? w.now() : new Date());
  const types: WarType[] = ["castle", "stone"];
  const dates = Object.fromEntries(types.map((t) => [t, pastWarDates(t, today, wars)])) as Record<WarType, string[]>;
  const from = [...dates.castle, ...dates.stone].sort()[0];
  const [rows, members, leaves, pending] = await Promise.all([
    w.scores.counted(guildId, from).then(effectiveScores),
    activeMembers(w.deps, guildId),
    w.deps.leaves ? w.deps.leaves.list(guildId, from).catch(() => []) : Promise.resolve([]),
    w.scores.pending(guildId),
  ]);
  const leave = new Set(leaves.map((l) => `${l.user_id}|${l.war_date}`));
  const score = new Map(rows.map((r) => [`${r.user_id}|${r.war_type}|${r.war_date}`, r]));
  const name = new Map(members.map((m) => [m.user_id, m.name]));

  const out = {} as WebSummary["types"];
  for (const type of types) {
    const list = members.map((m): WebMember => {
      const ws = dates[type].map((date): WebWar => {
        const r = score.get(`${m.user_id}|${type}|${date}`);
        const stone = r?.extra?.stone_damage;
        return {
          date,
          score: r?.score ?? null,
          kills: r?.kills ?? null,
          deaths: r?.deaths ?? null,
          stone: typeof stone === "number" ? stone : null,
          leave: !r && leave.has(`${m.user_id}|${date}`),
        };
      });
      const got = ws.filter((x) => x.score !== null).map((x) => x.score!);
      const mean = (k: "kills" | "deaths" | "stone") => {
        const v = ws.filter((x) => x.score !== null && x[k] !== null).map((x) => x[k]!);
        return v.length ? Math.round(v.reduce((s, n) => s + n, 0) / v.length) : null;
      };
      return {
        name: m.name,
        wars: ws,
        sent: got.length,
        avg: got.length ? Math.round(got.reduce((s, n) => s + n, 0) / got.length) : null,
        best: got.length ? Math.max(...got) : null,
        kills: mean("kills"),
        deaths: mean("deaths"),
        stone: mean("stone"),
      };
    });
    list.sort((a, b) => (b.avg ?? -1) - (a.avg ?? -1) || a.name.localeCompare(b.name));
    out[type] = { dates: dates[type], sentLast: list.filter((m) => m.wars[0].score !== null).length, members: list };
  }
  return {
    today,
    types: out,
    pending: pending.map((r) => ({
      name: name.get(r.user_id) ?? "ไม่ได้ลงทะเบียน",
      score: r.score,
      war_type: r.war_type,
      war_date: r.war_date,
      note: r.note,
      link: `https://discord.com/channels/${r.guild_id}/${r.channel_id}/${r.message_id}`,
    })),
    memberCount: members.length,
  };
}

/** "id1, id2 id3" → a set of Discord user ids. */
export function parseViewers(value: string | null | undefined): Set<string> {
  return new Set((value ?? "").split(/[\s,]+/).filter((x) => /^\d{5,25}$/.test(x)));
}

// ---- Scores read straight from the game (warscores/war-scores-read.js in the project files) ----
// The leader opens the war history in PlayTrickster with that console script running, pastes its JSON
// into the page, and the page posts it here. Each player row is matched to a registered member by name.

export interface GameRow {
  name: string;
  guild?: string;
  kills?: number | null;
  deaths?: number | null;
  /** Totem dmg (ตีหิน) */
  stone?: number | null;
  captures?: number | null;
  score?: number | null;
}
export interface GameWar {
  type: WarType;
  date: string; // YYYY-MM-DD or YYYYMMDD
  rows: GameRow[];
}
export interface GameImport {
  /** Our guild's in-game name; rows of other guilds are left out. */
  guild?: string;
  wars: GameWar[];
}
export interface GameImportResult {
  saved: number;
  wars: { type: WarType; date: string; saved: number; unmatched: string[] }[];
}

const normName = (s: string) => s.normalize("NFKC").toLowerCase().replace(/\s+/g, "");
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.round(v) : null);

function gameDate(d: unknown): string | null {
  // Stone war dates come as 1YYYYMMDD: keep the last 8 digits
  const m = /^\d?(\d{4})-?(\d{2})-?(\d{2})$/.exec(String(d ?? ""));
  return m ? `${m[1]}-${m[2]}-${m[3]}` : null;
}

/** Matches game names to members: same name first, then one name starting with the other (ExMaChiNa → ExMaChiNaDraGon). */
export function matchGameNames(names: string[], members: { user_id: string; name: string }[]): Map<string, string> {
  const out = new Map<string, string>();
  const taken = new Set<string>();
  const byName = new Map(members.map((m) => [normName(m.name), m.user_id]));
  for (const n of names) {
    const id = byName.get(normName(n));
    if (id && !taken.has(id)) { out.set(n, id); taken.add(id); }
  }
  for (const n of names) {
    if (out.has(n)) continue;
    const g = normName(n);
    const hits = members.filter((m) => {
      const r = normName(m.name);
      return !taken.has(m.user_id) && r.length >= 3 && (g.startsWith(r) || r.startsWith(g));
    });
    if (hits.length === 1) { out.set(n, hits[0].user_id); taken.add(hits[0].user_id); }
  }
  return out;
}

/** POST /api/warscores: save scores read from the game. Same viewers as the page. */
export async function importGameScores(w: WebDeps, authHeader: string | null, body: unknown): Promise<GameImportResult> {
  const userId = verifySession(w.key, authHeader?.replace(/^Bearer\s+/i, ""));
  if (!userId) throw new WebError(401, "กรุณาเข้าสู่ระบบด้วย Discord");
  if (!(await w.viewers()).has(userId)) throw new WebError(403, "บัญชี Discord นี้ยังไม่มีสิทธิ์ดูหน้านี้ ขอให้หัวหน้ากิลด์เพิ่มให้");
  const guildId = (await w.scores.channels())[0]?.guild_id;
  if (!guildId) throw new WebError(500, "ยังไม่ได้ตั้งช่องส่งคะแนนวอร์");
  const input = body as GameImport;
  if (!input || !Array.isArray(input.wars) || !input.wars.length) throw new WebError(400, "ไม่พบข้อมูลวอร์ในข้อความที่วาง");

  const members = await activeMembers(w.deps, guildId);
  const now = (w.now ? w.now() : new Date()).toISOString();
  const result: GameImportResult = { saved: 0, wars: [] };
  for (const war of input.wars) {
    const date = gameDate(war?.date);
    if (!date || (war.type !== "castle" && war.type !== "stone") || !Array.isArray(war.rows)) throw new WebError(400, "ข้อมูลวอร์ไม่ครบ (ประเภทหรือวันที่)");
    const named = war.rows.filter((r) => r && typeof r.name === "string" && r.name);
    // Without the guild name, take the guild whose players match the most member names exactly
    let guild = input.guild;
    if (!guild) {
      const known = new Set(members.map((m) => normName(m.name)));
      const hits = new Map<string, number>();
      for (const r of named) if (r.guild && known.has(normName(r.name))) hits.set(r.guild, (hits.get(r.guild) ?? 0) + 1);
      guild = [...hits].sort((a, b) => b[1] - a[1])[0]?.[0];
    }
    const rows = named.filter((r) => !guild || !r.guild || r.guild === guild);
    const match = matchGameNames(rows.map((r) => r.name), members);
    const save: WarScore[] = [];
    for (const r of rows) {
      const uid = match.get(r.name);
      if (!uid) continue;
      const kills = num(r.kills), stone = num(r.stone), captures = num(r.captures);
      // The game window's Points: kills x 100 + floor(Totem dmg x 10 / 3) + captures x 1000
      const score = kills === null ? num(r.score) : kills * 100 + Math.floor(((stone ?? 0) * 10) / 3) + (captures ?? 0) * 1000;
      const extra: Record<string, number> = {};
      if (stone !== null) extra.stone_damage = stone;
      if (captures) extra.captures = captures;
      save.push({
        guild_id: guildId,
        channel_id: "game",
        message_id: `game-${war.type}-${date}-${uid}`,
        idx: 0,
        user_id: uid,
        image_url: "",
        image_hash: "",
        war_type: war.type,
        war_date: date,
        score,
        rank: null,
        kills,
        deaths: num(r.deaths),
        extra,
        status: "counted",
        note: `จากเกม (${r.name})`,
        posted_at: now,
      });
    }
    await w.scores.save(save);
    result.saved += save.length;
    result.wars.push({ type: war.type, date, saved: save.length, unmatched: rows.filter((r) => !match.has(r.name)).map((r) => r.name) });
  }
  return result;
}
