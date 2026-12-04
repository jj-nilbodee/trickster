<script setup lang="ts">
// The MyShop (cash item) search page: every cash item in the Thai client data that has a price, with its
// category, price, stats, description and the contents of package sets.
// Data: docs/public/data/myshop.json, built from ItemParamCM2 (rows with Ncash > 0) and CMSetItemParam.
// Korean-only, [KR] / [JP] and test items are left out. The client has no list of what is on sale right now.
// Filters are kept in the URL query so a filtered list can be shared.
import { computed, onMounted, ref, watch } from 'vue'
import { withBase } from 'vitepress'

type Item = { id: number; n: string; c: string; p: number; s?: Record<string, number>; lv?: number; u?: string; d?: string; pk?: string[]; i?: number }

const PAGE = 60
const CATS: [string, string][] = [
  ['fs', 'ชุดแฟชั่น'], ['pet', 'สัตว์เลี้ยง'], ['wp', 'อาวุธ'], ['hat', 'หมวก'], ['shield', 'โล่'], ['acc', 'เครื่องประดับ'],
  ['cape', 'ผ้าคลุม'], ['inner', 'เสื้อ'], ['head', 'ประดับหัว'], ['face', 'ประดับหน้า'], ['comp', 'ของผสม/หลอม'],
  ['drill', 'สว่าน'], ['use', 'ของใช้'], ['other', 'อื่นๆ'],
]
const CAT_NAME = Object.fromEntries(CATS)
const SORTS: [string, string][] = [['n', 'ชื่อ'], ['p', 'ราคา'], ['lv', 'เลเวล']]

const items = ref<Item[] | null>(null)
const failed = ref(false)
const q = ref('')
const cats = ref<string[]>([])
const packOnly = ref(false)
const statOnly = ref(false)
const pMax = ref<number | ''>('')
const sort = ref('n')
const desc = ref(false)
const shown = ref(PAGE)
const open = ref<number | null>(null)

const icon = (it: Item) => withBase(`/img/ms/${it.i}.png`)
const fmt = (v: number) => v.toLocaleString('en-US')
const statLine = (it: Item) => Object.entries(it.s || {}).map(([k, v]) => `${k} ${v > 0 ? '+' : ''}${fmt(v)}`)
const needle = computed(() => q.value.trim().toLowerCase())
const activeCount = computed(() => [needle.value, cats.value.length, packOnly.value, statOnly.value, pMax.value !== ''].filter(Boolean).length)

const filtered = computed(() => {
  const list = items.value || []
  const n = needle.value
  const hi = pMax.value === '' ? Infinity : Number(pMax.value)
  const out = list.filter(it => {
    if (cats.value.length && !cats.value.includes(it.c)) return false
    if (packOnly.value && !it.pk) return false
    if (statOnly.value && !it.s) return false
    if (it.p > hi) return false
    if (n && !(it.n.toLowerCase().includes(n) || String(it.id) === n || (it.u || '').toLowerCase().includes(n) || (it.pk || []).some(x => x.toLowerCase().includes(n)))) return false
    return true
  })
  const k = sort.value
  const dir = desc.value ? -1 : 1
  const val = (it: Item): number | string => (k === 'n' ? it.n.toLowerCase() : k === 'p' ? it.p : it.lv ?? -1)
  return out.slice().sort((a, b) => {
    const x = val(a), y = val(b)
    return (x < y ? -1 : x > y ? 1 : 0) * dir || a.n.localeCompare(b.n)
  })
})
const page = computed(() => filtered.value.slice(0, shown.value))

