# บอท Discord กิลด์ Trickster

ลงทะเบียนตัวละคร เปลี่ยนชื่อในเซิร์ฟเวอร์ตามชื่อตัวละคร ให้ role ตามตัวละคร (เช่น Dragon, Fox) และเก็บรายชื่อสมาชิกกิลด์

รันบน **Vercel** (ฟรี) เก็บข้อมูลใน **Supabase** (ฟรี) บอทไม่ต้องเปิดค้างไว้ Discord จะส่งคำสั่งมาที่
`https://<โปรเจกต์>.vercel.app/api/interactions` ทุกครั้งที่มีคนใช้คำสั่ง
ข้อมูลอยู่ในตาราง `members` ของ Supabase ถ้าทำหน้าเว็บกิลด์ทีหลังก็ใช้ข้อมูลชุดเดียวกันได้

## แผงปุ่ม (ไม่ต้องพิมพ์คำสั่ง)

แอดมินพิมพ์ `/panel` ในช่องที่ต้องการ (เช่น #ลงทะเบียน) ครั้งเดียว บอทจะโพสต์ข้อความที่มีปุ่มค้างไว้ถาวร
สมาชิกแค่กดปุ่ม:

- **📝 ลงทะเบียน / แก้ไข** เลือกตัวละครจากเมนู > กรอกชื่อ เลเวล และสายที่เล่นในฟอร์ม (ถ้าเคยลงไว้แล้ว ฟอร์มจะกรอกข้อมูลเดิมให้)
- **⬆️ อัปเดตเลเวล** ฟอร์มแก้เลเวล
- **👤 ข้อมูลของฉัน** และ **📋 รายชื่อกิลด์**
- **🎉 จัดปาร์ตี้** บอทส่งลิงก์ส่วนตัว (ใช้ได้ 24 ชั่วโมง) ไปหน้าเว็บ `/party` สร้างปาร์ตี้ได้หลายปาร์ตี้ ปาร์ตี้ละ 6 คน เลือกคนจากรายชื่อที่ลงทะเบียน กรองตามตัวละครหรือสายได้ ทุกคนในกิลด์เห็นและแก้ปาร์ตี้ชุดเดียวกัน กด **ประกาศใน Discord** บอทจะโพสต์ปาร์ตี้ลงช่องที่กดปุ่ม และแท็กคนในปาร์ตี้
  - คนที่ลาวอร์วันวอร์ถัดไป (เสาร์หรืออาทิตย์ที่ใกล้ที่สุด รวมวันนี้) มีป้าย 🏳️ ลา ที่ชื่อ ยังจัดลงปาร์ตี้ได้ และมีตัวกรอง "ซ่อนคนที่ลาวอร์"
  - เพิ่ม **ตัวละคร dummy** ได้ (ชื่อ ตัวละคร เลเวล สาย) สำหรับคนที่ไม่ได้ลงทะเบียน จัดลงปาร์ตี้ได้เหมือนสมาชิก แต่ตอนประกาศบอทจะไม่แท็ก ต้องรัน SQL ส่วน `party_dummies` ใน [`supabase/schema.sql`](supabase/schema.sql) ก่อน

### แผงลาวอร์

ตั้งแยกอีกช่อง (เช่น #ลาวอร์) ด้วย `/panel type:ลาวอร์` ต้องรัน SQL ส่วน `war_leaves` ใน [`supabase/schema.sql`](supabase/schema.sql) ก่อน

- **🙋 ลาวอร์** เลือกวันวอร์ที่จะไม่เข้าจากเมนู (เสาร์/อาทิตย์ 2 สัปดาห์ข้างหน้า เลือกได้หลายวัน) บอทบันทึกไว้ทันที ไม่โพสต์อะไรในช่อง
- **📋 ใครลาบ้าง** รายชื่อคนที่ลา แยกตามวัน เฉพาะวันที่ยังไม่ผ่าน (เห็นแค่คนที่กด เหมือนรายชื่อกิลด์)
- **↩️ ยกเลิกการลา** เลือกวันที่จะเข้าวอร์ได้

วันที่ใช้เวลาไทย

### แผงคะแนนวอร์ (บอทอ่านรูปให้)

ตั้งในช่องส่งคะแนน (เช่น #คะแนนวอร์) ด้วย `/panel type:คะแนนวอร์` บอทไม่โพสต์แผงหรือข้อความใดๆ ในช่องนั้น แค่กวาดรูปเงียบๆ สมาชิกแค่แปะรูปหน้าคะแนนวอร์
บอทอ่านรูปที่โพสต์ไปแล้วย้อนหลัง 7 วันด้วย (เปลี่ยนได้ด้วย `days:`) และลบรูปที่บันทึกแล้ว (ปิดได้ด้วย `delete:False` ต้องให้สิทธิ์ **Manage Messages** ถ้าจะลบ) รูปที่รอตรวจไม่ถูกลบ

- ทุก 2 นาที บอทอ่านรูปใหม่ด้วย Gemini รูปที่บันทึกแล้วหรือส่งซ้ำจะถูกลบ ที่เหลือ (อ่านไม่ออก ไม่แน่ใจตัวเลข ไม่มียศสมาชิก) ทิ้งไว้ในช่อง ไม่กดอีโมจิ และขึ้นเป็นรายการรอตรวจท้าย `/warsummary` ถ้าชื่อในรูปไม่ตรงกับที่ลงทะเบียน บอทยังนับให้คนที่โพสต์ตามชื่อที่ลงทะเบียน
- หน้าเว็บสรุปคะแนน: https://upper-trickster.vercel.app/warscores (ล็อกอินด้วย Discord) ดูได้เฉพาะ Discord user ID ที่อยู่ใน Supabase `app_secrets` ชื่อ `war_web_viewers` (คั่นด้วยจุลภาคหรือเว้นวรรค)
- วันเสาร์ = 🏰 วอร์ตีปราสาท วันอาทิตย์ = 🪨 วอร์พิทักษ์หิน บอทดูจากรูปก่อน ถ้ารูปไม่บอกก็ใช้วันที่โพสต์ ส่งช้าวันจันทร์ก็ยังเข้าวอร์ที่ถูก
- หนึ่งคนหนึ่งคะแนนต่อวอร์ ส่งหลายรูปใช้รูปล่าสุด รูปที่ยังไม่ถูกลบ เจ้าของกด ❌ ใต้รูป (หรือลบข้อความ) เพื่อยกเลิกได้
- (แผงปุ่มเดิมยังใช้ได้ถ้าเคยโพสต์ไว้ แต่ `/panel type:คะแนนวอร์` ไม่โพสต์แผงแล้ว) ปุ่ม **🏰 / 🪨 อันดับ** วอร์ล่าสุด พร้อมคนที่ยังไม่ส่งและคนที่ลา · **👤 performance ของฉัน** 8 วอร์ล่าสุด ค่าเฉลี่ย ขึ้นหรือลง · **📊 สรุปคะแนนทั้งกิลด์** (หัวหน้า/แอดมิน: ทุกคน 4 วอร์ล่าสุดของแต่ละแบบ ใครไม่ส่ง ใครลา ค่าเฉลี่ย ฆ่า/ตาย) · **❓ รายการรอตรวจ** (แอดมิน)
- `/warsummary` ใช้ได้เฉพาะในช่องลับของหัวหน้า `1581691355388842237` (เปลี่ยนได้ด้วย env `WAR_SUMMARY_CHANNEL_ID`) บอทตอบสรุปเดียวกับปุ่ม 📊 ให้ทุกคนในช่องนั้นเห็น ใครเห็นช่องนั้นก็ใช้ได้ พิมพ์ในช่องอื่นบอทจะไม่ตอบสรุป
- แอดมินแก้ด้วย `/warscore message:<ลิงก์ข้อความ> score:<คะแนน> [war] [picture] [remove]`

ตั้งค่าครั้งเดียว:

1. Discord Developer Portal > **Bot** เปิด **Message Content Intent** (ไม่เปิด บอทจะไม่เห็นรูป)
2. ให้บอทมีสิทธิ์ **View Channel**, **Read Message History**, **Add Reactions**, **Send Messages** และ **Manage Messages** (สำหรับลบรูปที่อ่านแล้ว) ในช่องนั้น
3. สร้าง API key ฟรีที่ https://aistudio.google.com/apikey ใส่ใน Vercel เป็น `GEMINI_API_KEY` (เปลี่ยนรุ่นได้ด้วย `GEMINI_MODEL` ค่าเริ่มต้น `gemini-3.5-flash-lite`) แล้ว Redeploy
4. รัน SQL ส่วน `war_scores` ใน [`supabase/schema.sql`](supabase/schema.sql) (มี pg_cron ทุก 2 นาทีเรียก `/api/warscore-cron`)

บอทอ่านไม่เกิน 8 รูปต่อรอบ ถ้าโดนจำกัดโควตาฟรีของ Gemini รูปที่เหลือจะอ่านรอบถัดไป ไม่หาย

ผลลัพธ์ทั้งหมดเห็นแค่คนที่กด ถ้าจะย้ายแผง ให้ลบข้อความเดิมแล้วใช้ `/panel` ในช่องใหม่
ใช้ `/panel` ได้เฉพาะคนที่มีสิทธิ์ Manage Server

## คำสั่ง slash (ใช้แทนปุ่มได้)

| คำสั่ง | ทำอะไร |
|---|---|
| `/register name character level build` | ลงทะเบียน (หรือแก้ข้อมูล) บอทเปลี่ยนชื่อในเซิร์ฟเวอร์เป็นชื่อตัวละคร และให้ role ตัวละคร ถ้าเปลี่ยนตัวละคร role เก่าจะถูกเอาออก |
| `/level level` | อัปเดตเลเวล |
| `/profile [member]` | ดูข้อมูลตัวเองหรือคนอื่น |
| `/roster` | รายชื่อทั้งกิลด์ แยกตามตัวละคร |
| `/party` | ลิงก์หน้าเว็บจัดปาร์ตี้ |
| `/news [mode]` | (แอดมิน) ตั้งช่องนี้ให้บอทโพสต์ข่าวใหม่จาก playtrickster.com/news (เช็กทุก 10 นาที) เลือก `ปิด` เพื่อหยุด |
| `/unregister [member]` | ลบข้อมูล เอา role ออก และคืนชื่อเดิม (ลบของคนอื่นได้ถ้ามีสิทธิ์ Manage Nicknames) |

ชื่อตัวละครซ้ำกันในเซิร์ฟเวอร์เดียวไม่ได้ หนึ่งคนลงได้หนึ่งตัวละคร (ลงใหม่ = แก้ของเดิม)
บอทสร้าง role ให้เองถ้ายังไม่มี สีตามสาย Power/Magic/Sense/Charm

## ติดตั้ง

### 1. Supabase

1. https://supabase.com > **New project** (เลือก region Singapore จะเร็วสุด)
2. **SQL Editor > New query** วางทั้งไฟล์ [`supabase/schema.sql`](supabase/schema.sql) แล้วกด **Run**
3. **Project Settings > API** คัดลอก
   - **Project URL** → `SUPABASE_URL`
   - **service_role** key (กด Reveal) → `SUPABASE_SERVICE_ROLE_KEY` ห้ามให้ใครและห้ามใส่ในหน้าเว็บ

### 2. Discord

1. https://discord.com/developers/applications > **New Application** ตั้งชื่อ
2. หน้า **General Information** คัดลอก **Application ID** → `DISCORD_APPLICATION_ID` และ **Public Key** → `DISCORD_PUBLIC_KEY`
3. หน้า **Bot** กด **Reset Token** คัดลอก → `DISCORD_BOT_TOKEN` (ห้ามให้ใคร)
   และเปิด **Server Members Intent** (หัวข้อ Privileged Gateway Intents) บอทใช้ดูว่าใครยังมียศสมาชิกกิลด์
   รายชื่อสมาชิกและหน้าจัดปาร์ตี้จะแสดงเฉพาะคนที่มียศ `1574339940320546857`
   (เปลี่ยนได้ด้วย env `GUILD_MEMBER_ROLE_ID`) ถ้ายังไม่เปิด Intent บอทจะแสดงทุกคนที่เคยลงทะเบียนแทน
4. หน้า **OAuth2 > URL Generator** ติ๊ก `bot` และ `applications.commands`
   แล้วติ๊กสิทธิ์ **Manage Roles**, **Manage Nicknames**, **View Channels**, **Send Messages**, **Embed Links** เปิดลิงก์ที่ได้ แล้วเลือกเซิร์ฟเวอร์กิลด์
5. ใน Discord: **Server Settings > Roles** ลาก role ของบอทให้อยู่ **สูงกว่า** role ตัวละครและ role ของสมาชิก

### 3. Vercel

1. https://vercel.com/new > Import repo `trickster`
2. **Root Directory** เลือก `bot` ส่วน Framework Preset เลือก **Other**
   และเปิด **Include files outside the root directory in the Build Step** (โปรเจกต์นี้สร้างเว็บคู่มือจากโฟลเดอร์ `docs` ด้วย)
3. **Environment Variables** ใส่ 4 ตัวนี้
   `DISCORD_PUBLIC_KEY`, `DISCORD_BOT_TOKEN`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`
4. กด **Deploy** เสร็จแล้วเปิด `https://<โปรเจกต์>.vercel.app/api/interactions` ต้องขึ้นว่า `Trickster guild bot is running`

### 4. ต่อ Discord เข้ากับ Vercel

1. กลับไปที่ Discord Developer Portal หน้า **General Information**
2. ช่อง **Interactions Endpoint URL** ใส่ `https://<โปรเจกต์>.vercel.app/api/interactions` แล้วกด **Save**
   (Discord จะทดสอบส่งข้อความมา ถ้า save ไม่ผ่าน ให้เช็กว่า `DISCORD_PUBLIC_KEY` บน Vercel ถูก แล้ว Redeploy)

### 5. ลงทะเบียนคำสั่ง slash (ทำครั้งเดียว และทำใหม่เมื่อแก้คำสั่ง)

```bash
cd bot
npm install
DISCORD_APPLICATION_ID=xxx DISCORD_BOT_TOKEN=xxx DISCORD_GUILD_ID=<ID เซิร์ฟเวอร์> npm run register
```

ใส่ `DISCORD_GUILD_ID` แล้วคำสั่งจะขึ้นทันทีในเซิร์ฟเวอร์นั้น (คลิกขวาที่ชื่อเซิร์ฟเวอร์ > Copy Server ID
ต้องเปิด Developer Mode ใน Discord ก่อน) ถ้าไม่ใส่ คำสั่งจะใช้ได้ทุกเซิร์ฟเวอร์ แต่ครั้งแรกอาจรอถึง 1 ชม.

## เข้าสู่ระบบบนเว็บคู่มือ (เก็บความคืบหน้า)

ปุ่ม **เข้าสู่ระบบ** มุมขวาบนของเว็บคู่มือใช้บัญชี Discord เก็บเควสที่ติ๊ก ค่าในเครื่องคิดเลข และ "ตัวละครที่เล่น"
ไว้ในตาราง `site_progress` ใช้ได้ทุกเครื่อง ตอนเข้าสู่ระบบครั้งแรก ที่ติ๊กไว้ในเครื่องนั้นจะถูกรวมเข้าไปด้วย (ไม่หาย)
ไม่เข้าสู่ระบบก็ใช้เว็บได้เหมือนเดิม (เก็บในเบราว์เซอร์)

ตั้งค่าครั้งเดียว:

1. รัน SQL ส่วน `site_users` / `site_progress` / `merge_site_progress` ใน [`supabase/schema.sql`](supabase/schema.sql)
2. Discord Developer Portal > แอปบอท > **OAuth2**
   - **Redirects** เพิ่ม `https://upper-trickster.vercel.app/api/auth` แล้ว Save
   - **Client Secret** กด Reset Secret คัดลอก → ใส่ใน Vercel เป็น `DISCORD_CLIENT_SECRET` (ห้ามให้ใคร)
3. Vercel ต้องมี `DISCORD_APPLICATION_ID` ด้วย (เป็น Client ID ของ OAuth) แล้ว Redeploy

- `api/auth.ts` เริ่ม/จบการเข้าสู่ระบบกับ Discord (ขอแค่ scope `identify`) แล้วส่งกลับไปหน้าเดิมพร้อม token อายุ 90 วัน
- `api/site.ts` รับ/ส่งความคืบหน้า (เว็บคู่มืออยู่โดเมนเดียวกันแล้ว ยังรับ `jj-nilbodee.github.io` กับ localhost ไว้ด้วย)
- `src/site.ts` โค้ดหลักและการรวมข้อมูล (key ไหนเขียนทีหลังชนะ)
- ฝั่งเว็บอยู่ที่ `docs/.vitepress/theme/sync.ts` และ `AccountMenu.vue`

## เว็บคู่มืออยู่ในโปรเจกต์ Vercel นี้ด้วย

`vercel.json` สั่งรัน `scripts/build-site.mjs` ซึ่งสร้างเว็บคู่มือ (VitePress ที่โฟลเดอร์บนสุดของ repo) แล้วรวมกับ
หน้า `public/` ของบอท (`/party`, ไอคอน) ไว้ใน `dist/` ทุกอย่างจึงอยู่ที่ `https://upper-trickster.vercel.app`
ทั้งหน้าคู่มือ หน้าจัดปาร์ตี้ และ `/api/*` (ฟังก์ชันใน `api/` ไม่เปลี่ยน)

## ข้อจำกัด

- Discord ไม่ให้บอทเปลี่ยนชื่อ **เจ้าของเซิร์ฟเวอร์** เจ้าของต้องเปลี่ยนเอง (บอทจะแจ้งเตือน)
- Supabase แบบฟรีจะหยุดโปรเจกต์ถ้าไม่มีการใช้งานเลย 7 วัน ถ้าถูกหยุด ให้กด Restore ในหน้า Supabase (ข้อมูลไม่หาย)

## พัฒนาต่อ

```bash
cd bot
npm install
npm test          # เทสต์
npm run typecheck # เช็ก TypeScript
```

- `api/interactions.ts` จุดรับคำสั่งจาก Discord (ตรวจลายเซ็น ตอบภายใน 3 วิ แล้วทำงานช้าต่อด้วย `waitUntil`)
- `src/commands.ts` รายการคำสั่ง slash
- `src/panel.ts` แผงปุ่ม เมนู และฟอร์ม
- `src/leave.ts` แผงลาวอร์
- `src/actions.ts` การทำงานที่ทั้งสองแบบใช้ร่วมกัน
- `src/db.ts` อ่านเขียน Supabase
- `src/jobs.ts` รายชื่อตัวละครและอาชีพ (ตรงกับ `docs/data/jobs/*.json` และ `docs/data/characters.json` มีเทสต์เช็กให้)
