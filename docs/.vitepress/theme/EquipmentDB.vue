<script setup lang="ts">
// The equipment database page: every weapon, armour piece and accessory from the ggFTW wiki mirror,
// filterable by type, character, level, rank, compound stats, stats and source.
// Data: docs/public/data/equipment.json (built from the wiki), icons in docs/public/img/eq/.
// id (LifeTO Knowledge item ID), lvx (level filled from the Thai client because the wiki has none) and set
// (a key into docs/public/data/equip-sets.json) come from the Thai client item tables, matched by exact name.
// Filters are kept in the URL query so a filtered list can be shared.
import { computed, onMounted, ref, watch } from 'vue'
import { withBase } from 'vitepress'

type Item = {
  n: string; f: string; t: string; tt?: string[]; lv?: number; r?: number; sl?: [number, number]; c?: string[]
  s?: Record<string, number>; rg?: Record<string, [number, number]>; ea?: Record<string, number>; er?: Record<string, number>
  ref?: string; tmp?: 1; tr?: 1; bk?: 1; se?: 1; d?: number; wt?: number; src?: string[]; fl?: string[]
  ln?: string; gun?: 1; w?: string; i?: string; u?: string; o?: string; ds?: string; id?: number; lvx?: 1; set?: number
}
type SetInfo = { n: string; p: string[]; b: Record<string, number> }

const TYPES: [string, string, string][] = [
  ['sword', 'ดาบ', 'อาวุธ'], ['knife', 'มีด', 'อาวุธ'], ['cane', 'ไม้เท้า', 'อาวุธ'], ['gun', 'ปืน', 'อาวุธ'], ['spw', 'อาวุธพิเศษ', 'อาวุธ'],
  ['hat', 'หมวก', 'ชุด'], ['shield', 'โล่', 'ชุด'], ['inner', 'เสื้อ', 'ชุด'], ['cape', 'ผ้าคลุม', 'ชุด'],
  ['acc', 'เครื่องประดับ', 'ประดับ'], ['spd', 'รองเท้า', 'ประดับ'], ['head', 'ประดับหัว', 'ประดับ'], ['face', 'ประดับหน้า', 'ประดับ'],
]
const TYPE_NAME = Object.fromEntries(TYPES.map(([k, n]) => [k, n]))
const GROUPS = ['อาวุธ', 'ชุด', 'ประดับ']

// Which weapon types each character is built around (from the character pages on the wiki).
// Armour and accessories fit everyone unless the item says it is for one type.
const CHARS: [string, string, string, string[]][] = [
  ['bunny', 'Bunny', 'P', ['sword', 'spw']], ['buffalo', 'Buffalo', 'P', ['sword', 'spw']],
  ['sheep', 'Sheep', 'M', ['cane', 'spw']], ['dragon', 'Dragon', 'M', ['cane', 'spw']],
  ['fox', 'Fox', 'S', ['knife', 'gun', 'spw']], ['lion', 'Lion', 'S', ['gun', 'knife', 'spw']],
  ['cat', 'Cat', 'C', ['sword', 'spw']], ['raccoon', 'Raccoon', 'C', ['sword', 'spw']],
]
const LINE_NAME: Record<string, string> = { P: 'Power', M: 'Magic', S: 'Sense', C: 'Charm' }
const WEAPONS = new Set(['sword', 'knife', 'cane', 'gun', 'spw'])

