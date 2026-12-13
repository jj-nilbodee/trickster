// What the bot does, shared by slash commands (commands.ts) and the button panel (panel.ts).
import { CHARACTERS, MANAGED_ROLE_NAMES, MAX_LEVEL, STAT_COLOUR, STAT_EMOJI } from "./jobs.js";
import { NameTaken, type Member, type Store } from "./db.js";
import { LINK_HOURS } from "./partylink.js";
import { newsMessage, type NewsItem, type NewsStore } from "./news.js";
import { DiscordError, EPHEMERAL, ResponseType, type DiscordApi } from "./discord.js";
import type { LeaveStore } from "./leave.js";
import type { WarScoreStore } from "./warscores.js";

export interface Deps {
  store: Store;
  discord: DiscordApi;
  /** Makes a personal, signed link to the party web page. Missing in tests that don't need it. */
  partyUrl?: (c: { guildId: string; userId: string; channelId: string }) => string;
  /** Where news from playtrickster.com goes. Missing in tests that don't need it. */
  news?: NewsStore;
  fetchNews?: () => Promise<NewsItem[]>;
  /** Guild war leave (ลาวอร์). Missing in tests that don't need it. */
  leaves?: LeaveStore;
  /** War scores (คะแนนวอร์). Missing in tests that don't need it. */
  scores?: WarScoreStore;
  /** Current time; tests set it. */
  now?: () => Date;
}

/** Only Discord members with this role count as guild members; people who left lose it (or leave the server). */
export const GUILD_MEMBER_ROLE_ID = process.env.GUILD_MEMBER_ROLE_ID || "1574339940320546857";

/**
 * Registered characters of people who are still in the guild. If Discord can't be asked
 * (e.g. the Server Members Intent is off), it shows everyone rather than no one.
 */
export async function activeMembers(d: { store: Store; discord: DiscordApi }, guildId: string): Promise<Member[]> {
  const [members, active] = await Promise.all([
    d.store.search(guildId),
    Promise.resolve().then(() => d.discord.memberIdsWithRole(guildId, GUILD_MEMBER_ROLE_ID)).catch((e) => {
      console.error("listing guild members failed, showing everyone", e);
      return null;
    }),
  ]);
  return active ? members.filter((m) => active.has(m.user_id)) : members;
}

export interface Handled {
  /** Sent straight back to Discord (must be within 3 seconds). */
  response: object;
  /** Slow work done after responding; it edits the deferred reply when finished. */
  after?: () => Promise<void>;
}

export interface GuildMember {
  user?: { id: string };
  nick?: string | null;
  roles: string[];
  permissions?: string;
}

export interface Interaction {
  type: number;
  token: string;
  application_id: string;
  guild_id?: string;
  channel_id?: string;
  member?: GuildMember;
  data?: {
    name?: string;
    custom_id?: string;
    values?: string[];
    options?: { name: string; value: string | number | boolean; focused?: boolean }[];
    resolved?: { members?: Record<string, GuildMember> };
    components?: { components: { custom_id: string; value: string }[] }[];
  };
}

export interface Reply {
  content: string;
  embeds?: object[];
  components?: object[];
  /** Extra messages sent after the reply (Discord allows at most 6000 characters of embeds per message). */
  more?: Reply[];
}

/** Characters Discord counts toward the 6000 limit of one message's embeds. */
function embedSize(e: object): number {
  const x = e as { title?: string; description?: string; footer?: { text?: string }; author?: { name?: string }; fields?: { name?: string; value?: string }[] };
  return (
    (x.title?.length ?? 0) + (x.description?.length ?? 0) + (x.footer?.text?.length ?? 0) + (x.author?.name?.length ?? 0) +
    (x.fields ?? []).reduce((s, f) => s + (f.name?.length ?? 0) + (f.value?.length ?? 0), 0)
  );
}

/** Split embeds into as few messages as fit Discord's limits (6000 characters and 10 embeds per message). */
export function packEmbeds(embeds: object[], limit = 5900): object[][] {
  const out: object[][] = [];
  let cur: object[] = [];
  let size = 0;
  for (const e of embeds) {
    const n = embedSize(e);
    if (cur.length && (size + n > limit || cur.length >= 10)) {
      out.push(cur);
      cur = [];
      size = 0;
    }
    cur.push(e);
    size += n;
  }
  if (cur.length) out.push(cur);
  return out;
}

export const msg = (content: string, ephemeral = true) => ({
  type: ResponseType.MESSAGE,
  data: { content, flags: ephemeral ? EPHEMERAL : 0, allowed_mentions: { parse: [] } },
});

