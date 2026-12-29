/** Runery's independent TypeScript implementation of the smooth-run tests
 * from the author's Runery (curve_flow.py). Native units, 1000 UPM. */
import { at, curvature, distance, lerp, type Contour, type Edge, type Point } from './geometry.js'
import {
  degrees,
  finding,
  indexAt,
  last,
  locate,
  norm,
  round,
  stations,
  sub,
  turn,
  velocity,
  dot,
  cross,
  type Finding,
  type Sample,
} from './metrics.js'

function runs(c: Contour, boundaries: ReadonlySet<number>) {
  const out: Sample[][] = []
  let current: Sample[] = []
  function cut() {
    if (current.length) out.push(current)
    current = []
  }
  for (const [i, e] of c.edges.entries()) {
    // A verified semicircle and its rails have different intended radii.
    // Analyze every arc but do not span the change of construction.
    if (boundaries.has(i)) cut()
    if (e.length === 2) {
      cut()
      continue
    }
    for (const sample of stations(e, 7, true)) {
      if (norm(sample.direction) < 1e-6) {
        cut()
        continue
      }
      if (
        current.length &&
        sample.point[0] === e[0][0] &&
        sample.point[1] === e[0][1] &&
        Math.abs(turn(last(current).direction, sample.direction)) > 0.05 * degrees
      )
        cut()
      current.push(sample)
    }
  }
  cut()
  if (out.length > 1 && c.closed && !boundaries.has(0)) {
    const a = last(last(out)),
      b = out[0][0]
    if (distance(a.point, b.point) < 1e-6 && Math.abs(turn(a.direction, b.direction)) <= 0.05 * degrees)
      out[0] = out.pop()!.concat(out[0])
  }
  return out
}
function profile(run: Sample[]) {
  const closed =
    distance(run[0].point, last(run).point) < 1e-6 &&
    Math.abs(turn(run[0].direction, last(run).direction)) < 0.05 * degrees
  const s = [0],
    h = [Math.atan2(run[0].direction[1], run[0].direction[0]) * degrees],
    pts = [run[0].point]
  if (closed) run = run.concat(run, run)
  for (let i = 1; i < run.length; i++) {
    const a = run[i - 1],
      b = run[i],
      d = distance(a.point, b.point)
    if (d < 1e-6) continue
    h.push(last(h) + turn(a.direction, b.direction))
    s.push(last(s) + d)
    pts.push(b.point)
  }
  const length = last(s)
  return {
    s,
    h,
    pts,
    length,
    inside: (x: number) => !closed || (x >= length / 3 && x < (2 * length) / 3),
    angle: (x: number) => {
      const [i, t] = indexAt(s, x)
      return lerp(h[i], h[i + 1], t)
    },
  }
}
type Profile = ReturnType<typeof profile>

