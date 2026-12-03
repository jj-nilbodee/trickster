<script setup lang="ts">
// Stella's daily fortune: how many of your own Fortune Cards you can put in today's reading.
//
// Formula read from the game server (GameServer.exe, TrickFortune::getTodayExchangeValue) and the tables in
// libconfig (TodayWeekParam, TodayCardParam):
//   d     = whole days since the character was made
//   value = trunc( sin(d / P) * 2π * weekday multiplier ), sign flipped for one character of each pair
//   cards = TodayCardParam[value].Num   (value runs -10 … 10, each value is one of Stella's stars)
// Characters are saved in localStorage under KEY.
import { computed, onMounted, ref, watch } from 'vue'

const KEY = 'fortune-calc-v1'

// [name, period P in days, sign]  (sign -1 = server flips the value)
const TYPES: Record<string, [string, number, number]> = {
  bunny: ['Bunny', 23, -1], buffalo: ['Buffalo', 23, 1],
  sheep: ['Sheep', 33, -1], dragon: ['Dragon', 33, 1],
  fox: ['Fox', 38, -1], lion: ['Lion', 38, 1],
  cat: ['Cat', 28, -1], raccoon: ['Raccoon', 28, 1],
}
// JS getDay(): 0 = Sunday
const WEEK = [1.6, 1.0, 1.2, 1.3, 1.4, 1.1, 1.5]
const DAY = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส']
// Stars by value (TodayCardParam): name, Thai word, cards
const STARS: Record<string, [string, number]> = {
  Ari: ['ความรักที่เร่าร้อน', 1], Alde: ['ไร้เดียงสาผู้ใจกว้าง', 2], Presse: ['ความยากจนที่เหนียวหนืด', 1],
  Regur: ['แรงงานผู้ร่าเริง', 2], Spica: ['ความพิธีพิถันที่ดูขี้โรค', 1], Libra: ['เกียรติยศผู้สูงศักดิ์', 3],
  Antari: ['ความเงียบอันเศร้าสร้อย', 2], Rook: ['การเพิกเฉยที่ดูเฉย ๆ', 2], Capri: ['ความเด็ดเดี่ยวกล้าหาญ', 3],
  Pomaru: ['ความสุนทรีย์อันทรงเสน่ห์', 3], Alresha: ['ความงดงามแห่งการเสียสละ', 1],
}
const BY_VALUE: Record<number, string> = {
  10: 'Ari', 9: 'Alde', 8: 'Presse', 7: 'Regur', 6: 'Spica', 5: 'Libra', 4: 'Antari', 3: 'Rook', 2: 'Capri', 1: 'Pomaru',
  0: 'Alresha', [-1]: 'Alde', [-2]: 'Regur', [-3]: 'Libra', [-4]: 'Rook', [-5]: 'Pomaru', [-6]: 'Capri', [-7]: 'Antari',
  [-8]: 'Spica', [-9]: 'Presse', [-10]: 'Ari',
}
// Reading cost (FortuneGalder): doubles with each reading on the same day
const COST = Array.from({ length: 15 }, (_, i) => 1000 * 2 ** i)

interface Char { name: string; type: string; made: string }

const chars = ref<Char[]>([])
const span = ref(14)
const draft = ref<Char>({ name: '', type: 'bunny', made: '' })

// Dates are handled as plain calendar days (no time zone shifts): 'YYYY-MM-DD' -> day number
const dayNum = (s: string) => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d) / 86400000 }
const fromNum = (n: number) => new Date(n * 86400000)
const iso = (n: number) => fromNum(n).toISOString().slice(0, 10)
const thaiToday = () => Math.floor((Date.now() + 7 * 3600000) / 86400000) // server day in Thai time
const today = ref(thaiToday())

function fortune(type: string, made: number, day: number) {
  const [, P, sign] = TYPES[type]
  const d = day - made
  const v = Math.trunc(Math.sin(d / P) * 2 * Math.PI * WEEK[fromNum(day).getUTCDay()] * sign)
  const star = BY_VALUE[v]
  return { v, star, cards: STARS[star][1] }
}

