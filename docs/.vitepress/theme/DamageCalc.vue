<script setup lang="ts">
// Damage calculator.
//   physical / power skill: (damage - 0.75 * DP) x (1 - resist / 100)
//   magic skill:            (damage - 0.9 * MD)  x (1 - resist / 100)
//   gun:                    (damage - 30 * HV)   x (1 - gun resist / 100)   (oto.fandom, not in the server code we read)
//   melee with an attribute: physical part + elemental part (see `melee` below)
// Crit damage and the hit / dodge / block / crit chances come from the TWN 2013 GameServer.exe (see damage.md).
// The target can be any monster from the game data (docs/public/data/mon-def.json, Korean data with Thai-file stats)
// or a boss from oto.fandom (docs/data/boss-defense.json). ?mon=<id> in the URL picks a monster.
import { computed, onMounted, ref, watch } from 'vue'
import { withBase } from 'vitepress'
import data from '../../data/boss-defense.json'

type Resist = Record<string, number>
// [id, name, lv, boss, DP, MD, HV, LK, AC, phys, magic, gun, fire, water, air, soil, elec|null, light, dark]
type MonDef = [number, string, number, number, number, number, number, number, number, number, number, number, number, number, number, number, number | null, number, number]
type Target = { key: string; label: string; dp: number; md: number; hv: number; lk: number | null; r: Record<string, number | null> }

const KEY = 'dmg-calc-v2'
const BOSSES = data.bosses as { name: string; lv: number; dp: number; md: number; hv: number; r: Resist }[]
const ELEMS: [string, string][] = [['fire', 'ไฟ'], ['water', 'น้ำ'], ['air', 'ลม'], ['soil', 'ดิน'], ['elec', 'ไฟฟ้า'], ['light', 'แสง'], ['dark', 'มืด']]
const KINDS: [string, string][] = [
  ['phys', 'กายภาพ (สกิล/ตีปกติ/ปา)'],
  ['pelem', 'สกิลธาตุสายพลัง'],
  ['magic', 'เวทไม่มีธาตุ'],
  ['melem', 'เวทธาตุ'],
  ['gun', 'ปืน'],
  ['melee', 'ตีปกติมีธาตุ'],
]

const kind = ref('phys')
const elem = ref('fire')
const dmg = ref('')
const attr = ref('')
const tgt = ref('')
const dp = ref('')
const md = ref('')
const hv = ref('')
const tlk = ref('')
const rPhys = ref('')
const rMagic = ref('')
const rGun = ref('')
const rElem = ref('')
const ac = ref('')
const gunAp = ref('')
const myAc = ref('')
const myLk = ref('')

const mons = ref<MonDef[]>([])
const targets = computed<Target[]>(() => [
  ...mons.value.map(m => ({
    key: 'm' + m[0], label: `${m[1]} (Lv ${m[2]}${m[3] ? ' · บอส' : ''})`, dp: m[4], md: m[5], hv: m[6], lk: m[7],
    r: { phys: m[9], magic: m[10], gun: m[11], fire: m[12], water: m[13], air: m[14], soil: m[15], elec: m[16], light: m[17], dark: m[18] },
  })),
  ...BOSSES.map(b => ({ key: 'f' + b.name, label: `${b.name} (Lv ${b.lv} · oto.fandom)`, dp: b.dp, md: b.md, hv: b.hv, lk: null, r: b.r })),
])
const target = computed(() => targets.value.find(t => t.label === tgt.value) || null)

const num = (s: string) => {
  const v = Number(String(s).replace(/[,\s]/g, ''))
  return Number.isFinite(v) ? v : 0
}
const has = (s: string) => String(s).trim() !== ''
const fmt = (n: number) => Math.round(n).toLocaleString('en-US')
const p1 = (n: number) => +n.toFixed(1)
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x))
const needsElem = computed(() => ['pelem', 'melem', 'melee'].includes(kind.value))
const elemName = computed(() => ELEMS.find(e => e[0] === elem.value)?.[1] ?? '')
const isMagic = computed(() => kind.value === 'magic' || kind.value === 'melem')

function fillTarget() {
  const t = target.value
  if (!t) return
  dp.value = String(t.dp); md.value = String(t.md); hv.value = String(t.hv)
  tlk.value = t.lk == null ? '' : String(t.lk)
  rPhys.value = String(t.r.phys ?? 0); rMagic.value = String(t.r.magic ?? 0); rGun.value = String(t.r.gun ?? 0)
  rElem.value = t.r[elem.value] == null ? '' : String(t.r[elem.value])
}
watch(tgt, fillTarget)
watch(elem, () => { if (target.value) fillTarget() })

