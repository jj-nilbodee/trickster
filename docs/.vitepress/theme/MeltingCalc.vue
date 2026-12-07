<script setup lang="ts">
// Item Melting helper: the player types the score the Melting window shows for each item, and this picks the
// set that reaches the chosen box grade with the fewest points to spare (picker and grade table: melting.ts).
// The list and settings are saved in localStorage under KEY (synced across devices when logged in).
// Name suggestions: docs/public/data/melting-items.json, the equipment the KR files let you melt, with LifeTO names:
// [name, required level, RefineIndex, 1 if cash, fewest slots it drops with, 1 if its stat quality is always 0].
// RefineIndex -1: several items share the name with different score inputs, so no score hints for it.
// Stat quality is always 0 when none of the item's random stats has both ends of its range above 10 (most Chaos and
// Requiem weapons); then the score is fixed by slots and refine level until the item is compounded.
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { withBase } from 'vitepress'
import { FEE, GRADES, MAX_ITEMS, gapFixes, gradeFor, itemScore, planMax } from './melting'

const KEY = 'melting-calc-v1'

interface Item { on: boolean; name: string; score: number | null; cost: number | null; plus: number }

const items = ref<Item[]>([])
const grade = ref(4)
const count = ref(MAX_ITEMS)
const paste = ref('')

type Known = [string, number, number, number, number, number]
const known = ref<Known[]>([])
const byName = computed(() => new Map(known.value.map((k) => [k[0].toLowerCase(), k])))
const active = ref(-1)
// Up to 20 names for the row being typed in: names starting with the text first, then names containing it
const suggest = computed(() => {
  const q = (items.value[active.value]?.name || '').trim().toLowerCase()
  if (q.length < 2) return []
  const starts: Known[] = [], has: Known[] = []
  for (const k of known.value) {
    const n = k[0].toLowerCase()
    if (n.startsWith(q)) starts.push(k)
    else if (has.length < 20 && n.includes(q)) has.push(k)
    if (starts.length >= 20) break
  }
  return [...starts, ...has].slice(0, 20)
})
const knownOf = (it: Item) => byName.value.get(it.name.trim().toLowerCase())
const lowOf = (k: Known) => itemScore(k[2], k[4], 0, 0, 0, k[3])
const SLOTS = [0, 1, 2, 3, 4]
const PLUS = Array.from({ length: 14 }, (_, i) => i)
// Scores of a known item without compound, for each slot count from the fewest it drops with, at the row's refine level.
// hi is the score at full stat quality, for items whose stats count.
const hints = computed(() => items.value.map((it) => {
  const k = knownOf(it)
  if (!k || k[2] < 0) return null
  const [, , ri, cash, sMin, fixed] = k
  return {
    fixed: !!fixed,
    low: lowOf(k),
    rows: SLOTS.filter((s) => s >= sMin).map((s) => ({ s, lo: itemScore(ri, s, 0, 0, it.plus, cash), hi: itemScore(ri, s, 0, 100, it.plus, cash) })),
  }
}))

const whole = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : null)

onMounted(() => {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null')
    if (s && Array.isArray(s.items)) {
      items.value = s.items.map((x: Item) => ({ on: x.on !== false, name: String(x.name || ''), score: whole(x.score), cost: whole(x.cost), plus: whole(x.plus) ?? 0 }))
    }
    if (s && GRADES.some((g) => g.grade === s.grade)) grade.value = s.grade
    if (s && s.count >= 1 && s.count <= MAX_ITEMS) count.value = s.count
  } catch {}
  if (!items.value.length) addRow()
  fetch(withBase('/data/melting-items.json')).then((r) => r.json()).then((d) => { known.value = d }).catch(() => {})
})
watch([items, grade, count], () => {
  try { localStorage.setItem(KEY, JSON.stringify({ items: items.value, grade: grade.value, count: count.value })) } catch {}
}, { deep: true })

