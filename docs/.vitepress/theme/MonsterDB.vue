<script setup lang="ts">
// The monster database page: every monster in the Korean client data (28 Jan 2014) with level, EXP, TM,
// resistances, drops with their chance and the maps it spawns on.
// Data: docs/public/data/monsters.json, built from MonsterParamEx2, MonItemDropInfo, MonItemTable_DropInfo,
// MapInfoEx and the Mon_* / BossMon_* spawn tables. English names come from LifeTO Knowledge by ID.
// st (combat stats) and monsters with th: 1 come from the Thai client data, a later version: stats are added only
// where the Thai level matches the Korean one, and th monsters are ones the Korean data does not have.
// Filters are kept in the URL query so a filtered list can be shared.
import { computed, onMounted, ref, watch } from 'vue'
import { withBase } from 'vitepress'

// drop: [item id, name, chance %, count, 1 if it is in the equipment database]
type Drop = [number, string, number, number, 1?]
// map: [map id, name, average count on the map, 1 if it is a boss spawn]
type MapRow = [number, string, number, number]
// bs: boss settings from BossMonsterparamEx: lives, summoned monsters, boss reward items [id, name, chance %, eq flag]
type Boss = { l: number; s: string[]; g: [number, string, number, 1?][] }
type Mon = { id: number; n: string; k: string; lv: number; hp: number; exp: number; tm: number; b: number; bs?: Boss; g: [number, number]; r: number[]; d: Drop[]; m: MapRow[]; st?: number[]; th?: 1 }

const PAGE = 60
const ST = ['AP', 'AC', 'DX', 'MA', 'MD', 'DA', 'LK', 'DP', 'HV']
const RES = ['ไฟ', 'น้ำ', 'ลม', 'ดิน', 'แสง', 'มืด', 'ไร้ธาตุ', 'กายภาพ', 'ปืน']
const SORTS: [string, string][] = [['lv', 'เลเวล'], ['n', 'ชื่อ'], ['exp', 'EXP'], ['tm', 'TM'], ['hp', 'HP'], ['d', 'จำนวนของดรอป']]

const mons = ref<Mon[] | null>(null)
const failed = ref(false)
const q = ref('')
const item = ref('')
const lvMin = ref<number | ''>('')
const lvMax = ref<number | ''>('')
const kind = ref('')
const spawnOnly = ref(true)
const sort = ref('lv')
const desc = ref(false)
const shown = ref(PAGE)
const open = ref<number | null>(null)

const fmt = (v: number) => v.toLocaleString('en-US')
const pct = (v: number) => (v >= 1 ? +v.toFixed(2) : v >= 0.01 ? +v.toFixed(3) : +v.toPrecision(2)) + '%'
const short = (v: number) => (v >= 1e6 ? +(v / 1e6).toFixed(2) + 'M' : fmt(v))
const eqLink = (n: string) => withBase('/equipment?q=' + encodeURIComponent(n))
// Chances from the TWN 2013 server code (see the damage page): the monster's dodge and block against a player's
// hit, and the monster's own hit and crit chance before the player's dodge.
const dodgePct = (m: Mon) => +Math.min(m.st![8] * 0.2, 20).toFixed(1)
const blockPct = (m: Mon) => +Math.min(m.st![6] * 0.5, 50).toFixed(1)
const monHit = (m: Mon) => Math.min(m.st![1], 90)
const monCrit = (m: Mon) => Math.min(m.st![6] + 30, 90)
const dmgLink = (m: Mon) => withBase('/damage.html?mon=' + m.id + '#calc')
const resLine = (m: Mon) => m.r.map((v, i) => [RES[i], v] as [string, number])
const resTop = (m: Mon) => {
  const avg = m.r.slice(0, 6).reduce((a, b) => a + b, 0) / 6
  const hi = resLine(m).slice(0, 6).filter(([, v]) => v >= avg + 5).map(([k]) => k)
  const lo = resLine(m).slice(0, 6).filter(([, v]) => v <= avg - 5).map(([k]) => k)
  return [hi.length ? 'ต้านสูง: ' + hi.join(', ') : '', lo.length ? 'อ่อน: ' + lo.join(', ') : ''].filter(Boolean).join(' · ')
}