const cut = (x: number, r: number) => Math.max(0, x) * (1 - Math.min(100, r) / 100)

const result = computed(() => {
  const D = num(dmg.value)
  const k = kind.value
  if (k === 'gun') {
    const base = D || (num(ac.value) ? 20 * (num(ac.value) - 48) + num(gunAp.value) : 0)
    if (!base) return null
    const sub = 30 * num(hv.value)
    return { base, sub, subLabel: `30 × HV ${fmt(num(hv.value))}`, r: num(rGun.value), rLabel: 'ต้านปืน', out: cut(base - sub, num(rGun.value)) }
  }
  if (!D) return null
  if (k === 'melee') {
    const a = num(attr.value) / 100
    const physPart = cut(D - 0.75 * num(dp.value), num(rPhys.value))
    const elemPart = cut(D * a - 0.75 * num(dp.value) * a, num(rElem.value))
    const cphys = cut(Math.max(1, D * 1.5 - 0.75 * num(dp.value)), num(rPhys.value))
    return { base: D, sub: 0.75 * num(dp.value), subLabel: `0.75 × DP ${fmt(num(dp.value))}`, r: 0, rLabel: '', out: physPart + elemPart, physPart, elemPart, crit: cphys + elemPart }
  }
  const magic = isMagic.value
  const sub = magic ? 0.9 * num(md.value) : 0.75 * num(dp.value)
  const subLabel = magic ? `0.9 × MD ${fmt(num(md.value))}` : `0.75 × DP ${fmt(num(dp.value))}`
  const r = k === 'phys' ? num(rPhys.value) : k === 'magic' ? num(rMagic.value) : num(rElem.value)
  const rLabel = k === 'phys' ? 'ต้านกายภาพ' : k === 'magic' ? 'ต้านเวท' : `ต้านธาตุ${elemName.value}`
  const crit = magic ? cut(D * 1.1 - sub, r) : k === 'phys' ? cut(Math.max(1, D * 1.5 - sub), r) : undefined
  return { base: D, sub, subLabel, r, rLabel, out: cut(D - sub, r), crit }
})

// Chances, from the server code. Normal attacks: hit from our AC, then the monster's dodge (HV) and block (LK),
// then crit from our LK and super crit from our AC. Magic: hit and crit from LK / AC against the target's LK / HV.
const chances = computed(() => {
  if (kind.value === 'gun' || !has(myAc.value) || !has(myLk.value)) return null
  const A = num(myAc.value), L = num(myLk.value), H = num(hv.value), T = num(tlk.value)
  if (isMagic.value) {
    const hit = clamp((L - T + 90) * 1.2, 20, 100)
    const crit = clamp((A + 1.2 * L - H - T) / 4, 5, 40)
    return { magic: true, hit: p1(hit), crit: p1(crit), land: p1(hit) }
  }
  const hit = Math.min(80 + 0.4 * (A - 50), 99)
  const dodge = Math.min(H * 0.2, 20)
  const block = Math.min(T * 0.5, 50)
  const land = Math.max(0, hit) * (1 - dodge / 100) * (1 - block / 100)
  const crit = Math.min(L + 30, 90)
  const sup = clamp(A - 50, 0, 90)
  return { magic: false, hit: p1(Math.max(0, hit)), dodge: p1(dodge), block: p1(block), land: p1(land), crit: p1(crit), sup: p1(sup) }
})

const fields = { kind, elem, dmg, attr, tgt, dp, md, hv, tlk, rPhys, rMagic, rGun, rElem, ac, gunAp, myAc, myLk }
onMounted(async () => {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null')
    if (s) for (const [k, r] of Object.entries(fields)) if (typeof s[k] === 'string') (r as any).value = s[k]
  } catch (e) {}
  try {
    const r = await fetch(withBase('/data/mon-def.json'))
    mons.value = await r.json()
    const id = Number(new URLSearchParams(location.search).get('mon'))
    const t = id && targets.value.find(x => x.key === 'm' + id)
    if (t) tgt.value = t.label
  } catch (e) {}
  watch(Object.values(fields), () => {
    const o: Record<string, string> = {}
    for (const [k, r] of Object.entries(fields)) o[k] = String((r as any).value)
    try { localStorage.setItem(KEY, JSON.stringify(o)) } catch (e) {}
  })
})
</script>