const STATS: [string, string][] = [
  ['AP', 'พลังโจมตี'], ['AC', 'ความแม่น'], ['DX', 'ความว่องไว'], ['MP', 'MP'], ['MA', 'พลังเวท'], ['MD', 'ป้องกันเวท'],
  ['WT', 'น้ำหนักที่แบกได้'], ['DA', 'การตรวจจับ'], ['LK', 'โชค'], ['HP', 'HP'], ['DP', 'พลังป้องกัน'], ['HV', 'หลบหลีก'],
  ['CRT', 'คริติคอล %'], ['BLK', 'บล็อก %'],
]
const STAT_KEYS = STATS.map(s => s[0])
const STAT_TIP = Object.fromEntries(STATS)
const ELEM: Record<string, string> = { air: 'ลม', elec: 'ไฟฟ้า', fire: 'ไฟ', soil: 'ดิน', water: 'น้ำ', light: 'แสง', dark: 'มืด', shadow: 'เงา' }
const COMPS: [string, string][] = [
  ...STAT_KEYS.filter(k => k !== 'BLK').map(k => [k, k] as [string, string]),
  ...Object.entries(ELEM).filter(([k]) => k !== 'shadow').map(([k, n]) => ['a' + k, 'ธาตุ' + n] as [string, string]),
  ...Object.entries(ELEM).filter(([k]) => k !== 'shadow').map(([k, n]) => ['r' + k, 'ต้าน' + n] as [string, string]),
]
const COMP_NAME = Object.fromEntries(COMPS)
const SOURCES: [string, string][] = [
  ['ingame', 'ของในเกม'], ['boss', 'ดรอปจากบอส'], ['drop', 'ดรอปจากมอน'], ['quest', 'รางวัลเควส'], ['shop', 'ร้าน NPC'], ['exchange', 'แลกได้'],
  ['box', 'จากกล่อง'], ['event', 'อีเวนต์'], ['myshop', 'MyShop'], ['gacha', 'กาชา'], ['egg', 'Egg Shop'], ['4g', '4G'], ['unique', 'Unique'], ['fandom', 'ข้อมูลจาก oto.fandom'],
]
const SRC_NAME = Object.fromEntries(SOURCES)
const SORTS: [string, string][] = [['lv', 'เลเวล'], ['n', 'ชื่อ'], ['r', 'ดาว'], ['sl', 'ช่องผสม'], ...STATS.map(([k]) => [k, k] as [string, string])]
const PAGE = 60
const WIKI = 'https://wikimirror.lifeto.co/wiki.ggftw.com/trickster/'
const FANDOM = 'https://oto.fandom.com/wiki/'
const wikiLink = (it: Item) => it.w === 'fandom' ? FANDOM + encodeURIComponent(it.f) : WIKI + encodeURIComponent(it.f).replace(/%2C/g, ',') + '.html'

const items = ref<Item[] | null>(null)
const sets = ref<Record<string, SetInfo>>({})
const failed = ref(false)
const q = ref('')
const types = ref<string[]>([])
const char = ref('')
const lvMin = ref<number | ''>('')
const lvMax = ref<number | ''>('')
const ranks = ref<number[]>([])
const comps = ref<string[]>([])
const has = ref<string[]>([])
const srcs = ref<string[]>([])
const slotMin = ref(0)
const refine = ref(false)
const temper = ref(false)
const trade = ref(false)
const noTime = ref(false)
const showOld = ref(false)
const sort = ref('lv')
const desc = ref(false)
const shown = ref(PAGE)
const open = ref<string | null>(null)
const more = ref(false)

const img = (f?: string) => (f ? withBase('/img/eq/' + f) : '')
const fmt = (v: number) => v.toLocaleString('en-US')
const stars = (r?: number) => (r == null ? '' : r === 0 ? '0★' : '★'.repeat(r))
const slots = (it: Item) => (!it.sl ? '–' : it.sl[0] === it.sl[1] ? String(it.sl[0]) : `${it.sl[0]}–${it.sl[1]}`)
// Some wiki pages give only the random range (min ~ max) and no base value; show the range then.
const stat = (it: Item, k: string) => it.s?.[k] ?? it.rg?.[k]?.[1]
const statLine = (it: Item) => STAT_KEYS.filter(k => stat(it, k) != null).map(k => it.s?.[k] != null ? `${k} ${fmt(it.s[k])}` : `${k} ${fmt(it.rg![k][0])}–${fmt(it.rg![k][1])}`)
const rangeLine = (it: Item) => Object.entries(it.rg || {}).map(([k, [a, b]]) => `${k} ${fmt(a)}–${fmt(b)}`).join(' · ')
const elemLine = (it: Item) => [
  ...Object.entries(it.ea || {}).map(([k, v]) => `ธาตุ${ELEM[k] || k} ${v}%`),
  ...Object.entries(it.er || {}).map(([k, v]) => `ต้าน${ELEM[k] || k} ${v}%`),
]
const fitsFor = (it: Item) => {
  if (it.ln) return CHARS.filter(c => c[2] === it.ln).map(c => c[1]).join(', ') + ` (สาย ${LINE_NAME[it.ln]})`
  if (it.t === 'gun') return 'Fox, Lion (ต้องมีสกิล Gun Carrier)'
  if (it.t === 'spw') return 'ทุกตัวละคร (มี AP, MA และ DA)'
  const all = [it.t, ...(it.tt || [])]
  if (all.some(t => WEAPONS.has(t))) return CHARS.filter(c => all.some(t => c[3].includes(t))).map(c => c[1]).join(', ')
  return 'ทุกตัวละคร'
}

