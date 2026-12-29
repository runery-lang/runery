// Ease a welded outline without moving its knots, changing endpoint directions,
// or touching the straight segments. Work in the original drawing coordinates.
import { outlineReview } from './outline-review.mjs'
import { ops } from '../scripts/runtime.mjs'
import { Shape, inspect, glyph, at, curvature, distance } from '../dist/index.js'
import { unit, sub, dot, velocity } from '../dist/metrics.js'

const cross = (a, b) => a[0] * b[1] - a[1] * b[0]
const add = (p, u, a) => [p[0] + a * u[0], p[1] + a * u[1]]
const heading = (e, t) => unit(velocity(e, t))

// At a smooth join use the common curvature that requires less movement
// from the longer handle. A straight rail has fixed curvature zero.
function target(e, t, other) {
  if (distance(other[1], other[0]) < 1e-6 || distance(other.at(-2), other.at(-1)) < 1e-6) return null
  const k = curvature(e, t)
  if (dot(heading(e, t), heading(other, 1 - t)) < 0.999999) return null
  if (other.length === 2) return 0
  const ratio = distance(e[t * 3], e[1 + t]) / distance(other[3 - 3 * t], other[2 - t])
  return k + (curvature(other, 1 - t) - k) / (1 + ratio ** 2)
}

// Split into two cubics with a shared tangent at the midpoint. The two
// interior controls are parallel to the chord between the outer handles.
// The normal second derivatives then agree (G²). Solve the two
// endpoint curvature equations for the remaining control vector.
function pair(p, q, u, v, a, b, k, h, r) {
  const A = add(p, u, a),
    B = add(q, v, -b),
    span = sub(B, A)
  const z = 1.5 * k * a * a,
    w = 1.5 * h * b * b + cross(v, span) * (1 - r)
  const offset = add([0, 0], u, (w - dot(u, v) * z) / cross(v, u))
  const C = add(add(A, offset, 1), [-u[1], u[0]], z)
  const D = add(C, span, r),
    mid = add(C, span, r / 2)
  return [
    [p, A, C, mid],
    [mid, D, B, q],
  ]
}

// Constrain any loss of an exterior extremum more tightly than growth.
// This keeps uncut tips and the original alignment of overshoots.
function outsideBudget(old, next) {
  return [old.left - next.left, old.bottom - next.bottom, next.right - old.right, next.top - old.top].some(
    (delta) => delta < -0.2 || delta > 0.5,
  )
}

function fit(e, prev, next, limit) {
  if (e.length === 2) return [e]
  const [p, c, d, q] = e,
    a = distance(p, c),
    b = distance(q, d),
    len = distance(p, q)
  if (Math.min(a, b) < 2 || len < 15) return [e]
  const u = heading(e, 0),
    v = heading(e, 1)
  const k = target(e, 0, prev),
    h = target(e, 1, next)
  const start = curvature(e, 0),
    end = curvature(e, 1)
  const step = Math.max(Math.abs((k ?? start) - start), Math.abs((h ?? end) - end))
  const budget = Math.min(limit, len * 0.05)
  if (
    Math.abs(cross(u, v)) < 0.24 &&
    dot(u, v) > 0.98 &&
    Math.abs(cross(u, sub(q, p))) < len * 0.08 &&
    k == null &&
    h == null
  ) {
    // Shallow cupped serifs: constant horizontal speed through the dip.
    const x = add(p, u, len / 3),
      y = add(q, v, -len / 3)
    if (
      Math.abs(cross(u, sub(q, p))) > 0.001 &&
      Math.abs(a - b) < len * 0.015 &&
      distance(at(e, 0.5), at([p, x, y, q], 0.5)) < budget
    )
      return [[p, x, y, q]]
  }
  if (step < 0.0005 || start * end < 0) return [e]
  // Penalize variation, abrupt changes and dips in signed curvature.
  // Tangential movement reparameterizes the arc. Bound normal drift in
  // font units and reject a significant change in the sampled headings.
  const points = []
  for (let i = 1; i < 12; i++) {
    const t = i / 12
    points.push([at(e, t), heading(e, t)])
  }
  function cost(edges) {
    let last = curvature(edges[0], 0),
      peak = Math.abs(last),
      variation = 0,
      energy = 0,
      move = 0
    const first = last
    let valley = 0,
      top = peak,
      low = peak
    for (let i = 1; i <= 12; i++) {
      const x = (i * edges.length) / 12,
        j = Math.ceil(x) - 1,
        edge = edges[j],
        t = x - j
      if (i < 12) {
        const [pt, dir] = points[i - 1],
          delta = sub(at(edge, t), pt)
        const drift = cross(dir, delta)
        if (
          Math.abs(drift) > budget ||
          Math.abs(dot(dir, delta)) > len * 0.09 ||
          dot(heading(edge, t), dir) < 0.975
        )
          return Infinity
        move += drift * drift
      }
      const now = curvature(edge, t)
      if (now * (start + end) < -1e-10) return Infinity
      const abs = Math.abs(now)
      if (now * last < 0) top = low = abs
      valley = Math.max(valley, Math.min(top, abs) - low)
      if (abs > top) top = low = abs
      low = Math.min(low, abs)
      peak = Math.max(peak, abs)
      variation += Math.abs(now - last)
      energy += (now - last) ** 2
      last = now
    }
    const jump = Math.abs(first - (k ?? first)) + Math.abs(last - (h ?? last))
    return (
      len * (variation + Math.sqrt(energy) + peak * 0.4 + 5 * jump + 6 * valley) +
      (0.035 * move) / (budget * budget)
    )
  }
  let best = [e],
    score = cost(best)
  if (score < 0.04) return best
  // A control can move the extrema between knots, notably on tails.
  const extrema = u.some((n, i) => n * v[i] < 0) ? Shape.from([e], false).bounds : null
  function consider(edges) {
    const value = cost(edges)
    if (value < score - 1e-6) {
      if (extrema) {
        const trial = Shape.from(edges, false).bounds
        if (outsideBudget(extrema, trial)) return
      }
      score = value
      best = edges
    }
  }
  // A single cubic is preferable for bowls and spine segments.
  for (const s of [0.98, 1, 1.02]) {
    for (const r of [0.98, 1, 1.02]) {
      if (s === 1 && r === 1) continue
      consider([[p, add(p, u, s * a), add(q, v, -r * b), q]])
    }
  }
  if (Math.abs(cross(u, v)) > 0.3) {
    let winner
    function split(s, r, t) {
      const candidate = pair(p, q, u, v, (s * a) / 2, (r * b) / 2, k ?? start, h ?? end, t)
      consider(candidate)
      if (best === candidate) winner = [s, r, t]
    }
    for (const s of [0.55, 0.7, 0.85, 1, 1.15]) {
      for (const r of [0.55, 0.7, 0.85, 1, 1.15]) {
        for (const t of [0.35, 0.45, 0.55, 0.65, 0.75]) split(s, r, t)
      }
    }
    if (winner)
      for (const delta of [0.05, 0.02]) {
        const [s, r, t] = winner
        for (const ds of [-delta, 0, delta])
          for (const dr of [-delta, 0, delta])
            for (const dt of [-delta, 0, delta]) split(s + ds, r + dr, t + dt)
      }
  }
  return best
}

