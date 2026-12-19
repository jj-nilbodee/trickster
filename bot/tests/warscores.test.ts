import { describe as group, expect, it } from "vitest";
import { handleInteraction, type Deps } from "../src/commands.js";
import type { DiscordMessage } from "../src/discord.js";
import type { Member, Store } from "../src/db.js";
import { signSession, siteKey } from "../src/site.js";
import { importGameScores, matchGameNames, parseViewers, warWebSummary } from "../src/warweb.js";
import {
  RateLimited,
  effectiveScores,
  fixScoreAction,
  geminiReader,
  parseReading,
  performance,
  resolveWar,
  runScoreSweep,
  snowflakeAt,
  snowflakeTime,
  warDateFor,
  type Reading,
  type ScoreChannel,
  type ScoreStatus,
  type WarScore,
  type WarScoreStore,
} from "../src/warscores.js";

class MemoryScores implements WarScoreStore {
  rows: WarScore[] = [];
  chans: ScoreChannel[] = [];
  async channels() {
    return this.chans;
  }
  async setChannel(g: string, c: string, last: string | null, del = false) {
    this.chans = [...this.chans.filter((x) => x.guild_id !== g), { guild_id: g, channel_id: c, last_message_id: last, delete_read: del }];
  }
  async setLastMessage(g: string, id: string) {
    for (const c of this.chans) if (c.guild_id === g) c.last_message_id = id;
  }
  async processed(ids: string[]) {
    return new Set(this.rows.filter((r) => ids.includes(r.message_id)).map((r) => r.message_id));
  }
  async hashSeen(g: string, h: string) {
    return this.rows.some((r) => r.guild_id === g && r.image_hash === h && r.status !== "duplicate");
  }
  async insert(rows: WarScore[]) {
    this.rows.push(...rows.map((r) => ({ ...r })));
  }
  async save(rows: WarScore[]) {
    for (const r of rows) {
      const i = this.rows.findIndex((x) => x.message_id === r.message_id && x.idx === r.idx);
      if (i >= 0) this.rows[i] = { ...r };
      else this.rows.push({ ...r });
    }
  }
  async live(ids: string[]) {
    return this.rows.filter((r) => ids.includes(r.message_id) && (r.status === "counted" || r.status === "review"));
  }
  async liveSince(g: string, c: string, from: string) {
    const t = snowflakeTime(from).toISOString();
    return this.rows.filter((r) => r.guild_id === g && r.channel_id === c && r.posted_at >= t && (r.status === "counted" || r.status === "review"));
  }
  async setStatus(id: string, status: ScoreStatus, note: string, idx?: number) {
    for (const r of this.rows) if (r.message_id === id && (idx === undefined || r.idx === idx)) Object.assign(r, { status, note });
  }
  async setScore(id: string, idx: number, patch: Partial<WarScore>) {
    for (const r of this.rows) if (r.message_id === id && r.idx === idx) Object.assign(r, patch);
  }
  async counted(g: string, from: string, u?: string) {
    return this.rows.filter((r) => r.guild_id === g && r.status === "counted" && (r.war_date ?? "") >= from && (!u || r.user_id === u));
  }
  async pending(g: string) {
    return this.rows.filter((r) => r.guild_id === g && r.status === "review");
  }
  async get(id: string, idx: number) {
    return this.rows.find((r) => r.message_id === id && r.idx === idx) ?? null;
  }
}

// 2026-12-12 is a Saturday, 2026-12-13 a Sunday
const rd = (r: Partial<Reading>): Reading => ({
  war_type: null, war_date: "", score: null, rank: null, kills: null, deaths: null, extra: {}, character_name: "", confident: false, ...r,
});

const SAT_NIGHT = new Date("2026-12-12T14:00:00Z"); // 21:00 Thai
const msgAt = (t: Date, n = 0) => (BigInt(snowflakeAt(t)) + BigInt(n)).toString();

