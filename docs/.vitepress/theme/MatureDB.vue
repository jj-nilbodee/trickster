<script setup lang="ts">
// The Mature Compound page: which material adds which stat, by how much, from which equipment level.
// Data: docs/public/data/mature.json, built from Maturing_Compound in the Korean client data (28 Jan 2014).
// Rows: [item id, material name, stat, min, max, equipment level]. Filters are kept in the URL query.
import { computed, onMounted, ref, watch } from 'vue'
import { withBase } from 'vitepress'

type Row = [number, string, string, number, number, number]
const PAGE = 80
const rows = ref<Row[] | null>(null)
const failed = ref(false)
const q = ref('')
const stat = ref('')
const lv = ref<number | ''>('')
const shown = ref(PAGE)
const fmt = (v: number) => v.toLocaleString('en-US')
const stats = computed(() => [...new Set((rows.value || []).map(r => r[2]))])
const filtered = computed(() => {
  const n = q.value.trim().toLowerCase()
  const want = lv.value === '' ? null : Number(lv.value)
  let out = (rows.value || []).filter(r => (!n || r[1].toLowerCase().includes(n)) && (!stat.value || r[2] === stat.value) && (want == null || r[5] <= want))
  // For a given equipment level, the best material per stat comes first.
  if (want != null) out = out.slice().sort((a, b) => b[5] - a[5] || b[4] - a[4])
  return out
})
const page = computed(() => filtered.value.slice(0, shown.value))
function toQuery() {
  const p = new URLSearchParams()
  if (q.value) p.set('q', q.value)
  if (stat.value) p.set('stat', stat.value)
  if (lv.value !== '') p.set('lv', String(lv.value))
  const s = p.toString()
  history.replaceState(history.state, '', location.pathname + (s ? '?' + s : '') + location.hash)
}
onMounted(async () => {
  const p = new URLSearchParams(location.search)
  q.value = p.get('q') || ''
  stat.value = p.get('stat') || ''
  lv.value = p.get('lv') ? Number(p.get('lv')) : ''
  try {
    const r = await fetch(withBase('/data/mature.json'))
    rows.value = await r.json()
  } catch { failed.value = true }
  watch([q, stat, lv], () => { shown.value = PAGE; toQuery() })
})
</script>

<template>
  <div class="eqdb mondb">
    <div class="filters">
      <div class="row">
        <input v-model="q" class="search" placeholder="ค้นชื่อวัตถุดิบ เช่น Sharp Leg" type="search" aria-label="ค้นวัตถุดิบ" />
        <span class="lv"><label>Lv อุปกรณ์ <input v-model.number="lv" type="number" min="0" max="999" inputmode="numeric" placeholder="เช่น 150" aria-label="เลเวลอุปกรณ์" /></label></span>
      </div>
      <div class="grp">
        <span class="gn">สเตตัส</span>
        <button type="button" class="c" :class="{ on: !stat }" @click="stat = ''">ทั้งหมด</button>
        <button v-for="s in stats" :key="s" type="button" class="c" :class="{ on: stat === s }" :aria-pressed="stat === s" @click="stat = stat === s ? '' : s">{{ s }}</button>
      </div>
      <div class="row sum"><span class="n"><b>{{ rows ? fmt(filtered.length) : '…' }}</b> วัตถุดิบ</span></div>
    </div>
    <p v-if="failed" class="sub warn">โหลดข้อมูลไม่สำเร็จ ลองรีเฟรชหน้าอีกครั้ง</p>
    <p v-else-if="!rows" class="sub">กำลังโหลดข้อมูล…</p>
    <p v-else-if="!filtered.length" class="sub">ไม่พบวัตถุดิบที่ตรงกับการค้นหา</p>
    <table v-if="rows && filtered.length">
      <thead><tr><th>วัตถุดิบ</th><th>สเตตัส</th><th>เพิ่มได้</th><th>Lv อุปกรณ์</th></tr></thead>
      <tbody>
        <tr v-for="r in page" :key="r[0]">
          <td class="nm" data-l="วัตถุดิบ">{{ r[1] }}</td>
          <td class="nw" data-l="สเตตัส">{{ r[2] }}</td>
          <td class="nw" data-l="เพิ่มได้">+{{ fmt(r[3]) }} ถึง +{{ fmt(r[4]) }}</td>
          <td class="nw" data-l="Lv อุปกรณ์">{{ r[5] }}+</td>
        </tr>
      </tbody>
    </table>
    <div v-if="rows && filtered.length > shown" class="pager">
      <button type="button" @click="shown += PAGE * 2">แสดงเพิ่ม ({{ fmt(Math.min(PAGE * 2, filtered.length - shown)) }} จากที่เหลือ {{ fmt(filtered.length - shown) }})</button>
    </div>
  </div>
</template>
