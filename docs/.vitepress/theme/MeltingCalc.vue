<script setup lang="ts">
// Item Melting helper: the player types the score the Melting window shows for each item, and this picks the
// set that reaches the chosen box grade with the fewest points to spare (picker and grade table: melting.ts).
// The list and settings are saved in localStorage under KEY (synced across devices when logged in).
// Name suggestions: docs/public/data/melting-items.json, the equipment the KR files let you melt, with LifeTO names:
// [name, required level, lowest possible score (0 slots, +0, quality 0, not cash)].
import { computed, onMounted, ref, watch } from 'vue'
import { withBase } from 'vitepress'
import { FEE, GRADES, MAX_ITEMS, gradeFor, pickBatch } from './melting'

const KEY = 'melting-calc-v1'

interface Item { on: boolean; name: string; score: number | null; cost: number | null }

const items = ref<Item[]>([])
const grade = ref(4)
const count = ref(MAX_ITEMS)
const paste = ref('')

type Known = [string, number, number]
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

const whole = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : null)

onMounted(() => {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null')
    if (s && Array.isArray(s.items)) {
      items.value = s.items.map((x: Item) => ({ on: x.on !== false, name: String(x.name || ''), score: whole(x.score), cost: whole(x.cost) }))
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

function addRow() { items.value.push({ on: true, name: '', score: null, cost: null }) }
function remove(i: number) { items.value.splice(i, 1); if (!items.value.length) addRow() }
function clearAll() { items.value = []; addRow() }

// One item per line: name, score, then cost if known, e.g. "Chaos Stick 114" or "Chaos Stick, 114, 50000"
function addPasted() {
  const rows = paste.value.split('\n').map((l) => l.trim()).filter(Boolean)
  const added: Item[] = []
  for (const l of rows) {
    const m = /^(.*?)[\s,]*(\d+)(?:[\s,]+(\d+))?$/.exec(l)
    if (!m) continue
    added.push({ on: true, name: m[1].replace(/[\s,]+$/, ''), score: +m[2], cost: m[3] ? +m[3] : null })
  }
  if (!added.length) return
  items.value = [...items.value.filter((x) => x.name || x.score != null || x.cost != null), ...added]
  paste.value = ''
}

const target = computed(() => GRADES.find((g) => g.grade === grade.value)!)
const label = (it: Item, i: number) => it.name.trim() || `ชิ้นที่ ${i + 1}`
const pool = computed(() => items.value.map((it, i) => ({ it, i })).filter(({ it }) => it.on && whole(it.score) != null))
const noScore = computed(() => items.value.map((it, i) => ({ it, i })).filter(({ it }) => it.on && whole(it.score) == null && (it.name.trim() || it.cost != null)))

const result = computed(() => {
  const p = pool.value
  if (p.length < count.value) return null
  const r = pickBatch(p.map(({ it }) => it.score as number), p.map(({ it }) => whole(it.cost)), count.value, target.value.min, target.value.max)
  const rows = (sel: number[]) => sel.map((j) => p[j])
  return {
    hit: r.hit && { ...r.hit, rows: rows(r.hit.sel) },
    below: r.below && { ...r.below, rows: rows(r.below.sel), grade: gradeFor(r.below.total) },
    useCost: r.useCost,
  }
})

const fmt = (n: number) => n.toLocaleString('en-US')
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
          <input v-model="it.name" :placeholder="`ชิ้นที่ ${i + 1}`" aria-label="ชื่อ" list="melt-known" autocomplete="off" :title="knownOf(it) ? `Lv ${knownOf(it)![1]} · แต้มขั้นต่ำ ${knownOf(it)![2]}` : undefined" @focus="active = i" />
          <input v-model.number="it.score" type="number" min="0" step="1" inputmode="numeric" :placeholder="knownOf(it) ? `≥ ${knownOf(it)![2]}` : 'แต้ม'" aria-label="แต้ม" />
          <input v-model.number="it.cost" type="number" min="0" step="1" inputmode="numeric" placeholder="ไม่ใส่ก็ได้" aria-label="ราคา" />
          <button type="button" class="x" title="ลบ" @click="remove(i)">ลบ</button>
        </div>
      </div>
      <datalist id="melt-known">
        <option v-for="k in suggest" :key="k[0]" :value="k[0]">Lv {{ k[1] }} · แต้มขั้นต่ำ {{ k[2] }}</option>
      </datalist>
      <button type="button" class="btn ghost" @click="addRow">+ เพิ่มชิ้น</button>
      <details class="paste">
        <summary>วางทีละหลายชิ้น</summary>
        <p class="m">บรรทัดละชิ้น: ชื่อ แต้ม แล้วตามด้วยราคาถ้ามี เช่น <code>Chaos Stick 114</code> หรือ <code>Chaos Stick, 114, 50000</code></p>
        <textarea v-model="paste" rows="5" placeholder="Chaos Stinger Gun 163&#10;Chaos Stick 114&#10;Altiverse Spiritual Staff 249"></textarea>
        <button type="button" class="btn ghost" :disabled="!paste.trim()" @click="addPasted">เพิ่มเข้ารายการ</button>
      </details>
      <p class="m">พิมพ์ชื่อตั้งแต่ 2 ตัวอักษรจะมีชื่ออุปกรณ์ที่หลอมได้ให้เลือก เลือกแล้วช่องแต้มจะบอกแต้มต่ำสุดที่ชิ้นนั้นได้ (0 รู ไม่ตีบวก) แต้มจริงยังต้องดูจากหน้าต่างหลอม เพราะขึ้นกับรู สเตตัส คอม และตีบวกของชิ้นนั้น</p>
      <p class="m">ติ๊ก "ใช้" ออกสำหรับชิ้นที่ยังใส่อยู่หรือไม่อยากเสีย ถ้าใส่ราคาครบทุกชิ้นที่ใช้ เวลามีหลายชุดได้แต้มเท่ากัน จะเลือกชุดที่เสียของมูลค่ารวมน้อยที่สุด</p>
    </div>

    <div class="box out" aria-live="polite">
      <p v-if="!result" class="m">ใส่แต้มให้ครบอย่างน้อย {{ count }} ชิ้นก่อน (ตอนนี้มี {{ pool.length }} ชิ้น)</p>
      <template v-else-if="result.hit">
        <div class="big">ได้ <b>{{ fmt(result.hit.total) }}</b> แต้ม <span class="m">{{ target.name }} (เกรด {{ target.grade }}) · เกินขั้นต่ำ {{ fmt(result.hit.total - target.min) }} แต้ม</span></div>
        <table>
          <thead><tr><th>ชิ้น</th><th>แต้ม</th><th v-if="result.useCost">ราคา</th></tr></thead>
          <tbody>
            <tr v-for="r in result.hit.rows" :key="r.i"><td class="nm">{{ label(r.it, r.i) }}</td><td>{{ fmt(r.it.score!) }}</td><td v-if="result.useCost">{{ fmt(r.it.cost!) }}</td></tr>
          </tbody>
        </table>
        <p class="m">
          ค่าหลอม {{ fmt(FEE * count) }} Galder <span class="m">(ชิ้นละ {{ fmt(FEE) }})</span><template v-if="result.useCost"> · มูลค่าของที่ใช้ไป {{ fmt(result.hit.cost) }}</template>
        </p>
      </template>
      <template v-else>
        <p class="warn">ไม่มีชุด {{ count }} ชิ้นที่ได้ {{ fmt(target.min) }}–{{ fmt(target.max) }} แต้ม</p>
        <template v-if="result.below">
          <p>ชุดที่ใกล้ที่สุด: <b>{{ fmt(result.below.total) }}</b> แต้ม ได้ {{ result.below.grade?.name ?? '-' }} ขาดอีก {{ fmt(target.min - result.below.total) }} แต้ม</p>
          <table>
            <thead><tr><th>ชิ้น</th><th>แต้ม</th></tr></thead>
            <tbody>
              <tr v-for="r in result.below.rows" :key="r.i"><td class="nm">{{ label(r.it, r.i) }}</td><td>{{ fmt(r.it.score!) }}</td></tr>
            </tbody>
          </table>
          <p class="m">ลองเพิ่มของที่แต้มสูงกว่านี้ หรือตีบวก/เจาะรูชิ้นที่มีอยู่ก่อนหลอม</p>
        </template>
        <p v-else class="m">ทุกชุดได้เกิน {{ fmt(target.max) }} แต้ม ใช้ของที่แต้มน้อยกว่านี้ หรือเลือกกล่องเกรดสูงขึ้น</p>
      </template>
      <p v-if="noScore.length" class="m warn">ยังไม่มีแต้ม ไม่ได้นับ: {{ noScore.map(({ it, i }) => label(it, i)).join(', ') }}</p>
    </div>
  </div>
</template>

<style>
.pg-guide .meltc .list { display: flex; flex-direction: column; gap: 6px }
.pg-guide .meltc .hd, .pg-guide .meltc .it { display: grid; grid-template-columns: 28px minmax(0, 2.4fr) minmax(0, 1fr) minmax(0, 1.2fr) auto; gap: 8px; align-items: center }
.pg-guide .meltc .hd { font-size: .82rem; color: var(--muted); font-weight: 600 }
.pg-guide .meltc .it input[type=checkbox] { width: 18px; height: 18px; padding: 0; accent-color: var(--accent) }
.pg-guide .meltc .it.off input:not([type=checkbox]) { opacity: .5 }
.pg-guide .meltc .paste summary { cursor: pointer; color: var(--accent) }
.pg-guide .meltc .paste > * + * { margin-top: 8px }
.pg-guide .meltc textarea { font: inherit; padding: 8px 10px; border: 1px solid var(--line); border-radius: 8px; background: var(--bg, var(--surface)); color: var(--fg); width: 100% }
.pg-guide .meltc code { font-size: .85em; background: var(--chip); padding: 1px 5px; border-radius: 4px }
@media (max-width:640px){
.pg-guide .meltc .hd { display: none }
.pg-guide .meltc .it { grid-template-columns: 24px minmax(0, 1fr) 76px auto; grid-template-areas: "c n s x" ". p p ." }
.pg-guide .meltc .it > :nth-child(1) { grid-area: c }
.pg-guide .meltc .it > :nth-child(2) { grid-area: n }
.pg-guide .meltc .it > :nth-child(3) { grid-area: s }
.pg-guide .meltc .it > :nth-child(4) { grid-area: p }
.pg-guide .meltc .it > :nth-child(5) { grid-area: x }
}
</style>
