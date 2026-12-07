// Runs the melting planners off the page's main thread for MeltingCalc.vue, so long searches don't freeze typing.
// In: { id, scores, costs, count, grade, min, max, compare }. Out: { id, main } first, then { id, cmp } when compare
// is set; the chosen grade's row in cmp reuses main, which had the longer search budget.
import { GRADES, planMax } from './melting'

self.onmessage = (e: MessageEvent) => {
  const { id, scores, costs, count, grade, min, max, compare } = e.data
  const main = planMax(scores, costs, count, min, max, 1500)
  postMessage({ id, main })
  if (!compare) return
  const cmp = GRADES.map((g) => {
    const r = g.grade === grade ? main : planMax(scores, costs, count, g.min, g.max, 600)
    return { grade: g.grade, n: r.rounds.length, proven: r.proven }
  })
  postMessage({ id, cmp })
}
