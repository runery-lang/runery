// Only repairs a near-tangent join when the author has opted into this finish.
// The immutable source is retained. A change must pass the original contracts.
import { inspect, fair, distance, Shape, Glyph, handleBound, area } from '../dist/index.js'
import { ops } from '../scripts/runtime.mjs'

const limit = 8
function reconcile(g, findings, how, declared = false) {
  if (g.layers.length !== 1) return null
  const original = g.layers[0]
  const parts = original.contours.map((c) => c.edges.map((e) => e.map((p) => [...p])))
  for (const f of findings.filter((h) => h.rule === 'tangent_break')) {
    if (f.evidence.degrees > (declared ? 37.99 : 15) || f.edge === undefined || f.layer !== 0) return null
    const es = parts[f.contour],
      i = f.edge
    if (!es) return null
    const a = es.at(i - 1),
      b = es[i],
      k = b[0]
    if (distance(k, f.at) > 0.1 || (a.length === 2 && b.length === 2)) return null
    const l = distance(a.at(-2), k),
      r = distance(b[1], k)
    const t =
      a.length === 2 ? 0 : b.length === 2 ? 1 : how === 0 ? r / (r + l) : how === 1 ? 0.5 : how === 2 ? 0 : 1
    const delta = [0, 1].map((j) => ((1 - t) * (k[j] - a.at(-2)[j])) / l + (t * (b[1][j] - k[j])) / r)
    const unit = delta.map((d) => d / Math.hypot(...delta))
    if (a.length === 4) a[2] = k.map((v, j) => v - l * unit[j])
    if (b.length === 4) b[1] = k.map((v, j) => v + r * unit[j])
  }
  const [first, ...others] = parts.map((edges) => Shape.from(edges, true))
  let s = others.length ? first.compound(...others) : first
  for (const [name, point] of Object.entries(original.anchors)) s = s.anchor(name, ...point)
  return new Glyph(g.advance, [s], g.anchors)
}
function deviation(g, v) {
  const changes = []
  let bound = 0
  for (const [li, layer] of g.layers.entries())
    for (const [ci, c] of layer.contours.entries()) {
      const d = v.layers[li].contours[ci]
      if (Math.abs(area(c) - area(d)) > Math.abs(area(c)) * 0.015) return { bound: Infinity }
      for (const [ei, e] of c.edges.entries())
        if (e.length === 4) {
          const diff = [1, 2].map((h) => distance(e[h], d.edges[ei][h]))
          bound = Math.max(bound, handleBound(...diff))
          for (const [j, move] of diff.entries())
            if (move > 0.000001)
              changes.push({
                layer: li,
                contour: ci,
                edge: ei,
                handle: j + 1,
                from: e[j + 1],
                to: d.edges[ei][j + 1],
              })
        }
    }
  return { bound, changes }
}
const solved = ({ stopped, ...record }) => record
export function finish(key, g, expect, { smooth = false, initial } = {}) {
  const settings = { ops, expect }
  const before = initial ?? inspect(key, g, settings),
    hits = before.findings
  if (!hits.length) return { glyph: g }
  const record = { key, original: hits.map((x) => x.rule), accepted: false, tests: 0 }
  if (
    hits.some(
      (h) =>
        h.severity === 'error' ||
        !['curve_step', 'curve_flat_spot', 'curve_sweep', 'curve_reversal', 'tangent_break'].includes(h.rule),
    )
  )
    return { glyph: g, record: { ...record, stopped: 'not repairable' } }
  const tangent = hits.some((h) => h.rule === 'tangent_break')
  for (const how of tangent ? [0, 1, 2, 3] : [0]) {
    const v = tangent ? reconcile(g, hits, how, smooth) : g
    if (!v || deviation(g, v).bound > limit) continue
    const candidate = fair(key, v, ops, { expect, limit, budget: 96 })
    record.tests += candidate.tested + 1
    if (candidate.stopped) record.stopped = candidate.stopped
    const a = candidate.after
    if (
      a.findings.length ||
      a.bodies !== before.bodies ||
      a.counters !== before.counters ||
      Math.abs(a.ink - before.ink) > before.ink * 0.015
    )
      continue
    const edit = deviation(g, candidate.glyph)
    if (edit.bound <= limit && edit.changes.length)
      return {
        glyph: candidate.glyph,
        record: {
          ...solved(record),
          ...edit,
          method: tangent ? (smooth ? 'declared tangent' : 'tangent') : 'handle length',
          accepted: true,
        },
      }
  }
  return { glyph: g, record: { ...record, stopped: record.stopped ?? 'moves too far' } }
}
