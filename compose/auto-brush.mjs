// Automatic pressure works in source units, before any part transforms.
import { Shape, at, split, glyph, inspect } from '../dist/index.js'
import { weld, tidy } from './weld.mjs'
import { ops } from '../scripts/runtime.mjs'
import { arc, rail } from './pen.mjs'
import { crossings, optimizeSpine } from './optimize-spine.mjs'
const { abs, max, min, sin, cos, hypot, PI } = Math
const dist = (p, q) => hypot(p[0] - q[0], p[1] - q[1])
const reverse = (e) => [...e].reverse()
const smooth = (t) => t * t * (3 - 2 * t)
const LIMIT = 0.825
// Signed endpoint curvature. At a join use both limits, including on the
// faster side of a sudden change that a centered difference would average.
function k([a, b, c]) {
  if (!c) return 0
  const x = b[0] - a[0],
    y = b[1] - a[1]
  return (2 * (x * (c[1] - b[1]) - y * (c[0] - b[0]))) / (3 * max(1e-12, hypot(x, y) ** 3))
}
const end = (e) => -k(reverse(e))
function joins(es, line) {
  let j = 0
  return es.slice(1).map((e, i) => {
    while (j < line.length - 1 && dist(e[0], line[j].p) > 1e-6) j++
    return { j, a: end(es[i]), b: k(e) }
  })
}
function radius(g, H, W) {
  return 0.5 * (H + (W - H) * max(0, -sin(g)) ** 1.4)
}
// Cheap offset conditioning penalty inside the coordinate search.
function forecast(es, H, W) {
  let risk = 0
  for (let i = 1; i < es.length; i++) {
    const [p, q] = es[i],
      r = radius(Math.atan2(q[1] - p[1], q[0] - p[0]), H, W)
    const a = r * end(es[i - 1]),
      b = r * k(es[i]),
      load = max(abs(a), abs(b))
    risk += 36 * max(0, load - 0.68) ** 2 + 6 * ((a - b) / max(0.18, 1 - load)) ** 2
  }
  return risk
}
// Invert de Casteljau using the ratio of handle lengths at the split.
// Bound the entire refit by the convex hull of control point differences.
export function simplify(es, tolerance) {
  const result = []
  let bound = 0
  for (let i = 0; i < es.length; i++) {
    const a = es[i],
      b = es[i + 1]
    if (b && a.length === 4 && b.length === 4) {
      const p = a[3],
        u = dist(a[2], p),
        v = dist(b[1], p),
        t = u / (u + v)
      if (t > 0.1 && t < 0.9 && [0, 1].every((d) => (p[d] - a[2][d]) * (b[1][d] - p[d]) > 0)) {
        const extend = (x, y, f) => x.map((m, d) => m + (y[d] - m) / f)
        const e = [a[0], extend(a[0], a[1], t), extend(b[3], b[2], 1 - t), b[3]]
        const error = max(...split(e, t).flatMap((part, h) => part.map((q, j) => dist(q, [a, b][h][j]))))
        if (error <= tolerance) {
          result.push(e)
          bound = max(bound, error)
          i++
          continue
        }
      }
    }
    result.push(a)
  }
  return { edges: result, bound }
}
function blur(line, r, values) {
  return line.map(({ s }, i) => {
    let sum = 0,
      total = 0
    for (let j = i; j >= 0 && s - line[j].s < r; j--) {
      const w =
        (1 - ((s - line[j].s) / r) ** 2) ** 3 * (line[min(j + 1, line.length - 1)].s - line[max(0, j - 1)].s)
      sum += w * values[j]
      total += w
    }
    for (let j = i + 1; j < line.length && line[j].s - s < r; j++) {
      const w = (1 - ((s - line[j].s) / r) ** 2) ** 3 * (line[min(j + 1, line.length - 1)].s - line[j - 1].s)
      sum += w * values[j]
      total += w
    }
    return sum / total
  })
}
export function profileAuto(es, line, H, W, limit = LIMIT, spread = 0.75, soft = false, taper = 1) {
  const L = line.at(-1).s,
    limits = line.map((x) => abs(x.k)),
    seams = joins(es, line)
  limits[0] = max(limits[0], abs(k(es[0])))
  limits[limits.length - 1] = max(limits.at(-1), abs(end(es.at(-1))))
  for (const { j, a, b } of seams) limits[j] = max(limits[j], abs(a), abs(b))
  const target = blur(
    line,
    W * spread,
    line.map((q, i) => (soft ? min(radius(q.g, H, W), limit / max(1e-12, limits[i])) : radius(q.g, H, W))),
  ).map(
    (r, i) => H / 2 + (r - H / 2) * smooth(min(1, line[i].s / (W * taper), (L - line[i].s) / (W * taper))),
  )
  const cap = limits.map((k) => limit / max(k, 1e-12))
  // Spread a required reduction smoothly on either side of a tight turn.
  const scale = cap.map((c, i) => min(1, c / target[i]))
  const limited = target.map((r, i) => {
    let f = scale[i]
    for (const d of [-1, 1])
      for (let j = i + d; j >= 0 && j < line.length; j += d) {
        const t = abs(line[i].s - line[j].s) / (0.65 * W)
        if (t >= 1) break
        if (scale[j] < f) f = min(f, scale[j] + (1 - scale[j]) * smooth(t))
      }
    return min(cap[i], r * f)
  })
  const radii = blur(line, (soft ? 0.03 : 0.36) * W, limited).map((r, i) => {
    const t = smooth(min(1, line[i].s / (W * taper), (L - line[i].s) / (W * taper)))
    return min(cap[i], r * t + limited[i] * (1 - t))
  })
  return { radii, target, seams, limits }
}
export function riskReport(line, { radii, seams, limits }) {
  let peak = 0,
    index = 0,
    jump = 0,
    where = 0
  for (let i = 0; i < line.length; i++) {
    const load = limits[i] * radii[i]
    if (load > peak) {
      peak = load
      index = i
    }
  }
  for (const { j, a, b } of seams) {
    const load = radii[j] * max(abs(a), abs(b))
    const change = (radii[j] * abs(a - b)) / max(0.01, 1 - min(abs(a), abs(b)) * radii[j])
    if (load > 0.65 && change > jump) {
      jump = change
      where = j
    }
  }
  const warnings = []
  if (peak > 0.9)
    warnings.push({
      rule: 'pressure_collapse',
      at: line[index].p,
      actual: peak,
      detail: 'Inside edge near collapse. Ease this bend or reduce the local width.',
    })
  if (jump > 0.44)
    warnings.push({
      rule: 'stroke_amplification',
      at: line[where].p,
      actual: jump,
      detail: 'Sharp change of inside radius. Balance the adjacent handles or allow more fitting.',
    })
  return { peak, jump, warnings }
}
// Measure each fitted rail independently. Integrate changes of signed bend
// and distinguish a persistent straight patch from an isolated inflection.
function railStats(es) {
  let last,
    variation = 0,
    peak = 0,
    flat = 0,
    reversals = 0,
    acceleration = 0,
    jump = 0,
    previousSlope = 0,
    sign = 0,
    run = 0
  for (const e of es) {
    if (last !== undefined) jump = max(jump, abs(k(e) - last))
    const n = 12
    for (let i = 0; i <= n; i++) {
      const value = i === n ? end(e) : i ? k(split(e, i / n)[1]) : k(e)
      const ds = i ? dist(at(e, i / n), at(e, (i - 1) / n)) : 0
      if (abs(value) > 0.0007) {
        if (sign && sign !== Math.sign(value)) reversals++
        if (sign === Math.sign(value) && run > 18) flat++
        sign = Math.sign(value)
        run = 0
      } else run += ds
      if (last !== undefined) {
        variation += abs(value - last)
        if (ds > 0) {
          const slope = (value - last) / max(1, ds)
          acceleration = max(acceleration, abs(slope - previousSlope))
          previousSlope = slope
        }
      }
      peak = max(peak, abs(value))
      last = value
    }
  }
  return {
    peak,
    variation,
    flat,
    reversals,
    jump,
    acceleration,
    score: variation + 3 * jump + peak + acceleration + 0.01 * flat + 0.003 * reversals,
  }
}
function fitSide(points, tolerance) {
  const fits = (tolerance ? [tolerance] : [0.14, 0.07]).map((t) => {
    const es = rail(points, t, false)
    if (!es.length) throw Error('Collapsed brush edge')
    return { es, stats: railStats(es) }
  })
  return fits.sort((a, b) => a.stats.score - b.stats.score)[0]
}
function expand(edges, sample, { H, W, cut, limit, spread, tolerance, soft, taper }, motion, removed) {
  const line = sample(edges),
    profile = profileAuto(edges, line, H, W, limit, spread, soft, taper)
  const risk = riskReport(line, profile)
  const [left, right] = [1, -1].map((side) =>
    fitSide(
      line.map(({ p, g }, i) => [
        p[0] - side * sin(g) * profile.radii[i],
        p[1] + side * cos(g) * profile.radii[i],
      ]),
      tolerance,
    ),
  )
  function cap(i, p, q) {
    if (cut[i]) return [[p, q]]
    const c = p.map((x, d) => (x + q[d]) / 2),
      g = Math.atan2(p[1] - c[1], p[0] - c[0])
    const es = arc(c, dist(p, q) / 2, g, g + PI)
    es[0][0] = p
    es.at(-1)[3] = q
    return es
  }
  const l = left.es,
    r = right.es
  const path = Shape.from(
    [
      ...r,
      ...cap(1, r.at(-1).at(-1), l.at(-1).at(-1)),
      ...reverse(l).map(reverse),
      ...cap(0, l[0][0], r[0][0]),
    ],
    true,
  )
  const severe = [left, right].find((q) => q.stats.jump > 0.25 && q.stats.peak > 0.3)
  if (severe) {
    const es = severe.es
    let n = 1
    for (let i = 2; i < es.length; i++)
      if (abs(k(es[i]) - end(es[i - 1])) > abs(k(es[n]) - end(es[n - 1]))) n = i
    risk.warnings.push({
      rule: 'stroke_edge_jump',
      at: es[n][0],
      actual: severe.stats.jump,
      detail: 'Abrupt curvature jump on the fitted edge. Open this bend or reduce pressure.',
    })
  }
  const loss = profile.radii.reduce((s, r, i) => s + (1 - r / profile.target[i]) ** 2, 0) / line.length
  const quality = left.stats.score + right.stats.score + 8 * loss + risk.jump + 0.002 * motion
  const welded = tidy(weld(path)).shape
  const flags = inspect('stroke', glyph(1000, welded.translate(40 - welded.bounds.left, 0)), {
    ops,
  }).findings.filter((f) => f.severity !== 'note').length
  return {
    path,
    brushEdges: edges,
    brushReport: { ...risk, left: left.stats, right: right.stats, motion, removed, loss, flags, quality },
  }
}
export function automatic(edges, text, sample) {
  const m = text.match(/^auto\s+([\d.]+)\s+([\d.]+)((?:\s+(?:lock|fit=[\d.]+|[se]=(?:round|cut)))*)$/)
  if (!m) throw Error('Use W auto thin thick [fit=10|lock] [s=cut] [e=cut]')
  const H = +m[1],
    W = +m[2],
    opts = m[3].trim().split(/\s+/),
    budget = opts.includes('lock') ? 0 : +(opts.find((t) => t.startsWith('fit='))?.slice(4) ?? 10)
  if (!(H > 0 && W >= H && W <= 1000 && budget >= 0 && budget <= 100))
    throw Error('Expected 0 < thin <= thick <= 1000 and 0 <= fit <= 100')
  const style = { H, W, cut: ['s=cut', 'e=cut'].map((t) => opts.includes(t)) }
  const candidates = []
  function trial(es, motion, removed) {
    const first = expand(es, sample, style, motion, removed)
    candidates.push(first)
    const r = first.brushReport
    if (r.peak > 0.66 && (r.flags || r.quality > 1 || r.warnings.length)) {
      for (const limit of [0.71, 0.6])
        candidates.push(expand(es, sample, { ...style, limit }, motion, removed))
    }
  }
  trial(edges, 0, 0)
  if (budget && edges.every((e) => e.length === 4)) {
    const simple = simplify(edges, min(1, budget / 4))
    for (const base of [
      { edges, bound: 0 },
      ...(simple.edges.length < edges.length && crossings(simple.edges) === crossings(edges) ? [simple] : []),
    ]) {
      try {
        const fit = optimizeSpine(base.edges, budget - base.bound, (es) => forecast(es, H, W))
        if (fit.motion || base.edges !== edges)
          trial(fit.edges, fit.motion + base.bound, edges.length - base.edges.length)
      } catch (err) {
        if (!/Degenerate cubic tangent|Cusp inside brush|Collapsed brush edge/.test(err.message)) throw err
      }
    }
  }
  if (
    budget &&
    edges.every((e) => e.length === 4) &&
    candidates.every((c) => c.brushReport.flags || c.brushReport.warnings.length)
  ) {
    const alt = optimizeSpine(edges, budget, () => 0)
    if (alt.motion) trial(alt.edges, alt.motion, 0)
  }
  if (candidates.every(({ brushReport: r }) => r.flags || r.warnings.length)) {
    for (const c of [...candidates].filter(
      (c, i, a) => a.findIndex((x) => x.brushEdges === c.brushEdges) === i,
    )) {
      const { motion, removed } = c.brushReport
      for (const [spread, tolerance, limit, soft, taper] of [
        [0.75, 0.14, 0.825, true],
        [0.75, 0.14, 0.76, false, 1.6],
        [0.75, 0.12, 0.64, false, 0.62],
        [0.85, 0.14, 0.71, false, 2.2],
        [0.55, 0.14, 0.7, true, 1.5],
        [0.53, 0.12, 0.67],
        [1.1, 0.18, 0.7],
        [0.4, 0.08, 0.6],
        [1.45, 0.14, 0.55],
        [0.75, 0.24, 0.66],
        [0.5, 0.28, 0.52, true],
        [0.75, 0.14, 0.71, true, 1.25],
        [0.6, 0.1, 0.64, false, 1.25],
        [0.9, 0.12, 0.74, false, 0.8],
      ]) {
        const alt = expand(
          c.brushEdges,
          sample,
          { ...style, spread, tolerance, limit, soft, taper },
          motion,
          removed,
        )
        candidates.push(alt)
        if (!alt.brushReport.flags && !alt.brushReport.warnings.length) break
      }
    }
  }
  const cost = ({ brushReport: r }) => 100 * (r.warnings.length + r.flags) + r.quality - 0.0001 * r.removed
  const best = candidates.sort((a, b) => cost(a) - cost(b))[0]
  best.brushReport.candidates = candidates.map(({ brushReport: r }) => ({
    motion: r.motion,
    quality: r.quality,
    flags: r.flags,
    warnings: r.warnings.length,
  }))
  return best
}
