import { type Edge, type Point, type Contour, type Shape } from './geometry.js'
import { finding, type Finding } from './metrics.js'
import { area } from './boolean.js'

type Arc = { e: Edge; l: number; r: number; b: number; t: number; flat: number; children?: [Arc, Arc] }
const epsilon = 1e-7
function bounds(e: Edge): Arc {
  const a = e[0],
    d = e[e.length - 1]
  let l = Math.min(a[0], d[0]),
    r = Math.max(a[0], d[0]),
    b = Math.min(a[1], d[1]),
    t = Math.max(a[1], d[1])
  let flat = 0
  if (e.length === 4) {
    const x = e[1],
      y = e[2]
    l = Math.min(l, x[0], y[0])
    r = Math.max(r, x[0], y[0])
    b = Math.min(b, x[1], y[1])
    t = Math.max(t, x[1], y[1])
    // Bounding the deviation by the inner control polygon also deals with
    // collinear cubics which reverse along the line outside the chord.
    const dx = d[0] - a[0],
      dy = d[1] - a[1],
      n = dx * dx + dy * dy
    for (let j = 1; j <= 2; j++) {
      const u = e[j][0] - a[0],
        v = e[j][1] - a[1]
      const k = n ? Math.max(0, Math.min(1, (u * dx + v * dy) / n)) : 0
      flat = Math.max(flat, (u - k * dx) ** 2 + (v - k * dy) ** 2)
    }
  }
  return { l, r, b, t, e, flat }
}
const midpoint = (a: Point, b: Point): Point => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
function halves(a: Arc) {
  if (!a.children) {
    const e = a.e
    if (e.length !== 4) throw Error('Cannot subdivide straight edge here')
    const a0 = midpoint(e[0], e[1]),
      p = midpoint(e[1], e[2]),
      b1 = midpoint(e[2], e[3])
    const a1 = midpoint(a0, p),
      b0 = midpoint(p, b1),
      m = midpoint(a1, b0)
    a.children = [bounds([e[0], a0, a1, m]), bounds([m, b0, b1, e[3]])]
  }
  return a.children
}
function disjoint(a: Arc, b: Arc) {
  return a.l > b.r || a.r < b.l || a.b > b.t || a.t < b.b
}
const same = (a: Point, b: Point) => Math.abs(a[0] - b[0]) < epsilon && Math.abs(a[1] - b[1]) < epsilon
type Hit = { p: Point; kind: 'overlap' | 'contact' | 'cross' | 'limit' }
function lines(e: Edge, f: Edge, common: boolean, wrap: boolean): Hit | undefined {
  const a = e[0],
    b = e[e.length - 1],
    c = f[0],
    d = f[f.length - 1]
  const ux = b[0] - a[0],
    uy = b[1] - a[1],
    vx = d[0] - c[0],
    vy = d[1] - c[1],
    wx = c[0] - a[0],
    wy = c[1] - a[1]
  const det = ux * vy - uy * vx
  if (Math.abs(det) < 1e-10) {
    if (Math.abs(wx * uy - wy * ux) > 1e-9) return
    const n = ux * ux + uy * uy
    if (n < 1e-14) return
    const t = (wx * ux + wy * uy) / n,
      s = t + (vx * ux + vy * uy) / n
    const lo = Math.max(0, Math.min(t, s)),
      hi = Math.min(1, Math.max(t, s))
    if (hi < lo - 1e-9) return
    if (hi - lo < 1e-8 && (common || wrap)) return
    const m = (lo + hi) / 2
    return { p: [a[0] + m * ux, a[1] + m * uy], kind: hi - lo > 1e-8 ? 'overlap' : 'contact' }
  }
  const t = (wx * vy - wy * vx) / det,
    s = (wx * uy - wy * ux) / det
  if (t < -epsilon || t > 1 + epsilon || s < -epsilon || s > 1 + epsilon) return
  const p: Point = [a[0] + t * ux, a[1] + t * uy]
  if ((common && same(p, b) && same(p, c)) || (wrap && same(p, a) && same(p, d))) return
  return { p, kind: t < epsilon || s < epsilon || t > 1 - epsilon || s > 1 - epsilon ? 'contact' : 'cross' }
}
function intersection(a: Arc, b: Arc, adjacent: boolean, seam: boolean) {
  let calls = 0
  function visit(x: Arc, y: Arc, common: boolean, wrap: boolean): Hit | undefined {
    if (disjoint(x, y)) return
    if (++calls > 12000) return { p: x.e[0], kind: 'limit' }
    if (Math.max(x.flat, y.flat) < 0.001 ** 2) return lines(x.e, y.e, common, wrap)
    if (x.flat >= y.flat) {
      const [l, r] = halves(x)
      return visit(l, y, false, wrap) ?? visit(r, y, common, false)
    }
    const [l, r] = halves(y)
    return visit(x, l, common, false) ?? visit(x, r, false, wrap)
  }
  return visit(a, b, adjacent, seam)
}
function self(c: Contour, arcs: Arc[], id: number) {
  for (let i = 0; i < arcs.length; i++)
    for (let j = i + 1; j < arcs.length; j++) {
      const a = arcs[i],
        b = arcs[j]
      if (disjoint(a, b)) continue
      const e = a.e,
        f = b.e
      if (
        e.length === f.length &&
        [false, true].some((rev) => e.every((p, k) => same(p, f[rev ? f.length - 1 - k : k])))
      )
        return finding('retraced_edge', e[0], id, 'Two segments retrace the same boundary.', { i, j }, 'error')
      const adjacent = j === i + 1,
        seam = c.closed && i === 0 && j === arcs.length - 1
      // When only the shared endpoint can attain the common coordinate, the
      // convex hulls separate the curves. This skips most adjacent Béziers.
      if ((adjacent || seam) && (a.l === b.r || a.r === b.l || a.t === b.b || a.b === b.t)) {
        const axis = a.l === b.r || a.r === b.l ? 0 : 1
        const n = e[adjacent ? e.length - 1 : 0][axis]
        if (
          e.some((p) => p[axis] !== n) &&
          f.some((p) => p[axis] !== n) &&
          e[adjacent ? 0 : e.length - 1][axis] !== n &&
          f[adjacent ? f.length - 1 : 0][axis] !== n
        )
          continue
      }
      const hit = intersection(a, b, adjacent, seam)
      if (hit) {
        const { kind, p } = hit
        if (kind === 'overlap')
          return finding(
            'retraced_edge',
            p,
            id,
            'Segments share a length of the same boundary.',
            { i, j },
            'error',
          )
        if (kind === 'limit')
          return finding(
            'intersection_limit',
            p,
            id,
            'Too many close approaches to resolve the boundary.',
            { i, j },
            'error',
          )
        return finding(
          'self_intersection',
          p,
          id,
          'Separate overlapping strokes into layers or trim them.',
          { i, j, kind },
          'error',
        )
      }
    }
}
/** Adaptive paired subdivision. Adjacent endpoints are legal. An extra
 * contact elsewhere in the same contour or with a cutout is a fault. */
