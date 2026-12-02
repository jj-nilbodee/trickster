<script setup lang="ts">
// The shop page: what NPC shops sell in each map with prices (MapInfoEx.ShopTable -> Shop_* -> ShopItem_*),
// and what exchange NPCs trade (NpcTalk_*.ExcShopTable -> Exchange_Shop_* -> ExchangeShopContents),
// from the Korean client data (28 Jan 2014). Data: docs/public/data/shops.json.
// Filters are kept in the URL query so a filtered list can be shared.
import { computed, onMounted, ref, watch } from 'vue'
import { withBase } from 'vitepress'

// shop item: [item id, name, price, 1 if it is in the equipment database]
type SIt = [number, string, number, 1?]
type Shop = { id: number; n: string; it: SIt[] }
type Ex = { id: number; r: [number, string, 1?][]; q: [number, string, number][]; w: string[]; f?: number; lv?: number; kr?: 1 }

const PAGE = 60
const data = ref<{ shop: Shop[]; ex: Ex[] } | null>(null)
const failed = ref(false)
const tab = ref<'shop' | 'ex'>('shop')
const q = ref('')
const kr = ref(false)
const shown = ref(PAGE)

const fmt = (v: number) => v.toLocaleString('en-US')
const eqLink = (n: string) => withBase('/equipment?q=' + encodeURIComponent(n))
const needle = computed(() => q.value.trim().toLowerCase())
const has = (s: string) => s.toLowerCase().includes(needle.value)
const shops = computed(() => (data.value?.shop || [])
  .map(s => (!needle.value || has(s.n) ? s : { ...s, it: s.it.filter(x => has(x[1])) }))
  .filter(s => s.it.length))
const exs = computed(() => (data.value?.ex || []).filter(o => {
  if (!kr.value && o.kr) return false
  return !needle.value || o.r.some(x => has(x[1])) || o.q.some(x => has(x[1])) || o.w.some(has)
}))
const count = computed(() => (tab.value === 'shop' ? shops.value.length : exs.value.length))
const exPage = computed(() => exs.value.slice(0, shown.value))
const whereShort = (w: string[]) => (w.length > 4 ? `${w.slice(0, 2).join(', ')} และอีก ${w.length - 2} แมพ` : w.join(', '))

function toQuery() {
  const p = new URLSearchParams()
  if (tab.value === 'ex') p.set('tab', 'ex')
  if (q.value) p.set('q', q.value)
  if (kr.value) p.set('kr', '1')
  const s = p.toString()
  history.replaceState(history.state, '', location.pathname + (s ? '?' + s : '') + location.hash)
}
onMounted(async () => {
  const p = new URLSearchParams(location.search)
  tab.value = p.get('tab') === 'ex' ? 'ex' : 'shop'
  q.value = p.get('q') || ''
  kr.value = p.has('kr')
  try {
    const r = await fetch(withBase('/data/shops.json'))
    data.value = await r.json()
  } catch { failed.value = true }
  watch([tab, q, kr], () => { shown.value = PAGE; toQuery() })
})
</script>

<template>
  <div class="eqdb mondb boxdb">
    <div class="filters">
      <div class="grp">
        <button type="button" class="c" :class="{ on: tab === 'shop' }" @click="tab = 'shop'">ร้านค้า NPC</button>
        <button type="button" class="c" :class="{ on: tab === 'ex' }" @click="tab = 'ex'">NPC แลกของ</button>
      </div>
      <div class="row"><input v-model="q" class="search" :placeholder="tab === 'shop' ? 'ค้นชื่อไอเทมหรือแมพ เช่น Distilled Water, Black Market' : 'ค้นของที่ได้ ของที่ต้องใช้ หรือแมพ'" type="search" aria-label="ค้นหา" /></div>
      <div v-if="tab === 'ex'" class="grp checks"><label><input v-model="kr" type="checkbox" /> รวมการแลกที่ของมีแค่ในเซิร์ฟเวอร์เกาหลี</label></div>
      <div class="row sum"><span class="n"><b>{{ data ? fmt(count) : '…' }}</b> {{ tab === 'shop' ? 'แมพที่มีร้าน' : 'รายการแลก' }}</span></div>
    </div>
    <p v-if="failed" class="sub warn">โหลดข้อมูลไม่สำเร็จ ลองรีเฟรชหน้าอีกครั้ง</p>
    <p v-else-if="!data" class="sub">กำลังโหลดข้อมูล…</p>
    <p v-else-if="!count" class="sub">ไม่พบรายการที่ตรงกับการค้นหา</p>
    <div v-if="data && tab === 'shop'" class="cards shop">
      <section v-for="s in shops" :key="s.id" class="bx">
        <h3>{{ s.n }}</h3>
        <ul>
          <li v-for="x in s.it" :key="x[0]"><span><a v-if="x[3]" :href="eqLink(x[1])">{{ x[1] }}</a><template v-else>{{ x[1] }}</template></span><b class="pc">{{ fmt(x[2]) }}</b></li>
        </ul>
      </section>
    </div>
    <table v-if="data && tab === 'ex' && exs.length">
      <thead><tr><th>ได้</th><th>ต้องใช้</th><th>แลกที่</th></tr></thead>
      <tbody>
        <tr v-for="o in exPage" :key="o.id">
          <td class="nm" data-l="ได้"><template v-for="(x, i) in o.r" :key="x[0]"><template v-if="i"> หรือ </template><a v-if="x[2]" :href="eqLink(x[1])">{{ x[1] }}</a><template v-else>{{ x[1] }}</template></template><span v-if="o.lv" class="meta"><span class="chip">Lv {{ o.lv }}+</span></span></td>
          <td data-l="ต้องใช้"><span v-for="x in o.q" :key="x[0]" class="sv">{{ x[1] }} × {{ fmt(x[2]) }}</span><span v-if="o.f" class="sv">{{ fmt(o.f) }} Galder</span></td>
          <td data-l="แลกที่"><span :title="o.w.join(', ')">{{ whereShort(o.w) }}</span></td>
        </tr>
      </tbody>
    </table>
    <div v-if="data && tab === 'ex' && exs.length > shown" class="pager">
      <button type="button" @click="shown += PAGE * 2">แสดงเพิ่ม ({{ fmt(Math.min(PAGE * 2, exs.length - shown)) }} จากที่เหลือ {{ fmt(exs.length - shown) }})</button>
    </div>
  </div>
</template>

<style>
.pg-guide .boxdb .cards.shop ul { max-height: 24em; overflow-y: auto; padding-right: 4px }
</style>
