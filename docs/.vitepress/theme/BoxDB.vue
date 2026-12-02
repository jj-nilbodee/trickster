<script setup lang="ts">
// The box contents page: what each box, gift and set gives (PresentItemParam2), and what each Treasure Map
// gives and where it is used (TreasureMap_Item, TreasureMap_Teleport), from the Korean client data (28 Jan 2014).
// Data: docs/public/data/boxes.json. Item names come from LifeTO Knowledge by ID.
// Filters are kept in the URL query so a filtered list can be shared.
import { computed, onMounted, ref, watch } from 'vue'
import { withBase } from 'vitepress'

// item: [item id, name, share % (null when the box gives everything), count, 1 if it is in the equipment database]
type It = [number, string, number | null, number, 1?]
type Box = { id: number; n: string; k: string; a: number; c: number; it: It[]; kr?: 1 }
type TMap = { id: number; n: string; k: string; t: number; m: string[]; tp?: string[]; it: It[]; s?: [string, number, number]; kr?: 1 }

const PAGE = 40
const data = ref<{ box: Box[]; tm: TMap[] } | null>(null)
const failed = ref(false)
const tab = ref<'box' | 'tm'>('box')
const q = ref('')
const item = ref('')
const kr = ref(false)
const shown = ref(PAGE)

const fmt = (v: number) => v.toLocaleString('en-US')
const pct = (v: number) => (v >= 1 ? +v.toFixed(2) : +v.toPrecision(2)) + '%'
const eqLink = (n: string) => withBase('/equipment?q=' + encodeURIComponent(n))
const needle = computed(() => q.value.trim().toLowerCase())
const itemNeedle = computed(() => item.value.trim().toLowerCase())
const isHit = (x: It) => !!itemNeedle.value && x[1].toLowerCase().includes(itemNeedle.value)
const match = (o: { n: string; k: string; it: It[]; kr?: 1 }) => {
  if (!kr.value && o.kr) return false
  if (needle.value && !(o.n.toLowerCase().includes(needle.value) || o.k.includes(q.value.trim()))) return false
  if (itemNeedle.value && !o.it.some(isHit)) return false
  return true
}
const boxes = computed(() => (data.value?.box || []).filter(match))
const maps = computed(() => (data.value?.tm || []).filter(o => match(o) || (!itemNeedle.value && !!needle.value && o.m.some(m => m.toLowerCase().includes(needle.value)) && (kr.value || !o.kr))))
const list = computed(() => (tab.value === 'box' ? boxes.value : maps.value))
const page = computed(() => list.value.slice(0, shown.value))

function toQuery() {
  const p = new URLSearchParams()
  if (tab.value === 'tm') p.set('tab', 'tm')
  if (q.value) p.set('q', q.value)
  if (item.value) p.set('item', item.value)
  if (kr.value) p.set('kr', '1')
  const s = p.toString()
  history.replaceState(history.state, '', location.pathname + (s ? '?' + s : '') + location.hash)
}
onMounted(async () => {
  const p = new URLSearchParams(location.search)
  tab.value = p.get('tab') === 'tm' ? 'tm' : 'box'
  q.value = p.get('q') || ''
  item.value = p.get('item') || ''
  kr.value = p.has('kr')
  try {
    const r = await fetch(withBase('/data/boxes.json'))
    data.value = await r.json()
  } catch { failed.value = true }
  watch([tab, q, item, kr], () => { shown.value = PAGE; toQuery() })
})
</script>

