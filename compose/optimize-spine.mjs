// Fair a G1 cubic centerline before expanding the pen. No width or glyph information.
// One shared angle per internal anchor, independent positive handle lengths.
// Exact subdivisions add freedom locally without requiring extra authored points.
import { split, at } from '../dist/index.js'
const { abs, max, min, hypot, sin, cos, atan2 } = Math
function roots(a, b, c) {
  if (abs(a) < 1e-9) return abs(b) < 1e-9 ? [] : [-c / b]
  const h = b * b - 4 * a * c
  return h <= 0 ? [] : [(-b + Math.sqrt(h)) / (2 * a), (-b - Math.sqrt(h)) / (2 * a)]
}
function divide(e) {
  const [p, a, b, q] = e
  const cuts = []
  for (const i of [0, 1]) {
    const u = a[i] - p[i],
      v = b[i] - a[i],
      w = q[i] - b[i]
    for (const t of roots(u - 2 * v + w, 2 * (v - u), u)) {
      if (t <= 0.075 || t >= 0.925) continue
      const x = at(e, t)[i]
      if (min(abs(x - p[i]), abs(x - q[i])) > 12) cuts.push(t)
    }
  }
  const pieces = []
  let prev = 0,
    rest = e
  for (const t of cuts.sort((a, b) => a - b)) {
    if (t - prev < 0.1) continue
    const [l, r] = split(rest, (t - prev) / (1 - prev))
    pieces.push(l)
    prev = t
    rest = r
  }
  return [...pieces, rest]
}
const length = (p, q) => hypot(p[0] - q[0], p[1] - q[1])
// Approximate integral of squared change in curvature per unit distance.
// A separate discrete jump term compares one-sided limits at each join.
function cost([p, a, b, q], n = 32) {
  const x = a[0] - p[0],
    y = a[1] - p[1],
    u = b[0] - a[0] - x,
    v = b[1] - a[1] - y
  const r = q[0] - b[0] - x - 2 * u,
    s = q[1] - b[1] - y - 2 * v
  let first,
    last,
    speed,
    energy = 0,
    peak = 0
  for (let i = 0; i <= n; i++) {
    const t = i / n,
      dx = x + (2 * u + r * t) * t,
      dy = y + (2 * v + s * t) * t,
      l = Math.sqrt(dx * dx + dy * dy)
    if (l < 0.001) throw Error('Degenerate cubic tangent')
    const k = (100 * (2 / 3) * (dx * (v + s * t) - dy * (u + r * t))) / (l * l * l)
    if (i === 0) first = k
    else energy += ((k - last) ** 2 * (200 * n)) / (speed + 3 * l)
    peak = max(peak, abs(k))
    last = k
    speed = 3 * l
  }
  return { first, last, energy, peak }
}
export function measureSpine(edges, n = 128) {
  let energy = 0,
    jumps = 0,
    worst = 0,
    last,
    peak = 0
  for (const e of edges) {
    const c = cost(e, n)
    if (last !== undefined) {
      const d = abs(c.first - last)
      jumps += d * d
      worst = max(worst, d)
    }
    last = c.last
    energy += c.energy
    peak = max(peak, c.peak)
  }
  return { energy, jumps, worst, peak }
}
export function crossings(es) {
  const points = es.flatMap((e) => Array.from({ length: 40 }, (_, i) => at(e, i / 40)))
  points.push(es.at(-1)[3])
  const side = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
  let count = 0
  for (let i = 1; i < points.length; i++)
    for (let j = i + 2; j < points.length; j++) {
      const a = points[i - 1],
        b = points[i],
        c = points[j - 1],
        d = points[j]
      if (side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0) count++
    }
  return count
}
export function optimizeSpine(edges, budget = 10, pressure) {
  if (!edges.length || edges.some((e) => e.length !== 4) || !Number.isFinite(budget) || budget < 0)
    throw Error('Expected cubics and a nonnegative distance budget')
  const ref = edges.flatMap(divide)
  // Hold axis tangents at extrema in the pressure-aware pass.
  const fixed = ref.map(([p, h]) => pressure && min(abs(p[0] - h[0]), abs(p[1] - h[1])) < 1e-7)
  const before = measureSpine(ref)
  const original = { edges, before, after: before, motion: 0, added: 0 }
  if (!budget) return original
  const table = ref.map(([p, a, b, q]) =>
    [
      [p, a],
      [q, b],
    ].map(([o, h]) => ({ o, h, len: length(o, h), angle: atan2(h[1] - o[1], h[0] - o[0]) })),
  )
  const n = ref.length,
    params = Array(3 * n - 1).fill(0)
  function render() {
    let penalty = 0
    const es = []
    for (let i = 0; i < n; i++) {
      const hs = []
      for (let j = 0; j < 2; j++) {
        const { o, h, len, angle } = table[i][j],
          l = len + params[2 * i + j],
          k = i + j
        const g = angle + (k > 0 && k < n && !fixed[k] ? params[2 * n + k - 1] : 0)
        const v = [o[0] + l * cos(g), o[1] + l * sin(g)]
        // Interior Bernstein weights sum to at most 3/4 for a cubic with fixed ends.
        const shift = length(h, v)
        if (l < 0.6 * len || l > 1.5 * len || shift > (budget * 4) / 3) return
        penalty += shift ** 2
        hs.push(v)
      }
      es.push([ref[i][0], ...hs, ref[i][3]])
    }
    try {
      const m = measureSpine(es, 32)
      return { es, value: m.energy + 24 * m.jumps + 0.0015 * penalty + (pressure ? pressure(es) : 0) }
    } catch {
      return
    }
  }
  let best = render()
  if (!best) return original
  for (const step of [5, 2, 1, 0.4, 0.15, 0.06]) {
    for (let pass = 0; pass < 5; pass++) {
      let changed = false
      for (let i = 0; i < params.length; i++) {
        const start = params[i],
          d = i < 2 * n ? step : step / max(50, table[i - 2 * n][1].len, table[i - 2 * n + 1][0].len)
        let pick = start
        for (const sign of [-1, 1]) {
          params[i] = start + sign * d
          if (i >= 2 * n && abs(params[i]) > 0.105) continue
          const candidate = render()
          if (candidate && candidate.value < best.value - 1e-9) {
            best = candidate
            pick = params[i]
            changed = true
          }
        }
        params[i] = pick
      }
      if (!changed) break
    }
  }
  const after = measureSpine(best.es)
  if (
    after.energy + 24 * after.jumps >= 0.99 * (before.energy + 24 * before.jumps) ||
    after.peak > before.peak * 1.08 ||
    after.worst > before.worst + 0.01 ||
    crossings(ref) !== crossings(best.es)
  )
    return original
  const motion = max(
    ...ref.flatMap((e, i) =>
      Array.from({ length: 41 }, (_, j) => length(at(e, j / 40), at(best.es[i], j / 40))),
    ),
  )
  return { edges: best.es, before, after, motion, added: n - edges.length }
}
