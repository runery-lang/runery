// Closed form at a smooth join. With a fixed tangent, curvature magnitude
// is inversely proportional to squared handle length. Project the two lengths
// onto the equal-curvature ratio, then remeasure neighboring joins.
import { curvature, Glyph, Shape, inspect, distance } from '../dist/index.js'
import { ops } from '../scripts/runtime.mjs'
import { deltaOf } from './align.mjs'

function change(q, k, scale) {
  return [k[0] + scale * (q[0] - k[0]), k[1] + scale * (q[1] - k[1])]
}
function attempt(g, original, findings, amount) {
  const layer = g.layers[0],
    rows = layer.contours.map((c) => c.edges.map((e) => e.slice()))
  let changed = false
  for (const hit of findings) {
    for (const [ci, es] of rows.entries())
      for (const [i, b] of es.entries()) {
        const a = es.at(i - 1)
        if (a.length !== 4 || b.length !== 4 || distance(hit.at, b[0]) > 0.025) continue
        const l = curvature(a, 1),
          r = curvature(b, 0)
        if (l * r <= 0) continue
        const nodes = original.layers[0].contours[ci].edges
        const x = distance(a[2], a[3]),
          y = distance(b[0], b[1])
        const x0 = distance(nodes.at(i - 1)[2], a[3]),
          y0 = distance(nodes[i][1], b[0])
        const ratio = (x / y) * Math.sqrt(l / r),
          idealY = (ratio * x + y) / (1 + ratio ** 2)
        const fit = (v, w, ideal) =>
          Math.max(16, w * 0.71, w - 17.98, Math.min(w * 1.29, w + 17.98, v + amount * (ideal - v)))
        const xn = fit(x, x0, ratio * idealY),
          yn = fit(y, y0, idealY)
        if (Math.min(x, y) < 16) continue
        a[2] = change(a[2], a[3], xn / x)
        b[1] = change(b[1], b[0], yn / y)
        changed = true
      }
  }
  if (!changed) return
  const [head, ...tail] = rows.map((es) => Shape.from(es, true))
  let shape = tail.length ? head.compound(...tail) : head
  for (const [k, pt] of Object.entries(layer.anchors)) shape = shape.anchor(k, ...pt)
  for (const [ci, c] of original.layers[0].contours.entries())
    for (const [i, e] of c.edges.entries()) {
      if (e.length < 4) continue
      const after = shape.contours[ci].edges[i]
      for (const t of [0, 1]) if (curvature(e, t) * curvature(after, t) < -1e-15) return
    }
  return new Glyph(g.advance, [shape], g.anchors)
}
export function balance(key, original, expect, initial) {
  if (original.layers.length !== 1) return
  const review = (g) => inspect(key, g, { ops, expect })
  const before = initial ?? review(original)
  const steps = (report) =>
    report.findings.length && report.findings.every((h) => h.rule === 'curve_step' && h.severity === 'warning')
  if (!steps(before)) return
  let tests = 0
  for (const scale of [1, 0.8, 0.64, 0.46, 0.33]) {
    let input = original,
      pass = before
    for (let i = 0; i < 3; i++) {
      const candidate = attempt(input, original, pass.findings, scale)
      if (!candidate) break
      const edits = deltaOf(original, candidate)
      if (!edits || !edits.changes.length) break
      const report = review(candidate)
      tests++
      if (
        report.bodies !== before.bodies ||
        report.counters !== before.counters ||
        Math.abs(report.ink - before.ink) > before.ink * 0.015
      )
        break
      if (!report.findings.length)
        return {
          glyph: candidate,
          record: {
            accepted: true,
            method: 'curvature',
            key,
            original: before.findings.map((h) => h.rule),
            tests,
            ...edits,
          },
        }
      if (!steps(report)) break
      input = candidate
      pass = report
    }
  }
}