export function intersections(shape: Shape) {
  const arcs = shape.contours.map((c) => c.edges.map(bounds)),
    out: Finding[] = []
  shape.contours.forEach((c, id) => {
    const hit = self(c, arcs[id], id)
    if (hit) out.push(hit)
    for (let k = 0; k < id; k++) {
      if (!c.closed || !shape.contours[k].closed || area(c) * area(shape.contours[k]) >= 0) continue
      for (const a of arcs[k]) {
        const b = arcs[id].find((b) => !disjoint(a, b) && intersection(a, b, false, false))
        if (!b) continue
        const p = intersection(a, b, false, false)!.p
        out.push(
          finding(
            'counter_collision',
            p,
            id,
            'Opposite-winding contours share an edge or intersect. Keep cutouts inside the outer contour.',
            { other: k },
            'error',
          ),
        )
        break
      }
    }
  })
  return out
}

import { at, distance } from './geometry.js'
import { velocity, sub, cross, norm } from './metrics.js'

export type Crossing = { t: number; u: number; point: Point }
/** Find transverse intersections in the interiors of two edges. First narrow
 * the parameter intervals via convex hulls, then refine on the original curves.
 * Intentionally rejects ambiguous seams. This is a trim tool, not a general
 * path boolean or an exact predicate for near-tangent contact. */
export function crosscuts(a: Edge, b: Edge): Crossing[] {
  const cuts: Crossing[] = []
  let calls = 0
  function refine(t: number, u: number) {
    for (let i = 0; i < 12; i++) {
      if (t < -0.01 || t > 1.01 || u < -0.01 || u > 1.01) return
      const p = at(a, t),
        q = at(b, u)
      const x = velocity(a, t),
        y = velocity(b, u),
        det = cross(x, y)
      if (Math.abs(det) < 1e-9 * norm(x) * norm(y) || !det)
        throw Error('Ambiguous parallel or tangent cut. Choose transverse edges.')
      if (distance(p, q) < 1e-9) {
        if (Math.min(t, 1 - t, u, 1 - u) < -1e-9) return
        if (Math.min(t, 1 - t, u, 1 - u) < 1e-8)
          throw Error('Cut coincides with an endpoint. Split or move the source seam.')
        if (!cuts.some((c) => Math.abs(c.t - t) < 1e-7 && Math.abs(c.u - u) < 1e-7))
          cuts.push({ t, u, point: midpoint(p, q) })
        return
      }
      const delta = sub(q, p)
      t += cross(delta, y) / det
      u += cross(delta, x) / det
    }
  }
  function visit(x: Arc, y: Arc, l: number, r: number, s: number, v: number) {
    if (disjoint(x, y)) return
    if (++calls > 16384) throw Error('Overlapping edges. Choose distinct cuts.')
    if (Math.max(x.flat, y.flat) < 0.0005 ** 2) {
      const i = x.e,
        j = y.e
      const d = sub(i[i.length - 1], i[0]),
        e = sub(j[j.length - 1], j[0]),
        p = sub(j[0], i[0]),
        det = cross(d, e)
      if (Math.abs(det) < 1e-12) {
        if (Math.abs(cross(d, p)) <= 1e-8) throw Error('Coincident edges. Choose distinct cuts.')
        return
      }
      const t = cross(p, e) / det,
        u = cross(p, d) / det
      if (t >= -1e-6 && t <= 1 + 1e-6 && u >= -1e-6 && u <= 1 + 1e-6) refine(l + (r - l) * t, s + (v - s) * u)
      return
    }
    if (x.flat >= y.flat) {
      const m = (l + r) / 2,
        [a, b] = halves(x)
      visit(a, y, l, m, s, v)
      visit(b, y, m, r, s, v)
    } else {
      const m = (s + v) / 2,
        [a, b] = halves(y)
      visit(x, a, l, r, s, m)
      visit(x, b, l, r, m, v)
    }
  }
  visit(bounds(a), bounds(b), 0, 1, 0, 1)
  return cuts.sort((a, b) => a.t - b.t || a.u - b.u)
}