// A serif bracket runs from a cut horizontal lip to a straight stem.
// Keep the midpoint and incoming curvature, then ease to zero at the
// stem. A closed-form solution keeps knots in step as tension varies.
function bracket(edge, prev, next) {
  if (edge.length !== 4 || prev.length !== 2 || next.length !== 2) return [edge]
  const reverse = Math.abs(edge[0][1] - edge[1][1]) > 0.001
  const [p, c, d, q] = reverse ? [...edge].reverse() : edge
  const stem = reverse ? prev : next
  const dx = q[0] - p[0],
    dy = q[1] - p[1]
  if (
    Math.abs(c[1] - p[1]) > 0.001 ||
    Math.abs(d[0] - q[0]) > 0.001 ||
    Math.abs(stem[0][0] - stem[1][0]) > 0.001 ||
    Math.abs(dx) < 5 ||
    Math.abs(dy) < 5 ||
    Math.abs(dy) > 50
  )
    return [edge]
  const a = (c[0] - p[0]) / dx,
    b = (q[1] - d[1]) / dy
  if (!(a > 0.35 && a < 1 && b > 0.35 && b < 1)) return [edge]
  const pull = 0.4
  const first = pull * a
  const z = pull ** 2 * (1 - b)
  const r = (0.75 * a - first) / (1 - first)
  const last = (1 - 0.75 * b - 2 * z) / (1 - r)
  if (!(last > 1 - 0.75 * b - z && last < 1)) return [edge]
  const pt = (x, y) => [p[0] + dx * x, p[1] + dy * y]
  const m = at([p, c, d, q], 0.5)
  const pieces = [
    [p, pt(first, 0), pt(0.75 * a, z), m],
    [m, pt(1, 1 - 0.75 * b - z), pt(1, last), q],
  ]
  return reverse ? pieces.reverse().map((e) => e.reverse()) : pieces
}

export function fitCurves(shape, mode, key, slope) {
  const limit = { light: 1.5, regular: 3, strong: 4, serifs: 3 }[mode]
  if (!shape.contours.length || shape.contours.some((c) => !c.closed)) return shape
  let changed = false
  const contours = shape.contours.map(({ edges, closed }) => {
    const updated = edges.flatMap((e, i) => {
      const prev = edges.at(i - 1),
        next = edges[(i + 1) % edges.length]
      if (mode === 'brackets') return bracket(e, prev, next)
      // The Roman faces have pressure-matched shoulders, counters and
      // ball terminals. Only finish the serifs and their cupped bases.
      if (mode === 'serifs' && (prev.length !== 2 || next.length !== 2 || Math.abs(e[0][1] - e.at(-1)[1]) > 75))
        return [e]
      return fit(e, prev, next, limit)
    })
    if (!updated.every((e, i) => e === edges[i])) changed = true
    return Shape.from(updated, closed)
  })
  if (!changed) return shape
  // A local improvement must also pass inspection in the finished glyph.
  const fitted = contours[0].compound(...contours.slice(1))
  if (outsideBudget(shape.bounds, fitted.bounds)) return shape
  const ink = slope ? fitted.transform([1, 0, slope, 1, 0, 0]) : fitted
  if (outlineReview(ink).some((hit) => hit.rule === 'displaced_knot')) return shape
  const report = inspect(key, glyph(1000, ink), { ops, deep: true })
  return report.findings.some((f) => f.severity !== 'note') ? shape : fitted
}
