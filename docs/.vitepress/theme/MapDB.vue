<script setup lang="ts">
// The map connection page: which maps each map's portals connect to (portal_table.json, read from the map files),
// and which maps an NPC can send you to for an item (NpcMoveInfo), from the Korean client data (28 Jan 2014).
// Data: docs/public/data/maplinks.json. Map names come from LifeTO Knowledge by map ID.
// It also finds the shortest walk between two maps through portals. Inputs are kept in the URL query.
import { computed, onMounted, ref, watch } from 'vue'
import { withBase } from 'vitepress'

// w: NPC warp into this map: [[item, count][], min level, 1 if the item is used up]
type Map = { id: number; n: string; k: string; o: number[]; w?: [[string, number][], number, number][] }

const PAGE = 40
const maps = ref<Map[] | null>(null)
const failed = ref(false)
const q = ref('')
const from = ref('')
const to = ref('')
const shown = ref(PAGE)

const byId = computed(() => new globalThis.Map((maps.value || []).map(m => [m.id, m])))
const byName = computed(() => new globalThis.Map((maps.value || []).map(m => [m.n.toLowerCase(), m])))
// Many maps record a portal on one side only, so links are treated as two-way, as portals are in play.
const links = computed(() => {
  const r = new globalThis.Map<number, Set<number>>()
  const add = (a: number, b: number) => { if (!r.has(a)) r.set(a, new Set()); r.get(a)!.add(b) }
  for (const m of maps.value || []) for (const d of m.o) { add(m.id, d); add(d, m.id) }
  return r
})
const near = (id: number) => [...(links.value.get(id) || [])]
const name = (id: number) => byId.value.get(id)?.n || '#' + id
const find = (s: string) => byName.value.get(s.trim().toLowerCase())
const selfLink = (id: number) => '?q=' + encodeURIComponent(name(id))
const monLink = (n: string) => withBase('/monsters?q=' + encodeURIComponent(n.replace(/ \(\d+\)$/, '')))

// Breadth-first search over portal links, so the route is the one with the fewest map changes.
const route = computed<number[] | null | undefined>(() => {
  const a = find(from.value), b = find(to.value)
  if (!a || !b) return undefined
  const prev = new globalThis.Map<number, number>([[a.id, -1]])
  const queue = [a.id]
  while (queue.length) {
    const c = queue.shift()!
    if (c === b.id) break
    for (const d of near(c)) if (!prev.has(d)) { prev.set(d, c); queue.push(d) }
  }
  if (!prev.has(b.id)) return null
  const path: number[] = []
  for (let c = b.id; c !== -1; c = prev.get(c)!) path.unshift(c)
  return path
})

const needle = computed(() => q.value.trim().toLowerCase())
const list = computed(() => (maps.value || []).filter(m => !needle.value || m.n.toLowerCase().includes(needle.value) || m.k.includes(q.value.trim())))
const page = computed(() => list.value.slice(0, shown.value))
const warpLine = (w: [[string, number][], number, number]) =>
  w[0].map(([n, c]) => (c > 1 ? `${n} × ${c}` : n)).join(' + ') + (w[1] > 1 ? ` · Lv ${w[1]}+` : '') + (w[2] ? ' · ใช้แล้วหมดไป' : ' · แค่ต้องมีติดตัว')
function pick(id: number) { q.value = name(id); window.scrollTo({ top: (document.querySelector('.mapdb .list') as HTMLElement)?.offsetTop - 80 || 0 }) }

function toQuery() {
  const p = new URLSearchParams()
  if (q.value) p.set('q', q.value)
  if (from.value) p.set('from', from.value)
  if (to.value) p.set('to', to.value)
  const s = p.toString()
  history.replaceState(history.state, '', location.pathname + (s ? '?' + s : '') + location.hash)
}
onMounted(async () => {
  const p = new URLSearchParams(location.search)
  q.value = p.get('q') || ''
  from.value = p.get('from') || ''
  to.value = p.get('to') || ''
  try {
    const r = await fetch(withBase('/data/maplinks.json'))
    maps.value = await r.json()
  } catch { failed.value = true }
  watch([q, from, to], () => { shown.value = PAGE; toQuery() })
})
</script>