function addRow() { items.value.push({ on: true, name: '', score: null, cost: null, plus: 0 }) }
function remove(i: number) { items.value.splice(i, 1); if (!items.value.length) addRow() }
function clearAll() { items.value = []; addRow() }

// One item per line: name, score, then cost if known, e.g. "Chaos Stick 114" or "Chaos Stick, 114, 50000"
function addPasted() {
  const rows = paste.value.split('\n').map((l) => l.trim()).filter(Boolean)
  const added: Item[] = []
  for (const l of rows) {
    const m = /^(.*?)[\s,]*(\d+)(?:[\s,]+(\d+))?$/.exec(l)
    if (!m) continue
    added.push({ on: true, name: m[1].replace(/[\s,]+$/, ''), score: +m[2], cost: m[3] ? +m[3] : null, plus: 0 })
  }
  if (!added.length) return
  items.value = [...items.value.filter((x) => x.name || x.score != null || x.cost != null), ...added]
  paste.value = ''
}

const target = computed(() => GRADES.find((g) => g.grade === grade.value)!)
const label = (it: Item, i: number) => it.name.trim() || `ชิ้นที่ ${i + 1}`
const pool = computed(() => items.value.map((it, i) => ({ it, i })).filter(({ it }) => it.on && whole(it.score) != null))
const noScore = computed(() => items.value.map((it, i) => ({ it, i })).filter(({ it }) => it.on && whole(it.score) == null && (it.name.trim() || it.cost != null)))

// Planning runs in melting.worker.ts. `shown` is the latest answer together with the pool it was worked out from,
// so its rounds map back to the right rows; it stays on screen while a newer request runs. Answers to older
// requests are dropped, and a worker still busy with one is replaced.
type Plan = ReturnType<typeof planMax>
type Pool = typeof pool.value
type Cmp = { grade: number; n: number; proven: boolean }
const shown = ref<{ p: Pool; main: Plan; cmp: Cmp[] | null } | null>(null)
const busy = ref(false)
const cmpOpen = ref(false)
let worker: Worker | null = null
let pending: { id: number; p: Pool } | null = null
let nextId = 0
let lastKey = ''