function fakeDiscord(messages: DiscordMessage[]) {
  const reactions: { id: string; emoji: string }[] = [];
  const posted: any[] = [];
  const reactors: Record<string, string[]> = {};
  const deleted: string[] = [];
  return {
    deleted,
    reactions,
    posted,
    reactors,
    messages,
    api: {
      async listMessages(_c: string, q: { after?: string }) {
        const after = q.after ? BigInt(q.after) : -1n;
        return messages.filter((m) => BigInt(m.id) > after).reverse();
      },
      async deleteMessage(_c: string, id: string) {
        const n = messages.findIndex((m) => m.id === id);
        if (n >= 0) messages.splice(n, 1);
        deleted.push(id);
      },
      async addReaction(_c: string, id: string, emoji: string) {
        reactions.push({ id, emoji });
      },
      async reactionUsers(_c: string, id: string) {
        return reactors[id] ?? [];
      },
      async createMessage(_c: string, m: object) {
        posted.push(m);
      },
      async memberIdsWithRole() {
        return new Set(["u1", "u2"]);
      },
    } as any,
  };
}

const picture = (id: string, user: string, t: Date, files = ["a.png"]): DiscordMessage => ({
  id,
  channel_id: "ch",
  timestamp: t.toISOString(),
  author: { id: user },
  attachments: files.map((f, n) => ({ id: `${id}-${n}`, url: `https://cdn/${id}/${f}`, filename: f, content_type: "image/png" })),
});

const members: Member[] = [
  { guild_id: "g1", user_id: "u1", name: "Mingo", char_id: "dragon", job: "", level: 150, build: "" },
  { guild_id: "g1", user_id: "u2", name: "Sppo", char_id: "fox", job: "", level: 140, build: "" },
];
const memberStore = {
  get: async (_g: string, u: string) => members.find((m) => m.user_id === u) ?? null,
  search: async () => members,
} as unknown as Store;

function sweepDeps(scores: MemoryScores, discord: any, readings: Record<string, Reading | Error>) {
  return {
    store: scores,
    members: memberStore,
    discord,
    now: () => new Date(SAT_NIGHT.getTime() + 600_000),
    fetchImage: async (url: string) => ({ data: new TextEncoder().encode(url.split("/")[3]), type: "image/png" }),
    read: async (data: Uint8Array) => {
      const r = readings[new TextDecoder().decode(data)];
      if (r instanceof Error) throw r;
      return r ?? rd({});
    },
  };
}

group("war dates", () => {
  it("files a picture under the war of that type on or before the posting day (Thai time)", () => {
    expect(warDateFor("castle", SAT_NIGHT)).toBe("2026-12-12");
    // Sunday 00:30 Thai, castle picture from last night
    expect(warDateFor("castle", new Date("2026-12-12T17:30:00Z"))).toBe("2026-12-12");
    expect(warDateFor("stone", new Date("2026-12-14T03:00:00Z"))).toBe("2026-12-13"); // Monday
    expect(warDateFor("stone", SAT_NIGHT)).toBe("2026-12-06");
  });
  it("uses the date on the board's tab when it shows one", () => {
    // Posted Monday 22:00 Thai, board shows Sunday's stone war
    expect(resolveWar(null, new Date("2026-12-14T15:00:00Z"), "13/12")).toEqual({ type: "stone", date: "2026-12-13" });
    // Older war picked on the board
    expect(resolveWar("stone", new Date("2026-12-13T15:00:00Z"), "06/12 23:00")).toEqual({ type: "stone", date: "2026-12-06" });
    // Across the new year
    expect(resolveWar("castle", new Date("2027-01-03T10:00:00Z"), "26/12")).toEqual({ type: "castle", date: "2026-12-26" });
    // A tab that isn't a war day is ignored
    expect(resolveWar("stone", new Date("2026-12-13T15:00:00Z"), "10/12")).toEqual({ type: "stone", date: "2026-12-13" });
  });
  it("counts a post just after midnight for the day before", () => {
    expect(resolveWar(null, new Date("2026-12-13T17:30:00Z"))).toEqual({ type: "stone", date: "2026-12-13" }); // Mon 00:30
  });
  it("falls back on the posting day when the picture doesn't say", () => {
    expect(resolveWar(null, SAT_NIGHT)).toEqual({ type: "castle", date: "2026-12-12" });
    expect(resolveWar(null, new Date("2026-12-13T10:00:00Z"))).toEqual({ type: "stone", date: "2026-12-13" });
    expect(resolveWar(null, new Date("2026-12-15T10:00:00Z"))).toBeNull();
  });
  it("turns times into snowflakes and back", () => {
    expect(snowflakeTime(snowflakeAt(SAT_NIGHT)).getTime()).toBe(SAT_NIGHT.getTime());
  });
});