const needle = computed(() => q.value.trim().toLowerCase())
const itemNeedle = computed(() => item.value.trim().toLowerCase())
const hits = (m: Mon): Drop[] => (itemNeedle.value ? [...m.d, ...(m.bs?.g || []).map(x => [x[0], x[1], x[2], 1, x[3]] as Drop)].filter(d => d[1].toLowerCase().includes(itemNeedle.value)) : [])
const filtered = computed(() => {
  const list = mons.value || []
  const lo = lvMin.value === '' ? -1 : Number(lvMin.value)
  const hi = lvMax.value === '' ? 1e9 : Number(lvMax.value)
  const out = list.filter(m => {
    if (spawnOnly.value && !m.m.length) return false
    if (kind.value === 'boss' && !m.b) return false
    if (kind.value === 'normal' && m.b) return false
    if (m.lv < lo || m.lv > hi) return false
    if (needle.value && !(m.n.toLowerCase().includes(needle.value) || m.k.includes(q.value.trim()) || m.m.some(x => x[1].toLowerCase().includes(needle.value)))) return false
    if (itemNeedle.value && !hits(m).length) return false
    return true
  })
  const k = sort.value
  const val = (m: Mon): number | string => (k === 'n' ? m.n.toLowerCase() : k === 'd' ? m.d.length : (m as any)[k])
  const dir = desc.value ? -1 : 1
  // When looking for an item, the best chance comes first unless another sort is picked.
  if (itemNeedle.value && k === 'lv' && !desc.value) {
    const best = (m: Mon) => Math.max(...hits(m).map(d => d[2]))
    return out.slice().sort((a, b) => best(b) - best(a) || a.lv - b.lv)
  }
  return out.slice().sort((a, b) => {
    const x = val(a), y = val(b)
    if (x < y) return -dir
    if (x > y) return dir
    return a.lv - b.lv || a.n.localeCompare(b.n)
  })
})
const page = computed(() => filtered.value.slice(0, shown.value))
const activeCount = computed(() => (needle.value ? 1 : 0) + (itemNeedle.value ? 1 : 0) + (lvMin.value !== '' ? 1 : 0) + (lvMax.value !== '' ? 1 : 0) + (kind.value ? 1 : 0) + (spawnOnly.value ? 0 : 1))

function sortBy(k: string) {
  if (sort.value === k) desc.value = !desc.value
  else { sort.value = k; desc.value = k !== 'lv' && k !== 'n' }
}
function reset() {
  q.value = ''; item.value = ''; lvMin.value = ''; lvMax.value = ''; kind.value = ''; spawnOnly.value = true; sort.value = 'lv'; desc.value = false
}
function toQuery() {
  const p = new URLSearchParams()
  if (q.value) p.set('q', q.value)
  if (item.value) p.set('item', item.value)
  if (lvMin.value !== '') p.set('min', String(lvMin.value))
  if (lvMax.value !== '') p.set('max', String(lvMax.value))
  if (kind.value) p.set('kind', kind.value)
  if (!spawnOnly.value) p.set('all', '1')
  if (sort.value !== 'lv' || desc.value) p.set('sort', sort.value + (desc.value ? '-' : ''))
  const s = p.toString()
  history.replaceState(history.state, '', location.pathname + (s ? '?' + s : '') + location.hash)
}
function fromQuery() {
  const p = new URLSearchParams(location.search)
  q.value = p.get('q') || ''
  item.value = p.get('item') || ''
  lvMin.value = p.get('min') ? Number(p.get('min')) : ''
  lvMax.value = p.get('max') ? Number(p.get('max')) : ''
  kind.value = ['boss', 'normal'].includes(p.get('kind') || '') ? p.get('kind')! : ''
  spawnOnly.value = !p.has('all')
  const s = p.get('sort') || 'lv'
  sort.value = SORTS.some(x => x[0] === s.replace(/-$/, '')) ? s.replace(/-$/, '') : 'lv'
  desc.value = s.endsWith('-')
}
onMounted(async () => {
  fromQuery()
  try {
    const r = await fetch(withBase('/data/monsters.json'))
    mons.value = await r.json()
  } catch { failed.value = true }
  watch([q, item, lvMin, lvMax, kind, spawnOnly, sort, desc], () => { shown.value = PAGE; toQuery() })
})
</script>

