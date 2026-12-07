// Item Melting: grade table and the batch planners used by MeltingCalc.vue.
// Grades and boxes: MeltingDropInfo in the Korean client data (28 Jan 2014). Box names: oto.fandom.
// alti / req: % chance a box gives an Altiverse box / a Stage N Requiem Box (PresentItemParam2, as on the melting page).

export interface Grade { grade: number; min: number; max: number; box: number; name: string; alti: number; req: number }

export const GRADES: Grade[] = [
  [1, 2101, 32000, 50.0, 0], [2, 1801, 2100, 58.536, 0], [3, 1501, 1800, 46.152, 20.512], [4, 1201, 1500, 38.298, 34.044],
  [5, 901, 1200, 25.752, 51.504], [6, 701, 900, 10.526, 42.108], [7, 501, 700, 0, 24.488], [8, 301, 500, 0, 13.044], [9, 0, 300, 0, 0],
].map(([grade, min, max, alti, req]) => ({ grade, min, max, box: 433064 + grade, name: `${grade} Grade Fusion Box`, alti, req }))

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

// Picks `count` different items (indices into `scores`) whose total lands in [min, max] and is as close to `target`
// (by default `min`) as possible, the lower total on a tie. Sets with the same total go to the lower total cost when
// every item has a cost, then to the earlier items in the list. When no set fits, `below` is the set with the highest
// total under `min`.
// DP over (items taken, total): each item is tried once, taken-counts walked downwards so it isn't reused.
// Scores must be whole numbers >= 0, which lets totals above `max` (or above the best `count` scores) be dropped.
export function pickBatch(scores: number[], costs: (number | null)[], count: number, min: number, max: number, target = min) {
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
  let hit = -1
  for (let s = min; s <= cap; s++) if (row[s] && (hit < 0 || Math.abs(s - target) < Math.abs(hit - target))) hit = s
  if (hit >= 0) return { hit: at(hit), below: null, useCost }
  for (let s = Math.min(min - 1, cap); s >= 0; s--) if (row[s]) return { hit: null, below: at(s), useCost }
  return { hit: null, below: null, useCost }
}

