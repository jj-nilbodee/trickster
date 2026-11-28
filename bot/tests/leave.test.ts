import { describe as group, expect, it } from "vitest";
import { handleInteraction, COMMANDS, type Deps } from "../src/commands.js";
import { EPHEMERAL } from "../src/discord.js";
import { thaiDate, thaiToday, type Leave, type LeaveStore } from "../src/leave.js";
import type { Member, Store } from "../src/db.js";

class MemoryLeaves implements LeaveStore {
  rows: Leave[] = [];
  async add(g: string, u: string, dates: string[], reason: string) {
    for (const war_date of dates) {
      this.rows = this.rows.filter((r) => !(r.guild_id === g && r.user_id === u && r.war_date === war_date));
      this.rows.push({ guild_id: g, user_id: u, war_date, reason });
    }
  }
  async remove(g: string, u: string, dates: string[]) {
    const gone = this.rows.filter((r) => r.guild_id === g && r.user_id === u && dates.includes(r.war_date));
    this.rows = this.rows.filter((r) => !gone.includes(r));
    return gone.map((r) => r.war_date);
  }
  async list(g: string, from: string, u?: string) {
    return this.rows
      .filter((r) => r.guild_id === g && r.war_date >= from && (!u || r.user_id === u))
      .sort((a, b) => a.war_date.localeCompare(b.war_date));
  }
}

function setup() {
  const posted: { channel: string; message: any }[] = [];
  const replies: any[] = [];
  const members: Member[] = [{ guild_id: "g1", user_id: "u1", name: "Mingo", char_id: "dragon", job: "", level: 150, build: "" }];
  const store = { get: async (_g: string, u: string) => members.find((m) => m.user_id === u) ?? null } as unknown as Store;
  const discord = {
    createMessage: async (channel: string, message: object) => void posted.push({ channel, message }),
    editReply: async (_a: string, _t: string, m: object) => void replies.push(m),
  } as any;
  const leaves = new MemoryLeaves();
  // 2026-11-28 23:30 in Thailand
  const deps: Deps = { store, discord, leaves, now: () => new Date("2026-11-28T16:30:00Z") };
  return { deps, posted, replies, leaves };
}

const base = (user: string) => ({
  token: "tok",
  application_id: "app",
  guild_id: "g1",
  channel_id: "leave-ch",
  member: { user: { id: user }, nick: null, roles: [] as string[] },
});
const component = (custom_id: string, values?: string[], user = "u1") => ({ type: 3, ...base(user), data: { custom_id, values } });
const modal = (custom_id: string, fields: Record<string, string>, user = "u1") => ({
  type: 5,
  ...base(user),
  data: { custom_id, components: Object.entries(fields).map(([custom_id, value]) => ({ components: [{ custom_id, value }] })) },
});
async function run(deps: Deps, i: any) {
  const h = await handleInteraction(i, deps);
  await h.after?.();
  return h;
}

