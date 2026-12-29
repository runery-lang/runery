// Bounded draft optimization. Predict both boundaries from one spine sample
// and rank changes before paying for pen fitting, welding and inspection.
import { spine } from './pen.mjs'
import { ampFairness } from './amp-fair.mjs'
import { glyph, inspect, area, distance } from '../dist/index.js'
import { ops } from '../scripts/runtime.mjs'
import { strays, pinches } from './weld.mjs'

function energy(points) {
  let last,
    total = 0
  for (let i = 1; i + 1 < points.length; i++) {
    const a = points[i - 1],
      b = points[i],
      c = points[i + 1]
    const x = b[0] - a[0],
      y = b[1] - a[1],
      u = c[0] - b[0],
      v = c[1] - b[1]
    const chord = Math.hypot(x + u, y + v)
    if (chord < 1) return Infinity
    const k = (2000 * (x * v - y * u)) / (Math.hypot(x, y) * Math.hypot(u, v) * chord)
    if (i > 1) total += ((k - last) ** 2 * 2) / chord
    last = k
  }
  return total
}
function suggest(q, limit) {
  const knots = q.k,
    line = spine(knots),
    gain = q.w ?? 1
  const anchors = line.filter((t) => Number.isInteger(t.u))
  const delta = knots.map(() => [0, 0])
  const stride = Math.max(6, Math.ceil(line.length / 160))
  const stations = line
    .filter((_, i) => i % stride === 0)
    .map(({ p, g, u }) => {
      const i = Math.min(Math.floor(u), knots.length - 2),
        t = u - i
      return { p, i, x: -Math.sin(g), y: Math.cos(g), f: t * t * (3 - 2 * t) }
    })
  function cost() {
    const left = [],
      right = [],
      center = []
    for (const { p, i, x, y, f } of stations) {
      const d = (1 - f) * delta[i][0] + f * delta[i + 1][0]
      const w =
        ((1 - f) * (gain * knots[i][2] + delta[i][1]) + f * (gain * knots[i + 1][2] + delta[i + 1][1])) / 2
      center.push([p[0] + x * d, p[1] + y * d])
      left.push([p[0] + x * (d + w), p[1] + y * (d + w)])
      right.push([p[0] + x * (d - w), p[1] + y * (d - w)])
    }
    return energy(left) + energy(right) + energy(center)
  }
  if (anchors.length !== knots.length) return
  let best = cost()
  for (let i = 1; i < knots.length - 1; i++) {
    const w = Math.min(limit, 0.06 * knots[i][2] * gain)
    let pick = delta[i]
    for (const [d, v] of [
      [0.65, 0],
      [-0.65, 0],
      [0, 1],
      [0, -1],
      [0.45, 1],
      [-0.45, -1],
      [0.45, -1],
      [-0.45, 1],
    ]) {
      delta[i] = [d * limit, v * w]
      const score = cost()
      if (score < best) {
        best = score
        pick = delta[i]
      }
    }
    delta[i] = pick
  }
  return (strength) => ({
    ...q,
    k: knots.map((k, i) => {
      const [d, v] = delta[i],
        g = anchors[i].g
      if (!d && !v) return k
      const w = k[2] + (strength * v) / gain
      return [k[0] - strength * d * Math.sin(g), k[1] + strength * d * Math.cos(g), w, ...k.slice(3)]
    }),
  })
}
function grade(m) {
  return {
    variation: m.variation[1],
    excess: m.runs.reduce((n, r) => n + (r.scales[1]?.excess ?? 0), 0),
    coverage: m.coverage,
  }
}
function safeInk(key, a, b) {
  const g = glyph(1000, b)
  if (strays(g).length || pinches(g).length) return false
  const test = inspect(key, g, { ops }),
    base = inspect(key, glyph(1000, a), { ops })
  return (
    test.bodies === base.bodies &&
    test.counters === base.counters &&
    test.findings.every((f) => f.severity === 'note')
  )
}

