<script setup lang="ts">
// Card book checklist: for each of the 239 cards, how far it is (not placed, placed, 1★, 2★, 3★),
// how many copies are still needed for the chosen goal, and the deck/accumulated-star totals.
// Progress is saved in localStorage under KEY; sync.ts sends keys ending in -v1 to the account when logged in.
// The game's own card book can be imported: card-book-read.js (a listen-only console script for the game tab) opens
// this page with #import=<json>, or its copied text can be pasted. JSON: {v:1, t, n, c: {"<card name>": [level, spare]}}
// where level is 0 not in book .. 4 = 3★ (the game sends -1..3) and spare is copies of that card in the bag.
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { CARDS, COPIES, DECKS, TYPES } from './card-book'

const KEY = 'card-book-v1'
const BAG = 'card-book-bag-v1' // {t: import time, s: {card key: spare copies in the bag}}
const UI = 'tt-card-book-ui' // goal, grouping, filters: per device, not synced

type Card = { n: string; t: number; k: string; d: string }
const deckOf: Record<string, string> = {}
DECKS.forEach(([n, cs]) => cs.forEach(c => (deckOf[c] = n)))
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
const cards: Card[] = CARDS.map(([n, t]) => ({ n, t, k: slug(n), d: deckOf[n] || '' }))
const byName: Record<string, Card> = Object.fromEntries(cards.map(c => [c.n, c]))

// Level per card key: 0 not placed, 1 placed (no star), 2 = 1★, 3 = 2★, 4 = 3★
const lv = reactive<Record<string, number>>({})
const goal = ref(2) // level to aim for
const group = ref<'type' | 'deck'>('type')
const ft = ref(-1)
const hide = ref(false)
const q = ref('')
const ready = ref(false)
const bag = reactive<Record<string, number>>({})
const bagAt = ref(0)
const canOnly = ref(false)
const note = ref<{ text: string; undo?: Record<string, number>; warn?: string } | null>(null)
const paste = ref('')

const LEVELS = ['ลง', '1★', '2★', '3★']
const GOALS = [[1, 'ลงสมุด'], [2, '1 ดาว'], [3, '2 ดาว'], [4, '3 ดาว']] as const
const level = (c: Card) => lv[c.k] || 0
const stars = (c: Card) => Math.max(0, level(c) - 1)
/** Copies still needed to bring this card from its level to the goal. */
const need = (c: Card) => {
  const l = level(c), g = goal.value
  if (l >= g) return 0
  return COPIES[c.t][g - 1] - (l ? COPIES[c.t][l - 1] : 0)
}
const reached = (c: Card) => level(c) >= goal.value
const spare = (c: Card) => bag[c.k] || 0
/** Copies to go from the current level to the next one (0 when already 3★). */
const next = (c: Card) => { const l = level(c); return l >= 4 ? 0 : COPIES[c.t][l] - (l ? COPIES[c.t][l - 1] : 0) }
/** The bag already holds what the next step needs: place it, or add a star. */
const ready1 = (c: Card) => bagAt.value > 0 && next(c) > 0 && spare(c) >= next(c)
const short = (c: Card) => Math.max(0, need(c) - spare(c))

function set(c: Card, l: number) {
  const v = level(c) === l ? l - 1 : l // tapping the current level steps it back one
  if (v > 0) lv[c.k] = v
  else delete lv[c.k]
}

const total = computed(() => {
  let placed = 0, st = 0, left = 0, done = 0, miss = 0, up = 0
  for (const c of cards) {
    if (level(c)) placed++
    if (c.d) st += stars(c)
    left += need(c)
    miss += short(c)
    if (reached(c)) done++
    if (ready1(c)) up++
  }
  return { placed, st, left, done, miss, up }
})
const byType = computed(() => TYPES.map((_, i) => {
  const cs = cards.filter(c => c.t === i)
  return { done: cs.filter(reached).length, n: cs.length }
}))

const needle = computed(() => q.value.trim().toLowerCase())
const shown = (c: Card) =>
  (ft.value < 0 || c.t === ft.value) && !(hide.value && reached(c)) && (!canOnly.value || ready1(c)) &&
  (!needle.value || c.n.toLowerCase().includes(needle.value) || c.d.toLowerCase().includes(needle.value))

