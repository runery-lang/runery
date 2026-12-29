// Region-specific trials on expanded ink. Coordinates are in the final writing frame.
import { distance } from '../dist/index.js'
import { spine } from './pen.mjs'
const mix = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t)
const scaled = (e, a, b) => [e[0], mix(e[0], e[1], a), mix(e[3], e[2], b), e[3]]
const angle = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0])
const wrap = (x) => Math.atan2(Math.sin(x), Math.cos(x))

// Euler spiral with both endpoint directions prescribed. With t = s/L,
// heading = a + delta*t + z*t*(t-1), so curvature is affine in arc length.
// Solve for zero transverse displacement in the chord frame. Project the
// integrated midpoint onto the cubic with the same tangents and midpoint.
export function spiralCubic(e) {
  const [p, h, k, q] = e,
    chord = distance(p, q),
    g = angle(p, q)
  const a = wrap(angle(p, h) - g),
    b = wrap(angle(k, q) - g),
    d = b - a
  if (
    distance(p, h) < 1e-6 ||
    distance(q, k) < 1e-6 ||
    chord < 10 ||
    Math.max(Math.abs(a), Math.abs(b)) > 1.5 ||
    Math.abs(Math.sin(d)) < 0.08
  )
    return
  let z = 3 * (a + b)
  for (let it = 0; it < 7; it++) {
    let x = 0,
      y = 0,
      dy = 0,
      u = 0,
      v = 0
    for (let j = 0; j < 64; j++) {
      const t = (j + 0.5) / 64,
        l = t * (t - 1),
        theta = a + d * t + z * l
      x += Math.cos(theta)
      y += Math.sin(theta)
      dy += l * Math.cos(theta)
      if (j === 31) {
        u = x
        v = y
      }
    }
    if (Math.abs(y) < 1e-8 && x > 32) {
      const dx = ((u / x - 0.5) * chord * 8) / 3,
        dy = ((v / x) * chord * 8) / 3
      const first = (dx * Math.sin(b) - dy * Math.cos(b)) / Math.sin(d)
      const second = (dx * Math.sin(a) - dy * Math.cos(a)) / Math.sin(d)
      if (Math.min(first, second) > 0.08 * chord && Math.max(first, second) < 0.8 * chord)
        return scaled(e, first / distance(p, h), second / distance(q, k))
      return
    }
    if (Math.abs(dy) < 1e-6) return
    z -= y / dy
  }
}

export function crowns(made, H) {
  const tips = []
  for (const { q } of made) {
    if (q.path || q.cut || q.fill || q.loop || q.oval) continue
    for (const [name, i] of [
      ['s', 0],
      ['e', -1],
    ]) {
      if ((q[name] ?? H.ends) !== 'round') continue
      const { p, g } = spine(q.k).at(i),
        r = ((q.k.at(i)[2] ?? q.t ?? H.thick) * (q.w ?? 1)) / 2
      tips.push({ r, point: [p[0] + (i ? 1 : -1) * r * Math.cos(g), p[1] + (i ? 1 : -1) * r * Math.sin(g)] })
    }
  }
  return tips
}

export function locate(edges, tips) {
  const hits = []
  for (const tip of tips) {
    const i = edges.findIndex((e) => distance(e[0], tip.point) < Math.max(2, 0.12 * tip.r))
    if (i > 0) hits.push({ i, r: tip.r, at: edges[i][0] })
  }
  return hits
}

