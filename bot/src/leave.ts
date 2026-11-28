// Guild war leave (ลาวอร์): a second button panel, posted by an admin with /panel type:leave in its own channel.
// Members pick the war days they'll miss, give a reason, and the bot posts a notice in that channel.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { CHARACTERS, STAT_EMOJI } from "./jobs.js";
import { deferred, msg, type Deps, type Handled, type Interaction } from "./actions.js";
import { EPHEMERAL, InteractionType, ResponseType } from "./discord.js";

export interface Leave {
  guild_id: string;
  user_id: string;
  /** YYYY-MM-DD, Thai date of the war */
  war_date: string;
  reason: string;
}

export interface LeaveStore {
  /** Save leaves for these dates (a date already taken by this member gets the new reason). */
  add(guildId: string, userId: string, dates: string[], reason: string): Promise<void>;
  /** Remove this member's leaves for these dates; returns the dates that were removed. */
  remove(guildId: string, userId: string, dates: string[]): Promise<string[]>;
  /** Leaves on or after `from`, by date. Only this member's when userId is given. */
  list(guildId: string, from: string, userId?: string): Promise<Leave[]>;
}

export class SupabaseLeaveStore implements LeaveStore {
  private sb: SupabaseClient;
  constructor(url: string, serviceKey: string) {
    this.sb = createClient(url, serviceKey, { auth: { persistSession: false } });
  }
  async add(guildId: string, userId: string, dates: string[], reason: string) {
    const rows = dates.map((war_date) => ({ guild_id: guildId, user_id: userId, war_date, reason }));
    const { error } = await this.sb.from("war_leaves").upsert(rows, { onConflict: "guild_id,user_id,war_date" });
    if (error) throw error;
  }
  async remove(guildId: string, userId: string, dates: string[]) {
    const { data, error } = await this.sb
      .from("war_leaves")
      .delete()
      .eq("guild_id", guildId)
      .eq("user_id", userId)
      .in("war_date", dates)
      .select("war_date");
    if (error) throw error;
    return (data ?? []).map((r) => r.war_date as string);
  }
  async list(guildId: string, from: string, userId?: string) {
    let q = this.sb.from("war_leaves").select("guild_id,user_id,war_date,reason").eq("guild_id", guildId).gte("war_date", from);
    if (userId) q = q.eq("user_id", userId);
    const { data, error } = await q.order("war_date").order("created_at").limit(500);
    if (error) throw error;
    return (data ?? []) as Leave[];
  }
}

// ---------- Dates (Thai time, UTC+7) ----------

const DAYS = ["อาทิตย์", "จันทร์", "อังคาร", "พุธ", "พฤหัสบดี", "ศุกร์", "เสาร์"];
const MONTHS = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
/** Guild war is on Saturdays and Sundays; the menu offers this many of those days, from today on. */
const WAR_DAYS = new Set([6, 0]);
export const WAR_DAYS_AHEAD = 4; // two weekends
const MAX_PICK = WAR_DAYS_AHEAD;

/** Today's date in Thailand as YYYY-MM-DD. */
export function thaiToday(now: Date): string {
  return new Date(now.getTime() + 7 * 3600_000).toISOString().slice(0, 10);
}