function fitsChar(it: Item, id: string) {
  const c = CHARS.find(x => x[0] === id)
  if (!c) return true
  if (it.ln && it.ln !== c[2]) return false
  if (it.gun && c[2] !== 'S') return false
  const all = [it.t, ...(it.tt || [])]
  if (all.some(t => WEAPONS.has(t))) return all.some(t => c[3].includes(t))
  return true
}

const needle = computed(() => q.value.trim().toLowerCase())
const filtered = computed(() => {
  const list = items.value || []
  const lo = lvMin.value === '' ? -1 : Number(lvMin.value)
  const hi = lvMax.value === '' ? 1e9 : Number(lvMax.value)
  const ts = new Set(types.value)
  const out = list.filter(it => {
    if (!showOld.value && it.fl?.includes('prerevo')) return false
    if (ts.size && !ts.has(it.t) && !it.tt?.some(t => ts.has(t))) return false
    if (char.value && !fitsChar(it, char.value)) return false
    if (lo >= 0 || hi < 1e9) { const lv = it.lv ?? 0; if (lv < lo || lv > hi) return false }
    if (ranks.value.length && (it.r == null || !ranks.value.includes(it.r))) return false
    if (comps.value.length && !comps.value.every(c => it.c?.includes(c))) return false
    if (has.value.length && !has.value.every(k => (stat(it, k) ?? 0) > 0)) return false
    if (srcs.value.length && !srcs.value.some(s => it.src?.includes(s))) return false
    if (slotMin.value && (!it.sl || it.sl[1] < slotMin.value)) return false
    if (refine.value && !it.ref) return false
    if (temper.value && !it.tmp) return false
    if (trade.value && !it.tr) return false
    if (noTime.value && it.d) return false
    if (needle.value && !(it.n.toLowerCase().includes(needle.value) || (it.o || '').toLowerCase().includes(needle.value) || (it.u || '').toLowerCase().includes(needle.value))) return false
    return true
  })
  const k = sort.value
  const val = (it: Item): number | string =>
    k === 'n' ? it.n.toLowerCase() : k === 'lv' ? it.lv ?? -1 : k === 'r' ? it.r ?? -1 : k === 'sl' ? (it.sl ? it.sl[1] : -1) : stat(it, k) ?? -1
  const dir = desc.value ? -1 : 1
  return out.slice().sort((a, b) => {
    const x = val(a), y = val(b)
    if (x === -1 && y !== -1) return 1
    if (y === -1 && x !== -1) return -1
    if (x < y) return -dir
    if (x > y) return dir
    return (a.lv ?? 0) - (b.lv ?? 0) || a.n.localeCompare(b.n)
  })
})
const page = computed(() => filtered.value.slice(0, shown.value))
const activeCount = computed(() =>
  types.value.length + (char.value ? 1 : 0) + (lvMin.value !== '' ? 1 : 0) + (lvMax.value !== '' ? 1 : 0) + ranks.value.length + comps.value.length +
  has.value.length + srcs.value.length + (slotMin.value ? 1 : 0) + [refine, temper, trade, noTime, showOld].filter(r => r.value).length + (needle.value ? 1 : 0))

// Refs nested in an object are not unwrapped in the template, so chips can pass the ref itself.
const R = { types, ranks, comps, has, srcs }
const toggle = (arr: { value: any[] }, v: any) => { arr.value = arr.value.includes(v) ? arr.value.filter((x: any) => x !== v) : [...arr.value, v] }
const toggleGroup = (g: string) => {
  const ks = TYPES.filter(t => t[2] === g).map(t => t[0])
  const all = ks.every(k => types.value.includes(k))
  types.value = all ? types.value.filter(k => !ks.includes(k)) : [...new Set([...types.value, ...ks])]
}
function sortBy(k: string) {
  if (sort.value === k) desc.value = !desc.value
  else { sort.value = k; desc.value = k !== 'lv' && k !== 'n' }
}
function reset() {
  q.value = ''; types.value = []; char.value = ''; lvMin.value = ''; lvMax.value = ''; ranks.value = []; comps.value = []; has.value = []; srcs.value = []
  slotMin.value = 0; refine.value = temper.value = trade.value = noTime.value = showOld.value = false; sort.value = 'lv'; desc.value = false
}

