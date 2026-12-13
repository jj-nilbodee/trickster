// The war score web page (public/warscores.html): the leaders' summary, for a short list of Discord users.
// Login is the guide site's Discord login (src/site.ts); the page sends the session token to api/warscores.
// Who may look: Discord user ids in app_secrets "war_web_viewers" (comma or space separated).
import { activeMembers, type Deps } from "./actions.js";
import { thaiToday } from "./leave.js";
import { verifySession } from "./site.js";
import { effectiveScores, pastWarDates, type WarScoreStore, type WarType } from "./warscores.js";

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