function plan() {
  const p = pool.value
  const scores = p.map(({ it }) => it.score as number), costs = p.map(({ it }) => whole(it.cost))
  const key = JSON.stringify([scores, costs, count.value, grade.value, cmpOpen.value])
  if (key === lastKey) return
  lastKey = key
  if (busy.value && worker) { worker.terminate(); worker = null }
  if (p.length < count.value) { shown.value = null; pending = null; busy.value = false; return }
  if (!worker) {
    worker = new Worker(new URL('./melting.worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = (e: MessageEvent) => {
      if (!pending || e.data.id !== pending.id) return
      if (e.data.main) { shown.value = { p: pending.p, main: e.data.main, cmp: null }; busy.value = cmpOpen.value }
      if (e.data.cmp && shown.value) { shown.value = { ...shown.value, cmp: e.data.cmp }; busy.value = false }
    }
  }
  pending = { id: ++nextId, p }
  busy.value = true
  const { min, max } = target.value
  worker.postMessage({ id: pending.id, scores, costs, count: count.value, grade: grade.value, min, max, compare: cmpOpen.value })
}
watch([pool, count, grade, cmpOpen], plan)
onUnmounted(() => worker?.terminate())

const result = computed(() => {
  const j = shown.value
  if (!j) return null
  const { min, max } = target.value
  const rows = (sel: number[]) => sel.map((k) => j.p[k])
  const m = j.main
  const below = m.below && { ...m.below, rows: rows(m.below.sel), grade: gradeFor(m.below.total) }
  const fix = below && gapFixes(below.rows.map((r) => r.it.score as number), min, max)
  return {
    rounds: m.rounds.map((r) => ({ ...r, rows: rows(r.sel) })),
    rest: rows(m.rest),
    below,
    fix: fix && { ...fix, swapRow: below!.rows[fix.swap.at] },
    useCost: m.useCost,
    proven: m.proven,
  }
})
const spent = computed(() => (result.value?.rounds || []).reduce((a, r) => a + r.cost, 0))

// Every grade side by side, worked out only while the comparison is open
const compare = computed(() => (shown.value?.cmp || []).map((c) => {
  const g = GRADES[c.grade - 1]
  return { g, n: c.n, proven: c.proven, alti: (c.n * g.alti) / 100, req: (c.n * g.req) / 100 }
}))

const fmt = (n: number) => n.toLocaleString('en-US')
const fmt1 = (n: number) => (n ? n.toFixed(1) : '–')
</script>

<template>
  <div class="fortc meltc">
    <div class="box form">
      <div class="row2">
        <label>
          <span class="l">อยากได้กล่อง</span>
          <select v-model.number="grade">
            <option v-for="g in GRADES" :key="g.grade" :value="g.grade">เกรด {{ g.grade }} · {{ fmt(g.min) }}–{{ fmt(g.max) }}</option>
          </select>
        </label>
        <label>
          <span class="l">ใส่หลอมกี่ชิ้น</span>
          <select v-model.number="count">
            <option v-for="n in MAX_ITEMS" :key="n" :value="n">{{ n }} ชิ้น</option>
          </select>
        </label>
      </div>
    </div>

    <div class="box form">
      <div class="top">
        <div class="h">ของที่จะเอาไปหลอม <span class="m">ใส่แต้มที่หน้าต่าง Item Melting แสดงตอนวางของชิ้นนั้น</span></div>
        <button type="button" class="x" @click="clearAll">ล้างทั้งหมด</button>
      </div>
      <div class="list">
        <div class="hd" aria-hidden="true"><span>ใช้</span><span>ชื่อ</span><span>แต้ม</span><span>ราคา/มูลค่า</span><span></span></div>
        <div v-for="(it, i) in items" :key="i" class="it" :class="{ off: !it.on }">
          <input v-model="it.on" type="checkbox" :aria-label="`ใช้ ${label(it, i)}`" />
          <input v-model="it.name" :placeholder="`ชิ้นที่ ${i + 1}`" aria-label="ชื่อ" list="melt-known" autocomplete="off" :title="hints[i] ? `Lv ${knownOf(it)![1]} · แต้มขั้นต่ำ ${hints[i]!.low}` : undefined" @focus="active = i" />
          <input v-model.number="it.score" type="number" min="0" step="1" inputmode="numeric" :placeholder="hints[i] ? `≥ ${hints[i]!.low}` : 'แต้ม'" aria-label="แต้ม" />
          <input v-model.number="it.cost" type="number" min="0" step="1" inputmode="numeric" placeholder="ไม่ใส่ก็ได้" aria-label="ราคา" />
          <button type="button" class="x" title="ลบ" @click="remove(i)">ลบ</button>
          <div v-if="hints[i]" class="hint">
            <label class="pl">ไม่คอม · ตีบวก <select v-model.number="it.plus" aria-label="ตีบวก"><option v-for="p in PLUS" :key="p" :value="p">+{{ p }}</option></select></label>
            <template v-if="hints[i]!.fixed">
              <button v-for="h in hints[i]!.rows" :key="h.s" type="button" class="chip" :class="{ on: it.score === h.lo }" :title="`ใส่ ${h.lo} แต้ม`" @click="it.score = h.lo">{{ h.s }} รู = {{ h.lo }}</button>
            </template>
            <template v-else>
              <span v-for="h in hints[i]!.rows" :key="h.s" class="chip ro">{{ h.s }} รู {{ h.lo }}–{{ h.hi }}</span>
              <span class="m">ขึ้นกับสเตตัสของชิ้นนั้น</span>
            </template>
          </div>
        </div>
      </div>
      <datalist id="melt-known">
        <option v-for="k in suggest" :key="k[0]" :value="k[0]">Lv {{ k[1] }}<template v-if="k[2] >= 0"> · แต้มขั้นต่ำ {{ lowOf(k) }}</template></option>
      </datalist>
      <button type="button" class="btn ghost" @click="addRow">+ เพิ่มชิ้น</button>
      <details class="paste">
        <summary>วางทีละหลายชิ้น</summary>
        <p class="m">บรรทัดละชิ้น: ชื่อ แต้ม แล้วตามด้วยราคาถ้ามี เช่น <code>Chaos Stick 114</code> หรือ <code>Chaos Stick, 114, 50000</code></p>
        <textarea v-model="paste" rows="5" placeholder="Chaos Stinger Gun 163&#10;Chaos Stick 114&#10;Altiverse Spiritual Staff 249"></textarea>
        <button type="button" class="btn ghost" :disabled="!paste.trim()" @click="addPasted">เพิ่มเข้ารายการ</button>
      </details>
      <p class="m">พิมพ์ชื่อตั้งแต่ 2 ตัวอักษรจะมีชื่ออุปกรณ์ที่หลอมได้ให้เลือก เลือกแล้วใต้ชื่อจะมีแต้มตามจำนวนรูและตีบวกที่เลือก (ยังไม่คอม) ของที่สเตตัสไม่มีผลกับแต้ม เช่นอาวุธ Chaos และ Requiem ส่วนใหญ่ แต้มตายตัว กดจำนวนรูเพื่อใส่แต้มได้เลย ของอื่นรวมถึง Altiverse เกือบทุกชิ้นแสดงเป็นช่วง เพราะขึ้นกับสเตตัสของชิ้นนั้น ถ้าคอมแล้วหรือไม่แน่ใจ ให้ดูแต้มจากหน้าต่างหลอม</p>
      <p class="m">ติ๊ก "ใช้" ออกสำหรับชิ้นที่ยังใส่อยู่หรือไม่อยากเสีย ถ้าใส่ราคาครบทุกชิ้นที่ใช้ เวลามีหลายชุดได้แต้มเท่ากัน จะเลือกชุดที่เสียของมูลค่ารวมน้อยที่สุด</p>
    </div>

    <div class="box out" aria-live="polite">
      <p v-if="busy && result" class="m busy">กำลังคำนวณใหม่…</p>
      <p v-if="!result" class="m">{{ pool.length < count ? `ใส่แต้มให้ครบอย่างน้อย ${count} ชิ้นก่อน (ตอนนี้มี ${pool.length} ชิ้น)` : 'กำลังคำนวณ…' }}</p>
      <template v-else>
        <template v-if="result.rounds.length">
          <div class="big">หลอมได้ <b>{{ result.rounds.length }}</b> รอบ <span class="m">ได้ {{ target.name }} {{ result.rounds.length }} กล่อง · ค่าหลอมรวม {{ fmt(FEE * count * result.rounds.length) }} Galder<template v-if="result.useCost"> · มูลค่าของที่ใช้ไป {{ fmt(spent) }}</template></span></div>
          <p class="m">{{ result.proven ? 'ของชุดนี้หลอมได้มากสุดเท่านี้แล้ว' : 'ค้นไม่ทันเวลา อาจจัดได้มากกว่านี้ ลองลดจำนวนของที่ติ๊กใช้' }}</p>
          <table>
            <thead><tr><th>รอบ</th><th>ของที่ใส่</th><th>แต้มรวม</th></tr></thead>
            <tbody>
              <tr v-for="(r, k) in result.rounds" :key="k">
                <td class="nm">{{ k + 1 }}</td>
                <td><span v-for="(x, j) in r.rows" :key="x.i">{{ j ? ' · ' : '' }}{{ label(x.it, x.i) }} <span class="m">{{ fmt(x.it.score!) }}</span></span></td>
                <td class="nw">{{ fmt(r.total) }} <span class="m">(+{{ fmt(r.total - target.min) }})</span></td>
              </tr>
            </tbody>
          </table>
          <p v-if="result.rest.length" class="m">เหลือ: <span v-for="(x, j) in result.rest" :key="x.i">{{ j ? ', ' : '' }}{{ label(x.it, x.i) }} ({{ fmt(x.it.score!) }})</span></p>
        </template>
        <p v-else class="warn">ไม่มีชุด {{ count }} ชิ้นที่ได้ {{ fmt(target.min) }}–{{ fmt(target.max) }} แต้ม</p>
        <template v-if="result.below && result.fix">
          <p>{{ result.rounds.length ? 'รอบถัดไป ชุดที่ใกล้ที่สุด' : 'ชุดที่ใกล้ที่สุด' }}: <b>{{ fmt(result.below.total) }}</b> แต้ม ได้ {{ result.below.grade?.name ?? '-' }} ขาดอีก <b>{{ fmt(result.fix.gap) }}</b> แต้ม</p>
          <p class="m"><span v-for="(x, j) in result.below.rows" :key="x.i">{{ j ? ' · ' : '' }}{{ label(x.it, x.i) }} {{ fmt(x.it.score!) }}</span></p>
          <div class="fixes">
            <div class="h">ทำให้ถึงเกรด {{ target.grade }} ได้โดย</div>
            <ul>
              <li v-if="result.fix.refine">ตีบวกของในชุดนี้เพิ่มรวม <b>{{ result.fix.refine }}</b> ขั้น <span class="m">(ขั้นละ 11–12 แต้ม จะแบ่งตีหลายชิ้นก็ได้)</span></li>
              <li v-if="result.fix.slots">เจาะรูเพิ่มรวม <b>{{ result.fix.slots }}</b> รู <span class="m">(รูละ 40–41 แต้ม ใช้ Akuaregia ได้)</span></li>
              <li>หาของแต้ม <b>{{ fmt(result.fix.swap.lo) }}–{{ fmt(result.fix.swap.hi) }}</b> มาแทน {{ label(result.fix.swapRow.it, result.fix.swapRow.i) }} ({{ fmt(result.fix.swapRow.it.score!) }})</li>
            </ul>
            <p class="m">ตีบวกหรือเจาะรูแล้ว ให้ดูแต้มใหม่จากหน้าต่างหลอมอีกครั้ง</p>
          </div>
        </template>
        <p v-else-if="result.rest.length >= count" class="m">{{ result.rounds.length ? 'ของที่เหลือ' : '' }}ทุกชุดได้เกิน {{ fmt(target.max) }} แต้ม ใช้ของที่แต้มน้อยกว่านี้ หรือเลือกกล่องเกรดสูงขึ้น</p>
      </template>
      <p v-if="noScore.length" class="m warn">ยังไม่มีแต้ม ไม่ได้นับ: {{ noScore.map(({ it, i }) => label(it, i)).join(', ') }}</p>
    </div>

    <details class="box cmp" @toggle="cmpOpen = ($event.target as HTMLDetailsElement).open">
      <summary><b>เทียบทุกเกรด</b> <span class="m">ของชุดนี้หลอมเกรดไหนได้กี่กล่อง</span></summary>
      <p v-if="pool.length < count" class="m">ใส่แต้มให้ครบอย่างน้อย {{ count }} ชิ้นก่อน</p>
      <p v-else-if="!compare.length" class="m">กำลังคำนวณทุกเกรด…</p>
      <template v-else>
        <table>
          <thead><tr><th>เกรด</th><th>หลอมได้</th><th>ค่าหลอม</th><th>กล่อง Altiverse เฉลี่ย</th><th>กล่อง Requiem เฉลี่ย</th><th></th></tr></thead>
          <tbody>
            <tr v-for="r in compare" :key="r.g.grade" :class="{ cur: r.g.grade === grade }">
              <td class="nm" data-l="เกรด">{{ r.g.grade }} <span class="m">{{ fmt(r.g.min) }}–{{ fmt(r.g.max) }}</span></td>
              <td class="nw" data-l="หลอมได้">{{ r.n }} กล่อง<template v-if="!r.proven"> ขึ้นไป</template></td>
              <td class="nw" data-l="ค่าหลอม">{{ r.n ? fmt(r.n * count * FEE) : '–' }}</td>
              <td class="nw" data-l="Altiverse เฉลี่ย">{{ fmt1(r.alti) }}</td>
              <td class="nw" data-l="Requiem เฉลี่ย">{{ fmt1(r.req) }}</td>
              <td><button v-if="r.n && r.g.grade !== grade" type="button" class="x" @click="grade = r.g.grade">ใช้เกรดนี้</button></td>
            </tr>
          </tbody>
        </table>
        <p class="m">ค่าเฉลี่ย = จำนวนกล่อง × โอกาสต่อกล่องจากไฟล์เกาหลี (ดู <a href="#compare">หลอมเกรดไหนดี</a>) แต่ละเกรดนับแยกกัน ของชุดเดียวกันหลอมได้แค่เกรดเดียว</p>
      </template>
    </details>
  </div>
</template>

<style>
.pg-guide .meltc .list { display: flex; flex-direction: column; gap: 6px }
.pg-guide .meltc .hd, .pg-guide .meltc .it { display: grid; grid-template-columns: 28px minmax(0, 2.4fr) minmax(0, 1fr) minmax(0, 1.2fr) auto; gap: 8px; align-items: center }
.pg-guide .meltc .fixes { border-left: 3px solid var(--accent); padding-left: 12px }
.pg-guide .meltc .fixes ul { margin: 4px 0; padding-left: 20px }
.pg-guide .meltc .cmp > summary { cursor: pointer }
.pg-guide .meltc .cmp[open] > summary { margin-bottom: 8px }
.pg-guide .meltc .cmp > * + p { margin-top: 6px }
.pg-guide .meltc .cmp tr.cur td { background: color-mix(in srgb, var(--accent) 12%, var(--surface)) }
.pg-guide .meltc .hd { font-size: .82rem; color: var(--muted); font-weight: 600 }
.pg-guide .meltc .it input[type=checkbox] { width: 18px; height: 18px; padding: 0; accent-color: var(--accent) }
.pg-guide .meltc .it.off input:not([type=checkbox]) { opacity: .5 }
.pg-guide .meltc .paste summary { cursor: pointer; color: var(--accent) }
.pg-guide .meltc .paste > * + * { margin-top: 8px }
.pg-guide .meltc textarea { font: inherit; padding: 8px 10px; border: 1px solid var(--line); border-radius: 8px; background: var(--bg, var(--surface)); color: var(--fg); width: 100% }
.pg-guide .meltc code { font-size: .85em; background: var(--chip); padding: 1px 5px; border-radius: 4px }
.pg-guide .meltc .it .hint { grid-column: 1 / -1; display: flex; flex-wrap: wrap; gap: 6px; align-items: center; padding: 0 0 4px 36px; font-size: .85rem }
.pg-guide .meltc .it .hint .pl { flex-direction: row; align-items: center; gap: 6px; color: var(--muted) }
.pg-guide .meltc .it .hint select { width: auto; padding: 2px 6px }
.pg-guide .meltc .it .hint .chip { font-size: .8rem; padding: 2px 9px }
.pg-guide .meltc .it .hint .chip.on { border-color: var(--accent); color: var(--accent) }
.pg-guide .meltc .it .hint .chip.ro { cursor: default }
@media (max-width:640px){
.pg-guide .meltc .hd { display: none }
.pg-guide .meltc .it .hint { padding-left: 0 }
.pg-guide .meltc .it { grid-template-columns: 24px minmax(0, 1fr) 76px auto; grid-template-areas: "c n s x" ". p p ." }
.pg-guide .meltc .it > :nth-child(1) { grid-area: c }
.pg-guide .meltc .it > :nth-child(2) { grid-area: n }
.pg-guide .meltc .it > :nth-child(3) { grid-area: s }
.pg-guide .meltc .it > :nth-child(4) { grid-area: p }
.pg-guide .meltc .it > :nth-child(5) { grid-area: x }
}
</style>
