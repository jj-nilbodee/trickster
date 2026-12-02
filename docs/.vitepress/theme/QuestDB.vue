<script setup lang="ts">
// The monster quest page: timed hunting quests (MonsterQuestInfo) and party hunting quests (PartyMonQuestInfo)
// from the Korean client data (28 Jan 2014), with rewards from MonsterQuestResult_* / PMonQuestResult_*.
// Data: docs/public/data/quests.json. Quest, NPC and location names come from LifeTO Knowledge by quest ID.
// Filters are kept in the URL query so a filtered list can be shared.
import { computed, onMounted, ref, watch } from 'vue'
import { withBase } from 'vitepress'

// mq target: [monster, count, minutes, exp, tm, min lv, max lv]; pq target: [monster, count]
type Rw = [string, number][][]
type MQ = { id: number; n: string; c: string; p: string; lv: [number, number]; t: [string, number, number, number, number, number, number][]; rw: Rw; mx: number; kr?: 1 }
type PQ = { id: number; n: string; c: string; p: string; lv: [number, number]; tm: number; t: [string, number][]; exp: number; tmx: number; rw: Rw; mx: number; kr?: 1 }

const PAGE = 40
const data = ref<{ mq: MQ[]; pq: PQ[] } | null>(null)
const failed = ref(false)
const tab = ref<'mq' | 'pq'>('mq')
const q = ref('')
const lv = ref<number | ''>('')
const kr = ref(false)
const shown = ref(PAGE)

const fmt = (v: number) => v.toLocaleString('en-US')
const needle = computed(() => q.value.trim().toLowerCase())
const has = (s: string) => s.toLowerCase().includes(needle.value)
function keep(o: MQ | PQ) {
  if (!kr.value && o.kr) return false
  if (lv.value !== '' && (Number(lv.value) < o.lv[0] || Number(lv.value) > o.lv[1])) return false
  return !needle.value || has(o.n) || has(o.c) || has(o.p) || o.t.some(t => has(t[0])) || o.rw.some(r => r.some(x => has(x[0])))
}
// With a level given, a monster quest only shows the targets for that level.
const targets = (o: MQ) => (lv.value === '' ? o.t : o.t.filter(t => Number(lv.value) >= t[5] && Number(lv.value) <= t[6]))
const list = computed<(MQ | PQ)[]>(() => (tab.value === 'mq' ? data.value?.mq || [] : data.value?.pq || []).filter(keep))
const page = computed(() => list.value.slice(0, shown.value))
const rwLine = (r: [string, number][]) => r.map(([n, c]) => (n === 'Galder' ? `${fmt(c)} Galder` : c > 1 ? `${n} × ${fmt(c)}` : n)).join(', ')
const repeat = (mx: number) => (mx === 1 ? 'ทำได้ครั้งเดียว' : mx > 1 ? `ทำได้ ${mx} ครั้ง` : 'ทำซ้ำได้')

function toQuery() {
  const p = new URLSearchParams()
  if (tab.value === 'pq') p.set('tab', 'pq')
  if (q.value) p.set('q', q.value)
  if (lv.value !== '') p.set('lv', String(lv.value))
  if (kr.value) p.set('kr', '1')
  const s = p.toString()
  history.replaceState(history.state, '', location.pathname + (s ? '?' + s : '') + location.hash)
}
onMounted(async () => {
  const p = new URLSearchParams(location.search)
  tab.value = p.get('tab') === 'pq' ? 'pq' : 'mq'
  q.value = p.get('q') || ''
  lv.value = p.get('lv') ? Number(p.get('lv')) : ''
  kr.value = p.has('kr')
  try {
    const r = await fetch(withBase('/data/quests.json'))
    data.value = await r.json()
  } catch { failed.value = true }
  watch([tab, q, lv, kr], () => { shown.value = PAGE; toQuery() })
})
</script>

<template>
  <div class="eqdb mondb boxdb">
    <div class="filters">
      <div class="grp">
        <button type="button" class="c" :class="{ on: tab === 'mq' }" @click="tab = 'mq'">เควสล่ามอน (Monster Quest)</button>
        <button type="button" class="c" :class="{ on: tab === 'pq' }" @click="tab = 'pq'">เควสปาร์ตี้ (Party Quest)</button>
      </div>
      <div class="row">
        <input v-model="q" class="search" placeholder="ค้นชื่อเควส NPC แมพ มอน หรือรางวัล" type="search" aria-label="ค้นเควส" />
        <span class="lv"><label>เลเวลฉัน <input v-model.number="lv" type="number" min="1" max="999" inputmode="numeric" placeholder="เช่น 120" aria-label="เลเวลตัวละคร" /></label></span>
      </div>
      <div class="grp checks"><label><input v-model="kr" type="checkbox" /> รวมเควสที่ไม่มีใน LifeTO Knowledge (มีแค่เซิร์ฟเวอร์เกาหลี)</label></div>
      <div class="row sum"><span class="n"><b>{{ data ? fmt(list.length) : '…' }}</b> เควส</span></div>
    </div>
    <p v-if="failed" class="sub warn">โหลดข้อมูลไม่สำเร็จ ลองรีเฟรชหน้าอีกครั้ง</p>
    <p v-else-if="!data" class="sub">กำลังโหลดข้อมูล…</p>
    <p v-else-if="!list.length" class="sub">ไม่พบเควสที่ตรงกับการค้นหา</p>
    <div class="cards">
      <section v-for="o in page" :key="o.id" class="bx">
        <h3>{{ o.n }}</h3>
        <p class="m">{{ o.c }} · {{ o.p }} · Lv {{ o.lv[0] }}–{{ o.lv[1] }} · {{ repeat(o.mx) }}</p>
        <ul v-if="tab === 'mq'">
          <li v-for="t in targets(o as MQ)" :key="t[0] + t[5]">
            <span>ล่า {{ t[0] }} × {{ t[1] }} ใน {{ t[2] }} นาที<span v-if="(o as MQ).t.length > 1" class="m"> (Lv {{ t[5] }}–{{ t[6] }})</span></span>
            <b v-if="t[3] || t[4]" class="pc">{{ t[3] ? 'EXP ' + fmt(t[3]) : '' }}{{ t[3] && t[4] ? ' · ' : '' }}{{ t[4] ? 'TM ' + fmt(t[4]) : '' }}</b>
          </li>
        </ul>
        <template v-else>
          <p>ล่า {{ (o as PQ).t.map(t => `${t[0]} × ${t[1]}`).join(', ') }} ใน {{ (o as PQ).tm }} นาที</p>
          <p v-if="(o as PQ).exp || (o as PQ).tmx" class="m">EXP {{ fmt((o as PQ).exp) }} · TM {{ fmt((o as PQ).tmx) }}</p>
        </template>
        <p v-for="(r, i) in o.rw" :key="i"><span class="m">รางวัล{{ o.rw.length > 1 ? ` แบบ ${i + 1}` : '' }}:</span> {{ rwLine(r) }}</p>
      </section>
    </div>
    <div v-if="data && list.length > shown" class="pager">
      <button type="button" @click="shown += PAGE * 2">แสดงเพิ่ม ({{ fmt(Math.min(PAGE * 2, list.length - shown)) }} จากที่เหลือ {{ fmt(list.length - shown) }})</button>
    </div>
  </div>
</template>