/** Respond now with "thinking…", then run `work` and put its result in the reply. */
export function deferred(
  i: Interaction,
  d: Deps,
  work: () => Promise<Reply>,
  opts: { ephemeral?: boolean; update?: boolean } = {},
): Handled {
  const edit = (r: Reply) =>
    d.discord.editReply(i.application_id, i.token, {
      content: r.content,
      embeds: r.embeds ?? [],
      components: r.components ?? [],
      allowed_mentions: { parse: [] },
    });
  return {
    response: opts.update
      ? { type: ResponseType.DEFERRED_UPDATE }
      : { type: ResponseType.DEFERRED_MESSAGE, data: { flags: opts.ephemeral === false ? 0 : EPHEMERAL } },
    after: async () => {
      try {
        const r = await work();
        await edit(r);
        for (const m of r.more ?? []) {
          await d.discord.followUp?.(i.application_id, i.token, {
            content: m.content,
            embeds: m.embeds ?? [],
            components: m.components ?? [],
            allowed_mentions: { parse: [] },
            flags: opts.ephemeral === false ? 0 : EPHEMERAL,
          });
        }
      } catch (e) {
        console.error("interaction failed", i.data?.name ?? i.data?.custom_id, e);
        await edit({ content: "เกิดข้อผิดพลาด ลองใหม่อีกครั้ง" }).catch(() => {});
      }
    },
  };
}

export function describe(m: Member): string {
  const c = CHARACTERS[m.char_id];
  return `${STAT_EMOJI[c.stat]} **${m.name}** · ${c.name}${m.build ? ` (${m.build})` : ""} · Lv.${m.level}`;
}

export function roleNameFor(m: Member): string {
  return CHARACTERS[m.char_id].name;
}

/** Rename the member and swap their character role. Returns warnings for anything that failed. */
export async function applyRoleAndNick(
  d: Deps,
  guildId: string,
  userId: string,
  current: GuildMember,
  m: Member,
): Promise<string[]> {
  const warnings: string[] = [];
  const guild = await d.discord.getGuild(guildId);

  if (current.nick !== m.name) {
    if (guild.owner_id === userId) {
      warnings.push("เปลี่ยนชื่อเจ้าของเซิร์ฟเวอร์ไม่ได้ (Discord ไม่อนุญาต) ต้องเปลี่ยนชื่อเอง");
    } else {
      try {
        await d.discord.setNick(guildId, userId, m.name);
      } catch (e) {
        if (!(e instanceof DiscordError) || e.status !== 403) throw e;
        warnings.push("เปลี่ยนชื่อไม่ได้ บอทต้องมีสิทธิ์ Manage Nicknames และ role ของบอทต้องอยู่สูงกว่า role ของสมาชิก");
      }
    }
  }

  const want = roleNameFor(m);
  let role = guild.roles.find((r) => r.name === want);
  if (!role) {
    try {
      role = await d.discord.createRole(guildId, want, STAT_COLOUR[CHARACTERS[m.char_id].stat]);
    } catch (e) {
      if (!(e instanceof DiscordError) || e.status !== 403) throw e;
      warnings.push(`สร้าง role ${want} ไม่ได้ บอทต้องมีสิทธิ์ Manage Roles`);
    }
  }

  const byId = new Map(guild.roles.map((r) => [r.id, r]));
  const old = current.roles.filter((id) => MANAGED_ROLE_NAMES.has(byId.get(id)?.name ?? "") && id !== role?.id);
  try {
    for (const id of old) await d.discord.removeRole(guildId, userId, id);
    if (role && !current.roles.includes(role.id)) await d.discord.addRole(guildId, userId, role.id);
  } catch (e) {
    if (!(e instanceof DiscordError) || e.status !== 403) throw e;
    warnings.push(`ให้ role ${want} ไม่ได้ ต้องลาก role ของบอทให้อยู่สูงกว่า role ตัวละครใน Server Settings > Roles`);
  }
  return warnings;
}

export async function registerAction(
  d: Deps,
  guildId: string,
  me: GuildMember,
  input: { name: string; charId: string; level: number; build: string },
): Promise<Reply> {
  const userId = me.user!.id;
  const name = input.name.trim();
  let m: Member;
  try {
    m = await d.store.upsert({
      guild_id: guildId,
      user_id: userId,
      name,
      char_id: input.charId,
      job: "", // jobs are no longer asked for; column kept for old rows and a possible return
      level: input.level,
      build: input.build.trim(),
    });
  } catch (e) {
    if (!(e instanceof NameTaken)) throw e;
    const who = e.ownerId === "?" ? "คนอื่น" : `<@${e.ownerId}>`;
    return { content: `ชื่อ **${name}** มีคนลงทะเบียนไว้แล้ว (${who})` };
  }
  const warnings = await applyRoleAndNick(d, guildId, userId, me, m);
  return { content: `ลงทะเบียนแล้ว ✅\n${describe(m)}` + warnings.map((w) => `\n⚠️ ${w}`).join("") };
}

