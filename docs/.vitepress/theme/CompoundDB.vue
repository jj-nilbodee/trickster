<script setup lang="ts">
// The compound recipe page: every recipe from Compound_Potion, Compound_Rare and Compound_Throw in the
// Korean client data (28 Jan 2014), with ingredients, success chance, fee and which NPC in which map makes it.
// Data: docs/public/data/compound.json. Item names come from LifeTO Knowledge by ID.
// Filters are kept in the URL query so a filtered list can be shared.
import { computed, onMounted, ref, watch } from 'vue'
import { withBase } from 'vitepress'

type Recipe = {
  id: number; c: string; r: [number, string, 1?][]; q: [number, string, number][]; p: number; f: number; lv: number
  w: [string, string][]; x?: string
}

const PAGE = 60
const recipes = ref<Recipe[] | null>(null)
const failed = ref(false)
const q = ref('')
const npc = ref('')
const all = ref(false)
const shown = ref(PAGE)

const fmt = (v: number) => v.toLocaleString('en-US')
const eqLink = (n: string) => withBase('/equipment?q=' + encodeURIComponent(n))
const npcs = computed(() => {
  const c = new Map<string, number>()
  for (const r of recipes.value || []) for (const n of new Set(r.w.map(w => w[0]))) c.set(n, (c.get(n) || 0) + 1)
  return [...c.entries()].sort((a, b) => b[1] - a[1]).map(e => e[0])
})
const whereLine = (r: Recipe) => {
  const by = new Map<string, string[]>()
  for (const [n, m] of r.w) by.set(n, [...(by.get(n) || []), m])
  // Vn and Sd stand in every Black Market, so a long list of Black Markets is shortened.
  const short = (ms: string[]) =>
    ms.length > 4 && ms.every(m => m.startsWith('Black Market')) ? `Black Market ทุกโซน (${ms.length} แห่ง)`
      : ms.length > 4 ? `${ms.slice(0, 3).join(', ')} และอีก ${ms.length - 3} แมพ` : ms.join(', ')
  return [...by.entries()].map(([n, ms]) => `${n}: ${short(ms)}`)
}
const needle = computed(() => q.value.trim().toLowerCase())
const filtered = computed(() => (recipes.value || []).filter(r => {
  if (!all.value && !r.w.length) return false
  if (npc.value && !r.w.some(w => w[0] === npc.value)) return false
  if (needle.value && !(r.r.some(x => x[1].toLowerCase().includes(needle.value)) || r.q.some(x => x[1].toLowerCase().includes(needle.value)) || r.w.some(w => w[1].toLowerCase().includes(needle.value)))) return false
  return true
}).sort((a, b) => a.lv - b.lv || a.r[0][1].localeCompare(b.r[0][1])))
const page = computed(() => filtered.value.slice(0, shown.value))

function toQuery() {
  const p = new URLSearchParams()
  if (q.value) p.set('q', q.value)
  if (npc.value) p.set('npc', npc.value)
  if (all.value) p.set('all', '1')
  const s = p.toString()
  history.replaceState(history.state, '', location.pathname + (s ? '?' + s : '') + location.hash)
}
onMounted(async () => {
  const p = new URLSearchParams(location.search)
  q.value = p.get('q') || ''
  npc.value = p.get('npc') || ''
  all.value = p.has('all')
  try {
    const r = await fetch(withBase('/data/compound.json'))
    recipes.value = await r.json()
  } catch { failed.value = true }
  watch([q, npc, all], () => { shown.value = PAGE; toQuery() })
})
</script>

<template>
  <div class="eqdb mondb">
    <div class="filters">
      <div class="row"><input v-model="q" class="search" placeholder="ค้นชื่อของที่ได้ วัตถุดิบ หรือแมพ เช่น Honey Tea, Distilled Water" type="search" aria-label="ค้นสูตร" /></div>
      <div class="grp">
        <span class="gn">NPC</span>
        <button type="button" class="c" :class="{ on: !npc }" @click="npc = ''">ทั้งหมด</button>
        <button v-for="n in npcs" :key="n" type="button" class="c" :class="{ on: npc === n }" :aria-pressed="npc === n" @click="npc = npc === n ? '' : n">{{ n }}</button>
      </div>
      <div class="grp checks"><label><input v-model="all" type="checkbox" /> รวมสูตรที่ไม่พบ NPC ในไฟล์ (สูตรอีเวนต์หรือสูตรเก่า)</label></div>
      <div class="row sum">
        <span class="n"><b>{{ recipes ? fmt(filtered.length) : '…' }}</b> สูตร<template v-if="recipes"> จาก {{ fmt(recipes.length) }}</template></span>
      </div>
    </div>
    <p v-if="failed" class="sub warn">โหลดข้อมูลไม่สำเร็จ ลองรีเฟรชหน้าอีกครั้ง</p>
    <p v-else-if="!recipes" class="sub">กำลังโหลดสูตร…</p>
    <p v-else-if="!filtered.length" class="sub">ไม่พบสูตรที่ตรงกับการค้นหา</p>
    <table v-if="recipes && filtered.length">
      <thead><tr><th>ได้</th><th>วัตถุดิบ</th><th>สำเร็จ</th><th>ค่าผสม</th><th>ผสมที่</th></tr></thead>
      <tbody>
        <tr v-for="r in page" :key="r.c + r.id">
          <td class="nm" data-l="ได้">
            <template v-for="(x, i) in r.r" :key="x[0]"><template v-if="i"> หรือ </template><a v-if="x[2]" :href="eqLink(x[1])">{{ x[1] }}</a><template v-else>{{ x[1] }}</template></template>
            <span v-if="r.lv > 1" class="meta"><span class="chip">Lv {{ r.lv }}+</span></span>
          </td>
          <td data-l="วัตถุดิบ"><span v-for="x in r.q" :key="x[0]" class="sv">{{ x[1] }} × {{ x[2] }}</span></td>
          <td class="nw" data-l="สำเร็จ">{{ r.p }}%<span v-if="r.x" class="m"><br />พลาดได้ {{ r.x }}</span></td>
          <td class="nw" data-l="ค่าผสม">{{ fmt(r.f) }}</td>
          <td data-l="ผสมที่"><span v-for="w in whereLine(r)" :key="w" class="sv mp">{{ w }}</span><span v-if="!r.w.length" class="m">ไม่พบ NPC ในไฟล์</span></td>
        </tr>
      </tbody>
    </table>
    <div v-if="recipes && filtered.length > shown" class="pager">
      <button type="button" @click="shown += PAGE * 2">แสดงเพิ่ม ({{ fmt(Math.min(PAGE * 2, filtered.length - shown)) }} จากที่เหลือ {{ fmt(filtered.length - shown) }})</button>
    </div>
  </div>
</template>