function addDays(date: string, n: number): string {
  const d = new Date(date + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** "เสาร์ 29 พ.ย." */
export function thaiDate(date: string): string {
  const d = new Date(date + "T00:00:00Z");
  return `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}

const isWarDay = (date: string) => WAR_DAYS.has(new Date(date + "T00:00:00Z").getUTCDay());

/** The next war days (Sat/Sun), starting today if today is one. */
export function upcomingWarDays(today: string, count = WAR_DAYS_AHEAD): string[] {
  const out: string[] = [];
  for (let n = 0; out.length < count; n++) if (isWarDay(addDays(today, n))) out.push(addDays(today, n));
  return out;
}

const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
// custom_id is limited to 100 characters, so dates travel as YYYYMMDD
const pack = (dates: string[]) => dates.map((d) => d.replaceAll("-", "")).join(",");
const unpack = (s: string) => s.split(",").map((d) => `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`).filter(isDate);

// ---------- Messages ----------

const ACTION_ROW = 1,
  BUTTON = 2,
  STRING_SELECT = 3,
  TEXT_INPUT = 4;
const PRIMARY = 1,
  SECONDARY = 2,
  DANGER = 4;
const PARAGRAPH = 2;

export function leavePanelMessage() {
  return {
    embeds: [
      {
        title: "🏳️ ลาวอร์กิลด์",
        color: 0xe67e22,
        description: [
          "**🙋 ลาวอร์** เลือกวันวอร์ (เสาร์/อาทิตย์) ที่ไม่ได้เข้า (เลือกได้หลายวัน) แล้วใส่เหตุผล บอทจะแจ้งในช่องนี้",
          "**📋 ใครลาบ้าง** ดูรายชื่อคนที่ลาวอร์ที่ยังไม่ถึงวัน",
          "**↩️ ยกเลิกการลา** ถ้าเข้าวอร์ได้แล้ว",
        ].join("\n"),
      },
    ],
    components: [
      {
        type: ACTION_ROW,
        components: [
          { type: BUTTON, style: PRIMARY, label: "ลาวอร์", emoji: { name: "🙋" }, custom_id: "leave:open" },
          { type: BUTTON, style: SECONDARY, label: "ใครลาบ้าง", emoji: { name: "📋" }, custom_id: "leave:list" },
          { type: BUTTON, style: DANGER, label: "ยกเลิกการลา", emoji: { name: "↩️" }, custom_id: "leave:cancel" },
        ],
      },
    ],
    allowed_mentions: { parse: [] },
  };
}

function dateSelect(customId: string, placeholder: string, dates: string[], max: number) {
  return {
    type: ACTION_ROW,
    components: [
      {
        type: STRING_SELECT,
        custom_id: customId,
        placeholder,
        min_values: 1,
        max_values: Math.min(max, dates.length),
        options: dates.map((d) => ({ label: thaiDate(d), value: d })),
      },
    ],
  };
}

async function displayName(d: Deps, guildId: string, userId: string): Promise<string> {
  const m = await d.store.get(guildId, userId).catch(() => null);
  if (!m) return `<@${userId}>`;
  return `${STAT_EMOJI[CHARACTERS[m.char_id].stat]} **${m.name}** (<@${userId}>)`;
}

// ---------- Handling ----------

const now = (d: Deps) => (d.now ? d.now() : new Date());

export async function handleLeave(i: Interaction, d: Deps): Promise<Handled> {
  const leaves = d.leaves;
  if (!leaves) return { response: msg("ระบบลาวอร์ยังไม่พร้อมใช้งาน") };
  const guildId = i.guild_id!;
  const userId = i.member!.user!.id;
  const channelId = i.channel_id;
  const id = i.data?.custom_id ?? "";
  const today = thaiToday(now(d));

  if (i.type === InteractionType.MESSAGE_COMPONENT) {
    switch (id) {
      case "leave:open": {
        const dates = upcomingWarDays(today);
        return {
          response: {
            type: ResponseType.MESSAGE,
            data: {
              content: "**ขั้นที่ 1/2** เลือกวันวอร์ที่จะลา (เสาร์/อาทิตย์ เลือกได้หลายวัน)",
              flags: EPHEMERAL,
              components: [dateSelect("leave:dates", "เลือกวันที่ลา", dates, MAX_PICK)],
            },
          },
        };
      }
      case "leave:dates": {
        const dates = (i.data?.values ?? []).filter((v) => isDate(v) && isWarDay(v) && v >= today).sort();
        if (!dates.length) return { response: msg("เลือกวันใหม่อีกครั้ง") };
        return {
          response: {
            type: ResponseType.MODAL,
            data: {
              custom_id: `modal:leave:${pack(dates)}`,
              title: "ขั้นที่ 2/2 ลาวอร์",
              components: [
                {
                  type: ACTION_ROW,
                  components: [
                    {
                      type: TEXT_INPUT,
                      custom_id: "reason",
                      label: "เหตุผล",
                      style: PARAGRAPH,
                      required: true,
                      max_length: 200,
                      placeholder: "เช่น ติดงาน ไปต่างจังหวัด เน็ตมีปัญหา",
                    },
                  ],
                },
              ],
            },
          },
        };
      }
      case "leave:list":
        return deferred(i, d, async () => {
          const all = await leaves.list(guildId, today);
          if (!all.length) return { content: "ยังไม่มีใครลาวอร์ 🎉" };
          const byDate = new Map<string, Leave[]>();
          for (const l of all) byDate.set(l.war_date, [...(byDate.get(l.war_date) ?? []), l]);
          const fields = [];
          for (const [date, ls] of [...byDate].slice(0, 25)) {
            const lines = await Promise.all(ls.map(async (l) => `${await displayName(d, guildId, l.user_id)} · ${l.reason}`));
            let value = lines.join("\n");
            if (value.length > 1024) value = value.slice(0, 1000).replace(/\n[^\n]*$/, "") + "\n…";
            fields.push({ name: `${thaiDate(date)} (${ls.length} คน)`, value });
          }
          return { content: "", embeds: [{ title: "🏳️ คนที่ลาวอร์", color: 0xe67e22, fields }] };
        });
      case "leave:cancel":
        return deferred(i, d, async () => {
          const mine = await leaves.list(guildId, today, userId);
          if (!mine.length) return { content: "คุณไม่ได้ลาวอร์ไว้" };
          const dates = mine.slice(0, 25).map((l) => l.war_date);
          return {
            content: "เลือกวันที่จะยกเลิกการลา",
            components: [dateSelect("leave:undo", "เลือกวันที่จะเข้าวอร์ได้", dates, dates.length)],
          };
        });
      case "leave:undo": {
        const dates = (i.data?.values ?? []).filter(isDate);
        return deferred(
          i,
          d,
          async () => {
            const removed = (await leaves.remove(guildId, userId, dates)).sort();
            if (!removed.length) return { content: "ไม่มีการลาให้ยกเลิก" };
            const when = removed.map(thaiDate).join(", ");
            await notify(d, channelId, `↩️ ${await displayName(d, guildId, userId)} ยกเลิกการลาวอร์ **${when}** เข้าวอร์ได้แล้ว`);
            return { content: `ยกเลิกการลาแล้ว ✅ ${when}` };
          },
          { update: true },
        );
      }
    }
  }

  if (i.type === InteractionType.MODAL_SUBMIT && id.startsWith("modal:leave:")) {
    const dates = unpack(id.slice("modal:leave:".length)).filter((v) => isWarDay(v) && v >= today);
    const reason = (field(i, "reason") ?? "").trim().replace(/\s+/g, " ");
    if (!dates.length) return { response: msg("วันที่เลือกผ่านไปแล้ว กดลาวอร์ใหม่อีกครั้ง") };
    if (!reason) return { response: msg("ต้องใส่เหตุผล") };
    return deferred(
      i,
      d,
      async () => {
        await leaves.add(guildId, userId, dates, reason);
        const when = dates.map(thaiDate).join(", ");
        const posted = await notify(d, channelId, `🙋 ${await displayName(d, guildId, userId)} ลาวอร์ **${when}**\nเหตุผล: ${reason}`);
        return {
          content: `บันทึกการลาแล้ว ✅ ${when}` + (posted ? "" : "\n⚠️ แจ้งในช่องไม่ได้ ตรวจว่าบอทมีสิทธิ์ Send Messages ในช่องนี้"),
        };
      },
      { update: true },
    );
  }

  return { response: msg("ปุ่มนี้เก่าแล้ว ลองกดใหม่อีกครั้ง") };
}

/** Post a notice in the leave channel, without pinging anyone. */
async function notify(d: Deps, channelId: string | undefined, content: string): Promise<boolean> {
  if (!channelId) return false;
  try {
    await d.discord.createMessage(channelId, { content, allowed_mentions: { parse: [] } });
    return true;
  } catch (e) {
    console.error("posting leave notice failed", channelId, e);
    return false;
  }
}

function field(i: Interaction, id: string): string | undefined {
  for (const row of i.data?.components ?? []) for (const c of row.components) if (c.custom_id === id) return c.value;
  return undefined;
}
