import { describe as group, expect, it } from "vitest";
import { linkKey, signLink, verifyLink } from "../src/partylink.js";
import { ApiError, PARTY_SIZE, loadParties, partyAction, type Party, type PartyDeps, type PartyStore } from "../src/parties.js";
import type { Member, Store } from "../src/db.js";
import { handleInteraction, type Deps } from "../src/commands.js";

const key = linkKey("bot-token");
const claims = { guildId: "111", userId: "222", channelId: "333" };

class MemParties implements PartyStore {
  rows: Party[] = [];
  n = 0;
  fixed: string | null = null;
  dummies: any[] = [];
  async listDummies(g: string) { return this.dummies.filter((x) => x.guild_id === g); }
  async addDummy(x: any) { const r = { ...x, id: `00000000-0000-4000-9000-${String(++this.n).padStart(12, "0")}` }; this.dummies.push(r); return r; }
  async deleteDummy(g: string, id: string) { const n = this.dummies.length; this.dummies = this.dummies.filter((x) => !(x.guild_id === g && x.id === id)); return this.dummies.length < n; }
  async announceChannel() { return this.fixed; }
  async list(g: string) { return this.rows.filter((p) => p.guild_id === g); }
  async get(g: string, id: string) { return this.rows.find((p) => p.guild_id === g && p.id === id) ?? null; }
  async save(p: any) {
    if (p.id) { const r = (await this.get(p.guild_id, p.id))!; Object.assign(r, p); return r; }
    const r = { ...p, id: `00000000-0000-4000-8000-${String(++this.n).padStart(12, "0")}` };
    this.rows.push(r);
    return r;
  }
  async delete(g: string, id: string) { const n = this.rows.length; this.rows = this.rows.filter((p) => !(p.guild_id === g && p.id === id)); return this.rows.length < n; }
}

function setup() {
  const members: Member[] = ["a", "b", "c", "d", "e", "f", "g"].map((u, i) => ({
    guild_id: "111", user_id: u, name: "N" + u, char_id: "dragon", job: "", level: 100 + i, build: "น้ำ",
  }));
  const store = { search: async (g: string) => members.filter((m) => m.guild_id === g) } as unknown as Store;
  const posted: any[] = [];
  const discord = {
    createMessage: async (channel: string, message: any) => { posted.push({ channel, message }); },
    createMessageWithFile: async (channel: string, message: any, file: any) => { posted.push({ channel, message, file }); },
  } as any;
  const parties = new MemParties();
  const d: PartyDeps = { store, parties, discord, linkKey: key };
  return { d, parties, posted, t: signLink(key, claims) };
}

group("party links", () => {
  it("round-trips and rejects tampering, other keys and expiry", () => {
    const t = signLink(key, claims, 1_000_000);
    expect(verifyLink(key, t, 1_000_000)).toMatchObject(claims);
    expect(verifyLink(key, t.replace("111", "112"), 1_000_000)).toBeNull();
    expect(verifyLink(linkKey("other"), t, 1_000_000)).toBeNull();
    expect(verifyLink(key, t, 1_000_000 + 25 * 3600_000)).toBeNull();
    expect(verifyLink(key, "junk", 0)).toBeNull();
    expect(verifyLink(key, null, 0)).toBeNull();
  });
});

group("party api", () => {
  it("marks members on leave for the next war day", async () => {
    const { d, t } = setup();
    const rows = [
      { guild_id: "111", user_id: "a", war_date: "2026-11-29", reason: "" }, // next war (Sunday)
      { guild_id: "111", user_id: "b", war_date: "2026-12-05", reason: "" }, // a later war
    ];
    d.leaves = { list: async (_g: string, from: string) => rows.filter((r) => r.war_date >= from) } as any;
    d.now = () => new Date("2026-11-27T05:00:00Z"); // Friday in Thailand
    const loaded: any = await loadParties(d, t);
    expect(loaded.war).toEqual({ date: "2026-11-28", label: "เสาร์ 28 พ.ย." });
    expect(loaded.members.filter((m: any) => m.leave)).toHaveLength(0); // nobody off on Saturday
    d.now = () => new Date("2026-11-28T18:00:00Z"); // Sunday 1 AM in Thailand
    const sunday: any = await loadParties(d, t);
    expect(sunday.war.date).toBe("2026-11-29");
    expect(sunday.members.filter((m: any) => m.leave).map((m: any) => m.user_id)).toEqual(["a"]);
    // A broken leave table doesn't break the page
    d.leaves = { list: async () => { throw new Error("down"); } } as any;
    expect((await loadParties(d, t)).members).toHaveLength(7);
  });

  it("needs a valid link", async () => {
    const { d } = setup();
    await expect(loadParties(d, "x")).rejects.toBeInstanceOf(ApiError);
    await expect(partyAction(d, { t: "x", action: "save" })).rejects.toMatchObject({ status: 401 });
  });

  it("saves parties with only registered members, max size, no duplicates", async () => {
    const { d, t } = setup();
    const party = ((await partyAction(d, { t, action: "save", party: { name: "  ToC ", members: ["a", "a", "zzz", "b", "c", "d", "e", "f", "g"] } })) as any).party as Party;
    expect(party.name).toBe("ToC");
    expect(party.members).toEqual(["a", "b", "c", "d", "e", "f"]);
    expect(party.members).toHaveLength(PARTY_SIZE);
    const loaded = await loadParties(d, t);
    expect(loaded.parties).toHaveLength(1);
    expect(loaded.members).toHaveLength(7);
    expect(loaded.me).toBe("222");
    // A link for another server sees nothing
    const other = signLink(key, { ...claims, guildId: "999" });
    expect((await loadParties(d, other)).parties).toHaveLength(0);
    await expect(partyAction(d, { t: other, action: "save", party: { id: party.id, name: "x", members: [] } })).rejects.toMatchObject({ status: 404 });
  });

  it("announces in the link's channel, pinging only members, then deletes", async () => {
    const { d, t, posted, parties } = setup();
    const party = ((await partyAction(d, { t, action: "save", party: { name: "Boss", note: "3 ทุ่ม", members: ["a", "b"] } })) as any).party as Party;
    await partyAction(d, { t, action: "announce", id: party.id });
    expect(posted[0].channel).toBe("333");
    expect(posted[0].message.allowed_mentions).toEqual({ users: ["a", "b"] });
    expect(posted[0].message.embeds[0].description).toContain("Na");
    expect(posted[0].message.embeds[0].description).toContain("ว่างอีก 4 ที่");
    parties.fixed = "777";
    await partyAction(d, { t, action: "announce", id: party.id });
    expect(posted[1].channel).toBe("777");
    expect(await partyAction(d, { t, action: "delete", id: party.id })).toEqual({ deleted: true });
    expect(parties.rows).toHaveLength(0);
  });
});