const groups = computed(() => {
  const gs: { id: string; title: string; note: string; cs: Card[] }[] =
    group.value === 'type'
      ? TYPES.map((t, i) => ({ id: 't' + i, title: t, note: '', cs: cards.filter(c => c.t === i) }))
      : DECKS.map(([n, cs], i) => ({ id: 'd' + i, title: 'เด็ค ' + n, note: '', cs: cs.map(x => byName[x]) }))
          .concat([{ id: 'nd', title: 'ไม่อยู่ในเด็ค', note: 'ไม่นับดาวสะสม', cs: cards.filter(c => !c.d) }])
  return gs.map(g => {
    const done = g.cs.filter(reached).length
    let deck = ''
    if (group.value === 'deck' && g.id !== 'nd') {
      const open = g.cs.every(c => level(c) > 0)
      deck = open ? `เปิดเด็คแล้ว · ${Math.min(...g.cs.map(stars))} ดาว` : `ลงแล้ว ${g.cs.filter(c => level(c) > 0).length}/${g.cs.length}`
    }
    return { ...g, done, deck, list: g.cs.filter(shown) }
  }).filter(g => g.list.length)
})

const fmt = (v: number) => v.toLocaleString('en-US')
const copiesLine = (t: number) => {
  const c = COPIES[t]
  return `ลง 1 · 1★ ${c[1]} · 2★ ${c[2]} · 3★ ${c[3]} ใบ`
}

const gameName = (s: string) => slug(s.replace(/ Card$/, ''))
const ALIAS: Record<string, string> = { 'thief-mole': 'theif-mole' } // game name key -> card key, for names spelled differently from the news page

function importGame(raw: string) {
  let d: any
  try { d = JSON.parse(raw.trim().replace(/^TTCARD/, '')) } catch { note.value = { text: '', warn: 'อ่านข้อมูลไม่ได้ ลองคัดลอกจากเกมใหม่อีกครั้ง' }; return }
  if (!d || typeof d.c !== 'object' || !(d.n >= 200)) { note.value = { text: '', warn: 'ข้อมูลไม่ครบ ต้องเปิดสมุดการ์ดในเกมให้โหลดครบก่อน' }; return }
  const known = new Set(cards.map(c => c.k)), got: Record<string, [number, number]> = {}, odd: string[] = []
  for (const [name, v] of Object.entries<any>(d.c)) {
    const k = ALIAS[gameName(name)] || gameName(name)
    if (!known.has(k)) { odd.push(name); continue }
    const l = Math.max(0, Math.min(4, Number(v?.[0]) || 0)), sp = Math.max(0, Number(v?.[1]) || 0)
    got[k] = [l, sp]
  }
  const undo = { ...lv }
  for (const c of cards) {
    const [l, sp] = got[c.k] || [0, 0]
    if (l) lv[c.k] = l; else delete lv[c.k]
    if (sp) bag[c.k] = sp; else delete bag[c.k]
  }
  bagAt.value = Number(d.t) || Date.now()
  saveBag()
  const placed = Object.values(got).filter(x => x[0] > 0).length
  note.value = { text: `นำเข้าจากเกมแล้ว · ลงสมุด ${placed} ใบ`, undo, warn: odd.length ? 'ชื่อที่ไม่รู้จัก: ' + odd.join(', ') : '' }
}
function undoImport() {
  const u = note.value?.undo
  if (!u) return
  for (const c of cards) { if (u[c.k]) lv[c.k] = u[c.k]; else delete lv[c.k] }
  note.value = { text: 'ย้อนกลับเป็นที่ติ๊กไว้เดิมแล้ว' }
}
const copied = ref(false)
async function copyCode() {
  try { await navigator.clipboard.writeText(await (await fetch('/card-book-read.js')).text()); copied.value = true; setTimeout(() => (copied.value = false), 3000) } catch {}
}
function saveBag() { try { localStorage.setItem(BAG, JSON.stringify({ t: bagAt.value, s: bag })) } catch {} }
const bagDate = computed(() => bagAt.value ? new Date(bagAt.value).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' }) : '')

onMounted(() => {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || '{}')
    for (const c of cards) if (saved[c.k] >= 1 && saved[c.k] <= 4) lv[c.k] = saved[c.k]
  } catch {}
  try {
    const u = JSON.parse(localStorage.getItem(UI) || '{}')
    if (u.goal >= 1 && u.goal <= 4) goal.value = u.goal
    if (u.group === 'deck') group.value = 'deck'
    hide.value = !!u.hide
  } catch {}
  try {
    const b = JSON.parse(localStorage.getItem(BAG) || '{}')
    for (const c of cards) if (b.s?.[c.k] > 0) bag[c.k] = b.s[c.k]
    bagAt.value = Number(b.t) || 0
  } catch {}
  ready.value = true
  watch(lv, () => { try { localStorage.setItem(KEY, JSON.stringify(lv)) } catch {} }, { deep: true })
  watch([goal, group, hide], () => {
    try { localStorage.setItem(UI, JSON.stringify({ goal: goal.value, group: group.value, hide: hide.value })) } catch {}
  })
  const m = /^#import=(.+)$/.exec(location.hash)
  if (m) {
    try { importGame(decodeURIComponent(m[1])) } catch { note.value = { text: '', warn: 'อ่านข้อมูลไม่ได้' } }
    history.replaceState(history.state, '', location.pathname + location.search)
  }
})
</script>