group("reading", () => {
  it("parses Gemini's answer", () => {
    expect(
      parseReading('{"war_type":"stone","war_date":"13/12","rank":11,"score":4643,"kills":45,"deaths":23,"stone_damage":43,"stones_broken":null,"character_name":" ควาย ","confident":true}'),
    ).toEqual(rd({ war_type: "stone", war_date: "13/12", rank: 11, score: 4643, kills: 45, deaths: 23, extra: { stone_damage: 43 }, character_name: "ควาย", confident: true }));
    expect(parseReading('{"war_type":"not_score","score":5,"character_name":"","confident":true}')).toMatchObject({ score: null, confident: false });
  });
  it("calls Gemini with the picture and reports the free tier limit", async () => {
    let sent: any;
    const ok = geminiReader("key", "m", (async (_u: string, init: any) => {
      sent = JSON.parse(init.body);
      return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"war_type":"stone","score":7,"character_name":"","confident":true}' }] } }] }));
    }) as any);
    expect(await ok(new Uint8Array([1, 2]), "image/png")).toMatchObject({ war_type: "stone", score: 7 });
    expect(sent.contents[0].parts[1].inline_data).toEqual({ mime_type: "image/png", data: "AQI=" });
    const limited = geminiReader("key", "m", (async () => new Response("quota", { status: 429 })) as any);
    await expect(limited(new Uint8Array([1]), "image/png")).rejects.toBeInstanceOf(RateLimited);
    const busy = geminiReader("key", "m", (async () => new Response("high demand", { status: 503 })) as any);
    await expect(busy(new Uint8Array([1]), "image/png")).rejects.toBeInstanceOf(RateLimited);
    const slow = geminiReader("key", "m", (async () => { throw new DOMException("timed out", "TimeoutError"); }) as any);
    await expect(slow(new Uint8Array([1]), "image/png")).rejects.toBeInstanceOf(RateLimited);
  });
});