// URL query <-> filters
function toQuery() {
  const p = new URLSearchParams()
  if (q.value) p.set('q', q.value)
  if (types.value.length) p.set('type', types.value.join(','))
  if (char.value) p.set('char', char.value)
  if (lvMin.value !== '') p.set('min', String(lvMin.value))
  if (lvMax.value !== '') p.set('max', String(lvMax.value))
  if (ranks.value.length) p.set('rank', ranks.value.join(','))
  if (comps.value.length) p.set('comp', comps.value.join(','))
  if (has.value.length) p.set('stat', has.value.join(','))
  if (srcs.value.length) p.set('src', srcs.value.join(','))
  if (slotMin.value) p.set('slot', String(slotMin.value))
  for (const [k, r] of [['ref', refine], ['temper', temper], ['trade', trade], ['notime', noTime], ['old', showOld]] as const) if (r.value) p.set(k, '1')
  if (sort.value !== 'lv' || desc.value) p.set('sort', sort.value + (desc.value ? '-' : ''))
  const s = p.toString()
  history.replaceState(history.state, '', location.pathname + (s ? '?' + s : '') + location.hash)
}
function fromQuery() {
  const p = new URLSearchParams(location.search)
  const list = (k: string) => (p.get(k) || '').split(',').filter(Boolean)
  q.value = p.get('q') || ''
  types.value = list('type').filter(k => TYPE_NAME[k])
  char.value = CHARS.some(c => c[0] === p.get('char')) ? p.get('char')! : ''
  lvMin.value = p.get('min') ? Number(p.get('min')) : ''
  lvMax.value = p.get('max') ? Number(p.get('max')) : ''
  ranks.value = list('rank').map(Number).filter(n => n >= 0 && n <= 5)
  comps.value = list('comp').filter(k => COMP_NAME[k])
  has.value = list('stat').filter(k => STAT_TIP[k])
  srcs.value = list('src').filter(k => SRC_NAME[k])
  slotMin.value = Number(p.get('slot')) || 0
  refine.value = p.has('ref'); temper.value = p.has('temper'); trade.value = p.has('trade'); noTime.value = p.has('notime'); showOld.value = p.has('old')
  const s = p.get('sort') || 'lv'
  sort.value = SORTS.some(x => x[0] === s.replace(/-$/, '')) ? s.replace(/-$/, '') : 'lv'
  desc.value = s.endsWith('-')
  if (comps.value.length || has.value.length || srcs.value.length || slotMin.value || refine.value || temper.value || trade.value || noTime.value || showOld.value) more.value = true
}

onMounted(async () => {
  fromQuery()
  try {
    const r = await fetch(withBase('/data/equipment.json'))
    items.value = await r.json()
  } catch { failed.value = true }
  try {
    const r = await fetch(withBase('/data/equip-sets.json'))
    sets.value = await r.json()
  } catch {}
  watch([q, types, char, lvMin, lvMax, ranks, comps, has, srcs, slotMin, refine, temper, trade, noTime, showOld, sort, desc], () => { shown.value = PAGE; toQuery() }, { deep: true })
})
</script>