function reversals(p: Profile, id: number, out: Finding[]) {
  const { s, h, pts } = p
  if (p.length < 100 || p.length > 100000) return
  const peaks = [0]
  let sign = 0,
    peak = 0
  for (let i = 1; i < h.length; i++) {
    const d = h[i] - h[peak]
    if (!sign) {
      if (Math.abs(d) < 0.6) continue
      sign = Math.sign(d)
    }
    if (sign * d >= 0) peak = i
    else if (Math.abs(d) >= 0.6) {
      peaks.push(peak)
      peak = i
      sign *= -1
    }
  }
  peaks.push(h.length - 1)
  for (let j = 0; j < peaks.length - 1; j++) {
    const a = peaks[j],
      b = peaks[j + 1],
      length = s[b] - s[a],
      reverse = Math.abs(h[b] - h[a])
    if (length < 32 || length > 160 || reverse < 3 || reverse > 14) continue
    const l = j === 0 ? 0 : Math.abs(p.angle(Math.max(s[peaks[j - 1]], s[a] - 200)) - h[a])
    const r = j + 2 === peaks.length ? 0 : Math.abs(p.angle(Math.min(s[peaks[j + 2]], s[b] + 200)) - h[b])
    const pivot = l >= r ? a : b,
      main = Math.max(l, r)
    if (!p.inside(s[pivot]) || main < Math.max(30, 4 * reverse)) continue
    const heading = h[pivot] / degrees
    const departure = Math.abs(cross([Math.cos(heading), Math.sin(heading)], sub(pts[b], pts[a])))
    if (departure >= 2)
      out.push(
        finding(
          'curve_reversal',
          pts[pivot],
          id,
          'A short turn reverses beside a larger bend. Inspect the inflection.',
          {
            reverseDegrees: round(reverse),
            mainDegrees: round(main),
            length: round(length, 1),
            departure: round(departure),
          },
        ),
      )
  }
}
function valleys(angle: number[], radius: number) {
  const ps: number[] = [],
    k: number[] = []
  for (let i = radius; i < angle.length - radius; i++)
    k.push((angle[i + radius] - angle[i - radius]) / (8 * radius * degrees))
  const v = k.map(Math.abs)
  for (let i = 1; i < v.length - 1; i++) if (v[i - 1] < v[i] && v[i] >= v[i + 1]) ps.push(i)
  const hits = []
  for (let j = 1; j < ps.length; j++) {
    const a = ps[j - 1],
      b = ps[j],
      span = b - a
    if (span < 20 || span > 100 || k.slice(a, b + 1).some((n) => n * k[a] <= 0)) continue
    const delta = Math.abs(angle[b + radius] - angle[a + radius])
    if (delta < 40 || delta > 130) continue
    let low = a + 1
    for (let i = a + 2; i < b; i++) if (v[i] < v[low]) low = i
    const h = angle[low + radius],
      peak = Math.min(v[a], v[b]),
      drop = 1 - v[low] / peak
    if (Math.min(Math.abs(angle[a + radius] - h), Math.abs(angle[b + radius] - h)) < 15 || drop < 0.3) continue
    if (Math.abs(Math.sin((2 * h) / degrees)) < 0.17 && Math.abs(low - (a + b) / 2) < 0.14 * span) continue
    if (v.slice(a, b).filter((x) => x < 0.8 * peak).length < 6) continue
    hits.push({ x: (low + radius) * 4, drop, from: 1 / v[a], to: 1 / v[b], radius: 1 / v[low] })
  }
  return hits
}
function nearest(c: Contour, p: Point) {
  let best = Infinity,
    q = p
  for (const e of c.edges) {
    if ([0, 1].some((i) => e.every((a) => a[i] - p[i] > 2) || e.every((a) => a[i] - p[i] < -2))) continue
    let t = 0,
      d = Infinity
    for (let j = 0; j <= 8; j++) {
      const l = distance(at(e, j / 8), p)
      if (l < d) {
        d = l
        t = j / 8
      }
    }
    for (let j = 0; j < 5; j++) {
      const v = velocity(e, t)
      if (norm(v) < 1e-6) break
      t = Math.max(0, Math.min(1, t - dot(sub(at(e, t), p), v) / dot(v, v)))
    }
    const v = at(e, t),
      dist = distance(v, p)
    if (dist < best) {
      best = dist
      q = v
    }
  }
  return q
}
function dips(p: Profile, c: Contour, id: number, out: Finding[]) {
  if (p.length < 136 || p.length > 100000) return
  const angles = Array.from({ length: Math.floor(p.length / 4) + 1 }, (_, i) => p.angle(i * 4))
  const short = valleys(angles, 3)
  if (!short.length) return
  for (const v of valleys(angles, 6)) {
    if (!p.inside(v.x) || !short.some((w) => Math.abs(w.x - v.x) <= 24)) continue
    out.push(
      finding(
        'curve_flat_spot',
        nearest(c, locate(p.pts, p.s, v.x)),
        id,
        'Turning slows by ' + round(100 * v.drop, 1) + '% within one bend at both measurement scales.',
        {
          drop: round(v.drop, 3),
          fromRadius: round(v.from, 1),
          radius: round(v.radius, 1),
          toRadius: round(v.to, 1),
        },
      ),
    )
  }
}
// Check the controls and flanking tangents of two- or three-cubic round caps.
export function roundCapJoins(edges: readonly Edge[]) {
  const skip = new Set<number>(),
    n = edges.length,
    edge = (i: number) => edges[(i + n) % n]
  for (let i = 0; i < n; i++)
    for (const count of [2, 3]) {
      if (n < count + 2 || edge(i).length === 2) continue
      const a = edge(i)[0],
        b = last(edge(i + count - 1)),
        r = distance(a, b) / 2
      if (r < 3 || r > 60) continue
      const x = sub(a, b),
        center: Point = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
      const local = (p: Point): Point => [
        dot(x, sub(p, center)) / (2 * r * r),
        cross(x, sub(p, center)) / (2 * r * r),
      ]
      const mid = local(last(edge(i))),
        sign = Math.sign(mid[1])
      if (!sign) continue
      if (
        count === 3 &&
        (mid[0] <= 0 ||
          Math.abs(norm(mid) - 1) > 0.006 ||
          Math.min(...sub(last(edge(i)), center).map(Math.abs)) > 0.006 * r)
      )
        continue
      const pts: Point[] =
        count === 2
          ? [
              [1, 0],
              [0, sign],
              [-1, 0],
            ]
          : [[1, 0], mid, [-sign * mid[1], sign * mid[0]], [-1, 0]]
      let fits = true
      for (let j = 0; j < count; j++) {
        const u = pts[j],
          v = pts[j + 1],
          k = (4 / 3) * Math.tan(Math.abs(turn(u, v)) / (4 * degrees)) * sign
        const ideal: Point[] = [u, [u[0] - u[1] * k, u[1] + u[0] * k], [v[0] + v[1] * k, v[1] - v[0] * k], v]
        const e = edge(i + j)
        if (
          e.length !== 4 ||
          e.some((p, index) => distance(local(p), ideal[index]) > (count === 2 ? 0.012 : 0.006))
        )
          fits = false
      }
      if (!fits) continue
      const prev = edge(i - 1)
      for (const [v, tip] of [
        [local(prev[prev.length - 2]), 1],
        [local(edge(i + count)[1]), -1],
      ] as const) {
        const d = sub(v, [tip, 0])
        if (norm(d) < 0.15 || distance([d[0] / norm(d), d[1] / norm(d)], [0, -sign]) > 0.012) fits = false
      }
      if (fits) {
        skip.add(i)
        skip.add((i + count) % n)
      }
    }
  return skip
}
export function flow(c: Contour, id: number): Finding[] {
  const out: Finding[] = []
  const { edges } = c,
    skip = c.closed ? roundCapJoins(edges) : new Set<number>()
  for (let i = c.closed ? 0 : 1; i < edges.length; i++) {
    const a = edges[(i + edges.length - 1) % edges.length],
      b = edges[i]
    if (skip.has(i) || a.length === 2 || b.length === 2) continue
    const u = sub(a[3], a[2]),
      v = sub(b[1], b[0])
    if (Math.min(norm(u), norm(v)) < 16 || Math.abs(turn(u, v)) > degrees * 0.05) continue
    const l = curvature(a, 1),
      r = curvature(b, 0),
      jump = Math.abs(l - r),
      contrast = jump / Math.max(Math.abs(l), Math.abs(r), 1e-8)
    const reach = Math.min(32, norm(u), norm(v), distance(a[0], a[3]) / 3, distance(b[0], b[3]) / 3)
    if (contrast >= 0.35 && jump * reach >= 0.16)
      out.push(
        finding(
          'curve_step',
          b[0],
          id,
          'Smooth tangent with a sudden change in curvature. Check the two handle lengths.',
          { left: round(l, 6), right: round(r, 6), contrast: round(contrast, 3) },
        ),
      )
  }
  for (const run of runs(c, skip)) {
    if (run.length < 3) continue
    const p = profile(run)
    dips(p, c, id, out)
    reversals(p, id, out)
  }
  return out
}