group("sweep", () => {
  async function setup(messages: DiscordMessage[], readings: Record<string, Reading | Error>, del = false) {
    const scores = new MemoryScores();
    await scores.setChannel("g1", "ch", msgAt(new Date(SAT_NIGHT.getTime() - 3600_000)), del);
    const d = fakeDiscord(messages);
    return { scores, d, deps: sweepDeps(scores, d.api, readings) };
  }

  it("reads new pictures quietly and remembers where it stopped", async () => {
    const m1 = picture(msgAt(SAT_NIGHT, 1), "u1", SAT_NIGHT);
    const { scores, d, deps } = await setup([m1], { [m1.id]: rd({ war_type: "castle", score: 12345, character_name: "Mingo", confident: true }) });
    await runScoreSweep(deps);
    expect(scores.rows).toHaveLength(1);
    expect(scores.rows[0]).toMatchObject({ status: "counted", score: 12345, war_type: "castle", war_date: "2026-12-12" });
    expect(d.reactions).toEqual([]); // silent
    expect(d.posted).toHaveLength(0); // nothing posted in the channel
    expect(scores.chans[0].last_message_id).toBe(m1.id);
    await runScoreSweep(deps); // nothing new
    expect(scores.rows).toHaveLength(1);
  });

  it("sends unsure readings and non-members aside, counts other names for the poster, and catches repeats", async () => {
    const a = picture(msgAt(SAT_NIGHT, 1), "u1", SAT_NIGHT);
    const b = picture(msgAt(SAT_NIGHT, 2), "u2", SAT_NIGHT);
    const c = picture(msgAt(SAT_NIGHT, 3), "stranger", SAT_NIGHT);
    const dup = { ...picture(msgAt(SAT_NIGHT, 4), "u2", SAT_NIGHT), attachments: [{ ...a.attachments[0], id: "x" }] };
    const { scores, d, deps } = await setup([a, b, c, dup], {
      [a.id]: rd({ war_type: "castle", score: 900, character_name: "", confident: false }),
      [b.id]: rd({ war_type: "castle", score: 800, character_name: "Mingo", confident: true }),
    });
    await runScoreSweep(deps);
    const status = Object.fromEntries(scores.rows.map((r) => [r.message_id, r.status]));
    // A different name in the picture still counts for the poster's registered name
    expect(status).toEqual({ [a.id]: "review", [b.id]: "counted", [c.id]: "rejected", [dup.id]: "duplicate" });
    expect(scores.rows.find((r) => r.message_id === b.id)!.note).toContain("ไม่ตรง");
    expect(d.reactions).toEqual([]);
  });

  it("stops on the free tier limit and carries on next time", async () => {
    const a = picture(msgAt(SAT_NIGHT, 1), "u1", SAT_NIGHT);
    const b = picture(msgAt(SAT_NIGHT, 2), "u2", SAT_NIGHT);
    const readings: Record<string, Reading | Error> = {
      [a.id]: rd({ war_type: "castle", score: 1, character_name: "", confident: true }),
      [b.id]: new RateLimited("429"),
    };
    const { scores, deps } = await setup([a, b], readings);
    await runScoreSweep(deps);
    expect(scores.rows.map((r) => r.message_id)).toEqual([a.id]);
    expect(scores.chans[0].last_message_id).toBe(a.id);
    readings[b.id] = rd({ war_type: "castle", score: 2, confident: true });
    await runScoreSweep(deps);
    expect(scores.rows.map((r) => r.status)).toEqual(["counted", "counted"]);
  });

  it("deletes counted pictures without posting anything, but keeps ones waiting for review", async () => {
    const a = picture(msgAt(SAT_NIGHT, 1), "u1", SAT_NIGHT);
    const b = picture(msgAt(SAT_NIGHT, 2), "u2", SAT_NIGHT);
    const { scores, d, deps } = await setup(
      [a, b],
      { [a.id]: rd({ war_type: "castle", score: 4643, kills: 45, deaths: 23, confident: true }), [b.id]: rd({ war_type: "castle", score: 9, confident: false }) },
      true,
    );
    await runScoreSweep(deps);
    expect(d.deleted).toEqual([a.id]);
    expect(d.posted).toHaveLength(0);
    expect(d.reactions).toEqual([]);
    await runScoreSweep(deps); // the deleted picture still counts
    expect(scores.rows.map((r) => r.status)).toEqual(["counted", "review"]);
  });

  it("reads pictures posted before the panel when told to look back", async () => {
    const old = picture(msgAt(new Date(SAT_NIGHT.getTime() - 3 * 86400_000)), "u1", new Date(SAT_NIGHT.getTime() - 3 * 86400_000));
    const scores = new MemoryScores();
    await scores.setChannel("g1", "ch", snowflakeAt(new Date(SAT_NIGHT.getTime() - 7 * 86400_000)), false);
    const d = fakeDiscord([old]);
    await runScoreSweep(sweepDeps(scores, d.api, { [old.id]: rd({ war_type: "stone", score: 3, confident: true }) }));
    expect(scores.rows[0]).toMatchObject({ war_type: "stone", war_date: "2026-12-06", status: "counted" });
  });

  it("cancels a score when its poster reacts ❌ or deletes the message", async () => {
    const a = picture(msgAt(SAT_NIGHT, 1), "u1", SAT_NIGHT);
    const b = picture(msgAt(SAT_NIGHT, 2), "u2", SAT_NIGHT);
    const ok = rd({ war_type: "castle", score: 5, confident: true });
    const { scores, d, deps } = await setup([a, b], { [a.id]: ok, [b.id]: ok });
    await runScoreSweep(deps);
    a.reactions = [{ emoji: { name: "❌" }, count: 1 }];
    d.reactors[a.id] = ["u2"]; // someone else: ignored
    d.messages.splice(1, 1); // b deleted
    await runScoreSweep(deps);
    expect(scores.rows.map((r) => r.status)).toEqual(["counted", "cancelled"]);
    d.reactors[a.id] = ["u1"];
    await runScoreSweep(deps);
    expect(scores.rows.map((r) => r.status)).toEqual(["cancelled", "cancelled"]);
  });
});