<template>
  <div class="eqdb">
    <div class="filters">
      <div class="row">
        <input v-model="q" class="search" placeholder="ค้นชื่อไอเทม หรือที่มา เช่น Stella Box" type="search" aria-label="ค้นหา" />
        <span class="lv"><label>Lv <input v-model.number="lvMin" type="number" min="0" max="999" inputmode="numeric" placeholder="ต่ำสุด" aria-label="เลเวลต่ำสุด" /></label>–<input v-model.number="lvMax" type="number" min="0" max="999" inputmode="numeric" placeholder="สูงสุด" aria-label="เลเวลสูงสุด" /></span>
      </div>

      <div class="grp" v-for="g in GROUPS" :key="g">
        <button type="button" class="gl" :class="{ on: TYPES.filter(t => t[2] === g).every(t => types.includes(t[0])) }" @click="toggleGroup(g)">{{ g === 'ชุด' ? 'ชุดเกราะ' : g === 'ประดับ' ? 'เครื่องประดับ' : g }}</button>
        <button v-for="t in TYPES.filter(t => t[2] === g)" :key="t[0]" type="button" class="c" :class="{ on: types.includes(t[0]) }" :aria-pressed="types.includes(t[0])" @click="toggle(R.types, t[0])">{{ t[1] }}</button>
      </div>

      <div class="grp">
        <span class="gn">ตัวละคร</span>
        <button v-for="c in CHARS" :key="c[0]" type="button" class="c" :class="{ on: char === c[0] }" :aria-pressed="char === c[0]" @click="char = char === c[0] ? '' : c[0]">{{ c[1] }} <span class="m">{{ LINE_NAME[c[2]] }}</span></button>
      </div>

      <div class="grp">
        <span class="gn">ดาว</span>
        <button v-for="r in [0, 1, 2, 3, 4, 5]" :key="r" type="button" class="c" :class="{ on: ranks.includes(r) }" :aria-pressed="ranks.includes(r)" @click="toggle(R.ranks, r)">{{ r === 0 ? '0' : '★' + r }}</button>

      </div>
      <div class="morerow"><button type="button" class="more" :aria-expanded="more" @click="more = !more">{{ more ? '▾ ซ่อนตัวกรองเพิ่มเติม' : '▸ ตัวกรองเพิ่มเติม (ผสม สเตตัส ที่มา)' }}</button></div>

      <template v-if="more">
        <div class="grp">
          <span class="gn">ผสมได้ (Compound)</span>
          <button v-for="c in COMPS" :key="c[0]" type="button" class="c" :class="{ on: comps.includes(c[0]) }" :aria-pressed="comps.includes(c[0])" @click="toggle(R.comps, c[0])">{{ c[1] }}</button>
        </div>
        <div class="grp">
          <span class="gn">ช่องผสมอย่างน้อย</span>
          <button v-for="n in [0, 1, 2, 3, 4]" :key="n" type="button" class="c" :class="{ on: slotMin === n }" @click="slotMin = n">{{ n === 0 ? 'ไม่กำหนด' : n + ' ช่อง' }}</button>
        </div>
        <div class="grp">
          <span class="gn">มีสเตตัส</span>
          <button v-for="s in STATS" :key="s[0]" type="button" class="c" :title="s[1]" :class="{ on: has.includes(s[0]) }" :aria-pressed="has.includes(s[0])" @click="toggle(R.has, s[0])">{{ s[0] }}</button>
        </div>
        <div class="grp">
          <span class="gn">ที่มา</span>
          <button v-for="s in SOURCES" :key="s[0]" type="button" class="c" :class="{ on: srcs.includes(s[0]) }" :aria-pressed="srcs.includes(s[0])" @click="toggle(R.srcs, s[0])">{{ s[1] }}</button>
        </div>
        <div class="grp checks">
          <label><input v-model="refine" type="checkbox" /> ตีบวกได้</label>
          <label><input v-model="temper" type="checkbox" /> Temper ได้</label>
          <label><input v-model="trade" type="checkbox" /> เทรดได้</label>
          <label><input v-model="noTime" type="checkbox" /> ไม่มีวันหมดอายุ</label>
          <label><input v-model="showOld" type="checkbox" /> รวมข้อมูลก่อน Revo</label>
        </div>
      </template>

      <div class="row sum">
        <span class="n"><b>{{ items ? fmt(filtered.length) : '…' }}</b> ชิ้น<template v-if="items"> จาก {{ fmt(items.length) }}</template></span>
        <label class="srt">เรียงตาม <select v-model="sort" aria-label="เรียงตาม" @change="desc = sort !== 'lv' && sort !== 'n'"><option v-for="s in SORTS" :key="s[0]" :value="s[0]">{{ s[1] }}</option></select></label>
        <button type="button" @click="desc = !desc" :aria-label="desc ? 'มากไปน้อย' : 'น้อยไปมาก'">{{ desc ? '↓ มาก→น้อย' : '↑ น้อย→มาก' }}</button>
        <button v-if="activeCount" type="button" @click="reset">ล้างตัวกรอง ({{ activeCount }})</button>
      </div>
    </div>

    <p v-if="failed" class="sub warn">โหลดข้อมูลไม่สำเร็จ ลองรีเฟรชหน้าอีกครั้ง</p>
    <p v-else-if="!items" class="sub">กำลังโหลดข้อมูลไอเทม…</p>
    <p v-else-if="!filtered.length" class="sub">ไม่พบไอเทมที่ตรงกับตัวกรอง ลองเอาตัวกรองบางอันออก</p>

    <table v-if="items && filtered.length">
      <thead><tr>
        <th class="ic"></th>
        <th><button type="button" class="sb" @click="sortBy('n')">ไอเทม{{ sort === 'n' ? (desc ? ' ↓' : ' ↑') : '' }}</button></th>
        <th><button type="button" class="sb" @click="sortBy('lv')">Lv{{ sort === 'lv' ? (desc ? ' ↓' : ' ↑') : '' }}</button></th>
        <th>สเตตัส</th>
        <th><button type="button" class="sb" @click="sortBy('sl')">ผสมได้{{ sort === 'sl' ? (desc ? ' ↓' : ' ↑') : '' }}</button></th>
        <th>ตีบวก</th>
      </tr></thead>
      <tbody>
        <template v-for="it in page" :key="it.f">
          <tr class="it" :class="{ open: open === it.f }" @click="open = open === it.f ? null : it.f">
            <td class="ic"><img v-if="it.i" :src="img(it.i)" alt="" loading="lazy" /></td>
            <td class="nm" data-l="ไอเทม">
              <button type="button" class="nb" :aria-expanded="open === it.f" @click.stop="open = open === it.f ? null : it.f">{{ it.n }}</button>
              <span class="meta"><span class="chip">{{ [it.t, ...(it.tt || [])].map(t => TYPE_NAME[t]).join(' / ') }}</span><span v-if="it.r != null" class="st" :title="it.r + ' ดาว'">{{ stars(it.r) }}</span><span v-if="it.ln" class="chip">{{ LINE_NAME[it.ln] }}</span><span v-if="it.d" class="chip warn">{{ it.d }} วัน</span><span v-if="it.fl?.includes('prerevo')" class="chip">ก่อน Revo</span></span>
            </td>
            <td class="nw" data-l="Lv">{{ it.lv ?? '–' }}<span v-if="it.lvx" class="m" title="เลเวลจากไฟล์เกมไทย วิกิไม่มีข้อมูล">*</span></td>
            <td data-l="สเตตัส"><span v-for="s in statLine(it)" :key="s" class="sv">{{ s }}</span><span v-for="s in elemLine(it)" :key="s" class="sv el">{{ s }}</span><span v-if="!statLine(it).length && !elemLine(it).length" class="m">ไม่มีข้อมูล</span></td>
            <td data-l="ผสมได้"><span class="slot" title="ช่องผสม">{{ it.sl ? slots(it) + ' ช่อง' : '–' }}</span> <span class="m">{{ (it.c || []).map(c => COMP_NAME[c] || c).join(', ') }}</span></td>
            <td class="nw" data-l="ตีบวก">{{ it.ref || '–' }}<span v-if="it.tmp" class="m"> · Temper</span></td>
          </tr>
          <tr v-if="open === it.f" class="det">
            <td colspan="6">
              <div class="dbox">
                <p v-if="it.ds" class="ds">{{ it.ds }}</p>
                <dl>
                  <div><dt>เหมาะกับ</dt><dd>{{ fitsFor(it) }}</dd></div>
                  <div v-if="rangeLine(it)"><dt>สเตตัสสุ่มได้</dt><dd>{{ rangeLine(it) }}</dd></div>
                  <div v-if="it.u"><dt>ใช้ทำอะไร</dt><dd>{{ it.u }}</dd></div>
                  <div v-if="it.o"><dt>หาได้จาก</dt><dd>{{ it.o }}</dd></div>
                  <div v-if="it.src?.length"><dt>ประเภทที่มา</dt><dd>{{ it.src.map(s => SRC_NAME[s] || s).join(', ') }}</dd></div>
                  <div v-if="it.set && sets[it.set]"><dt>เซ็ต</dt><dd>{{ sets[it.set].n }} <span class="m">({{ sets[it.set].p.length }} ชิ้น)</span><br /><span v-for="p in sets[it.set].p" :key="p" class="sv">{{ p }}</span><template v-if="Object.keys(sets[it.set].b).length"><br /><span class="m">ใส่ครบได้</span> <span v-for="(v, k) in sets[it.set].b" :key="k" class="sv">{{ k }} +{{ fmt(v) }}</span></template></dd></div>
                  <div><dt>อื่นๆ</dt><dd>{{ it.tr ? 'เทรดได้' : 'เทรดไม่ได้' }} · {{ it.bk ? 'ฝากคลังได้' : 'ฝากคลังไม่ได้' }} · {{ it.se ? 'ขาย NPC ได้' : 'ขาย NPC ไม่ได้' }}<template v-if="it.wt != null"> · น้ำหนัก {{ fmt(it.wt) }}</template><template v-if="it.d"> · ใช้ได้ {{ it.d }} วัน</template><template v-if="it.fl?.includes('incomplete')"> · ข้อมูลในวิกิยังไม่ครบ</template><template v-if="it.lvx"> · เลเวลจากไฟล์เกมไทย</template></dd></div>
                </dl>
                <p class="lk"><a :href="wikiLink(it)" target="_blank" rel="noopener">{{ it.w === 'fandom' ? 'ดูหน้า oto.fandom ↗' : 'ดูหน้าวิกิ ggFTW ↗' }}</a><a v-if="it.id" :href="'https://knowledge.lifeto.co/items/' + it.id" target="_blank" rel="noopener">ดูใน LifeTO Knowledge ↗</a></p>
              </div>
            </td>
          </tr>
        </template>
      </tbody>
    </table>

    <div v-if="items && filtered.length > shown" class="pager">
      <button type="button" @click="shown += PAGE * 2">แสดงเพิ่ม ({{ fmt(Math.min(PAGE * 2, filtered.length - shown)) }} จากที่เหลือ {{ fmt(filtered.length - shown) }})</button>
    </div>
  </div>
