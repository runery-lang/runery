import { at, distance, finite, type Edge, type Point, type Shape } from './geometry.js'
import { dot, finding, norm, round, roundPt, velocity, type Finding } from './metrics.js'
import { rayHits, section } from './section.js'

function hull(e: Edge) {
  let l = Infinity,
    b = Infinity,
    r = -Infinity,
    t = -Infinity
  for (const p of e) {
    l = Math.min(l, p[0])
    r = Math.max(r, p[0])
    b = Math.min(b, p[1])
    t = Math.max(t, p[1])
  }
  return { l, b, r, t }
}
interface Reading {
  p: Point
  u: Point
  width: number
}

/** Runery's stroke_width test adapted to oriented cubic outlines. A local
 * contraction must recover on BOTH sides. A deliberately light hairline or
 * an exit taper is not a notch. The expected hairline is a design input. */
export function strokePinch(s: Shape, hairline: number): Finding | undefined {
  if (finite(hairline) <= 0) throw Error('Hairline must be a positive width')
  if (hairline < 5) return
  const cap = 0.86 * hairline
  const edges = s.contours.flatMap(({ edges }, i) =>
    edges.map((e, j) => ({ e, i, j, n: edges.length, ...hull(e) })),
  )
  let best: Finding | undefined,
    minimum = 0.62 * hairline
  for (const a of edges) {
    if (a.e.length !== 4) continue
    const length = distance(a.e[0], a.e[3])
    if (length < 10) continue
    const nearby = edges.filter((b) => {
      const d = Math.abs(a.j - b.j)
      if (a.i === b.i && (d <= 1 || d === a.n - 1)) return false
      return Math.max(a.l - b.r, a.b - b.t, b.l - a.r, b.b - a.t) < cap
    })
    if (!nearby.length) continue
    const steps = Math.max(8, Math.min(24, Math.round(length / Math.max(10, hairline * 0.4))))
    const readings: Reading[] = []
    for (let i = 0; i < steps; i++) {
      const t = (i + 0.5) / steps,
        p = at(a.e, t),
        v = velocity(a.e, t),
        n = norm(v)
      if (n < 1e-8) break
      const u: Point = [-v[1] / n, v[0] / n]
      const x = p[0] + cap * u[0],
        y = p[1] + cap * u[1]
      let width = cap
      for (const b of nearby) {
        if (
          Math.min(x, p[0]) > b.r ||
          Math.max(x, p[0]) < b.l ||
          Math.min(y, p[1]) > b.t ||
          Math.max(y, p[1]) < b.b
        )
          continue
        for (const [w, , z] of rayHits(b.e, p, u)) {
          if (w < 0.2 || w >= width) continue
          const other = velocity(b.e, z)
          if (dot(v, other) < -0.86 * n * norm(other)) width = w
        }
      }
      readings.push({ p, u, width })
    }
    if (readings.length !== steps) continue
    for (let i = 1; i < steps - 1; i++) {
      const { width: w, p, u } = readings[i]
      if (w >= minimum) continue
      const left = readings[i - 1],
        right = readings[i + 1]
      if (
        Math.min(left.width, right.width) < w ||
        Math.max(left.width, right.width) > 0.72 * hairline ||
        distance(left.p, right.p) < Math.max(5, 0.15 * hairline)
      )
        continue
      const recovery = Math.min(
        Math.max(...readings.slice(0, i).map((v) => v.width)),
        Math.max(...readings.slice(i + 1).map((v) => v.width)),
      )
      if (recovery < 1.3 * w || recovery - w < 4) continue
      // Require a single contiguous filled interval across all three rays.
      if (
        !readings
          .slice(i - 1, i + 2)
          .every((v) =>
            section(s, v.p, v.u).ink.some(([l, r]) => Math.abs(l) < 0.01 && Math.abs(r - v.width) < 0.01),
          )
      )
        continue
      best = {
        ...finding('stroke_pinch', p, a.i, 'A curved stroke narrows locally and recovers on both sides.', {
          hairline,
          width: round(w, 3),
          ratio: round(w / hairline, 4),
          recoveryAtLeast: round(recovery, 3),
        }),
        edge: a.j,
        other: roundPt([p[0] + w * u[0], p[1] + w * u[1]]),
      }
      minimum = w
    }
  }
  return best
}