const row = (p: Partial<WarScore>): WarScore => ({
  guild_id: "g1", channel_id: "ch", message_id: "m", idx: 0, user_id: "u1", image_url: "", image_hash: "",
  war_type: "castle", war_date: "2026-12-12", score: 1, rank: null, kills: null, deaths: null, extra: {}, status: "counted", note: "", posted_at: "2026-12-12T14:00:00.000Z", ...p,
});

group("rankings and performance", () => {
  it("keeps the newest picture per member per war", () => {
    const rows = [row({ message_id: "1", score: 100 }), row({ message_id: "2", score: 150, posted_at: "2026-12-12T15:00:00.000Z" })];
    expect(effectiveScores(rows).map((r) => r.score)).toEqual([150]);
  });
  it("sums up each war type", () => {
    const rows = [
      row({ war_date: "2026-12-05", score: 100 }),
      row({ war_date: "2026-12-12", score: 140 }),
      row({ war_type: "stone", war_date: "2026-12-13", score: 50 }),
    ];
    const [castle, stone] = performance(rows, "u1");
    expect(castle).toMatchObject({ average: 120, change: 40, wars: [{ date: "2026-12-12", score: 140 }, { date: "2026-12-05", score: 100 }] });
    expect(stone).toMatchObject({ average: 50, change: null });
  });

  it("shows the latest war's ranking with who hasn't sent", async () => {
    const scores = new MemoryScores();
    scores.rows = [row({ user_id: "u2", score: 300 })];
    const replies: any[] = [];
    const deps: Deps = {
      store: memberStore,
      discord: { editReply: async (_a: string, _t: string, m: object) => void replies.push(m), memberIdsWithRole: async () => new Set(["u1", "u2"]) } as any,
      scores,
      now: () => new Date("2026-12-13T05:00:00Z"),
    };
    const h = await handleInteraction(
      { type: 3, token: "t", application_id: "a", guild_id: "g1", channel_id: "ch", member: { user: { id: "u1" }, roles: [] }, data: { custom_id: "ws:rank:castle" } },
      deps,
    );
    await h.after?.();
    const e = replies[0].embeds[0];
    expect(e.title).toContain("วอร์ตีปราสาท");
    expect(e.description).toContain("Sppo");
    expect(e.fields[0].value).toBe("Mingo");
  });

  it("gives the leader every member's last wars, leaves and averages", async () => {
    const scores = new MemoryScores();
    scores.rows = [
      row({ message_id: "1", user_id: "u1", war_date: "2026-12-12", score: 4643, kills: 45, deaths: 23 }),
      row({ message_id: "2", user_id: "u1", war_date: "2026-12-05", score: 3357, kills: 35, deaths: 21 }),
      row({ message_id: "3", user_id: "u2", war_type: "stone", war_date: "2026-12-13", score: 12000 }),
    ];
    const replies: any[] = [];
    const leaves = { list: async () => [{ guild_id: "g1", user_id: "u2", war_date: "2026-12-12", reason: "" }] } as any;
    const deps: Deps = {
      store: memberStore,
      discord: { editReply: async (_a: string, _t: string, m: object) => void replies.push(m), memberIdsWithRole: async () => new Set(["u1", "u2"]) } as any,
      scores,
      leaves,
      now: () => new Date("2026-12-13T15:00:00Z"),
    };
    const press = (user: string, permissions?: string) =>
      handleInteraction(
        { type: 3, token: "t", application_id: "a", guild_id: "g1", channel_id: "ch", member: { user: { id: user }, roles: [], permissions }, data: { custom_id: "ws:summary" } },
        deps,
      );
    expect(JSON.stringify((await press("u2")).response)).toContain("เฉพาะหัวหน้า");
    const h = await press("u1", String(1 << 5));
    await h.after?.();
    const [castle, stone] = replies[0].embeds;
    expect(castle.description).toContain("**Mingo** · 4,643 | 3,357 | – | – · เฉลี่ย **4,000** · ฆ่า/ตาย 40/22");
    expect(castle.description).toContain("**Sppo** · ลา | – | – | –");
    expect(castle.description.indexOf("Mingo")).toBeLessThan(castle.description.indexOf("Sppo"));
    expect(stone.description).toContain("**Sppo** · 12.0k");
    expect(castle.footer.text).toContain("1/2");
  });

  it("/warsummary answers only in the leaders' channel, for everyone there to see", async () => {
    const scores = new MemoryScores();
    scores.rows = [row({ user_id: "u1", war_date: "2026-12-12", score: 4643 })];
    const replies: any[] = [];
    const deps: Deps = {
      store: memberStore,
      discord: { editReply: async (_a: string, _t: string, m: object) => void replies.push(m), memberIdsWithRole: async () => new Set(["u1", "u2"]) } as any,
      scores,
      now: () => new Date("2026-12-13T15:00:00Z"),
    };
    const run = (channel_id: string) =>
      handleInteraction(
        { type: 2, token: "t", application_id: "a", guild_id: "g1", channel_id, member: { user: { id: "u2" }, roles: [] }, data: { name: "warsummary" } },
        deps,
      );
    const elsewhere = await run("ch");
    expect(JSON.stringify(elsewhere.response)).toContain("เฉพาะในช่อง");
    expect(elsewhere.after).toBeUndefined();
    const there = await run("1581691355388842237");
    expect((there.response as any).data.flags).toBe(0); // everyone in the channel sees it
    await there.after?.();
    expect(replies[0].embeds[0].description).toContain("**Mingo** · 4,643");
    expect(replies[0].embeds).toHaveLength(2); // no pictures waiting for review
    scores.rows.push(row({ message_id: "9", user_id: "u2", status: "review", note: "ไม่แน่ใจตัวเลข" }));
    const again = await run("1581691355388842237");
    await again.after?.();
    expect(replies[1].embeds[2].title).toContain("รอตรวจ (1)");
  });

  it("/warsummary spreads a big guild over follow-up messages (Discord allows 6000 characters per message)", async () => {
    const many = Array.from({ length: 60 }, (_, n) => ({ user_id: `m${n}`, name: `Member${String(n).padStart(2, "0")}LongName` }));
    const scores = new MemoryScores();
    scores.rows = many.flatMap((m, n) => [
      row({ message_id: `c${n}`, user_id: m.user_id, war_date: "2026-12-12", score: 4000 + n, kills: 40, deaths: 20 }),
      row({ message_id: `s${n}`, user_id: m.user_id, war_type: "stone", war_date: "2026-12-13", score: 9000 + n, kills: 30, deaths: 10 }),
    ]);
    scores.rows.push(row({ message_id: "r1", user_id: "m1", status: "review", note: "ไม่แน่ใจตัวเลข" }));
    const big: Member[] = many.map((m) => ({ guild_id: "g1", user_id: m.user_id, name: m.name, char_id: "dragon", job: "", level: 150, build: "" }));
    const store = { get: async (_g: string, u: string) => big.find((m) => m.user_id === u) ?? null, search: async () => big } as unknown as Store;
    const replies: any[] = [];
    const follow: any[] = [];
    const deps: Deps = {
      store,
      discord: {
        editReply: async (_a: string, _t: string, m: object) => void replies.push(m),
        followUp: async (_a: string, _t: string, m: object) => void follow.push(m),
        memberIdsWithRole: async () => new Set(many.map((m) => m.user_id)),
      } as any,
      scores,
      now: () => new Date("2026-12-13T15:00:00Z"),
    };
    const h = await handleInteraction(
      { type: 2, token: "t", application_id: "a", guild_id: "g1", channel_id: "1581691355388842237", member: { user: { id: "m1" }, roles: [] }, data: { name: "warsummary" } },
      deps,
    );
    await h.after?.();
    const all = [replies[0], ...follow];
    expect(all.length).toBeGreaterThan(1);
    for (const m of all) {
      const size = m.embeds.reduce((s: number, e: any) => s + (e.title?.length ?? 0) + (e.description?.length ?? 0) + (e.footer?.text?.length ?? 0), 0);
      expect(size).toBeLessThanOrEqual(6000);
      expect(m.flags ?? 0).toBe(0); // everyone in the leaders' channel sees every part
    }
    const titles = all.flatMap((m) => m.embeds.map((e: any) => e.title));
    expect(titles.join(" ")).toMatch(/ตีปราสาท[\s\S]*พิทักษ์หิน[\s\S]*รอตรวจ \(1\)/);
  });

  it("lets an admin fix a score by hand", async () => {
    const scores = new MemoryScores();
    scores.rows = [row({ message_id: "123456789012345678", status: "review", war_type: null, war_date: null, score: null })];
    const r = await fixScoreAction(scores, { message: "https://discord.com/channels/1/2/123456789012345678", score: 777 });
    expect(r.content).toContain("777");
    expect(scores.rows[0]).toMatchObject({ status: "counted", score: 777, war_type: "castle", war_date: "2026-12-12" });
  });
});