onMounted(() => {
  today.value = thaiToday()
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null')
    if (s && Array.isArray(s.chars)) chars.value = s.chars.filter((c: Char) => TYPES[c.type] && /^\d{4}-\d\d-\d\d$/.test(c.made))
    if (s && s.span) span.value = s.span
  } catch {}
})
watch([chars, span], () => {
  try { localStorage.setItem(KEY, JSON.stringify({ chars: chars.value, span: span.value })) } catch {}
}, { deep: true })

const canAdd = computed(() => /^\d{4}-\d\d-\d\d$/.test(draft.value.made) && dayNum(draft.value.made) <= today.value)
function add() {
  if (!canAdd.value) return
  chars.value.push({ name: draft.value.name.trim() || TYPES[draft.value.type][0], type: draft.value.type, made: draft.value.made })
  draft.value = { name: '', type: draft.value.type, made: '' }
}
function remove(i: number) { chars.value.splice(i, 1) }

const days = computed(() => Array.from({ length: span.value }, (_, i) => today.value + i))
const rows = computed(() => chars.value.map((c) => {
  const m = dayNum(c.made)
  return { c, list: days.value.map((day) => fortune(c.type, m, day)) }
}))

// Finder: don't know the creation date? Note Stella's star on a few days and search every date since 2005.
const obsType = ref('bunny')
const obs = ref<{ date: string; star: string }[]>([{ date: '', star: '' }])
const found = computed(() => {
  const list = obs.value.filter((o) => /^\d{4}-\d\d-\d\d$/.test(o.date) && STARS[o.star])
  if (!list.length) return null
  const out: string[] = []
  const first = Math.min(...list.map((o) => dayNum(o.date)))
  for (let m = dayNum('2005-01-01'); m <= first; m++) {
    if (list.every((o) => fortune(obsType.value, m, dayNum(o.date)).star === o.star)) out.push(iso(m))
  }
  return { n: list.length, out }
})
function useFound(date: string) { draft.value = { name: '', type: obsType.value, made: date } }

const fmtDay = (n: number) => { const d = fromNum(n); return `${DAY[d.getUTCDay()]} ${d.getUTCDate()}/${d.getUTCMonth() + 1}` }
const fmt = (n: number) => n.toLocaleString('en-US')
</script>

