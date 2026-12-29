import { at, distance, lerp, type Point, type Edge } from './geometry.js'

export const sub = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1]]
export const dot = (a: Point, b: Point) => a[0] * b[0] + a[1] * b[1]
export const cross = (a: Point, b: Point) => a[0] * b[1] - a[1] * b[0]
export const norm = (p: Point) => Math.hypot(p[0], p[1])
/** Match the static compiler's integer advances and pair adjustments, including
 * half-unit ties. This only affects placement. The curves retain their precision. */
export function metricRound(x: number) {
  const lo = Math.floor(x)
  if (x - lo === 0.5) return lo % 2 === 0 ? lo : lo + 1
  return Math.round(x)
}
export const radians = Math.PI / 180
export const degrees = 1 / radians
export const turn = (a: Point, b: Point) => Math.atan2(cross(a, b), dot(a, b)) * degrees
export const unit = (p: Point): Point => {
  const n = norm(p) || 1
  return [p[0] / n, p[1] / n]
}
export const mix = (p: Point, q: Point, t: number): Point => [lerp(p[0], q[0], t), lerp(p[1], q[1], t)]
export const last = <T>(a: readonly T[]) => a[a.length - 1]
export const round = (v: number, n = 2) => Number(v.toFixed(n))
export const roundPt = ([x, y]: Point): Point => [round(x), round(y)]
export const rotateTo = (p: Point, direction: Point): Point => [dot(direction, p), cross(direction, p)]
export type Sample = { point: Point; direction: Point }
export function roots(a: number, b: number, c: number) {
  if (Math.abs(a) < 1e-8) return Math.abs(b) < 1e-8 ? [] : [-c / b]
  const d = b * b - 4 * a * c
  return d < 0 ? [] : [(-b + Math.sqrt(d)) / (2 * a), (-b - Math.sqrt(d)) / (2 * a)]
}
export function cubicVector(e: Edge) {
  const [a, b, c, d] = e
  if (!c || !d) throw Error('Expected a cubic')
  const f = (i: number) => [d[i] - 3 * c[i] + 3 * b[i] - a[i], 2 * (c[i] - 2 * b[i] + a[i]), b[i] - a[i]]
  const [u, v] = [f(0), f(1)]
  return [0, 1, 2].map((i) => [u[i], v[i]] as Point)
}
export function velocity(e: Edge, t: number): Point {
  if (e.length === 2) return sub(e[1], e[0])
  const [a, b, c, d] = e
  const f = (i: number) =>
    3 * ((b[i] - a[i]) * (1 - t) ** 2 + 2 * t * (1 - t) * (c[i] - b[i]) + t * t * (d[i] - c[i]))
  return [f(0), f(1)]
}
export function polygonLength(e: Edge) {
  let n = 0
  for (let i = 1; i < e.length; i++) n += distance(e[i - 1], e[i])
  return n
}
/** Same stations as the full tangent pass. Long-run checks only need position.
 * Scratch points stay internal. Avoid freezing and differentiating each one. */
export function positions(e: Edge, spacing: number) {
  const count = Math.max(8, Math.min(256, Math.ceil(polygonLength(e) / spacing)))
  const points: Point[] = new Array(count + 1)
  if (e.length === 2) {
    for (let i = 0; i <= count; i++) points[i] = mix(e[0], e[1], i / count)
  } else {
    const [a, b, c, d] = e
    for (let i = 0; i <= count; i++) {
      const t = i / count,
        u = 1 - t,
        p = u ** 3,
        q = 3 * u * u * t,
        r = 3 * u * t * t,
        s = t ** 3
      points[i] = [a[0] * p + b[0] * q + c[0] * r + d[0] * s, a[1] * p + b[1] * q + c[1] * r + d[1] * s]
    }
  }
  return points
}
export function stations(e: Edge, spacing: number, inflections = false) {
  const count = Math.max(8, Math.min(256, Math.ceil(polygonLength(e) / spacing)))
  const ts = Array.from({ length: count + 1 }, (_, i) => i / count)
  if (inflections && e.length === 4) {
    const [a, b, c] = cubicVector(e)
    for (const t of roots(cross(b, a), 2 * cross(c, a), cross(c, b))) if (0 < t && t < 1) ts.push(t)
    ts.sort((x, y) => x - y)
  }
  return ts.map((t) => ({ point: at(e, t), direction: velocity(e, t) }))
}
export function lengths(pts: Point[]) {
  const s = [0]
  for (let i = 1; i < pts.length; i++) s.push(last(s) + distance(pts[i - 1], pts[i]))
  return s
}
export function indexAt(s: number[], x: number) {
  let low = 0,
    high = s.length - 1
  while (low + 1 < high) {
    const m = (low + high) >> 1
    if (s[m] <= x) low = m
    else high = m
  }
  return [low, (x - s[low]) / (s[high] - s[low] || 1)]
}
export function locate(points: Point[], s: number[], x: number) {
  const [i, u] = indexAt(s, x)
  return mix(points[i], points[i + 1], u)
}
export function headings(pts: Point[]) {
  const h: number[] = []
  for (let i = 1; i < pts.length; i++) {
    let a = Math.atan2(pts[i][1] - pts[i - 1][1], pts[i][0] - pts[i - 1][0]) * degrees
    if (h.length) a = last(h) + ((((a - last(h) + 180) % 360) + 360) % 360) - 180
    h.push(a)
  }
  return h
}
export type Measure = Record<string, number | string | null>
export type Finding = {
  rule: string
  severity: 'error' | 'warning' | 'note'
  at: Point
  other?: Point
  contour: number
  layer?: number
  edge?: number
  detail: string
  evidence: Measure
}
export function finding(
  rule: string,
  at: Point,
  contour: number,
  detail: string,
  evidence: Measure = {},
  severity: Finding['severity'] = 'warning',
): Finding {
  return { rule, severity, at: roundPt(at), contour, detail, evidence }
}