group("war score web page", () => {
  const key = siteKey("bot-token");
  const LEADER = "111111111111111111";
  const OTHER = "222222222222222222";

  it("reads the allowed Discord ids", () => {
    expect([...parseViewers("111111111111111111, 222222222222222222\n333333333333333333 bad")]).toEqual([LEADER, OTHER, "333333333333333333"]);
    expect(parseViewers(null).size).toBe(0);
  });

  it("gives the allowed users every member's wars, and refuses everyone else", async () => {
    const scores = new MemoryScores();
    scores.chans = [{ guild_id: "g1", channel_id: "ch", last_message_id: null, delete_read: true }];
    scores.rows = [
      row({ message_id: "1", user_id: "u1", war_type: "stone", war_date: "2026-12-13", score: 9000, kills: 30, deaths: 10, extra: { stone_damage: 40, stones_broken: 0 } }),
      row({ message_id: "2", user_id: "u1", war_type: "stone", war_date: "2026-12-06", score: 7000, kills: 20, deaths: 20, extra: { stone_damage: 20 } }),
      row({ message_id: "3", user_id: "u2", war_type: "stone", war_date: "2026-12-13", score: 12000 }),
      row({ message_id: "4", user_id: "u2", status: "review", note: "ไม่แน่ใจตัวเลข" }),
    ];
    const w = {
      deps: { store: memberStore, discord: { memberIdsWithRole: async () => new Set(["u1", "u2"]) } as any, leaves: { list: async () => [{ guild_id: "g1", user_id: "u2", war_date: "2026-12-06", reason: "" }] } as any },
      viewers: async () => new Set([LEADER]),
      scores,
      key,
      now: () => new Date("2026-12-13T15:00:00Z"),
    };
    await expect(warWebSummary(w, null)).rejects.toMatchObject({ status: 401 });
    await expect(warWebSummary(w, "Bearer " + signSession(key, OTHER))).rejects.toMatchObject({ status: 403 });
    const s = await warWebSummary(w, "Bearer " + signSession(key, LEADER), 4);
    expect(s.types.stone.dates).toEqual(["2026-12-13", "2026-12-06", "2026-11-29", "2026-11-22"]);
    expect(s.types.stone.members.map((m) => [m.name, m.avg])).toEqual([["Sppo", 12000], ["Mingo", 8000]]);
    expect(s.types.stone.members[1].wars[0]).toMatchObject({ score: 9000, kills: 30, deaths: 10, stone: 40 });
    expect(s.types.stone.members[1]).toMatchObject({ kills: 25, deaths: 15, stone: 30 });
    expect(s.types.stone.members[0].wars[1]).toMatchObject({ score: null, leave: true });
    expect(s.types.stone.sentLast).toBe(2);
    expect(s.types.castle.members.every((m) => m.sent === 0)).toBe(true);
    expect(s.pending).toEqual([expect.objectContaining({ name: "Sppo", note: "ไม่แน่ใจตัวเลข", link: "https://discord.com/channels/g1/ch/4" })]);
  });
  it("matches game names to members, exact names first", () => {
    const m = matchGameNames(["ExMaChiNaDraGon", "mingo", "Stranger"], [
      { user_id: "u1", name: "Mingo" },
      { user_id: "u3", name: "ExMaChiNa" },
    ]);
    expect([...m]).toEqual([["mingo", "u1"], ["ExMaChiNaDraGon", "u3"]]);
  });

  it("saves scores read from the game for our guild, and replaces them on a second import", async () => {
    const scores = new MemoryScores();
    scores.chans = [{ guild_id: "g1", channel_id: "ch", last_message_id: null, delete_read: true }];
    const w = {
      deps: { store: memberStore, discord: { memberIdsWithRole: async () => new Set(["u1", "u2"]) } as any },
      viewers: async () => new Set([LEADER]),
      scores,
      key,
      now: () => new Date("2026-12-19T15:00:00Z"),
    };
    const auth = "Bearer " + signSession(key, LEADER);
    const body = (score: number) => ({
      guild: "UpP€l2",
      wars: [{ type: "castle", date: "20261219", rows: [
        { name: "Mingo", guild: "UpP€l2", kills: score, deaths: 47, stone: 40, score: 0 },
        { name: "Sppo", guild: "Other", kills: 1, deaths: 1, stone: 1, score: 1 },
        { name: "Nobody", guild: "UpP€l2", kills: 0, deaths: 0, stone: 0, score: 0 },
      ] }],
    });
    await expect(importGameScores(w, "Bearer " + signSession(key, OTHER), body(1))).rejects.toMatchObject({ status: 403 });
    const r = await importGameScores(w, auth, body(500));
    expect(r).toEqual({ saved: 1, wars: [{ type: "castle", date: "2026-12-19", saved: 1, unmatched: ["Nobody"] }] });
    await importGameScores(w, auth, body(600));
    expect(scores.rows).toHaveLength(1);
    expect(scores.rows[0]).toMatchObject({ user_id: "u1", war_type: "castle", war_date: "2026-12-19", score: 60133, kills: 600, deaths: 47, extra: { stone_damage: 40 }, status: "counted" });
    await expect(importGameScores(w, auth, { wars: [] })).rejects.toMatchObject({ status: 400 });
    // Stone war dates come as 1YYYYMMDD; points are worked out from kills, Totem dmg and captures
    const s = await importGameScores(w, auth, { wars: [{ type: "stone", date: "120261213", rows: [{ name: "Mingo", kills: 89, deaths: 16, stone: 72, captures: 1, score: 1 }] }] });
    expect(s.wars[0].date).toBe("2026-12-13");
    // No guild given: the guild with the most known names is ours, other guilds' players are left out
    const g = await importGameScores(w, auth, { guild: "", wars: [{ type: "castle", date: "20261212", rows: [
      { name: "Mingo", guild: "UpP€l2", kills: 1 }, { name: "Sppo", guild: "Other", kills: 1 }, { name: "Sppo", guild: "UpP€l2", kills: 2 },
    ] }] });
    expect(g.wars[0]).toMatchObject({ saved: 2, unmatched: [] });
    expect(scores.rows.find((r) => r.war_type === "stone")).toMatchObject({ score: 10140, extra: { stone_damage: 72, captures: 1 } });
  });
});