<template>
  <div class="fortc">
    <div class="box form">
      <div class="h">เพิ่มตัวละคร</div>
      <div class="row3">
        <label>
          <span class="l">ชื่อ <span class="m">(ไม่ใส่ก็ได้)</span></span>
          <input v-model="draft.name" placeholder="เช่น ตัวหลัก" />
        </label>
        <label>
          <span class="l">อาชีพ</span>
          <select v-model="draft.type">
            <option v-for="(t, k) in TYPES" :key="k" :value="k">{{ t[0] }}</option>
          </select>
        </label>
        <label>
          <span class="l">วันที่สร้างตัว</span>
          <input v-model="draft.made" type="date" min="2005-01-01" />
        </label>
      </div>
      <button type="button" class="btn" :disabled="!canAdd" @click="add">เพิ่ม</button>
    </div>

    <div v-if="!rows.length" class="box m">ยังไม่มีตัวละคร เพิ่มด้านบน หรือถ้าไม่รู้วันสร้างตัว ใช้ตัวช่วยหาวันด้านล่าง</div>

    <div v-for="(r, i) in rows" :key="i" class="box out">
      <div class="top">
        <div>
          <b>{{ r.c.name }}</b> <span class="m">{{ TYPES[r.c.type][0] }} · สร้าง {{ r.c.made }} · อายุ {{ fmt(today - dayNum(r.c.made)) }} วัน</span>
        </div>
        <button type="button" class="x" title="ลบ" @click="remove(i)">ลบ</button>
      </div>
      <div class="big">วันนี้ใช้การ์ดได้ <b>{{ r.list[0].cards }}</b> ใบ <span class="m">ดาว {{ r.list[0].star }} ({{ STARS[r.list[0].star][0] }})</span></div>
      <div class="strip">
        <div v-for="(f, j) in r.list" :key="j" class="d" :class="'c' + f.cards" :title="`${iso(days[j])} ดาว ${f.star} ค่า ${f.v}`">
          <span class="dt">{{ fmtDay(days[j]) }}</span>
          <span class="n">{{ f.cards }}</span>
          <span class="st">{{ f.star }}</span>
        </div>
      </div>
    </div>

    <label v-if="rows.length" class="span">
      <span class="l">ดูล่วงหน้า</span>
      <select v-model.number="span">
        <option :value="7">7 วัน</option>
        <option :value="14">14 วัน</option>
        <option :value="30">30 วัน</option>
        <option :value="60">60 วัน</option>
      </select>
    </label>

    <section>
      <h2>ไม่รู้วันสร้างตัว? หาจากดาวที่ Stella บอก</h2>
      <p class="m">จดดาวที่ Stella บอกในแต่ละวันไว้ 3–5 วัน แล้วใส่ด้านล่าง หน้านี้จะลองทุกวันตั้งแต่ปี 2005 ว่าวันสร้างตัววันไหนให้ดาวตรงทุกวัน</p>
      <div class="box form">
        <label>
          <span class="l">อาชีพ</span>
          <select v-model="obsType">
            <option v-for="(t, k) in TYPES" :key="k" :value="k">{{ t[0] }}</option>
          </select>
        </label>
        <div v-for="(o, i) in obs" :key="i" class="row2">
          <input v-model="o.date" type="date" />
          <select v-model="o.star">
            <option value="">เลือกดาว</option>
            <option v-for="(s, k) in STARS" :key="k" :value="k">{{ k }} · {{ s[0] }} ({{ s[1] }} ใบ)</option>
          </select>
        </div>
        <button type="button" class="btn ghost" @click="obs.push({ date: '', star: '' })">+ เพิ่มวัน</button>
        <div v-if="found" aria-live="polite">
          <p v-if="!found.out.length" class="warn">ไม่มีวันไหนตรงเลย ลองเช็กวันที่กับชื่อดาวอีกที</p>
          <template v-else>
            <p>ตรง {{ fmt(found.out.length) }} วัน<template v-if="found.out.length > 12"> ลองใส่ดาวเพิ่มอีกสักวันให้แคบลง</template></p>
            <div class="chips">
              <button v-for="d in found.out.slice(-60)" :key="d" type="button" class="chip" @click="useFound(d)">{{ d }}</button>
            </div>
            <p class="m">กดวันที่เพื่อใส่ในช่องเพิ่มตัวละครด้านบน</p>
          </template>
        </div>
      </div>
    </section>

    <section>
      <h2>ดาว 11 ดวงกับจำนวนการ์ด</h2>
      <table>
        <thead><tr><th>ดาว</th><th>คำของ Stella</th><th>การ์ด</th></tr></thead>
        <tbody>
          <tr v-for="(s, k) in STARS" :key="k"><td class="nm">{{ k }}</td><td>{{ s[0] }}</td><td>{{ s[1] }} ใบ</td></tr>
        </tbody>
      </table>
    </section>

    <section>
      <h2>ค่าดูดวง</h2>
      <p class="m">ดูซ้ำในวันเดียวกัน ค่าดูเพิ่มเป็น 2 เท่าทุกครั้ง (ตาราง FortuneGalder)</p>
      <table>
        <thead><tr><th>ครั้งที่</th><th>Galder</th></tr></thead>
        <tbody>
          <tr v-for="(c, i) in COST" :key="i"><td class="nm">{{ i + 1 }}</td><td>{{ fmt(c) }}</td></tr>
        </tbody>
      </table>
    </section>
  </div>
</template>