function toggleCat(c: string) {
  cats.value = cats.value.includes(c) ? cats.value.filter(x => x !== c) : [...cats.value, c]
}
function sortBy(k: string) {
  if (sort.value === k) desc.value = !desc.value
  else { sort.value = k; desc.value = k === 'p' }
}
function reset() {
  q.value = ''; cats.value = []; packOnly.value = false; statOnly.value = false; pMax.value = ''; sort.value = 'n'; desc.value = false
}
function toQuery() {
  const p = new URLSearchParams()
  if (q.value) p.set('q', q.value)
  if (cats.value.length) p.set('cat', cats.value.join(','))
  if (packOnly.value) p.set('pack', '1')
  if (statOnly.value) p.set('stat', '1')
  if (pMax.value !== '') p.set('max', String(pMax.value))
  if (sort.value !== 'n' || desc.value) p.set('sort', sort.value + (desc.value ? '-' : ''))
  const s = p.toString()
  history.replaceState(history.state, '', location.pathname + (s ? '?' + s : '') + location.hash)
}
function fromQuery() {
  const p = new URLSearchParams(location.search)
  q.value = p.get('q') || ''
  cats.value = (p.get('cat') || '').split(',').filter(c => c in CAT_NAME)
  packOnly.value = p.has('pack')
  statOnly.value = p.has('stat')
  pMax.value = p.get('max') ? Number(p.get('max')) : ''
  const s = p.get('sort') || 'n'
  sort.value = SORTS.some(x => x[0] === s.replace(/-$/, '')) ? s.replace(/-$/, '') : 'n'
  desc.value = s.endsWith('-')
}
onMounted(async () => {
  fromQuery()
  try {
    const r = await fetch(withBase('/data/myshop.json'))
    items.value = await r.json()
  } catch { failed.value = true }
  watch([q, cats, packOnly, statOnly, pMax, sort, desc], () => { shown.value = PAGE; toQuery() }, { deep: true })
})
</script>