<template>
  <div class="eqdb mondb boxdb">
    <div class="filters">
      <div class="grp">
        <button type="button" class="c" :class="{ on: tab === 'box' }" @click="tab = 'box'">กล่องและของขวัญ</button>
        <button type="button" class="c" :class="{ on: tab === 'tm' }" @click="tab = 'tm'">Treasure Map</button>
      </div>
      <div class="row"><input v-model="q" class="search" :placeholder="tab === 'box' ? 'ค้นชื่อกล่อง เช่น Stella Box' : 'ค้นชื่อแผนที่หรือแมพที่ใช้ เช่น Forest'" type="search" aria-label="ค้นชื่อ" /></div>
      <div class="row"><input v-model="item" class="search" placeholder="หาว่าไอเทมนี้ออกจากกล่องไหน เช่น Nikarium" type="search" aria-label="ค้นไอเทมข้างใน" /></div>
      <div class="grp checks"><label><input v-model="kr" type="checkbox" /> รวมของที่มีแค่ในเซิร์ฟเวอร์เกาหลี (ไม่มีใน LifeTO Knowledge)</label></div>
      <div class="row sum">
        <span class="n"><b>{{ data ? fmt(list.length) : '…' }}</b> {{ tab === 'box' ? 'กล่อง' : 'แผนที่' }}</span>
      </div>
    </div>
    <p v-if="failed" class="sub warn">โหลดข้อมูลไม่สำเร็จ ลองรีเฟรชหน้าอีกครั้ง</p>
    <p v-else-if="!data" class="sub">กำลังโหลดข้อมูล…</p>
    <p v-else-if="!list.length" class="sub">ไม่พบรายการที่ตรงกับการค้นหา</p>
    <div class="cards">
      <section v-for="o in page" :key="o.id" class="bx">
        <h3>{{ o.n }} <span v-if="o.kr" class="m">{{ o.k }}</span></h3>
        <p class="m" v-if="tab === 'box'">{{ (o as Box).a ? 'ได้ทุกชิ้นในรายการ' : `สุ่มได้ ${(o as Box).c} ชิ้น จากรายการนี้ ตามสัดส่วน` }}</p>
        <template v-else>
          <p class="m">ใช้ที่: {{ (o as TMap).m.join(', ') }} · มีเวลา {{ (o as TMap).t }} นาที</p>
          <p v-if="(o as TMap).tp" class="m">พาไปที่: {{ (o as TMap).tp!.join(', ') }}</p>
          <p v-if="(o as TMap).s" class="m">แถม {{ (o as TMap).s![0] }} × {{ (o as TMap).s![1] }}–{{ (o as TMap).s![2] }}</p>
        </template>
        <ul v-if="o.it.length">
          <li v-for="x in o.it" :key="x[0]" :class="{ hit: isHit(x) }">
            <a v-if="x[4]" :href="eqLink(x[1])">{{ x[1] }}</a><template v-else>{{ x[1] }}</template><template v-if="x[3] > 1"> × {{ fmt(x[3]) }}</template>
            <b v-if="x[2] != null" class="pc">{{ pct(x[2]) }}</b>
          </li>
        </ul>
      </section>
    </div>
    <div v-if="data && list.length > shown" class="pager">
      <button type="button" @click="shown += PAGE * 2">แสดงเพิ่ม ({{ fmt(Math.min(PAGE * 2, list.length - shown)) }} จากที่เหลือ {{ fmt(list.length - shown) }})</button>
    </div>
  </div>
</template>

<style>
.pg-guide .boxdb .cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 10px }
.pg-guide .boxdb section.bx { background: var(--surface); border: 1px solid var(--line); border-radius: 10px; padding: 10px 14px; display: flex; flex-direction: column; gap: 4px }
.pg-guide .boxdb section.bx h3 { margin: 0; font-size: 1rem; border: none; padding: 0 }
.pg-guide .boxdb section.bx p { margin: 0 }
.pg-guide .boxdb section.bx ul { margin: 4px 0 0; padding: 0; list-style: none; font-size: .9rem }
.pg-guide .boxdb section.bx li { display: flex; justify-content: space-between; gap: 8px; padding: 2px 0; border-top: 1px solid var(--line) }
.pg-guide .boxdb section.bx li:first-child { border-top: none }
.pg-guide .boxdb section.bx li.hit { color: var(--accent); font-weight: 600 }
.pg-guide .boxdb .pc { font-variant-numeric: tabular-nums; white-space: nowrap }
</style>