export async function levelAction(d: Deps, guildId: string, userId: string, level: number): Promise<Reply> {
  const m = await d.store.setLevel(guildId, userId, level);
  return { content: m ? `อัปเดตแล้ว ✅\n${describe(m)}` : "ยังไม่ได้ลงทะเบียน กดปุ่มลงทะเบียนหรือใช้ /register ก่อน" };
}

export async function profileAction(d: Deps, guildId: string, userId: string, target: string): Promise<Reply> {
  const m = await d.store.get(guildId, target);
  if (!m) return { content: `${target === userId ? "คุณ" : `<@${target}>`} ยังไม่ได้ลงทะเบียน` };
  return { content: `${describe(m)}\n<@${m.user_id}>` };
}

export async function rosterAction(d: Deps, guildId: string): Promise<Reply> {
  const members = await activeMembers(d, guildId);
  const fields = Object.entries(CHARACTERS).flatMap(([id, c]) => {
    const ms = members.filter((m) => m.char_id === id);
    if (!ms.length) return [];
    let value = ms.map((m) => `${m.name}${m.build ? ` (${m.build})` : ""} · Lv.${m.level}`).join("\n");
    if (value.length > 1024) value = value.slice(0, 1000).replace(/\n[^\n]*$/, "") + "\n…";
    return [{ name: `${STAT_EMOJI[c.stat]} ${c.name} (${ms.length})`, value, inline: true }];
  });
  return {
    content: "",
    embeds: [
      {
        title: "สมาชิกกิลด์",
        color: 0xf1c40f,
        description: members.length ? undefined : "ยังไม่มีใครลงทะเบียน",
        fields,
        footer: { text: `ทั้งหมด ${members.length} คน` },
      },
    ],
  };
}

export async function unregisterAction(
  d: Deps,
  guildId: string,
  target: string,
  targetMember: GuildMember | undefined,
): Promise<Reply> {
  if (!(await d.store.delete(guildId, target))) return { content: "ไม่มีข้อมูลให้ลบ" };
  try {
    const guild = await d.discord.getGuild(guildId);
    const managed = new Set(guild.roles.filter((r) => MANAGED_ROLE_NAMES.has(r.name)).map((r) => r.id));
    for (const id of targetMember?.roles ?? []) if (managed.has(id)) await d.discord.removeRole(guildId, target, id);
    if (guild.owner_id !== target) await d.discord.setNick(guildId, target, null);
  } catch (e) {
    if (!(e instanceof DiscordError) || e.status !== 403) throw e;
  }
  return { content: `ลบข้อมูลของ <@${target}> แล้ว` };
}

/** Ephemeral reply with a button that opens the party web page. */
export function partyLinkResponse(d: Deps, i: Interaction) {
  if (!d.partyUrl || !i.channel_id) return msg("หน้าจัดปาร์ตี้ยังไม่พร้อมใช้งาน");
  const url = d.partyUrl({ guildId: i.guild_id!, userId: i.member!.user!.id, channelId: i.channel_id });
  return {
    type: ResponseType.MESSAGE,
    data: {
      content: `ลิงก์นี้ใช้ได้ ${LINK_HOURS} ชั่วโมง และเป็นของคุณคนเดียว อย่าส่งต่อให้คนนอกกิลด์\nกด "ประกาศ" ในหน้าเว็บ บอทจะโพสต์ปาร์ตี้ลงช่องประกาศปาร์ตี้ของกิลด์`,
      flags: EPHEMERAL,
      components: [{ type: 1, components: [{ type: 2, style: 5, label: "เปิดหน้าจัดปาร์ตี้", emoji: { name: "🎉" }, url }] }],
    },
  };
}

export async function newsAction(d: Deps, guildId: string, channelId: string, on: boolean): Promise<Reply> {
  if (!d.news) return { content: "ระบบข่าวยังไม่พร้อมใช้งาน" };
  if (!on) {
    await d.news.setChannel(guildId, null);
    return { content: "ปิดการโพสต์ข่าวแล้ว" };
  }
  await d.news.setChannel(guildId, channelId);
  let sample = "";
  try {
    const latest = (await d.fetchNews?.())?.[0];
    if (latest) {
      await d.discord.createMessage(channelId, newsMessage(latest));
      sample = "\nโพสต์ข่าวล่าสุดให้ดูเป็นตัวอย่างแล้ว";
    }
  } catch (e) {
    console.error("sample news failed", e);
    sample = "\n⚠️ โพสต์ตัวอย่างไม่ได้ ตรวจว่าบอทมีสิทธิ์ Send Messages และ Embed Links ในช่องนี้";
  }
  return { content: `ตั้งช่องนี้เป็นช่องข่าวแล้ว ✅ บอทจะเช็ก playtrickster.com/news ทุก 10 นาที ถ้ามีข่าวใหม่จะโพสต์ที่นี่${sample}` };
}