<template>
  <div class="cardbook">
    <div class="sum">
      <div><b>{{ total.placed }}<small>/239</small></b><span>ลงสมุดแล้ว</span></div>
      <div><b>{{ total.st }}<small>/687</small></b><span>ดาวสะสม</span></div>
      <div><b>{{ fmt(total.left) }}</b><span>การ์ดที่ยังต้องใช้ถึง {{ GOALS[goal - 1][1] }} (ใบ)</span></div>
      <div v-if="bagAt"><b>{{ fmt(total.miss) }}</b><span>ยังต้องหาเพิ่ม หักใบในกระเป๋าแล้ว</span></div>
    </div>
    <p v-if="note" class="note" role="status">{{ note.text }}<button v-if="note.undo" type="button" class="c" @click="undoImport">ย้อนกลับ</button><span v-if="note.warn" class="warn">{{ note.warn }}</span></p>
    <details class="imp">
      <summary>ดึงข้อมูลจากเกม<span v-if="bagAt" class="m"> · ล่าสุด {{ bagDate }}</span></summary>
      <ol>
        <li>เปิดเกมในเบราว์เซอร์ กด F12 ไปที่ Console แล้ววางโค้ด <button type="button" class="c" @click="copyCode">{{ copied ? 'คัดลอกแล้ว' : 'คัดลอกโค้ด' }}</button> <a href="/card-book-read.js" target="_blank">ดูโค้ด</a> (ครั้งแรกอาจต้องพิมพ์ allow pasting ก่อน)</li>
        <li>ไปคุยกับ Stylist Noir แล้วเปิดสมุดการ์ด รอจนขึ้นว่าได้สมุดการ์ดแล้ว</li>
        <li>กด F9 หน้านี้จะเปิดขึ้นมาพร้อมข้อมูลทุกใบ ถ้าเบราว์เซอร์บล็อกหน้าต่างใหม่ ข้อมูลจะถูกคัดลอกไว้ ให้วางในช่องด้านล่าง</li>
      </ol>
      <p class="m">โค้ดแค่อ่านข้อมูลที่เกมส่งมาตอนเปิดสมุด ไม่ส่งหรือกดอะไรในเกม ดึงแล้วระดับของทุกใบจะเปลี่ยนตามในเกม และนับใบซ้ำในกระเป๋าให้ด้วย</p>
      <div class="row"><textarea v-model="paste" rows="2" placeholder="วางข้อมูลที่คัดลอกจากเกม (ขึ้นต้นด้วย TTCARD)" aria-label="ข้อมูลจากเกม"></textarea><button type="button" class="c on" :disabled="!paste.trim()" @click="importGame(paste); paste = ''">นำเข้า</button></div>
    </details>
    <div class="meter"><i :style="{ width: (total.done / 239 * 100) + '%' }"></i></div>

    <div class="ctl">
      <div class="grp" role="group" aria-label="เป้าหมาย">
        <span class="lb">เป้าหมาย</span>
        <button v-for="[g, t] in GOALS" :key="g" type="button" class="c" :class="{ on: goal === g }" :aria-pressed="goal === g" @click="goal = g">{{ t }}</button>
      </div>
      <div class="grp" role="group" aria-label="ชนิดการ์ด">
        <button type="button" class="c" :class="{ on: ft < 0 }" :aria-pressed="ft < 0" @click="ft = -1">ทุกชนิด <span class="m">{{ total.done }}/239</span></button>
        <button v-for="(t, i) in TYPES" :key="t" type="button" class="c" :class="{ on: ft === i }" :aria-pressed="ft === i" @click="ft = i">{{ t }} <span class="m">{{ byType[i].done }}/{{ byType[i].n }}</span></button>
      </div>
      <div class="row">
        <input v-model="q" class="search" type="search" placeholder="ค้นชื่อการ์ดหรือเด็ค" aria-label="ค้นชื่อการ์ดหรือเด็ค" />
        <div class="grp" role="group" aria-label="จัดกลุ่ม">
          <button type="button" class="c" :class="{ on: group === 'type' }" :aria-pressed="group === 'type'" @click="group = 'type'">ตามชนิด</button>
          <button type="button" class="c" :class="{ on: group === 'deck' }" :aria-pressed="group === 'deck'" @click="group = 'deck'">ตามเด็ค</button>
        </div>
        <label class="hide"><input v-model="hide" type="checkbox" /> ซ่อนใบที่ถึงเป้าแล้ว</label>
        <label v-if="bagAt" class="hide"><input v-model="canOnly" type="checkbox" /> เฉพาะใบที่ลงหรืออัพได้เลย ({{ total.up }})</label>
      </div>
    </div>

    <p v-if="!ready" class="m">กำลังโหลด…</p>
    <p v-else-if="!groups.length" class="m">ไม่มีการ์ดที่ตรงกับที่เลือก</p>
    <section v-for="g in groups" :key="g.id">
      <h2>{{ g.title }} <span class="cnt" :class="{ full: g.done === g.cs.length }">{{ g.done }}/{{ g.cs.length }}</span>
        <span v-if="g.deck" class="cnt">{{ g.deck }}</span>
        <span v-if="g.note" class="cnt">{{ g.note }}</span>
        <span v-if="group === 'type'" class="cnt">{{ copiesLine(Number(g.id.slice(1))) }}</span>
      </h2>
      <ul>
        <li v-for="c in g.list" :key="c.k" :class="{ done: reached(c), lv: level(c) > 0 }">
          <span class="n">{{ c.n }}<span v-if="!c.d" class="nd">นอกเด็ค</span>
            <span v-if="ready1(c)" class="up">{{ level(c) ? 'อัพได้' : 'ลงได้' }}</span>
            <span class="m">{{ group === 'type' ? (c.d || 'ไม่อยู่ในเด็ค') : TYPES[c.t] }}<template v-if="need(c)"> · อีก {{ bagAt ? short(c) : need(c) }} ใบ</template><template v-if="spare(c)"> · มี {{ spare(c) }}</template></span>
          </span>
          <span class="lvs" role="group" :aria-label="'ระดับของ ' + c.n">
            <button v-for="(t, i) in LEVELS" :key="t" type="button" :class="{ on: level(c) >= i + 1 }" :aria-pressed="level(c) === i + 1" :title="i ? t : 'ลงสมุดแล้ว'" @click="set(c, i + 1)">{{ t }}</button>
          </span>
        </li>
      </ul>
    </section>
  </div>