<template>
  <div class="dmgc">
    <div class="box form">
      <label>
        <span class="l">ประเภทดาเมจ</span>
        <select v-model="kind"><option v-for="k in KINDS" :key="k[0]" :value="k[0]">{{ k[1] }}</option></select>
      </label>
      <label v-if="needsElem">
        <span class="l">ธาตุ</span>
        <select v-model="elem"><option v-for="e in ELEMS" :key="e[0]" :value="e[0]">{{ e[1] }}</option></select>
      </label>
      <div class="row2">
        <label>
          <span class="l">{{ kind === 'melee' ? 'AP' : kind === 'gun' ? 'ดาเมจปืนก่อนหักเกราะ' : 'ดาเมจก่อนหักเกราะ' }}</span>
          <input v-model="dmg" inputmode="numeric" :placeholder="kind === 'gun' ? 'หรือใส่ AC กับ Gun AP ข้างล่าง' : 'เช่น 50,000'" />
        </label>
        <label v-if="kind === 'melee'">
          <span class="l">ธาตุติดอาวุธ %</span>
          <input v-model="attr" inputmode="numeric" placeholder="เช่น 30" />
        </label>
      </div>
      <div v-if="kind === 'gun'" class="row2">
        <label><span class="l">AC</span><input v-model="ac" inputmode="numeric" placeholder="เช่น 900" /></label>
        <label><span class="l">Gun AP</span><input v-model="gunAp" inputmode="numeric" placeholder="AP ของปืน" /></label>
      </div>
      <div v-else class="row2">
        <label><span class="l">AC ของเรา <span class="m">(ไว้ดูโอกาส)</span></span><input v-model="myAc" inputmode="numeric" placeholder="ไม่ใส่ก็ได้" /></label>
        <label><span class="l">LK ของเรา</span><input v-model="myLk" inputmode="numeric" placeholder="ไม่ใส่ก็ได้" /></label>
      </div>
      <fieldset class="tgt">
        <legend>เป้าหมาย</legend>
        <label>
          <span class="l">เลือกมอนหรือบอส <span class="m">(พิมพ์ชื่อแล้วเลือก ค่าจะเติมให้ แก้ต่อได้)</span></span>
          <input v-model="tgt" list="dmgc-targets" type="search" :placeholder="mons.length ? `ค้นจาก ${fmt(targets.length)} ตัว เช่น Electric Snail` : 'กำลังโหลดรายชื่อมอน…'" />
          <datalist id="dmgc-targets"><option v-for="t in targets" :key="t.key" :value="t.label" /></datalist>
        </label>
        <div class="row3">
          <label v-if="['phys', 'pelem', 'melee'].includes(kind)"><span class="l">DP</span><input v-model="dp" inputmode="numeric" /></label>
          <label v-if="isMagic"><span class="l">MD</span><input v-model="md" inputmode="numeric" /></label>
          <label v-if="kind === 'gun' || chances"><span class="l">HV</span><input v-model="hv" inputmode="numeric" /></label>
          <label v-if="chances"><span class="l">LK</span><input v-model="tlk" inputmode="numeric" /></label>
          <label v-if="['phys', 'melee'].includes(kind)"><span class="l">ต้านกายภาพ %</span><input v-model="rPhys" inputmode="numeric" /></label>
          <label v-if="kind === 'magic'"><span class="l">ต้านเวท %</span><input v-model="rMagic" inputmode="numeric" /></label>
          <label v-if="kind === 'gun'"><span class="l">ต้านปืน %</span><input v-model="rGun" inputmode="numeric" /></label>
          <label v-if="needsElem"><span class="l">ต้านธาตุ{{ elemName }} %</span><input v-model="rElem" inputmode="numeric" :placeholder="target && !has(rElem) ? 'ไม่มีข้อมูล' : ''" /></label>
        </div>
      </fieldset>
    </div>
    <div class="box out" aria-live="polite">
      <p v-if="!result" class="m">ใส่ดาเมจก่อนหักเกราะเพื่อดูผล</p>
      <template v-else>
        <p class="big">เข้าเป้าประมาณ <b>{{ fmt(result.out) }}</b></p>
        <ul class="facts">
          <li v-if="kind === 'gun' && !num(dmg)">ดาเมจปืนตีปกติ = 20 × (AC − 48) + Gun AP = {{ fmt(result.base) }}</li>
          <li>หักเกราะ {{ result.subLabel }} = −{{ fmt(result.sub) }}</li>
          <li v-if="result.rLabel">{{ result.rLabel }} {{ result.r }}% ลดเหลือ {{ 100 - Math.min(100, result.r) }}%</li>
          <li v-if="kind === 'melee'">ส่วนกายภาพ {{ fmt(result.physPart || 0) }} + ส่วนธาตุ{{ elemName }} {{ fmt(result.elemPart || 0) }}</li>
          <li v-if="result.crit != null && isMagic">ถ้าคริเวท (พลังสกิล × 1.1) ประมาณ {{ fmt(result.crit) }}</li>
          <li v-else-if="result.crit != null">ถ้าเป็นตีปกติแล้วคริ (AP × 1.5) ประมาณ {{ fmt(result.crit) }} · ซูเปอร์คริ (× 1.3) ประมาณ {{ fmt(result.crit * 1.3) }}</li>
        </ul>
      </template>
      <template v-if="chances">
        <p class="sub2">โอกาสตอน{{ chances.magic ? 'ใช้เวท' : 'ตีปกติ' }}</p>
        <ul class="facts">
          <template v-if="!chances.magic">
            <li>ตีโดน {{ chances.hit }}% · มอนหลบ {{ chances.dodge }}% · มอนกัน {{ chances.block }}%</li>
            <li>รวมแล้วเข้าเป้าประมาณ <b>{{ chances.land }}%</b> ของการตี</li>
            <li>คริ {{ chances.crit }}% แล้วทอยซูเปอร์คริต่ออีก {{ chances.sup }}%</li>
          </template>
          <template v-else>
            <li>เวทโดน <b>{{ chances.hit }}%</b> <span class="m">(สกิลที่ค่าแม่น 100%)</span></li>
            <li>คริเวท {{ chances.crit }}%</li>
          </template>
        </ul>
      </template>
      <p v-else-if="kind !== 'gun'" class="m">ใส่ AC กับ LK ของเราเพื่อดูโอกาสตีโดน หลบ และคริ</p>
    </div>
  </div>