<template>
  <div class="eqdb mondb boxdb mapdb">
    <datalist id="mapnames"><option v-for="m in maps || []" :key="m.id" :value="m.n" /></datalist>
    <div class="filters">
      <span class="gn">หาทางเดินจากแมพไปแมพ</span>
      <div class="row">
        <input v-model="from" class="search" list="mapnames" placeholder="จากแมพ เช่น Megalopolis Square" type="search" aria-label="แมพเริ่มต้น" />
        <input v-model="to" class="search" list="mapnames" placeholder="ไปแมพ เช่น Desert Beach" type="search" aria-label="แมพปลายทาง" />
      </div>
      <p v-if="route === null" class="sub warn">เดินผ่านประตูไปไม่ถึง ลองดูว่าแมพปลายทางเข้าผ่าน NPC หรือไอเทมหรือไม่</p>
      <p v-else-if="route === undefined && (from || to) && maps" class="sub">เลือกชื่อแมพจากรายการที่ขึ้นมาทั้งสองช่อง</p>
      <ol v-else-if="route" class="route">
        <li v-for="id in route" :key="id"><a class="lk" :href="selfLink(id)" @click.prevent="pick(id)">{{ name(id) }}</a></li>
      </ol>
      <p v-if="route" class="m">เปลี่ยนแมพ {{ route.length - 1 }} ครั้ง</p>
    </div>
    <div class="filters list">
      <div class="row"><input v-model="q" class="search" placeholder="ค้นชื่อแมพ (อังกฤษหรือเกาหลี)" type="search" aria-label="ค้นแมพ" /></div>
      <div class="row sum"><span class="n"><b>{{ maps ? list.length.toLocaleString('en-US') : '…' }}</b> แมพ</span></div>
    </div>
    <p v-if="failed" class="sub warn">โหลดข้อมูลไม่สำเร็จ ลองรีเฟรชหน้าอีกครั้ง</p>
    <p v-else-if="!maps" class="sub">กำลังโหลดข้อมูล…</p>
    <p v-else-if="!list.length" class="sub">ไม่พบแมพที่ตรงกับการค้นหา</p>
    <div class="cards">
      <section v-for="m in page" :key="m.id" class="bx">
        <h3>{{ m.n }}</h3>
        <p class="m">{{ m.k }} · <a :href="monLink(m.n)">มอนในแมพนี้</a></p>
        <p v-if="near(m.id).length"><span class="m">เชื่อมกับ:</span> <template v-for="(d, i) in near(m.id)" :key="d"><template v-if="i">, </template><a class="lk" :href="selfLink(d)" @click.prevent="pick(d)">{{ name(d) }}</a></template></p>
        <p v-else class="m">ไม่มีประตูเชื่อมแมพอื่นในไฟล์</p>
        <p v-for="(w, i) in m.w || []" :key="i"><span class="m">วาร์ปเข้าผ่าน NPC ด้วย:</span> {{ warpLine(w) }}</p>
      </section>
    </div>
    <div v-if="maps && list.length > shown" class="pager">
      <button type="button" @click="shown += PAGE * 2">แสดงเพิ่ม ({{ Math.min(PAGE * 2, list.length - shown) }} จากที่เหลือ {{ list.length - shown }})</button>
    </div>
  </div>
</template>

<style>
.pg-guide .mapdb .filters + .filters { margin-top: 10px }
.pg-guide .mapdb .cards { margin-top: 10px }
.pg-guide .mapdb a.lk { color: var(--accent); text-decoration: none }
.pg-guide .mapdb a.lk:hover { text-decoration: underline }
.pg-guide .mapdb ol.route { margin: 0; padding-left: 1.6em }
.pg-guide .mapdb ol.route li + li { margin-top: 2px }
</style>