<template>
  <div class="eqdb msdb">
    <div class="filters">
      <div class="row">
        <input v-model="q" class="search" placeholder="ค้นชื่อไอเทม หรือของในแพ็ค เช่น Wing, Diablo Set" type="search" aria-label="ค้นไอเทม MyShop" />
        <span class="lv"><label>ราคาไม่เกิน <input v-model.number="pMax" type="number" min="0" inputmode="numeric" placeholder="เช่น 3000" aria-label="ราคาไม่เกิน" /></label></span>
      </div>
      <div class="grp">
        <span class="gn">หมวด</span>
        <button v-for="c in CATS" :key="c[0]" type="button" class="c" :class="{ on: cats.includes(c[0]) }" :aria-pressed="cats.includes(c[0])" @click="toggleCat(c[0])">{{ c[1] }}</button>
      </div>
      <div class="grp checks">
        <label><input v-model="statOnly" type="checkbox" /> เฉพาะของที่มีสเตตัส</label>
        <label><input v-model="packOnly" type="checkbox" /> เฉพาะแพ็ค/เซ็ต</label>
      </div>
      <div class="row sum">
        <span class="n"><b>{{ items ? fmt(filtered.length) : '…' }}</b> ชิ้น<template v-if="items"> จาก {{ fmt(items.length) }}</template></span>
        <label class="srt">เรียงตาม <select v-model="sort" aria-label="เรียงตาม" @change="desc = sort === 'p'"><option v-for="s in SORTS" :key="s[0]" :value="s[0]">{{ s[1] }}</option></select></label>
        <button type="button" @click="desc = !desc" :aria-label="desc ? 'มากไปน้อย' : 'น้อยไปมาก'">{{ desc ? '↓ มาก→น้อย' : '↑ น้อย→มาก' }}</button>
        <button v-if="activeCount" type="button" @click="reset">ล้างตัวกรอง ({{ activeCount }})</button>
      </div>
    </div>
    <p v-if="failed" class="sub warn">โหลดข้อมูลไม่สำเร็จ ลองรีเฟรชหน้าอีกครั้ง</p>
    <p v-else-if="!items" class="sub">กำลังโหลดรายการ MyShop…</p>
    <p v-else-if="!filtered.length" class="sub">ไม่พบไอเทมที่ตรงกับตัวกรอง ลองเอาตัวกรองบางอันออก</p>
    <table v-if="items && filtered.length">
      <thead><tr>
        <th><button type="button" class="sb" @click="sortBy('n')">ไอเทม{{ sort === 'n' ? (desc ? ' ↓' : ' ↑') : '' }}</button></th>
        <th><button type="button" class="sb" @click="sortBy('p')">ราคา{{ sort === 'p' ? (desc ? ' ↓' : ' ↑') : '' }}</button></th>
        <th>สเตตัส / ของในแพ็ค</th>
      </tr></thead>
      <tbody>
        <template v-for="it in page" :key="it.id">
          <tr class="it" :class="{ open: open === it.id }" @click="open = open === it.id ? null : it.id">
            <td class="nm" data-l="ไอเทม">
              <span class="ic" aria-hidden="true"><img v-if="it.i != null" :src="icon(it)" alt="" loading="lazy" decoding="async" /></span>
              <button type="button" class="nb" :aria-expanded="open === it.id" @click.stop="open = open === it.id ? null : it.id">{{ it.n }}</button>
              <span class="meta"><span class="chip">{{ CAT_NAME[it.c] }}</span><span v-if="it.pk" class="chip">แพ็ค {{ it.pk.length }} ชิ้น</span><span v-if="it.lv" class="chip">Lv {{ it.lv }}</span></span>
            </td>
            <td class="nw" data-l="ราคา">{{ fmt(it.p) }}</td>
            <td data-l="สเตตัส">
              <template v-if="it.s"><span v-for="s in statLine(it)" :key="s" class="sv">{{ s }}</span></template>
              <template v-else-if="it.pk"><span v-for="x in it.pk.slice(0, 3)" :key="x" class="sv">{{ x }}</span><span v-if="it.pk.length > 3" class="m">+{{ it.pk.length - 3 }}</span></template>
              <span v-else class="m">–</span>
            </td>
          </tr>
          <tr v-if="open === it.id" class="det">
            <td colspan="3">
              <div class="dbox">
                <img v-if="it.i != null" class="big" :src="icon(it)" :alt="it.n" />
                <p v-if="it.d" class="ds">{{ it.d }}</p>
                <dl>
                  <div v-if="it.u"><dt>ใช้ทำอะไร</dt><dd>{{ it.u }}</dd></div>
                  <div v-if="it.pk"><dt>ในแพ็คมี</dt><dd><span v-for="x in it.pk" :key="x" class="sv">{{ x }}</span></dd></div>
                  <div><dt>ราคา</dt><dd>{{ fmt(it.p) }} <span class="m">(ราคาในไฟล์เกมไทย ราคาจริงในร้านอาจต่างไป)</span></dd></div>
                  <div><dt>ID</dt><dd>{{ it.id }}</dd></div>
                </dl>
                <a :href="'https://knowledge.lifeto.co/items/' + it.id" target="_blank" rel="noopener" @click.stop>ดูใน LifeTO Knowledge ↗</a>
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
.pg-guide .msdb input.search { flex: 1 1 260px }
.pg-guide .msdb .lv input { width: 7.5em }
.pg-guide .msdb .dbox { padding-left: 0 }
.pg-guide .msdb .m { color: var(--muted); font-size: .85rem }
.pg-guide .msdb td.nm .ic { display: inline-flex; align-items: center; justify-content: center; width: 36px; height: 36px; margin-right: .5rem; vertical-align: middle; border-radius: 6px; background: var(--chip); flex: none }
.pg-guide .msdb td.nm .ic img { max-width: 32px; max-height: 32px; image-rendering: pixelated }
.pg-guide .msdb .dbox img.big { align-self: flex-start; width: auto; height: 60px; box-sizing: content-box; image-rendering: pixelated; background: var(--chip); border-radius: 8px; padding: 6px }
@media (max-width: 700px) {
  .pg-guide .msdb tr.it { grid-template-columns: 1fr 1fr }
  .pg-guide .msdb tr.it td.nm { grid-column: 1 / -1 }
  .pg-guide .msdb tr.it td:last-child { grid-column: 1 / -1 }
}
</style>
