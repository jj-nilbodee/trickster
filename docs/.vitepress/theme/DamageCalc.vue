<script setup lang="ts">
// Damage calculator from the oto.fandom "Damage" page:
//   physical / power skill: (damage - 0.75 * DP) x (1 - resist / 100)
//   magic skill:            (damage - 0.9 * MD)  x (1 - resist / 100)
//   gun:                    (damage - 30 * HV)   x (1 - gun resist / 100)
//   melee with an attribute: physical part + elemental part (see `melee` below)
// Target defence can be filled from a boss preset (docs/data/boss-defense.json).
import { computed, onMounted, ref, watch } from 'vue'
import data from '../../data/boss-defense.json'

type Resist = Record<string, number>
const KEY = 'dmg-calc-v1'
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
const boss = ref('')
const dp = ref('')
const md = ref('')
const hv = ref('')
const rPhys = ref('')
const rMagic = ref('')
const rGun = ref('')
const rElem = ref('')
const ac = ref('')
const gunAp = ref('')

const num = (s: string) => {
  const v = Number(String(s).replace(/[,\s]/g, ''))
  return Number.isFinite(v) ? v : 0
}
const fmt = (n: number) => Math.round(n).toLocaleString('en-US')
const needsElem = computed(() => ['pelem', 'melem', 'melee'].includes(kind.value))
const elemName = computed(() => ELEMS.find(e => e[0] === elem.value)?.[1] ?? '')

function fillBoss() {
  const b = BOSSES.find(x => x.name === boss.value)
  if (!b) return
  dp.value = String(b.dp); md.value = String(b.md); hv.value = String(b.hv)
  rPhys.value = String(b.r.phys); rMagic.value = String(b.r.magic); rGun.value = String(b.r.gun)
  rElem.value = String(b.r[elem.value] ?? 0)
}
watch(boss, fillBoss)
watch(elem, () => { if (boss.value) fillBoss() })

const result = computed(() => {
  const D = num(dmg.value)
  const k = kind.value
  const cut = (x: number, r: number) => Math.max(0, x) * (1 - Math.min(100, r) / 100)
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
    return { base: D, sub: 0.75 * num(dp.value), subLabel: `0.75 × DP ${fmt(num(dp.value))}`, r: 0, rLabel: '', out: physPart + elemPart, physPart, elemPart }
  }
  const magic = k === 'magic' || k === 'melem'
  const sub = magic ? 0.9 * num(md.value) : 0.75 * num(dp.value)
  const subLabel = magic ? `0.9 × MD ${fmt(num(md.value))}` : `0.75 × DP ${fmt(num(dp.value))}`
  const r = k === 'phys' ? num(rPhys.value) : k === 'magic' ? num(rMagic.value) : num(rElem.value)
  const rLabel = k === 'phys' ? 'ต้านกายภาพ' : k === 'magic' ? 'ต้านเวท' : `ต้านธาตุ${elemName.value}`
  return { base: D, sub, subLabel, r, rLabel, out: cut(D - sub, r) }
})

const fields = { kind, elem, dmg, attr, boss, dp, md, hv, rPhys, rMagic, rGun, rElem, ac, gunAp }
onMounted(() => {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null')
    if (s) for (const [k, r] of Object.entries(fields)) if (typeof s[k] === 'string') (r as any).value = s[k]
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
      <fieldset class="tgt">
        <legend>เป้าหมาย</legend>
        <label>
          <span class="l">เลือกบอส <span class="m">(เติมค่าให้อัตโนมัติ แก้ต่อได้)</span></span>
          <select v-model="boss"><option value="">ใส่เอง</option><option v-for="b in BOSSES" :key="b.name" :value="b.name">{{ b.name }} (Lv {{ b.lv }})</option></select>
        </label>
        <div class="row3">
          <label v-if="['phys', 'pelem', 'melee'].includes(kind)"><span class="l">DP</span><input v-model="dp" inputmode="numeric" /></label>
          <label v-if="['magic', 'melem'].includes(kind)"><span class="l">MD</span><input v-model="md" inputmode="numeric" /></label>
          <label v-if="kind === 'gun'"><span class="l">HV</span><input v-model="hv" inputmode="numeric" /></label>
          <label v-if="['phys', 'melee'].includes(kind)"><span class="l">ต้านกายภาพ %</span><input v-model="rPhys" inputmode="numeric" /></label>
          <label v-if="kind === 'magic'"><span class="l">ต้านเวท %</span><input v-model="rMagic" inputmode="numeric" /></label>
          <label v-if="kind === 'gun'"><span class="l">ต้านปืน %</span><input v-model="rGun" inputmode="numeric" /></label>
          <label v-if="needsElem"><span class="l">ต้านธาตุ{{ elemName }} %</span><input v-model="rElem" inputmode="numeric" /></label>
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
        </ul>
      </template>
    </div>
  </div>
</template>

<style>
.pg-guide .dmgc { display: flex; flex-direction: column; gap: 16px; max-width: 640px }
.pg-guide .dmgc .form { display: flex; flex-direction: column; gap: 14px }
.pg-guide .dmgc label { display: flex; flex-direction: column; gap: 4px; min-width: 0 }
.pg-guide .dmgc .l { font-weight: 600; font-size: .92rem }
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
</style>
