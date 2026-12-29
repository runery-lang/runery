// Work from explicit crossing groups, never assume every near-miss is meant
// to line up. Only paired source handles are variables. Both end points and
// the original hidden edge must still be observable after the correction.
import { inspect, Shape, Glyph, distance, area, handleBound } from '../dist/index.js'
import { ops } from '../scripts/runtime.mjs'
import { finish } from './repair.mjs'
const cross = (h) => h.rule === 'stroke_continuation'
const identity = (h) => [...h.at, ...h.other].map((x) => x.toFixed(1)).join('/')
function neighbor(shape, a, b) {
  const length = distance(a, b)
  let match,
    score = 0.8
  for (const [ci, c] of shape.contours.entries())
    for (const [ei, e] of c.edges.entries()) {
      for (const i of [0, e.length - 1]) {
        if (distance(e[i], a) > 0.09) continue
        const q = e[i === 0 ? 1 : e.length - 2],
          p = e[i],
          l = distance(p, q)
        const dot = ((a[0] - b[0]) * (q[0] - p[0]) + (a[1] - b[1]) * (q[1] - p[1])) / (length * l)
        if (dot > score) {
          score = dot
          match = e.length === 4 ? { ci, ei, j: i === 0 ? 1 : 2, l } : undefined
        }
      }
    }
  return match
}
function shift(g, handles, amounts, normal) {
  const layer = g.layers[0]
  const cs = layer.contours.map((c) => c.edges.map((e) => e.slice()))
  handles.forEach((h, i) => {
    if (!h || !amounts[i]) return
    const e = cs[h.ci][h.ei],
      q = e[h.j]
    e[h.j] = q.map((v, j) => v + normal[j] * amounts[i])
  })
  const [first, ...rest] = cs.map((c) => Shape.from(c, true))
  let s = rest.length ? first.compound(...rest) : first
  for (const [name, point] of Object.entries(layer.anchors)) s = s.anchor(name, ...point)
  return new Glyph(g.advance, [s], g.anchors)
}
export function deltaOf(a, b) {
  const orig = a.layers[0],
    next = b.layers[0],
    changes = []
  let bound = 0
  for (const [ci, c] of orig.contours.entries()) {
    const d = next.contours[ci]
    if (Math.abs(area(c) - area(d)) > 0.015 * Math.abs(area(c))) return null
    for (const [ei, e] of c.edges.entries()) {
      const f = d.edges[ei]
      if (e.length !== f.length || distance(e[0], f[0]) > 1e-7 || distance(e.at(-1), f.at(-1)) > 1e-7)
        return null
      if (e.length === 2) continue
      const ds = [1, 2].map((j) => distance(e[j], f[j]))
      bound = Math.max(bound, handleBound(...ds))
      for (const j of [1, 2])
        if (ds[j - 1] > 1e-7) changes.push({ layer: 0, contour: ci, edge: ei, handle: j, from: e[j], to: f[j] })
    }
  }
  return bound <= 8 ? { bound, changes } : null
}
export function bridges(key, original, expect) {
  if (original.layers.length !== 1) return
  const review = (g) => inspect(key, g, { ops, expect })
  const before = review(original),
    bad = before.findings.filter(cross)
  if (!bad.length || before.findings.some((f) => f.severity === 'error')) return
  const witnesses = before.measurements.filter(cross).map(identity)
  const track = (r) => new Map(r.measurements.filter(cross).map((h) => [identity(h), h]))
  const seen = (r) => {
    const m = track(r)
    return witnesses.every((id) => m.has(id))
  }
  function cost(r) {
    if (
      !seen(r) ||
      r.bodies !== before.bodies ||
      r.counters !== before.counters ||
      Math.abs(r.ink - before.ink) > 0.015 * before.ink
    )
      return Infinity
    if (
      r.findings.some(
        (f) => f.severity === 'error' || (!cross(f) && !before.findings.some((h) => h.rule === f.rule)),
      )
    )
      return Infinity
    return r.measurements
      .filter(cross)
      .reduce((v, h) => v + Math.max(0, Number(h.evidence.ratio) - 0.82) ** 2, 0)
  }
  let current = original,
    best = before,
    score = cost(best),
    tests = 0
  for (let iter = 0; iter < 3 && best.findings.some(cross) && tests < 142; iter++) {
    const currentHits = best.findings.filter(cross).sort((a, b) => b.evidence.ratio - a.evidence.ratio)
    for (const issue of currentHits) {
      const a = issue.at,
        b = issue.other,
        d = distance(a, b),
        normal = [(a[1] - b[1]) / d, (b[0] - a[0]) / d]
      const handles = [neighbor(current.layers[0], a, b), neighbor(current.layers[0], b, a)]
      if (!handles.some(Boolean)) continue
      const input = current
      trial: for (const step of [1, 2, 3.5, 5.5, 8, 11, 15, 17.95])
        for (const sign of [-1, 1]) {
          const amounts = handles.map((h, i) => (h ? sign * (i ? -1 : 1) * Math.min(step, h.l * 0.21) : 0))
          const candidate = shift(input, handles, amounts, normal)
          if (!deltaOf(original, candidate)) continue
          const r = review(candidate),
            q = cost(r)
          tests++
          if (q < score - 1e-8) {
            best = r
            score = q
            current = candidate
            if (track(r).get(identity(issue))?.evidence.ratio < 0.85) break trial
          }
          if (tests >= 142) break trial
        }
    }
  }
  if (best.findings.some(cross)) return
  const final = finish(key, current, expect)
  const report = review(final.glyph)
  const edits = deltaOf(original, final.glyph)
  if (!edits || report.findings.length || !Number.isFinite(cost(report))) return
  return {
    glyph: final.glyph,
    record: {
      key,
      accepted: true,
      method: 'crossing',
      original: before.findings.map((x) => x.rule),
      tests: tests + (final.record?.tests || 0),
      ...edits,
    },
  }
}
export { crossing } from './crossing.mjs'