</template>

<style>
.pg-guide .dmgc { display: flex; flex-direction: column; gap: 16px; max-width: 640px }
.pg-guide .dmgc .form { display: flex; flex-direction: column; gap: 14px }
.pg-guide .dmgc label { display: flex; flex-direction: column; gap: 4px; min-width: 0 }
.pg-guide .dmgc .l { font-weight: 600; font-size: .92rem }
.pg-guide .dmgc .l .m { font-weight: 400 }
.pg-guide .dmgc input, .pg-guide .dmgc select { font: inherit; padding: 8px 10px; border: 1px solid var(--line); border-radius: 8px; background: var(--bg, var(--surface)); color: var(--fg); min-width: 0; width: 100%; font-variant-numeric: tabular-nums }
.pg-guide .dmgc input:focus, .pg-guide .dmgc select:focus { outline: 2px solid var(--accent); outline-offset: 1px }
.pg-guide .dmgc .row2 { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; align-items: end }
.pg-guide .dmgc .row3 { display: grid; grid-template-columns: repeat(auto-fit, minmax(120px, 1fr)); gap: 10px; align-items: end }
.pg-guide .dmgc fieldset.tgt { border: 1px solid var(--line); border-radius: 8px; padding: 8px 12px 12px; margin: 0; min-width: 0; display: flex; flex-direction: column; gap: 10px }
.pg-guide .dmgc fieldset.tgt legend { font-weight: 600; padding: 0 4px }
.pg-guide .dmgc .out { display: flex; flex-direction: column; gap: 6px }
.pg-guide .dmgc .big { font-family: var(--display); font-size: 1.3rem; line-height: 1.3; margin: 0 }
.pg-guide .dmgc .big b { color: var(--accent); font-size: 1.9rem; font-variant-numeric: tabular-nums }
.pg-guide .dmgc .facts { margin: 0; padding-left: 20px; font-variant-numeric: tabular-nums }
.pg-guide .dmgc .sub2 { font-weight: 600; margin: 8px 0 0 }
.pg-guide .dmgc .m { color: var(--muted); font-size: .88rem }
</style>