// Melts round after round: each round takes the set pickBatch picks from what is left, with the total closest to
// `target` (by default the grade minimum, so every round spends as few points as it can). `below` is the closest set
// under `min` once no further round fits. Costs only break ties when every item has one.
export function planBatches(scores: number[], costs: (number | null)[], count: number, min: number, max: number, target = min) {
  const useCost = costs.every((c) => c != null)
  let left = scores.map((_, i) => i)
  const rounds: Pick[] = []
  for (;;) {
    if (left.length < count) return { rounds, rest: left, below: null, useCost }
    const r = pickBatch(left.map((i) => scores[i]), left.map((i) => (useCost ? costs[i] : null)), count, min, max, target)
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

// The most rounds the items can make. Every round needs `count` items and at least `min` points, so there can be no
// more than floor(items / count) rounds nor floor(total score / min). Round-by-round plans are tried with totals
// aimed at several points between `min` and the highest reachable total: aiming at `min` saves points, aiming
// higher saves the low scores that rounds near `max` need. The plan with the most rounds is kept (the one aimed at
// `min` on a tie); if it is short of the bound, searchMax looks for more rounds until `budgetMs` runs out.
// proven: the plan is known to have the most rounds possible.
export function planMax(scores: number[], costs: (number | null)[], count: number, min: number, max: number, budgetMs = 200) {
  const deadline = performance.now() + budgetMs
  const usable = scores.filter((s) => s <= max)
  const bound = Math.min(Math.floor(usable.length / count), min > 0 ? Math.floor(usable.reduce((a, b) => a + b, 0) / min) : Infinity)
  const top = Math.min(max, [...usable].sort((a, b) => b - a).slice(0, count).reduce((a, b) => a + b, 0))
  let greedy = planBatches(scores, costs, count, min, max)
  for (const f of [0.25, 0.5, 0.75, 1]) {
    if (greedy.rounds.length >= bound || top <= min || performance.now() > deadline) break
    const other = planBatches(scores, costs, count, min, max, Math.round(min + (top - min) * f))
    if (other.rounds.length > greedy.rounds.length) greedy = other
  }
  if (greedy.rounds.length >= bound) return { ...greedy, proven: true }
  const found = searchMax(usable, count, min, max, deadline)
  if (!found || found.length <= greedy.rounds.length) return { ...greedy, proven: !!found }
  // Give each score in the found rounds a real item: equal scores are interchangeable, so the cheaper (then earlier)
  // items go first and the dearer ones are left over.
  const useCost = greedy.useCost
  const queue = new Map<number, number[]>()
  scores.map((_, i) => i)
    .sort((a, b) => (useCost ? (costs[a] as number) - (costs[b] as number) : 0) || a - b)
    .forEach((i) => { if (!queue.has(scores[i])) queue.set(scores[i], []); queue.get(scores[i])!.push(i) })
  const rounds: Pick[] = found
    .map((vals) => vals.map((v) => queue.get(v)!.shift()!).sort((a, b) => a - b))
    .map((sel) => ({ sel, total: sel.reduce((a, i) => a + scores[i], 0), cost: useCost ? sel.reduce((a, i) => a + (costs[i] as number), 0) : 0 }))
    .sort((a, b) => a.total - b.total)
  const taken = new Set(rounds.flatMap((r) => r.sel))
  const rest = scores.map((_, i) => i).filter((i) => !taken.has(i))
  let below: Pick | null = null
  if (rest.length >= count) {
    const r = pickBatch(rest.map((i) => scores[i]), rest.map((i) => (useCost ? costs[i] : null)), count, min, max)
    below = r.below && { ...r.below, sel: r.below.sel.map((j) => rest[j]) }
  }
  return { rounds, rest, below, useCost, proven: true }
}

// Exact search for the most rounds, over how many items share each score (items with the same score are
// interchangeable, which keeps the number of states small). For the highest score left: either no round uses one of
// those items, or one round does, with count - 1 more items whose total lands in [min, max]. Results are memoised per
// state. Returns the rounds as lists of scores, or null when `deadline` (performance.now() time) passes first.
function searchMax(scores: number[], count: number, min: number, max: number, deadline: number): number[][] | null {
  const vals = [...new Set(scores)].sort((a, b) => b - a)
  const cnt = vals.map((v) => scores.filter((s) => s === v).length)
  const lowest = vals[vals.length - 1] ?? 0
  type Best = { k: number; b: number[][] }
  const memo = new Map<string, Best>()
  const TIMEOUT = {}
  let ticks = 0
  const f = (): Best => {
    const key = cnt.join(',')
    const known = memo.get(key)
    if (known) return known
    if ((++ticks & 255) === 0 && performance.now() > deadline) throw TIMEOUT
    let n = 0, sum = 0, p = -1
    cnt.forEach((c, j) => { if (c) { n += c; sum += c * vals[j]; if (p < 0) p = j } })
    const ub = Math.min(Math.floor(n / count), min > 0 ? Math.floor(sum / min) : Infinity)
    let best: Best = { k: 0, b: [] }
    if (ub > 0) {
      const v = vals[p]
      cnt[p]--
      best = f()
      const pick: number[] = []
      // choose `left` more items from index j on (scores only get smaller), running total s
      const walk = (j: number, left: number, s: number) => {
        if (best.k >= ub) return
        if (left === 0) {
          if (s < min || s > max) return
          const r = f()
          if (r.k + 1 > best.k) best = { k: r.k + 1, b: [[v, ...pick], ...r.b] }
          return
        }
        for (let q = j; q < vals.length; q++) {
          if (!cnt[q]) continue
          if (s + vals[q] * left < min) return
          if (s + vals[q] + lowest * (left - 1) > max) continue
          cnt[q]--; pick.push(vals[q])
          walk(q, left - 1, s + vals[q])
          pick.pop(); cnt[q]++
        }
      }
      if (best.k < ub) walk(p, count - 1, v)
      cnt[p]++
    }
    memo.set(key, best)
    return best
  }
  try { return f().b } catch (e) { if (e === TIMEOUT) return null; throw e }
}