</template>

<style>
.pg-guide .cardbook { display: flex; flex-direction: column; gap: 14px }
.pg-guide .cardbook .sum { display: flex; flex-wrap: wrap; gap: 8px 28px }
.pg-guide .cardbook .sum div { display: flex; flex-direction: column }
.pg-guide .cardbook .sum b { font-family: var(--display); font-weight: 500; font-size: 2rem; line-height: 1.1; color: var(--accent); font-variant-numeric: tabular-nums }
.pg-guide .cardbook .sum small { font-size: 1rem; color: var(--muted) }
.pg-guide .cardbook .sum span { font-size: .85rem; color: var(--muted) }
.pg-guide .cardbook .meter { height: 8px; border-radius: 6px; background: var(--line); overflow: hidden }
.pg-guide .cardbook .meter i { display: block; height: 100%; background: var(--accent); transition: width .3s }
.pg-guide .cardbook .ctl { display: flex; flex-direction: column; gap: 8px }
.pg-guide .cardbook .grp { display: flex; flex-wrap: wrap; gap: 6px; align-items: center }
.pg-guide .cardbook .lb { font-size: .85rem; color: var(--muted); margin-right: 2px }
.pg-guide .cardbook button.c { font: inherit; font-size: .85rem; padding: 4px 12px; min-height: 34px; border: 1px solid var(--line); border-radius: 999px; background: var(--surface); color: var(--fg); cursor: pointer }
.pg-guide .cardbook button.c:hover { border-color: var(--accent) }
.pg-guide .cardbook button.c.on { background: var(--accent); border-color: var(--accent); color: var(--surface) }
.pg-guide .cardbook button.c .m { color: inherit; opacity: .75; font-size: .8rem }
.pg-guide .cardbook .row { display: flex; flex-wrap: wrap; gap: 8px; align-items: center }
.pg-guide .cardbook .search { flex: 1 1 220px; font: inherit; font-size: 16px; padding: 7px 12px; border: 1px solid var(--line); border-radius: 10px; background: var(--surface); color: var(--fg) }
.pg-guide .cardbook .hide { font-size: .9rem; display: flex; gap: 6px; align-items: center; cursor: pointer }
.pg-guide .cardbook section { display: flex; flex-direction: column; gap: 8px; margin-top: 6px }
.pg-guide .cardbook ul { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(290px, 1fr)); gap: 6px }
.pg-guide .cardbook li { display: flex; gap: 8px; align-items: center; background: var(--surface); border: 1px solid var(--line); border-radius: 10px; padding: 7px 8px 7px 12px }
.pg-guide .cardbook li.done { border-color: var(--done) }
.pg-guide .cardbook li .n { flex: 1; min-width: 0; line-height: 1.3 }
.pg-guide .cardbook li .m, .pg-guide .cardbook > .m { display: block; font-size: .8rem; color: var(--muted) }
.pg-guide .cardbook li.done .n { color: var(--done) }
.pg-guide .cardbook .nd { font-size: .7rem; border: 1px solid var(--muted); color: var(--muted); border-radius: 4px; padding: 0 4px; margin-left: 6px; white-space: nowrap; vertical-align: 2px }
.pg-guide .cardbook .up { font-size: .7rem; background: var(--done); color: var(--surface); border-radius: 4px; padding: 0 5px; margin-left: 6px; white-space: nowrap; vertical-align: 2px }
.pg-guide .cardbook .note { margin: 0; display: flex; flex-wrap: wrap; gap: 6px 12px; align-items: center; background: var(--surface); border: 1px solid var(--done); border-radius: 10px; padding: 8px 12px }
.pg-guide .cardbook .note .warn { flex-basis: 100%; font-size: .85rem; color: var(--warn) }
.pg-guide .cardbook .imp { background: var(--surface); border: 1px solid var(--line); border-radius: 10px; padding: 8px 12px }
.pg-guide .cardbook .imp summary { cursor: pointer; font-weight: 600 }
.pg-guide .cardbook .imp summary .m { font-weight: 400; color: var(--muted); font-size: .85rem }
.pg-guide .cardbook .imp ol { margin: 8px 0; padding-left: 20px }
.pg-guide .cardbook .imp .m { font-size: .85rem; color: var(--muted); margin: 0 0 8px }
.pg-guide .cardbook .imp textarea { flex: 1 1 220px; font: inherit; font-size: 16px; padding: 7px 12px; border: 1px solid var(--line); border-radius: 10px; background: var(--bg); color: var(--fg); resize: vertical }
.pg-guide .cardbook .lvs { display: flex; flex: none; border: 1px solid var(--line); border-radius: 8px; overflow: hidden }
.pg-guide .cardbook .lvs button { font: inherit; font-size: .8rem; min-width: 38px; min-height: 36px; padding: 0 4px; border: 0; border-left: 1px solid var(--line); background: var(--bg); color: var(--muted); cursor: pointer; white-space: nowrap }
.pg-guide .cardbook .lvs button:first-child { border-left: 0 }
.pg-guide .cardbook .lvs button.on { background: var(--accent); color: var(--surface) }
.pg-guide .cardbook button:focus-visible, .pg-guide .cardbook input:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px }
@media (max-width: 640px) {
  .pg-guide .cardbook .grp { flex-wrap: nowrap; overflow-x: auto; scrollbar-width: none; margin-right: -16px; padding-right: 16px }
  .pg-guide .cardbook .grp button { flex: none; white-space: nowrap }
  .pg-guide .cardbook ul { grid-template-columns: minmax(0, 1fr) }
}
</style>
