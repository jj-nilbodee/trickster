// Item Melting: grade table and the batch picker used by MeltingCalc.vue.
// Grades and boxes: MeltingDropInfo in the Korean client data (28 Jan 2014). Box names: oto.fandom.

export interface Grade { grade: number; min: number; max: number; box: number; name: string }

export const GRADES: Grade[] = [
  [1, 2101, 32000], [2, 1801, 2100], [3, 1501, 1800], [4, 1201, 1500], [5, 901, 1200],
  [6, 701, 900], [7, 501, 700], [8, 301, 500], [9, 0, 300],
].map(([grade, min, max]) => ({ grade, min, max, box: 433064 + grade, name: `${grade} Grade Fusion Box` }))

export const FEE = 120000 // Galder per item on the live server (the KR files say 60,000)
export const MAX_ITEMS = 5

export const gradeFor = (total: number) => GRADES.find((g) => total >= g.min && total <= g.max) ?? null

// MeltingInfo weights, in the order the client adds them: RefineIndex, slots, compound quality, stat quality,
// refine level, cash. The client keeps the running sum as a float32 and drops the fraction once per item.
const WEIGHTS = [3.27, 40.5, 0.68, 1.15, 11.15, 30].map(Math.fround)
export function itemScore(refineIndex: number, slots: number, compoundQ: number, statQ: number, refine: number, cash: number) {
  let r = 0
  ;[refineIndex, slots, compoundQ, statQ, refine, cash].forEach((v, i) => { r = Math.fround(r + WEIGHTS[i] * v) })
  return Math.trunc(r)
}

export interface Pick { sel: number[]; total: number; cost: number }

// Picks `count` different items (indices into `scores`) whose total lands in [min, max] and is as close to `min`
// as possible. Ties go to the lower total cost when every item has a cost, then to the earlier items in the list.
// When no set fits, `below` is the set with the highest total under `min`.
// DP over (items taken, total): each item is tried once, taken-counts walked downwards so it isn't reused.
// Scores must be whole numbers >= 0, which lets totals above `max` (or above the best `count` scores) be dropped.
export function pickBatch(scores: number[], costs: (number | null)[], count: number, min: number, max: number) {
  const useCost = costs.every((c) => c != null)
  const cap = Math.min(max, [...scores].sort((a, b) => b - a).slice(0, count).reduce((a, b) => a + b, 0))
  type St = { cost: number; sel: number[] } | null
  const best: St[][] = Array.from({ length: count + 1 }, () => new Array<St>(cap + 1).fill(null))
  best[0][0] = { cost: 0, sel: [] }
  const better = (a: { cost: number; sel: number[] }, b: St) => {
    if (!b) return true
    if (a.cost !== b.cost) return a.cost < b.cost
    for (let i = 0; i < a.sel.length; i++) if (a.sel[i] !== b.sel[i]) return a.sel[i] < b.sel[i]
    return false
  }
  scores.forEach((x, i) => {
    const c = useCost ? (costs[i] as number) : 0
    for (let k = Math.min(count, i + 1); k >= 1; k--) {
      const from = best[k - 1], to = best[k]
      for (let s = cap - x; s >= 0; s--) {
        const p = from[s]
        if (!p) continue
        const cand = { cost: p.cost + c, sel: [...p.sel, i] }
        if (better(cand, to[s + x])) to[s + x] = cand
      }
    }
  })
  const row = best[count]
  const at = (s: number): Pick => ({ sel: row[s]!.sel, total: s, cost: row[s]!.cost })
  for (let s = min; s <= cap; s++) if (row[s]) return { hit: at(s), below: null, useCost }
  for (let s = Math.min(min - 1, cap); s >= 0; s--) if (row[s]) return { hit: null, below: at(s), useCost }
  return { hit: null, below: null, useCost }
}

// Melts round after round: each round takes the set pickBatch picks from what is left, so every round spends as few
// points as it can and the high scores stay for later rounds. `below` is the closest set under `min` once no
// further round fits. Costs only break ties when every item has one.
export function planBatches(scores: number[], costs: (number | null)[], count: number, min: number, max: number) {
  const useCost = costs.every((c) => c != null)
  let left = scores.map((_, i) => i)
  const rounds: Pick[] = []
  for (;;) {
    if (left.length < count) return { rounds, rest: left, below: null, useCost }
    const r = pickBatch(left.map((i) => scores[i]), left.map((i) => (useCost ? costs[i] : null)), count, min, max)
    const orig = (p: Pick): Pick => ({ ...p, sel: p.sel.map((j) => left[j]) })
    if (!r.hit) return { rounds, rest: left, below: r.below && orig(r.below), useCost }
    const hit = orig(r.hit)
    rounds.push(hit)
    left = left.filter((i) => !hit.sel.includes(i))
  }
}

// Ways to lift a set of `scores` totalling under `min` into [min, max]. Each refine level adds 11.15 and each slot
// 40.5 before the per-item fraction is dropped, so n levels add at least 11n points and at most 12n, and n slots
// add 40n to 41n. A suggestion is left out when its largest gain could pass `max`.
// swap: the score range an outside item needs to take the place of the lowest-scoring item in the set.
export function gapFixes(scores: number[], min: number, max: number) {
  const total = scores.reduce((a, b) => a + b, 0)
  const gap = min - total
  const refine = Math.ceil(gap / 11)
  const slots = Math.ceil(gap / 40)
  const low = scores.indexOf(Math.min(...scores))
  return {
    gap,
    refine: total + refine * 12 <= max ? refine : null,
    slots: total + slots * 41 <= max ? slots : null,
    swap: { at: low, lo: scores[low] + gap, hi: scores[low] + max - total },
  }
}
