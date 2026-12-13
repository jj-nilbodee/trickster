import { CHARACTERS, MAX_LEVEL } from "./jobs.js";
import { InteractionType, ResponseType, hasManageNicknames } from "./discord.js";
import {
  deferred,
  levelAction,
  msg,
  newsAction,
  partyLinkResponse,
  profileAction,
  registerAction,
  rosterAction,
  unregisterAction,
  type Deps,
  type Handled,
  type Interaction,
} from "./actions.js";
import { handlePanel, panelMessage } from "./panel.js";
import { handleLeave, leavePanelMessage } from "./leave.js";
import { SUMMARY_CHANNEL_ID, fixScoreAction, handleScores, leaderSummaryReply, snowflakeAt, type WarType } from "./warscores.js";

export { applyRoleAndNick, describe, type Deps, type Handled } from "./actions.js";

// ---------- Command definitions (sent to Discord by scripts/register-commands.ts) ----------

const STRING = 3,
  INTEGER = 4,
  BOOLEAN = 5,
  USER = 6;

const characterOption = (required: boolean) => ({
  type: STRING,
  name: "character",
  description: "ตัวละคร",
  required,
  choices: Object.entries(CHARACTERS).map(([id, c]) => ({ name: `${c.name} (${c.stat})`, value: id })),
});
const levelOption = (name: string, description: string, required: boolean) => ({
  type: INTEGER,
  name,
  description,
  required,
  min_value: 1,
  max_value: MAX_LEVEL,
});

const GUILD_ONLY = { contexts: [0], dm_permission: false };

export const COMMANDS = [
  {
    name: "register",
    description: "ลงทะเบียนตัวละคร บอทจะเปลี่ยนชื่อในเซิร์ฟเวอร์และให้ role ตัวละคร",
    ...GUILD_ONLY,
    options: [
      { type: STRING, name: "name", description: "ชื่อตัวละครในเกม", required: true, min_length: 1, max_length: 32 },
      characterOption(true),
      levelOption("level", "เลเวลตอนนี้", true),
      { type: STRING, name: "build", description: "สายที่เล่น เช่น สายตรง สายผสม น้ำ ไฟฟ้า", required: true, min_length: 1, max_length: 40 },
    ],
  },
  {
    name: "level",
    description: "อัปเดตเลเวลตัวละครที่ลงทะเบียนไว้",
    ...GUILD_ONLY,
    options: [levelOption("level", "เลเวลใหม่", true)],
  },
  {
    name: "profile",
    description: "ดูตัวละครที่ลงทะเบียนไว้",
    ...GUILD_ONLY,
    options: [{ type: USER, name: "member", description: "สมาชิกที่อยากดู (ว่างไว้ = ตัวเอง)", required: false }],
  },
  {
    name: "roster",
    description: "รายชื่อตัวละครทั้งหมดในกิลด์ แยกตามตัวละคร",
    ...GUILD_ONLY,
  },
  {
    name: "party",
    description: "เปิดหน้าเว็บจัดปาร์ตี้",
    ...GUILD_ONLY,
  },
  {
    name: "news",
    description: "ตั้งช่องนี้ให้บอทโพสต์ข่าวใหม่จาก playtrickster.com (สำหรับแอดมิน)",
    ...GUILD_ONLY,
    default_member_permissions: String(1 << 5), // Manage Server
    options: [
      {
        type: STRING,
        name: "mode",
        description: "เปิดหรือปิด (ว่างไว้ = เปิดในช่องนี้)",
        required: false,
        choices: [
          { name: "เปิด โพสต์ข่าวในช่องนี้", value: "on" },
          { name: "ปิด", value: "off" },
        ],
      },
    ],
  },
  {
    name: "panel",
    description: "ตั้งแผงปุ่มถาวรในช่องนี้ ลงทะเบียน ลาวอร์ หรือส่งคะแนนวอร์ (สำหรับแอดมิน)",
    ...GUILD_ONLY,
    default_member_permissions: String(1 << 5), // Manage Server
    options: [
      {
        type: STRING,
        name: "type",
        description: "แผงแบบไหน (ว่างไว้ = ลงทะเบียน)",
        required: false,
        choices: [
          { name: "ลงทะเบียน", value: "register" },
          { name: "ลาวอร์", value: "leave" },
          { name: "คะแนนวอร์ (บอทอ่านรูปในช่องนี้)", value: "scores" },
        ],
      },
      { type: INTEGER, name: "days", description: "คะแนนวอร์: อ่านรูปที่โพสต์ไปแล้วย้อนหลังกี่วัน (ว่างไว้ = 7)", required: false, min_value: 0, max_value: 30 },
      { type: BOOLEAN, name: "delete", description: "คะแนนวอร์: ลบรูปที่อ่านแล้ว (ว่างไว้ = ลบ)", required: false },
    ],
  },
  {
    name: "warscore",
    description: "แก้หรือยกเลิกคะแนนวอร์จากรูป (สำหรับแอดมิน)",
    ...GUILD_ONLY,
    default_member_permissions: String(1 << 5), // Manage Server
    options: [
      { type: STRING, name: "message", description: "ลิงก์ข้อความที่มีรูป (คลิกขวา > Copy Message Link)", required: true },
      { type: INTEGER, name: "score", description: "คะแนนที่ถูกต้อง", required: false, min_value: 0 },
      {
        type: STRING,
        name: "war",
        description: "วอร์ไหน (ว่างไว้ = ตามที่บอทอ่าน)",
        required: false,
        choices: [
          { name: "วอร์ตีปราสาท (เสาร์)", value: "castle" },
          { name: "วอร์พิทักษ์หิน (อาทิตย์)", value: "stone" },
        ],
      },
      { type: INTEGER, name: "picture", description: "รูปที่เท่าไหร่ในข้อความ (ว่างไว้ = รูปแรก)", required: false, min_value: 1, max_value: 10 },
      { type: BOOLEAN, name: "remove", description: "ยกเลิกคะแนนรูปนี้", required: false },
    ],
  },
  {
    name: "warsummary",
    description: "สรุปคะแนนวอร์ทั้งกิลด์ (ใช้ได้เฉพาะในช่องลับของหัวหน้า)",
    ...GUILD_ONLY,
  },
  {
    name: "unregister",
    description: "ลบข้อมูลตัวละคร (แอดมินลบของคนอื่นได้)",
    ...GUILD_ONLY,
    options: [
      {
        type: USER,
        name: "member",
        description: "สมาชิกที่จะลบ (ว่างไว้ = ตัวเอง ต้องมีสิทธิ์ Manage Nicknames ถึงลบของคนอื่นได้)",
        required: false,
      },
    ],
  },
];