group("war leave panel", () => {
  it("/panel type:leave posts the leave panel", async () => {
    const { deps, posted } = setup();
    await run(deps, { type: 2, ...base("u1"), data: { name: "panel", options: [{ name: "type", value: "leave" }] } });
    const ids = posted[0].message.components.flatMap((r: any) => r.components.map((b: any) => b.custom_id));
    expect(posted[0].channel).toBe("leave-ch");
    expect(ids).toEqual(["leave:open", "leave:list", "leave:cancel"]);
    const opt = (COMMANDS.find((c) => c.name === "panel") as any).options[0];
    expect(opt.choices.map((c: any) => c.value)).toEqual(["register", "leave"]);
  });

  it("uses Thai dates", () => {
    expect(thaiToday(new Date("2026-11-28T17:30:00Z"))).toBe("2026-11-29"); // past midnight in Thailand
    expect(thaiDate("2026-11-29")).toBe("อาทิตย์ 29 พ.ย.");
  });

  it("pick days > reason > saved and announced", async () => {
    const { deps, posted, replies, leaves } = setup();
    const step1: any = (await handleInteraction(component("leave:open") as any, deps)).response;
    expect(step1.data.flags).toBe(EPHEMERAL);
    const menu = step1.data.components[0].components[0];
    expect(menu.options[0]).toEqual({ label: "เสาร์ 28 พ.ย.", value: "2026-11-28" });
    expect(menu.options).toHaveLength(8);
    expect(menu.options.map((o: any) => o.label.split(" ")[0])).toEqual(Array(4).fill(["เสาร์", "อาทิตย์"]).flat());
    expect(menu.max_values).toBe(8);

    const step2: any = (await handleInteraction(component("leave:dates", ["2026-12-05", "2026-11-29", "2026-11-01", "2026-12-01"]) as any, deps)).response;
    expect(step2.type).toBe(9);
    expect(step2.data.custom_id).toBe("modal:leave:20261129,20261205"); // past day and weekday dropped, sorted
    expect(step2.data.custom_id.length).toBeLessThanOrEqual(100);

    const done = await run(deps, modal(step2.data.custom_id, { reason: "  ติดงาน  " }));
    expect(done.response).toEqual({ type: 6 });
    expect(leaves.rows.map((r) => [r.war_date, r.reason])).toEqual([["2026-11-29", "ติดงาน"], ["2026-12-05", "ติดงาน"]]);
    expect(posted[0].channel).toBe("leave-ch");
    expect(posted[0].message.content).toContain("**Mingo**");
    expect(posted[0].message.content).toContain("อาทิตย์ 29 พ.ย., เสาร์ 5 ธ.ค.");
    expect(posted[0].message.allowed_mentions).toEqual({ parse: [] });
    expect(replies[0].content).toContain("บันทึกการลาแล้ว");
  });

  it("requires a reason", async () => {
    const { deps, leaves } = setup();
    const h: any = await handleInteraction(modal("modal:leave:20261129", { reason: " " }) as any, deps);
    expect(h.response.data.content).toContain("ต้องใส่เหตุผล");
    expect(leaves.rows).toHaveLength(0);
  });

  it("lists upcoming leaves by day", async () => {
    const { deps, replies, leaves } = setup();
    await run(deps, component("leave:list"));
    expect(replies[0].content).toContain("ยังไม่มีใคร");
    await leaves.add("g1", "u1", ["2026-11-29"], "ติดงาน");
    await leaves.add("g1", "u2", ["2026-11-29", "2026-11-30"], "ป่วย");
    await leaves.add("g1", "u3", ["2026-11-20"], "old");
    await run(deps, component("leave:list"));
    const fields = replies[1].embeds[0].fields;
    expect(fields.map((f: any) => f.name)).toEqual(["อาทิตย์ 29 พ.ย. (2 คน)", "จันทร์ 30 พ.ย. (1 คน)"]);
    expect(fields[0].value).toContain("**Mingo** (<@u1>) · ติดงาน");
    expect(fields[0].value).toContain("<@u2> · ป่วย"); // not registered: mention only
  });

  it("cancels a leave", async () => {
    const { deps, replies, posted, leaves } = setup();
    await run(deps, component("leave:cancel"));
    expect(replies[0].content).toContain("ไม่ได้ลาวอร์");
    await leaves.add("g1", "u1", ["2026-11-29", "2026-11-30"], "ติดงาน");
    await run(deps, component("leave:cancel"));
    expect(replies[1].components[0].components[0].options.map((o: any) => o.value)).toEqual(["2026-11-29", "2026-11-30"]);
    const h = await run(deps, component("leave:undo", ["2026-11-30"]));
    expect(h.response).toEqual({ type: 6 });
    expect(leaves.rows.map((r) => r.war_date)).toEqual(["2026-11-29"]);
    expect(posted[0].message.content).toContain("ยกเลิกการลาวอร์ **จันทร์ 30 พ.ย.**");
  });
});