group("announce all", () => {
  it("posts one picture for every party with members, tagging them, without the announcer", async () => {
    const { d, t, posted } = setup();
    await partyAction(d, { t, action: "save", party: { name: "A", members: ["a", "b"] } });
    await partyAction(d, { t, action: "save", party: { name: "B", members: ["b", "c"] } });
    await partyAction(d, { t, action: "save", party: { name: "Empty", members: [] } });
    const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(20)]).toString("base64");
    expect(await partyAction(d, { t, action: "announce_all", image: "data:image/png;base64," + png })).toEqual({ announced: 2 });
    expect(posted[0].channel).toBe("333");
    expect(posted[0].message.allowed_mentions.users).toEqual(["a", "b", "c"]);
    expect(posted[0].message.content).toContain("2 ปาร์ตี้");
    expect(posted[0].message.content).not.toContain("222");
    expect(posted[0].file.name).toBe("parties.png");
    await expect(partyAction(d, { t, action: "announce_all", image: Buffer.from("nope").toString("base64") })).rejects.toMatchObject({ status: 400 });
  });
});

group("dummy characters", () => {
  it("adds a dummy, places it like a member, never pings it, and removes it from parties when deleted", async () => {
    const { d, t, posted, parties } = setup();
    await expect(partyAction(d, { t, action: "add_dummy", dummy: { name: " ", char_id: "fox", level: 50 } })).rejects.toMatchObject({ status: 400 });
    await expect(partyAction(d, { t, action: "add_dummy", dummy: { name: "X", char_id: "nope", level: 50 } })).rejects.toMatchObject({ status: 400 });
    await expect(partyAction(d, { t, action: "add_dummy", dummy: { name: "X", char_id: "fox", level: 0 } })).rejects.toMatchObject({ status: 400 });
    const { member } = (await partyAction(d, { t, action: "add_dummy", dummy: { name: " Friend ", char_id: "fox", level: "88", build: "ปืน" } })) as any;
    expect(member).toMatchObject({ name: "Friend", char_id: "fox", level: 88, build: "ปืน", dummy: true });
    expect(member.user_id).toMatch(/^dummy:/);

    const loaded = await loadParties(d, t);
    expect(loaded.members).toHaveLength(8);
    expect(loaded.members.at(-1)).toMatchObject({ user_id: member.user_id, dummy: true });
    // Another server can't use it
    const other = signLink(key, { ...claims, guildId: "999" });
    expect((await loadParties(d, other)).members).toHaveLength(0);

    const party = ((await partyAction(d, { t, action: "save", party: { name: "P", members: ["a", member.user_id, "dummy:00000000-0000-4000-9000-000000000999"] } })) as any).party as Party;
    expect(party.members).toEqual(["a", member.user_id]);

    await partyAction(d, { t, action: "announce", id: party.id });
    const msg = posted[0].message;
    expect(msg.allowed_mentions.users).toEqual(["a"]);
    expect(msg.content).not.toContain("dummy");
    expect(msg.embeds[0].description).toContain("**Friend** · Fox (ปืน) · Lv.88 (dummy)");

    const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(20)]).toString("base64");
    await partyAction(d, { t, action: "announce_all", image: png });
    expect(posted[1].message.allowed_mentions.users).toEqual(["a"]);

    expect(await partyAction(d, { t, action: "delete_dummy", id: member.user_id.slice(6) })).toEqual({ deleted: true });
    expect(parties.rows[0].members).toEqual(["a"]);
    expect(parties.dummies).toHaveLength(0);
  });
});

group("party button", () => {
  it("gives a personal link button", async () => {
    const d = { store: {}, discord: {}, partyUrl: (c: any) => `https://x/party?t=${c.guildId}-${c.userId}-${c.channelId}` } as unknown as Deps;
    const i = { type: 3, token: "t", application_id: "a", guild_id: "g", channel_id: "c", member: { user: { id: "u" }, roles: [] }, data: { custom_id: "panel:party" } };
    const h = await handleInteraction(i as any, d);
    const r = h.response as any;
    expect(r.data.flags).toBe(64);
    expect(r.data.components[0].components[0]).toMatchObject({ style: 5, url: "https://x/party?t=g-u-c" });
  });
});