// Every trial acts on a whole join. Matched handle factors at the knot
// preserve the existing ratio of endpoint curvatures when outer handles stay fixed.
// Endpoint curvature is proportional to cross(h1-p, h2-p)/|h1-p|^3.
// Solve for the second handle after moving the first. This keeps the
// shoulder curvature unchanged, including at a tapered cap.
function shoulder(e, x, delta = [0, 0]) {
  const [p, h, k, q] = e
  const area = (v) => (h[0] - p[0]) * (v[1] - p[1]) - (h[1] - p[1]) * (v[0] - p[0])
  const end = q.map((x, j) => x + delta[j])
  const y = (x * x * area(k) - area(end)) / (area(k) - area(q))
  return y > 0.65 && y < 1.35 ? [p, mix(p, h, x), mix(q, k, y).map((x, j) => x + delta[j]), end] : null
}
export function* trials(edges, caps, spiral, sheared) {
  const locked = new Set(caps.flatMap((c) => [c.i - 1, c.i]))
  for (const { i } of caps) {
    for (const [factor, shift] of [
      [0.85, 0],
      [0.96, 0],
      [1.04, 0],
      [0.86, -0.04],
      [1, -0.04],
      [1.1, -0.04],
      [1.15, -0.07],
      [0.84, 0.04],
      [1, 0.04],
      [1.1, 0.04],
      [0.93, -0.02],
      [1.04, -0.02],
    ]) {
      const mid = mix(edges[i - 1][0], edges[i][3], 0.5)
      const delta = edges[i][0].map((x, j) => (x - mid[j]) * shift)
      const a = shoulder(edges[i - 1], factor, delta),
        b = shoulder(edges[i].slice().reverse(), factor, delta)
      if (!a || !b) continue
      const q = edges.slice()
      q[i - 1] = a
      q[i] = b.reverse()
      yield ['crown', q]
    }
    for (const [x, y] of [
      [1, 0.94],
      [1, 0.97],
      [0.96, 0.95],
      [1.04, 0.94],
      [1.08, 0.92],
      [1.04, 0.97],
      [0.98, 0.98],
      [1.06, 0.98],
    ]) {
      const q = edges.slice()
      q[i - 1] = scaled(edges[i - 1], x, y)
      q[i] = scaled(edges[i], y, x)
      yield ['terminal', q]
    }
  }
  for (let i = 1; i < edges.length; i++) {
    if (locked.has(i) || locked.has(i - 1)) continue
    const a = edges[i - 1],
      b = edges[i]
    if (Math.min(distance(a[0], a[3]), distance(b[0], b[3])) < 15) continue
    for (const f of [0.94, 1.06]) {
      const q = edges.slice()
      q[i - 1] = scaled(a, f, f)
      q[i] = scaled(b, f, f)
      yield ['pair', q]
    }
    for (const f of [0.92, 0.97, 1.03, 1.08]) {
      const q = edges.slice()
      q[i - 1] = scaled(a, 1, f)
      q[i] = scaled(b, f, 1)
      yield ['joint', q]
    }
  }
  // On a sheared oval, transferring handle length from one end to the
  // other can redistribute the bend without shifting the entire edge.
  if (sheared)
    for (const [i, e] of edges.entries()) {
      if (locked.has(i) || distance(e[0], e[3]) < 60) continue
      for (const f of [0.92, 0.96, 1.04, 1.08]) {
        const q = edges.slice()
        q[i] = scaled(e, f, 2 - f)
        yield ['transfer', q]
      }
    }
  if (spiral)
    for (let i = 0; i < edges.length; i++) {
      if (locked.has(i)) continue
      const fit = spiralCubic(edges[i])
      if (!fit) continue
      const q = edges.slice()
      q[i] = fit
      yield ['spiral', q]
    }
}

// A second finite difference over 12 units on the already windowed curvature.
// Sample weights follow arc length, never Bézier parameter time.
export function regions(s, caps) {
  const { length, read } = s
  const result = {}
  if (length <= 48) return result
  const k = (x) => ((read(x + 12, true) - read(x - 12, true)) * 1000) / 24
  for (let x = 24; x <= length - 24; x += 2) {
    const p = read(x),
      a = k(x - 12),
      b = k(x),
      c = k(x + 12)
    const cap = caps.find((t) => distance(p, t.at) < 1.45 * t.r)
    const name = cap
      ? distance(p, cap.at) < 0.63 * cap.r
        ? 'crown'
        : 'transition'
      : a * c <= 0 || Math.abs(b) < 1
        ? 'spine'
        : 'bowl'
    const r = (result[name] ??= { span: 0, secondEnergy: 0, peakRate: 0 })
    r.span += 2
    r.secondEnergy += 2 * ((a - 2 * b + c) / 144) ** 2
    if (name === 'crown') r.curvatureError = Math.max(r.curvatureError ?? 0, Math.abs(b - 1000 / cap.r))
    r.peakRate = Math.max(r.peakRate, Math.abs(c - a) / 24)
  }
  for (const m of Object.values(result)) m.normalizedSecondEnergy = (m.secondEnergy * length ** 5) / 1e6
  return result
}

// Compare the crown with the two shoulders at fixed distances along the
// outline, even when the extremum detector stops reporting a depression.
export function crownProfiles(s, caps) {
  return caps.flatMap(({ r, at }) => {
    let middle,
      nearest = Infinity
    for (let i = 12; i < s.length - 12; i++) {
      const d = distance(s.read(i), at)
      if (d < nearest) {
        nearest = d
        middle = i
      }
    }
    const span = Math.ceil(0.75 * r)
    if (!(middle >= 12 + span && middle <= s.length - span - 12)) return []
    const values = Array.from({ length: span * 2 + 1 }, (_, j) => {
      const x = middle - span + j
      return (Math.abs(s.read(x + 12, true) - s.read(x - 12, true)) * 1000) / 24
    })
    const peak = Math.min(Math.max(...values.slice(0, span + 1)), Math.max(...values.slice(span)))
    return [{ at: s.read(middle), values, drop: peak ? 1 - values[span] / peak : null }]
  })
}