export function quickPen(key, made, merged, limit, render, merge) {
  if (limit > 8 || !(limit > 0)) throw Error('penFair needs a positive movement budget up to 8')
  const eligible = ({ q }) =>
    !q.cut &&
    !q.path &&
    !q.fill &&
    !q.loop &&
    q.oval === undefined &&
    !q.t &&
    q.k.length >= 4 &&
    q.k.length <= 24 &&
    q.k.every((k) => k[2] > 0)
  const i = made.findIndex(eligible)
  const original = { made, merged }
  if (i < 0) return original
  const q = made[i].q,
    plan = suggest(q, limit)
  if (!plan) return original
  const a = merged.shape,
    metrics = ampFairness(a),
    before = grade(metrics)
  const report = { before, after: before, part: q.name, changes: [], trials: 0 }
  const keep = { ...original, penReport: report, index: i }
  if (!before.variation) return keep
  // A global estimate can overcorrect the opposite bowl. In that case
  // try just the strongest peak beside a persistent curvature trough.
  let target,
    drop = 0
  for (const r of metrics.runs)
    for (const [j, t] of r.extrema.entries()) {
      if (t.kind !== 'valley' || t.support < 2 || t.drop <= drop) continue
      const peak = [r.extrema[j - 1], r.extrema[j + 1]]
        .filter((x) => x?.kind === 'peak')
        .sort((a, b) => b.prominence - a.prominence)[0]
      if (peak) {
        drop = t.drop
        target = peak.at
      }
    }
  const full = plan(1)
  const drafts = [full]
  if (target) {
    const index = q.k.reduce(
      (n, k, j) => (j && j < q.k.length - 1 && distance(k, target) < distance(q.k[n], target) ? j : n),
      1,
    )
    const reverse = plan(-1)
    drafts.push({
      ...q,
      k: q.k.map((k, j) => (j === index ? [...reverse.k[j].slice(0, 2), full.k[j][2], ...k.slice(3)] : k)),
    })
  }
  for (const p of drafts) {
    report.trials++
    let next, ink
    try {
      next = made.slice()
      next[i] = { q: p, shape: render(p) }
      ink = merge(next)
    } catch {
      continue
    }
    const b = ink.shape
    if (
      !ink.clean ||
      a.contours.length !== b.contours.length ||
      a.contours.some((c, j) => Math.sign(area(c)) !== Math.sign(area(b.contours[j])))
    )
      continue
    const after = grade(ampFairness(b))
    if (
      after.variation === null ||
      after.variation >= before.variation ||
      after.excess > before.excess ||
      before.coverage.some((n, j) => n !== after.coverage[j])
    )
      continue
    if (!safeInk(key, a, b)) continue
    const changes = p.k.flatMap((k, j) =>
      k === q.k[j] ? [] : [{ index: j, move: distance(k, q.k[j]), width: (k[2] - q.k[j][2]) * (q.w ?? 1) }],
    )
    return { made: next, merged: ink, index: i, penReport: { ...report, after, changes } }
  }
  return keep
}

// The cursor controls the authored positions immediately. Rate-limit only
// the residual correction. One unit of width moves each edge by half a unit.
export function penFrame(key, made, merged, target, prior, step, render, merge) {
  if (!target.penReport) return target
  const report = target.penReport
  const i = target.index
  if (i < 0) return target
  const q = made[i].q,
    goal = target.made[i].q,
    gain = q.w ?? 1
  const input = q.k.map((k) => k.slice(0, 3))
  const offsets = goal.k.map((k, j) => input[j].map((v, d) => k[d] - v))
  // Slanted cut angles are recomputed as the spine moves.
  const kind = (x) => (typeof x === 'number' ? 'angle' : x)
  const signature = JSON.stringify([i, q.name, kind(q.s), kind(q.e), gain, q.k.map((k) => k[3]), q.k.length])
  const state = { signature, input, offsets }
  const end = { ...target, state }
  if (
    !prior ||
    prior.signature !== signature ||
    input.some((k, j) => distance(k, prior.input[j]) > 24 || Math.abs(k[2] - prior.input[j][2]) > 12)
  )
    return end
  let gap = 0
  for (const [j, v] of offsets.entries()) {
    const p = prior.offsets[j]
    gap = Math.max(gap, distance(p, v) + (Math.abs(p[2] - v[2]) * gain) / 2)
  }
  if (gap <= step + 1e-8) return end
  for (const scale of [1, 0.75, 0.5, 0.25]) {
    const fraction = (scale * step) / gap
    const current = offsets.map((v, j) =>
      v.map((n, d) => prior.offsets[j][d] + fraction * (n - prior.offsets[j][d])),
    )
    for (const [j, v] of current.entries()) {
      const max = 0.06 * input[j][2]
      v[2] = Math.max(-max, Math.min(max, v[2]))
    }
    const p = { ...q, k: q.k.map((k, j) => [...input[j].map((n, d) => n + current[j][d]), ...k.slice(3)]) }
    const next = made.slice()

    let ink
    try {
      next[i] = { q: p, shape: render(p) }
      ink = merge(next)
    } catch {
      continue
    }
    const a = merged.shape,
      b = ink.shape
    if (
      !ink.clean ||
      a.contours.length !== b.contours.length ||
      a.contours.some((c, j) => Math.sign(area(c)) !== Math.sign(area(b.contours[j])))
    )
      continue
    if (!safeInk(key, a, b)) continue
    const after = grade(ampFairness(b))
    if (report.before.coverage.some((n, j) => n !== after.coverage[j])) continue
    const changes = current.flatMap(([x, y, w], index) =>
      x || y || w ? [{ index, move: Math.hypot(x, y), width: w * gain }] : [],
    )
    return {
      state: { signature, input, offsets: current },
      made: next,
      merged: ink,
      penReport: { ...report, changes, after, transition: 'moving', remaining: gap - scale * step },
    }
  }
  return { ...end, penReport: { ...report, transition: 'fallback' } }
}
