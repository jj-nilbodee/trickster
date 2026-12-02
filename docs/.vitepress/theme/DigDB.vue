<script setup lang="ts">
// The dig table page: what each map gives when you dig, with each item's share of the dig results.
// Data: docs/public/data/dig.json, built from MapItem_All and MapItem_ETC_Table in the Korean client data
// (28 Jan 2014), with dig depth and dig chance from MapInfoEx. Map names come from LifeTO Knowledge by ID.
// Filters are kept in the URL query so a filtered list can be shared.
import { computed, onMounted, ref, watch } from 'vue'
import { withBase } from 'vitepress'

// item: [item id, name, share %, 1 if it is in the equipment database]
type It = [number, string, number, 1?]
type DigMap = { id: number; n: string; k: string; dep?: [number, number]; p?: number; it: It[] }

const PAGE = 60
const maps = ref<DigMap[] | null>(null)
const failed = ref(false)
const q = ref('')
const item = ref('')
const shown = ref(PAGE)
const open = ref<number | null>(null)

const fmt = (v: number) => v.toLocaleString('en-US')
const pct = (v: number) => (v >= 1 ? +v.toFixed(2) : v >= 0.01 ? +v.toFixed(3) : +v.toPrecision(2)) + '%'
const eqLink = (n: string) => withBase('/equipment?q=' + encodeURIComponent(n))
const needle = computed(() => q.value.trim().toLowerCase())
const itemNeedle = computed(() => item.value.trim().toLowerCase())
const hits = (m: DigMap) => (itemNeedle.value ? m.it.filter(d => d[1].toLowerCase().includes(itemNeedle.value)) : [])
const filtered = computed(() => {
  const out = (maps.value || []).filter(m => {
    if (needle.value && !(m.n.toLowerCase().includes(needle.value) || m.k.includes(q.value.trim()))) return false
    if (itemNeedle.value && !hits(m).length) return false
    return true
  })
  if (itemNeedle.value) {
    const best = (m: DigMap) => Math.max(...hits(m).map(d => d[2]))
    return out.slice().sort((a, b) => best(b) - best(a))
  }
  return out
})
const page = computed(() => filtered.value.slice(0, shown.value))

function toQuery() {
  const p = new URLSearchParams()
  if (q.value) p.set('q', q.value)
  if (item.value) p.set('item', item.value)
  const s = p.toString()
  history.replaceState(history.state, '', location.pathname + (s ? '?' + s : '') + location.hash)
}
onMounted(async () => {
  const p = new URLSearchParams(location.search)
  q.value = p.get('q') || ''
  item.value = p.get('item') || ''
  try {
    const r = await fetch(withBase('/data/dig.json'))
    maps.value = await r.json()
  } catch { failed.value = true }
  watch([q, item], () => { shown.value = PAGE; toQuery() })
})
</script>

<template>
  <div class="eqdb mondb">
    <div class="filters">
      <div class="row"><input v-model="q" class="search" placeholder="ค้นชื่อแมพ เช่น Caballa, Swamp Field" type="search" aria-label="ค้นแมพ" /></div>
      <div class="row"><input v-model="item" class="search" placeholder="หาว่าขุดไอเทมนี้ได้ที่ไหน เช่น Lapis Lazuli" type="search" aria-label="ค้นไอเทม" /></div>
      <div class="row sum">
        <span class="n"><b>{{ maps ? fmt(filtered.length) : '…' }}</b> แมพ<template v-if="maps"> จาก {{ fmt(maps.length) }}</template></span>
        <button v-if="q || item" type="button" @click="q = ''; item = ''">ล้างการค้นหา</button>
      </div>
    </div>
    <p v-if="failed" class="sub warn">โหลดข้อมูลไม่สำเร็จ ลองรีเฟรชหน้าอีกครั้ง</p>
    <p v-else-if="!maps" class="sub">กำลังโหลดตารางขุด…</p>
    <p v-else-if="!filtered.length" class="sub">ไม่พบแมพที่ตรงกับการค้นหา</p>
    <table v-if="maps && filtered.length">
      <thead><tr><th>แมพ</th><th>ความลึก</th><th>{{ itemNeedle ? 'ไอเทมที่ค้น' : 'ของที่ออกบ่อย' }}</th></tr></thead>
      <tbody>
        <template v-for="m in page" :key="m.id">
          <tr class="it" :class="{ open: open === m.id }" @click="open = open === m.id ? null : m.id">
            <td class="nm" data-l="แมพ">
              <button type="button" class="nb" :aria-expanded="open === m.id" @click.stop="open = open === m.id ? null : m.id">{{ m.n }}</button>
              <span class="meta"><span class="chip">{{ m.it.length }} อย่าง</span></span>
            </td>
            <td class="nw" data-l="ความลึก">{{ m.dep && m.dep[1] ? m.dep[0] + '–' + m.dep[1] : '–' }}</td>
            <td :data-l="itemNeedle ? 'ไอเทมที่ค้น' : 'ออกบ่อย'">
              <span v-for="d in (itemNeedle ? hits(m) : m.it.slice(0, 4))" :key="d[0]" class="sv">{{ d[1] }} <b>{{ pct(d[2]) }}</b></span>
            </td>
          </tr>
          <tr v-if="open === m.id" class="det">
            <td colspan="3">
              <div class="dbox">
                <dl>
                  <div><dt>ชื่อเกาหลี</dt><dd>{{ m.k }} <span class="m">(แมพ ID {{ m.id }})</span></dd></div>
                  <div v-if="m.dep && m.dep[1]"><dt>ความลึกขุด</dt><dd>{{ m.dep[0] }}–{{ m.dep[1] }}<template v-if="m.p"> · ค่าโอกาสขุดเจอในไฟล์ {{ m.p }}%</template></dd></div>
                </dl>
                <table class="drops">
                  <thead><tr><th>ไอเทม</th><th>สัดส่วน</th></tr></thead>
                  <tbody>
                    <tr v-for="d in m.it" :key="d[0]">
                      <td><a v-if="d[3]" :href="eqLink(d[1])" @click.stop>{{ d[1] }}</a><template v-else>{{ d[1] }}</template></td>
                      <td class="nw">{{ pct(d[2]) }}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </td>
          </tr>
        </template>
      </tbody>
    </table>
    <div v-if="maps && filtered.length > shown" class="pager">
      <button type="button" @click="shown += PAGE * 2">แสดงเพิ่ม ({{ fmt(Math.min(PAGE * 2, filtered.length - shown)) }} จากที่เหลือ {{ fmt(filtered.length - shown) }})</button>
    </div>
  </div>
</template>