// ---------- Handling ----------

export async function handleInteraction(i: Interaction, d: Deps): Promise<Handled> {
  if (i.type === InteractionType.PING) {
    // Discord pings when the Interactions Endpoint URL is saved: use that moment to (re)register the slash commands
    return {
      response: { type: ResponseType.PONG },
      after: () =>
        d.discord.registerCommands(i.application_id, COMMANDS).catch((e) => console.error("registering commands failed", e)),
    };
  }
  if (!i.data) return { response: msg("ไม่รู้จักคำสั่งนี้") };
  if (!i.guild_id || !i.member?.user) return { response: msg("ใช้คำสั่งนี้ได้ในเซิร์ฟเวอร์เท่านั้น") };
  if (i.type === InteractionType.MESSAGE_COMPONENT || i.type === InteractionType.MODAL_SUBMIT) {
    const cid = i.data.custom_id ?? "";
    if (cid.startsWith("leave:")) return handleLeave(i, d);
    if (cid.startsWith("ws:")) return handleScores(i, d);
    return handlePanel(i, d);
  }
  if (i.type !== InteractionType.APPLICATION_COMMAND) return { response: msg("ไม่รู้จักคำสั่งนี้") };

  const guildId = i.guild_id;
  const me = i.member;
  const userId = me.user!.id;
  const opt = <T>(name: string) => i.data!.options?.find((o) => o.name === name)?.value as T | undefined;

  switch (i.data.name) {
    case "register": {
      const charId = opt<string>("character")!;
      const name = opt<string>("name")!;
      const level = opt<number>("level")!;
      const build = opt<string>("build") ?? "";
      return deferred(i, d, () => registerAction(d, guildId, me, { name, charId, level, build }));
    }
    case "level":
      return deferred(i, d, () => levelAction(d, guildId, userId, opt<number>("level")!));
    case "profile":
      return deferred(i, d, () => profileAction(d, guildId, userId, opt<string>("member") ?? userId));
    case "roster":
      return deferred(i, d, () => rosterAction(d, guildId));
    case "news": {
      const channelId = i.channel_id!;
      const on = opt<string>("mode") !== "off";
      return deferred(i, d, () => newsAction(d, guildId, channelId, on));
    }
    case "party":
      return { response: partyLinkResponse(d, i) };
    case "panel": {
      const channelId = i.channel_id!;
      const type = opt<string>("type") ?? "register";
      return deferred(i, d, async () => {
        if (type === "scores") {
          if (!d.scores) return { content: "ระบบคะแนนวอร์ยังไม่พร้อมใช้งาน (ต้องรัน SQL ส่วน war_scores ก่อน)" };
          // No panel message: the bot just reads the channel quietly
          // Read pictures already posted in the last `days` days too
          const days = opt<number>("days") ?? 7;
          const del = opt<boolean>("delete") ?? true;
          const now = d.now ? d.now() : new Date();
          await d.scores.setChannel(guildId, channelId, snowflakeAt(new Date(now.getTime() - days * 86400_000)), del);
          return {
            content:
              `ตั้งช่องส่งคะแนนวอร์แล้ว ✅ (บอทไม่โพสต์อะไรในช่องนี้) บอทจะอ่านรูปในช่องนี้เงียบๆ ทุก 5 นาที${days ? ` รวมรูปที่โพสต์ไปแล้วย้อนหลัง ${days} วัน (ครั้งละ 8 รูป)` : ""}` +
              (del ? "\nรูปที่บันทึกแล้วจะถูกลบ บอทต้องมีสิทธิ์ Manage Messages ในช่องนี้ ดูคะแนนได้ที่ /warsummary ในช่องลับ" : "") +
              "\n(ย้ายช่องหรือเปลี่ยนการตั้งค่า: ใช้ /panel type:คะแนนวอร์ อีกครั้ง)",
          };
        }
        const leave = type === "leave";
        await d.discord.createMessage(channelId, leave ? leavePanelMessage() : panelMessage());
        const again = leave ? "/panel type:ลาวอร์" : "/panel";
        return { content: `ตั้งแผงปุ่ม${leave ? "ลาวอร์" : ""}แล้ว ✅ ถ้าอยากย้ายช่อง ลบข้อความเดิมแล้วใช้ ${again} ในช่องใหม่` };
      });
    }
    case "warsummary": {
      const scores = d.scores;
      if (!scores) return { response: msg("ระบบคะแนนวอร์ยังไม่พร้อมใช้งาน") };
      const today = new Date((d.now ? d.now() : new Date()).getTime() + 7 * 3600_000).toISOString().slice(0, 10);
      // Only in the leaders' private channel; the summary is shown to everyone in that channel
      if (i.channel_id !== SUMMARY_CHANNEL_ID) return { response: msg(`ใช้ /warsummary ได้เฉพาะในช่อง <#${SUMMARY_CHANNEL_ID}>`) };
      return deferred(i, d, () => leaderSummaryReply(d, scores, guildId, today), { ephemeral: false });
    }
    case "warscore": {
      const scores = d.scores;
      if (!scores) return { response: msg("ระบบคะแนนวอร์ยังไม่พร้อมใช้งาน") };
      const input = {
        message: opt<string>("message") ?? "",
        score: opt<number>("score"),
        war: opt<WarType>("war"),
        picture: opt<number>("picture"),
        remove: opt<boolean>("remove") === true,
      };
      return deferred(i, d, () => fixScoreAction(scores, input));
    }
    case "unregister": {
      const target = opt<string>("member") ?? userId;
      if (target !== userId && !hasManageNicknames(me.permissions)) return { response: msg("ลบข้อมูลของคนอื่นได้เฉพาะแอดมิน") };
      const targetMember = target === userId ? me : i.data.resolved?.members?.[target];
      return deferred(i, d, () => unregisterAction(d, guildId, target, targetMember));
    }
    default:
      return { response: msg("ไม่รู้จักคำสั่งนี้") };
  }
}