<style>
.pg-guide .fortc { display: flex; flex-direction: column; gap: 16px; max-width: 760px }
.pg-guide .fortc .form { display: flex; flex-direction: column; gap: 12px }
.pg-guide .fortc .h { font-weight: 600 }
.pg-guide .fortc label { display: flex; flex-direction: column; gap: 4px; min-width: 0 }
.pg-guide .fortc .l { font-weight: 600; font-size: .92rem }
.pg-guide .fortc input, .pg-guide .fortc select { font: inherit; padding: 8px 10px; border: 1px solid var(--line); border-radius: 8px; background: var(--bg, var(--surface)); color: var(--fg); min-width: 0; width: 100% }
.pg-guide .fortc input:focus, .pg-guide .fortc select:focus { outline: 2px solid var(--accent); outline-offset: 1px }
.pg-guide .fortc .row3 { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 10px }
.pg-guide .fortc .row2 { display: grid; grid-template-columns: 1fr 1.6fr; gap: 8px }
@media (max-width:640px){ .pg-guide .fortc .row3 { grid-template-columns: 1fr } }
.pg-guide .fortc .btn { font: inherit; align-self: flex-start; padding: 8px 18px; border-radius: 8px; border: 0; background: var(--accent); color: var(--surface); cursor: pointer }
.pg-guide .fortc .btn:disabled { opacity: .45; cursor: default }
.pg-guide .fortc .btn.ghost { background: none; color: var(--accent); border: 1px solid var(--line); padding: 6px 14px }
.pg-guide .fortc .out { display: flex; flex-direction: column; gap: 10px }
.pg-guide .fortc .top { display: flex; justify-content: space-between; gap: 8px; align-items: baseline }
.pg-guide .fortc .x { font: inherit; font-size: .85rem; background: none; border: 1px solid var(--line); border-radius: 6px; color: var(--muted); padding: 2px 10px; cursor: pointer }
.pg-guide .fortc .big { font-family: var(--display); font-size: 1.25rem; line-height: 1.3 }
.pg-guide .fortc .big b { color: var(--accent); font-size: 1.9rem; font-variant-numeric: tabular-nums }
.pg-guide .fortc .big .m { font-family: inherit; font-size: .9rem }
.pg-guide .fortc .strip { display: grid; grid-template-columns: repeat(auto-fill, minmax(62px, 1fr)); gap: 6px }
.pg-guide .fortc .strip .d { display: flex; flex-direction: column; align-items: center; padding: 6px 2px; border-radius: 8px; border: 1px solid var(--line); background: var(--chip) }
.pg-guide .fortc .strip .dt { font-size: .75rem; color: var(--muted) }
.pg-guide .fortc .strip .n { font-size: 1.35rem; font-weight: 700; font-variant-numeric: tabular-nums; line-height: 1.2 }
.pg-guide .fortc .strip .st { font-size: .7rem; color: var(--muted) }
.pg-guide .fortc .strip .c3 { border-color: var(--done); background: color-mix(in srgb, var(--done) 16%, var(--surface)) }
.pg-guide .fortc .strip .c3 .n { color: var(--done) }
.pg-guide .fortc .strip .c1 .n { color: var(--muted) }
.pg-guide .fortc .span { flex-direction: row; align-items: center; gap: 8px; max-width: 260px }
.pg-guide .fortc .span select { width: auto }
.pg-guide .fortc .warn { color: var(--warn) }
.pg-guide .fortc .chips { display: flex; flex-wrap: wrap; gap: 6px }
.pg-guide .fortc .chip { font: inherit; font-size: .85rem; padding: 4px 10px; border-radius: 999px; border: 1px solid var(--line); background: var(--chip); color: var(--fg); cursor: pointer; font-variant-numeric: tabular-nums }
.pg-guide .fortc p { margin: 0 }
@media (max-width:700px){
.pg-guide .fortc table { display: table; border: 1px solid var(--line); background: var(--surface) }
.pg-guide .fortc thead { display: table-header-group }
.pg-guide .fortc tbody { display: table-row-group }
.pg-guide .fortc tr { display: table-row; border: 0; border-radius: 0; margin: 0; padding: 0; background: none }
.pg-guide .fortc td, .pg-guide .fortc th { display: table-cell; padding: 6px 10px; border-top: 1px solid var(--line) }
}
</style>
