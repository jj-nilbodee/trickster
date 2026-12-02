import { describe as group, expect, it } from "vitest";
import {
  LIMITS, SiteError, allowedReturn, auth, cleanEntries, mergeEntries, signSession, signState, siteKey, sync,
  verifySession, verifyState, type Entries, type SiteDeps, type SiteStore, type SiteUser,
} from "../src/site.js";

const key = siteKey("bot-token");
const NOW = 1_800_000_000_000;

class MemStore implements SiteStore {
  users: Record<string, SiteUser> = {};
  data: Record<string, Entries> = {};
  async saveUser(u: SiteUser) { this.users[u.user_id] = u; }
  async getUser(id: string) { return this.users[id] ?? null; }
  async merge(id: string, e: Entries) { return (this.data[id] = mergeEntries(this.data[id] ?? {}, e)); }
  async guildChars(id: string) { return id === "42" ? [{ name: "Momo", char_id: "dragon", job: "Priest", level: 200, build: "" }] : []; }
}

function deps(store = new MemStore()): SiteDeps {
  return {
    store, key, clientId: "app1",
    discordUser: async (code) => {
      if (code !== "good") throw new SiteError(400, "bad code");
      return { user_id: "42", username: "momo", global_name: "Momo", avatar: "abc" };
    },
  };
}

group("tokens", () => {
  it("session round-trips and expires", () => {
    const t = signSession(key, "42", NOW);
    expect(verifySession(key, t, NOW)).toBe("42");
    expect(verifySession(key, t, NOW + 91 * 86400_000)).toBeNull();
    expect(verifySession(siteKey("other"), t, NOW)).toBeNull();
    expect(verifySession(key, t.replace(/^42/, "43"), NOW)).toBeNull();
    expect(verifySession(key, "", NOW)).toBeNull();
  });
  it("state only returns to the guide site", () => {
    const back = "https://upper-trickster.vercel.app/jobs?c=fox";
    expect(verifyState(key, signState(key, back, NOW), NOW)).toBe(back);
    expect(verifyState(key, signState(key, back, NOW), NOW + 11 * 60_000)).toBeNull();
    expect(verifyState(key, signState(key, "https://evil.example/", NOW), NOW)).toBeNull();
    expect(allowedReturn("http://localhost:5173/trickster/")).toBe(true);
    expect(allowedReturn("https://upper-trickster.vercel.app/jobs")).toBe(true);
    expect(allowedReturn("https://jj-nilbodee.github.io.evil.example/")).toBe(false);
    expect(allowedReturn("https://upper-trickster.vercel.app.evil.example/")).toBe(false);
    expect(allowedReturn("javascript:alert(1)")).toBe(false);
  });
});

group("entries", () => {
  it("newer write wins per key", () => {
    const a: Entries = { x: { v: "1", t: 10 }, y: { v: "a", t: 50 } };
    const b: Entries = { x: { v: "2", t: 20 }, y: { v: "b", t: 40 }, z: { v: null, t: 5 } };
    expect(mergeEntries(a, b)).toEqual({ x: { v: "2", t: 20 }, y: { v: "a", t: 50 }, z: { v: null, t: 5 } });
  });
  it("drops malformed entries and refuses huge ones", () => {
    expect(cleanEntries({ ok: { v: "1", t: 1 }, "bad key!": { v: "1", t: 1 }, n: { v: 3, t: 1 }, m: { v: "1" } }))
      .toEqual({ ok: { v: "1", t: 1 } });
    expect(() => cleanEntries([])).toThrow(SiteError);
    expect(() => cleanEntries({ big: { v: "x".repeat(LIMITS.valueBytes + 1), t: 1 } })).toThrow(SiteError);
  });
});

group("login", () => {
  it("sends people to Discord with a signed state", async () => {
    const r = await auth(deps(), new URL("https://bot.vercel.app/api/auth?return=" + encodeURIComponent("https://jj-nilbodee.github.io/trickster/")), NOW);
    expect(r.status).toBe(302);
    const to = new URL(r.headers.get("Location")!);
    expect(to.host).toBe("discord.com");
    expect(to.searchParams.get("redirect_uri")).toBe("https://bot.vercel.app/api/auth");
    expect(to.searchParams.get("scope")).toBe("identify");
    expect(verifyState(key, to.searchParams.get("state"), NOW)).toBe("https://jj-nilbodee.github.io/trickster/");
  });
  it("refuses a return address on another site", async () => {
    const r = await auth(deps(), new URL("https://bot.vercel.app/api/auth?return=https://evil.example/"), NOW);
    expect(r.status).toBe(400);
  });
  it("comes back to the page with a session token", async () => {
    const store = new MemStore();
    const state = signState(key, "https://jj-nilbodee.github.io/trickster/jobs", NOW);
    const r = await auth(deps(store), new URL(`https://bot.vercel.app/api/auth?code=good&state=${state}`), NOW);
    const to = new URL(r.headers.get("Location")!);
    expect(to.pathname).toBe("/trickster/jobs");
    expect(verifySession(key, to.hash.replace("#tt-auth=", ""), NOW)).toBe("42");
    expect(store.users["42"].global_name).toBe("Momo");
  });
});

group("sync", () => {
  it("needs a valid session", async () => {
    await expect(sync(deps(), null, {}, NOW)).rejects.toMatchObject({ status: 401 });
  });
  it("saves entries and returns everything, plus the profile when asked", async () => {
    const store = new MemStore();
    await store.saveUser({ user_id: "42", username: "momo", global_name: "", avatar: "" });
    const d = deps(store);
    const h = "Bearer " + signSession(key, "42", NOW);
    await sync(d, h, { entries: { "daily-ticks-v1": { v: '{"t":{}}', t: 5 } } }, NOW);
    const r = await sync(d, h, { entries: { "jobs-ticks-v1": { v: "{}", t: 6 } }, profile: true }, NOW);
    expect(Object.keys(r.data).sort()).toEqual(["daily-ticks-v1", "jobs-ticks-v1"]);
    expect(r.user?.username).toBe("momo");
    expect(r.guildChars?.[0].job).toBe("Priest");
  });
});