<template>
  <div class="eqdb mondb">
    <div class="filters">
      <div class="row">
        <input v-model="q" class="search" placeholder="ค้นชื่อมอนสเตอร์ หรือชื่อแมพ เช่น Fire Golem, Tapasco" type="search" aria-label="ค้นมอนสเตอร์หรือแมพ" />
        <span class="lv"><label>Lv <input v-model.number="lvMin" type="number" min="0" max="999" inputmode="numeric" placeholder="ต่ำสุด" aria-label="เลเวลต่ำสุด" /></label>–<input v-model.number="lvMax" type="number" min="0" max="999" inputmode="numeric" placeholder="สูงสุด" aria-label="เลเวลสูงสุด" /></span>
      </div>
      <div class="row">
        <input v-model="item" class="search" placeholder="หาว่าใครดรอปไอเทมนี้ เช่น Absolute Ring" type="search" aria-label="ค้นไอเทมที่ดรอป" />
      </div>
      <div class="grp">
        <span class="gn">ประเภท</span>
        <button v-for="c in [['', 'ทั้งหมด'], ['normal', 'มอนทั่วไป'], ['boss', 'บอส']]" :key="c[0]" type="button" class="c" :class="{ on: kind === c[0] }" :aria-pressed="kind === c[0]" @click="kind = c[0]">{{ c[1] }}</button>
      </div>
      <div class="grp checks">
        <label><input v-model="spawnOnly" type="checkbox" /> เฉพาะตัวที่มีจุดเกิดในแมพ</label>
      </div>
      <div class="row sum">
        <span class="n"><b>{{ mons ? fmt(filtered.length) : '…' }}</b> ตัว<template v-if="mons"> จาก {{ fmt(mons.length) }}</template></span>
        <label class="srt">เรียงตาม <select v-model="sort" aria-label="เรียงตาม" @change="desc = sort !== 'lv' && sort !== 'n'"><option v-for="s in SORTS" :key="s[0]" :value="s[0]">{{ s[1] }}</option></select></label>
        <button type="button" @click="desc = !desc" :aria-label="desc ? 'มากไปน้อย' : 'น้อยไปมาก'">{{ desc ? '↓ มาก→น้อย' : '↑ น้อย→มาก' }}</button>
        <button v-if="activeCount" type="button" @click="reset">ล้างตัวกรอง ({{ activeCount }})</button>
      </div>
    </div>
    <p v-if="failed" class="sub warn">โหลดข้อมูลไม่สำเร็จ ลองรีเฟรชหน้าอีกครั้ง</p>
    <p v-else-if="!mons" class="sub">กำลังโหลดข้อมูลมอนสเตอร์…</p>
    <p v-else-if="!filtered.length" class="sub">ไม่พบมอนสเตอร์ที่ตรงกับตัวกรอง ลองเอาตัวกรองบางอันออก หรือติ๊ก "เฉพาะตัวที่มีจุดเกิด" ออก</p>
    <table v-if="mons && filtered.length">
      <thead><tr>
        <th><button type="button" class="sb" @click="sortBy('n')">มอนสเตอร์{{ sort === 'n' ? (desc ? ' ↓' : ' ↑') : '' }}</button></th>
        <th><button type="button" class="sb" @click="sortBy('lv')">Lv{{ sort === 'lv' ? (desc ? ' ↓' : ' ↑') : '' }}</button></th>
        <th><button type="button" class="sb" @click="sortBy('exp')">EXP{{ sort === 'exp' ? (desc ? ' ↓' : ' ↑') : '' }}</button></th>
        <th><button type="button" class="sb" @click="sortBy('tm')">TM{{ sort === 'tm' ? (desc ? ' ↓' : ' ↑') : '' }}</button></th>
        <th>{{ itemNeedle ? 'ไอเทมที่ค้น' : 'แมพ' }}</th>
      </tr></thead>
      <tbody>
        <template v-for="m in page" :key="m.id">
          <tr class="it" :class="{ open: open === m.id }" @click="open = open === m.id ? null : m.id">
            <td class="nm" data-l="มอนสเตอร์">
              <button type="button" class="nb" :aria-expanded="open === m.id" @click.stop="open = open === m.id ? null : m.id">{{ m.n }}</button>
              <span class="meta"><span v-if="m.b" class="chip warn">บอส</span><span v-if="m.th" class="chip">ไฟล์ไทย</span><span class="chip">ดรอป {{ m.d.length }} อย่าง</span></span>
            </td>
            <td class="nw" data-l="Lv">{{ m.lv }}</td>
            <td class="nw" data-l="EXP">{{ short(m.exp) }}</td>
            <td class="nw" data-l="TM">{{ short(m.tm) }}</td>
            <td :data-l="itemNeedle ? 'ไอเทมที่ค้น' : 'แมพ'">
              <template v-if="itemNeedle"><span v-for="d in hits(m)" :key="d[0]" class="sv">{{ d[1] }}<template v-if="d[3] > 1"> × {{ d[3] }}</template> <b>{{ pct(d[2]) }}</b></span></template>
              <template v-else><span v-for="x in m.m.slice(0, 3)" :key="x[0]" class="sv mp">{{ x[1] }}</span><span v-if="m.m.length > 3" class="m">+{{ m.m.length - 3 }} แมพ</span><span v-if="!m.m.length" class="m">ไม่พบจุดเกิด</span></template>
            </td>
          </tr>
          <tr v-if="open === m.id" class="det">
            <td colspan="5">
              <div class="dbox">
                <dl>
                  <div v-if="m.k"><dt>ชื่อเกาหลี</dt><dd>{{ m.k }} <span class="m">(ID {{ m.id }})</span></dd></div>
                  <div v-else><dt>ที่มา</dt><dd>มีแค่ในไฟล์เกมไทย (เวอร์ชันหลังปี 2014) ชื่อแปลจากไฟล์ไทย อาจไม่ตรงกับชื่อในเกม <span class="m">(ID {{ m.id }})</span></dd></div>
                  <div><dt>HP</dt><dd>{{ fmt(m.hp) }} · EXP {{ fmt(m.exp) }} · TM {{ fmt(m.tm) }}<template v-if="m.g[1]"> · Galder {{ fmt(m.g[0]) }}–{{ fmt(m.g[1]) }}</template></dd></div>
                  <div v-if="m.st"><dt>สเตตัส</dt><dd><span v-for="(v, i) in m.st" :key="i" class="sv">{{ ST[i] }} {{ fmt(v) }}</span><br /><span class="m">หลบ {{ dodgePct(m) }}% · กัน {{ blockPct(m) }}% · ตีเราโดน {{ monHit(m) }}% · คริ {{ monCrit(m) }}%<template v-if="!m.th"> · ค่าจากไฟล์ไทย เลเวลตรงกัน</template> · <a :href="dmgLink(m)" @click.stop>คิดดาเมจใส่ตัวนี้</a></span></dd></div>
                  <div><dt>ค่าต้าน</dt><dd><span v-for="[k, v] in resLine(m)" :key="k" class="sv">{{ k }} {{ v }}</span><br v-if="resTop(m)" /><span v-if="resTop(m)" class="m">{{ resTop(m) }}</span></dd></div>
                  <div v-if="m.bs"><dt>ระบบบอส</dt><dd>{{ m.bs.l }} ชีวิต<template v-if="m.bs.s.length"> · เรียก {{ m.bs.s.join(', ') }}</template></dd></div>
                  <div v-if="m.bs && m.bs.g.length"><dt>ของจากบอส</dt><dd><span v-for="x in m.bs.g" :key="x[0]" class="sv"><a v-if="x[3]" :href="eqLink(x[1])" @click.stop>{{ x[1] }}</a><template v-else>{{ x[1] }}</template> {{ pct(x[2]) }}</span></dd></div>
                  <div><dt>เกิดที่</dt><dd><template v-if="m.m.length"><span v-for="x in m.m" :key="x[0]" class="sv mp">{{ x[1] }}<span v-if="x[2]" class="m"> (~{{ x[2] }} ตัว{{ x[3] ? ' · บอส' : '' }})</span></span></template><span v-else class="m">ไม่พบในตารางเกิดของแมพ (อาจเป็นมอนเควสต์ อีเวนต์ หรือเรียกด้วยไอเทม)</span></dd></div>
                </dl>
                <table v-if="m.d.length" class="drops">
                  <thead><tr><th>ของดรอป</th><th>จำนวน</th><th>โอกาส</th></tr></thead>
                  <tbody>
                    <tr v-for="d in m.d" :key="d[0] + '-' + d[3]">
                      <td><a v-if="d[4]" :href="eqLink(d[1])" @click.stop>{{ d[1] }}</a><template v-else>{{ d[1] }}</template></td>
                      <td class="nw">{{ d[3] }}</td>
                      <td class="nw">{{ pct(d[2]) }}</td>
                    </tr>
                  </tbody>
                </table>
                <p v-else class="m">ไม่มีของดรอปในไฟล์เกม</p>
                <a :href="'https://knowledge.lifeto.co/characters/' + m.id" target="_blank" rel="noopener" @click.stop>ดูใน LifeTO Knowledge ↗</a>
              </div>
            </td>
          </tr>
        </template>
      </tbody>
    </table>
    <div v-if="mons && filtered.length > shown" class="pager">
      <button type="button" @click="shown += PAGE * 2">แสดงเพิ่ม ({{ fmt(Math.min(PAGE * 2, filtered.length - shown)) }} จากที่เหลือ {{ fmt(filtered.length - shown) }})</button>
    </div>
  </div>
</template>

<style>
.pg-guide .mondb input.search { flex: 1 1 100% }
.pg-guide .mondb .sv.mp { white-space: normal }
.pg-guide .mondb .dbox { padding-left: 0 }
.pg-guide .mondb table.drops { font-size: .88rem; max-width: 560px }
.pg-guide .mondb table.drops td, .pg-guide .mondb table.drops th { padding: 3px 10px 3px 0 }
.pg-guide .mondb .m { color: var(--muted); font-size: .85rem }
@media (max-width: 700px) {
  .pg-guide .mondb tr.it { grid-template-columns: 1fr 1fr 1fr }
  .pg-guide .mondb tr.it td.nm { grid-column: 1 / -1 }
  .pg-guide .mondb tr.it td:last-child { grid-column: 1 / -1 }
  .pg-guide .mondb table.drops { display: table; width: 100% }
  .pg-guide .mondb table.drops tbody { display: table-row-group }
  .pg-guide .mondb table.drops thead { display: table-header-group }
  .pg-guide .mondb table.drops tr { display: table-row; padding: 0; border: none; margin: 0; background: none }
  .pg-guide .mondb table.drops td, .pg-guide .mondb table.drops th { display: table-cell; border-top: 1px solid var(--line) }
}
</style>