</template>

<style>
.pg-guide .eqdb { display: flex; flex-direction: column; gap: 12px }
.pg-guide .eqdb .filters { display: flex; flex-direction: column; gap: 8px; background: var(--surface); border: 1px solid var(--line); border-radius: 10px; padding: 12px 14px }
.pg-guide .eqdb .row { display: flex; flex-wrap: wrap; gap: 8px 12px; align-items: center }
.pg-guide .eqdb input.search { flex: 1 1 240px; min-width: 0; font: inherit; padding: 7px 10px; border: 1px solid var(--line); border-radius: 8px; background: var(--bg); color: var(--fg) }
.pg-guide .eqdb .lv { display: inline-flex; align-items: center; gap: 6px; color: var(--muted); font-size: .9rem }
.pg-guide .eqdb .lv label { display: inline-flex; align-items: center; gap: 6px }
.pg-guide .eqdb .lv input { width: 76px; font: inherit; padding: 6px 8px; border: 1px solid var(--line); border-radius: 8px; background: var(--bg); color: var(--fg) }
.pg-guide .eqdb .grp { display: flex; flex-wrap: wrap; gap: 6px; align-items: center }
.pg-guide .eqdb .gn { font-size: .82rem; color: var(--muted); font-weight: 600; margin-right: 2px; min-width: 4.5em }
.pg-guide .eqdb button { font: inherit; color: var(--fg); cursor: pointer }
.pg-guide .eqdb .grp button.c, .pg-guide .eqdb .grp button.gl { font-size: .85rem; padding: 3px 11px; border: 1px solid var(--line); border-radius: 999px; background: var(--bg) }
.pg-guide .eqdb .grp button.gl { font-weight: 600; min-width: 4.5em }
.pg-guide .eqdb .grp button.c:hover, .pg-guide .eqdb .grp button.gl:hover { border-color: var(--accent) }
.pg-guide .eqdb .grp button.on { background: var(--accent); border-color: var(--accent); color: var(--surface) }
.pg-guide .eqdb .grp button.on .m { color: inherit; opacity: .8 }
.pg-guide .eqdb .morerow button.more { border: none; background: none; color: var(--accent); font-size: .85rem; padding: 2px 0 }
.pg-guide .eqdb .checks label { display: inline-flex; gap: 6px; align-items: center; font-size: .88rem; color: var(--fg); margin-right: 10px; cursor: pointer }
.pg-guide .eqdb .checks input { accent-color: var(--accent) }
.pg-guide .eqdb .sum { border-top: 1px solid var(--line); padding-top: 8px; font-size: .9rem }
.pg-guide .eqdb .sum .n { margin-right: auto; font-variant-numeric: tabular-nums }
.pg-guide .eqdb .sum select { font: inherit; padding: 4px 6px; border: 1px solid var(--line); border-radius: 8px; background: var(--bg); color: var(--fg) }
.pg-guide .eqdb .sum button { font-size: .85rem; padding: 4px 10px; border: 1px solid var(--line); border-radius: 8px; background: var(--bg) }
.pg-guide .eqdb .srt { display: inline-flex; gap: 6px; align-items: center; color: var(--muted) }
.pg-guide .eqdb .sub { margin: 0; color: var(--muted) }
.pg-guide .eqdb .sub.warn, .pg-guide .eqdb .chip.warn { color: var(--warn) }
.pg-guide .eqdb th button.sb { all: unset; cursor: pointer; font-weight: 600 }
.pg-guide .eqdb th button.sb:focus-visible { outline: 2px solid var(--accent); border-radius: 3px }
.pg-guide .eqdb th.ic, .pg-guide .eqdb td.ic { width: 44px; text-align: center }
.pg-guide .eqdb td.ic img { max-width: 36px; max-height: 36px; width: auto; height: auto; image-rendering: pixelated; vertical-align: middle }
.pg-guide .eqdb tr.it { cursor: pointer }
.pg-guide .eqdb tr.it:hover td { background: color-mix(in srgb, var(--accent) 6%, transparent) }
.pg-guide .eqdb tr.open td { background: color-mix(in srgb, var(--accent) 9%, transparent) }
.pg-guide .eqdb button.nb { all: unset; cursor: pointer; font-weight: 600 }
.pg-guide .eqdb button.nb:focus-visible { outline: 2px solid var(--accent); border-radius: 3px }
.pg-guide .eqdb .meta { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 2px; font-weight: 400 }
.pg-guide .eqdb .st { color: #c8901a; font-size: .8rem; letter-spacing: -1px }
.pg-guide .eqdb .sv { display: inline-block; margin: 0 8px 0 0; font-variant-numeric: tabular-nums; white-space: nowrap }
.pg-guide .eqdb .sv.el { color: var(--muted) }
.pg-guide .eqdb .slot { font-weight: 600; white-space: nowrap }
.pg-guide .eqdb tr.det td { border-top: none; padding-top: 0 }
.pg-guide .eqdb .dbox { display: flex; flex-direction: column; gap: 6px; padding: 4px 0 6px 44px; font-size: .9rem }
.pg-guide .eqdb .dbox .ds { margin: 0; color: var(--muted); font-style: italic }
.pg-guide .eqdb .dbox .lk { margin: 0; display: flex; flex-wrap: wrap; gap: 6px 16px }
.pg-guide .eqdb dl { margin: 0; display: grid; gap: 2px }
.pg-guide .eqdb dl div { display: grid; grid-template-columns: 7.5em 1fr; gap: 8px }
.pg-guide .eqdb dt { color: var(--muted); font-weight: 600 }
.pg-guide .eqdb dd { margin: 0 }
.pg-guide .eqdb .pager { display: flex; justify-content: center }
.pg-guide .eqdb .pager button { font-size: .9rem; padding: 8px 16px; border: 1px solid var(--line); border-radius: 8px; background: var(--surface) }
@media (max-width: 700px) {
  .pg-guide .eqdb .grp:not(.checks) { flex-wrap: nowrap; overflow-x: auto; scrollbar-width: none; margin-right: -14px; padding-right: 14px }
  .pg-guide .eqdb .grp::-webkit-scrollbar { display: none }
  .pg-guide .eqdb .grp button { flex: none; white-space: nowrap }
  .pg-guide .eqdb .gn { min-width: 0; flex: none; font-size: .78rem }
  .pg-guide .eqdb .grp button.gl { min-width: 0 }
  .pg-guide .eqdb tr.it { display: grid; grid-template-columns: 44px 1fr; column-gap: 8px; padding: 8px 10px }
  .pg-guide .eqdb tr.it td { padding: 1px 0 }
  .pg-guide .eqdb tr.it td.ic { grid-row: span 5; width: auto }
  .pg-guide .eqdb tr.it td.nm { padding-right: 0 }
  .pg-guide .eqdb tr.it:hover td, .pg-guide .eqdb tr.open td { background: none }
  .pg-guide .eqdb tr.open { border-color: var(--accent); border-radius: 10px 10px 0 0; margin-bottom: 0; border-bottom: none }
  .pg-guide .eqdb tr.det { border-color: var(--accent); border-top: none; border-radius: 0 0 10px 10px }
  .pg-guide .eqdb .dbox { padding-left: 0 }
  .pg-guide .eqdb dl div { grid-template-columns: 6.5em 1fr }
}
</style>
