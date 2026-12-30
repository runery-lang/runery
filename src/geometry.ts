import { carryStrokes, strokes } from './boundary.js'
/** All coordinates are in design units. +y points up. */
export type Point = readonly [x: number, y: number]
export type Matrix = readonly [number, number, number, number, number, number]
export type Edge = readonly [Point, Point] | readonly [Point, Point, Point, Point]
export type Bounds = Readonly<{ left: number; bottom: number; right: number; top: number }>
export type Contour = Readonly<{ edges: readonly Edge[]; closed: boolean }>
export type Anchors = Readonly<Record<string, Point>>

export function finite(n: number, label = 'coordinate') {
  if (!Number.isFinite(n))
    throw Error(
      'Expected finite ' +
        label +
        ', got ' +
        String(n) +
        (Number.isNaN(n) || n === undefined ? '. A value it is computed from is missing or misspelled' : ''),
    )
  return n
}
const point = (x: number, y: number): Point => Object.freeze([finite(x), finite(y)] as const)
const line = (a: Point, b: Point): Edge => Object.freeze([a, b] as const)
const cubic = (a: Point, b: Point, c: Point, d: Point): Edge => Object.freeze([a, b, c, d] as const)
const end = (e: Edge): Point => e[e.length - 1]
export const distance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1])
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const mix = (a: Point, b: Point, t: number) => point(lerp(a[0], b[0], t), lerp(a[1], b[1], t))
export function at(e: Edge, t: number): Point {
  if (e.length === 2) return mix(e[0], e[1], t)
  const [a, b, c, d] = e,
    u = 1 - t
  const p = u ** 3,
    q = 3 * u * u * t,
    r = 3 * u * t * t,
    s = t ** 3
  return point(a[0] * p + b[0] * q + c[0] * r + d[0] * s, a[1] * p + b[1] * q + c[1] * r + d[1] * s)
}
export function split(e: Edge, t = 0.5): readonly [Edge, Edge] {
  if (!(t > 0 && t < 1)) throw Error('Split a segment at 0 < t < 1')
  if (e.length === 2) {
    const m = at(e, t)
    return [line(e[0], m), line(m, e[1])]
  }
  const [a, b, c, d] = e,
    u = mix(a, b, t),
    v = mix(b, c, t),
    w = mix(c, d, t),
    l = mix(u, v, t),
    r = mix(v, w, t),
    m = mix(l, r, t)
  return [cubic(a, u, l, m), cubic(m, r, w, d)]
}
function derivative(e: Edge, t: number): Point {
  if (e.length === 2) return point(e[1][0] - e[0][0], e[1][1] - e[0][1])
  const [a, b, c, d] = e,
    u = 1 - t
  const f = (i: number) => 3 * ((b[i] - a[i]) * u * u + 2 * (c[i] - b[i]) * u * t + (d[i] - c[i]) * t * t)
  return point(f(0), f(1))
}
/** Exact restriction B(a + u (b−a)), 0 ≤ u ≤ 1. Negative or >1 parameters
 * extend a stroke into an overlap without reshaping the visible interval. */
export function portion(e: Edge, a: number, b: number): Edge {
  if (finite(a) === finite(b)) throw Error('A portion needs distinct parameters')
  const p = at(e, a),
    q = at(e, b)
  if (e.length === 2) return line(p, q)
  const u = derivative(e, a),
    v = derivative(e, b),
    s = (b - a) / 3
  return cubic(p, point(p[0] + s * u[0], p[1] + s * u[1]), point(q[0] - s * v[0], q[1] - s * v[1]), q)
}
export function tangent(e: Edge, t: number): Point {
  const [x, y] = derivative(e, t),
    n = Math.hypot(x, y)
  if (n === 0) throw Error('Undefined tangent at t=' + t + ' (stationary point)')
  return point(x / n, y / n)
}
export function curvature(e: Edge, t: number) {
  const [x, y] = derivative(e, t)
  if (x === 0 && y === 0) throw Error('Undefined curvature at t=' + t + ' (stationary point)')
  if (e.length === 2) return 0
  const [a, b, c, d] = e
  const f = (i: number) => 6 * ((a[i] - 2 * b[i] + c[i]) * (1 - t) + (b[i] - 2 * c[i] + d[i]) * t)
  return (x * f(1) - y * f(0)) / Math.hypot(x, y) ** 3
}
export function extrema(e: Edge) {
  const ts = new Set<number>()
  if (e.length === 4)
    for (let i = 0; i < 2; i++) {
      const [a, b, c, d] = e.map((p) => p[i])
      const A = d - 3 * c + 3 * b - a,
        B = 2 * (c - 2 * b + a),
        C = b - a
      const add = (t: number) => {
        if (t > 0 && t < 1) ts.add(t)
      }
      if (Math.abs(A) < 1e-10) {
        if (B !== 0) add(-C / B)
      } else if (B * B >= 4 * A * C) {
        const q = -0.5 * (B + (B >= 0 ? 1 : -1) * Math.sqrt(B * B - 4 * A * C))
        add(q / A)
        if (q) add(C / q)
      }
    }
  return Array.from(ts).sort((x, y) => x - y)
}
function bounds(contours: readonly Contour[]): Bounds {
  let left = Infinity,
    right = -Infinity,
    bottom = Infinity,
    top = -Infinity
  function include([x, y]: Point) {
    left = Math.min(left, x)
    right = Math.max(right, x)
    bottom = Math.min(bottom, y)
    top = Math.max(top, y)
  }
  for (const c of contours)
    for (const e of c.edges) {
      include(e[0])
      include(end(e))
      for (const t of extrema(e)) include(at(e, t))
    }
  if (left === Infinity) throw Error('No ink to measure')
  return Object.freeze({ left, right, bottom, top })
}
const contour = (edges: Edge[], closed: boolean): Contour =>
  Object.freeze({ edges: Object.freeze(edges), closed })
const fmt = (x: number) => String(Math.round(x * 1e5) / 1e5)
const xy = (p: Point) => fmt(p[0]) + ' ' + fmt(p[1])
function frozenAnchors(entries: [string, Point][]): Anchors {
  return Object.freeze(Object.fromEntries(entries))
}
/** A value. Operations return new ink and never mutate other instances.
 * All contours within one Shape use nonzero winding. */
export class Shape {
  readonly contours: readonly Contour[]
  readonly anchors: Anchors
  #bounds?: Bounds
  #svg?: string
  private constructor(contours: readonly Contour[], anchors: Anchors) {
    this.contours = Object.freeze(contours)
    this.anchors = anchors
    Object.freeze(this)
  }
  static from(edges: readonly Edge[], closed: boolean) {
    if (!edges.length) throw Error('Empty path. Draw a line or curve first.')
    const copy = edges.map((e) => {
      if (e.length !== 2 && e.length !== 4) throw Error('Edges must have 2 or 4 points')
      const p = e.map((v) => point(v[0], v[1]))
      return p.length === 2 ? line(p[0], p[1]) : cubic(p[0], p[1], p[2], p[3])
    })
    for (let i = 1; i < copy.length; i++)
      if (distance(end(copy[i - 1]), copy[i][0]) > 1e-6) throw Error('Edges must be contiguous')
    if (closed && distance(end(copy.at(-1)!), copy[0][0]) > 1e-7) copy.push(line(end(copy.at(-1)!), copy[0][0]))
    return new Shape([contour(copy, closed)], Object.freeze({}))
  }
  get bounds() {
    return (this.#bounds ??= bounds(this.contours))
  }
  get start() {
    return this.contours[0].edges[0][0]
  }
  get end() {
    return end(this.contours.at(-1)!.edges.at(-1)!)
  }
  /** Append closed contours, preserving winding. Anchors come from the receiver. */
  compound(...others: Shape[]) {
    if ([this, ...others].some((s) => s.contours.some((c) => !c.closed)))
      throw Error('Compound shapes require closed paths')
    const all = new Shape([...this.contours, ...others.flatMap((s) => s.contours)], this.anchors)
    return carryStrokes(all, this, ...others)
  }
  reverse() {
    const reversed = new Shape(
      this.contours.map((c) =>
        contour(
          [...c.edges]
            .reverse()
            .map((e) => (e.length === 2 ? line(e[1], e[0]) : cubic(e[3], e[2], e[1], e[0]))),
          c.closed,
        ),
      ),
      this.anchors,
    )
    return carryStrokes(reversed, this)
  }
  anchor(name: string, x: number, y: number) {
    if (!name) throw Error('Name your anchor')
    return carryStrokes(
      new Shape(this.contours, Object.freeze({ ...this.anchors, [name]: point(x, y) })),
      this,
    )
  }
  get(name: string) {
    if (!Object.hasOwn(this.anchors, name))
      throw Error('Unknown anchor "' + name + '". Available: ' + Object.keys(this.anchors).join(', '))
    return this.anchors[name]
  }
  /** Move a named anchor to a destination point. */
  place(name: string, [x, y]: Point) {
    const [a, b] = this.get(name)
    return this.translate(x - a, y - b)
  }
  map(fn: (p: Point) => Point) {
    const apply = (p: Point) => point(...fn(p))
    const move = (e: Edge) =>
      e.length === 2
        ? line(apply(e[0]), apply(e[1]))
        : cubic(apply(e[0]), apply(e[1]), apply(e[2]), apply(e[3]))
    const moved = new Shape(
      this.contours.map((c) =>
        contour(
          c.edges.map(move),
          c.closed,
        ),
      ),
      frozenAnchors(Object.entries(this.anchors).map(([name, p]) => [name, apply(p)])),
    )
    const pens = strokes.get(this)
    if (pens) strokes.set(moved, pens.map((s) => ({ edges: s.edges.map(move), widths: s.widths })))
    return moved
  }
  transform([a, b, c, d, x, y]: Matrix) {
    return this.map(([u, v]) => [a * u + c * v + x, b * u + d * v + y])
  }
  translate(x: number, y: number) {
    return this.transform([1, 0, 0, 1, x, y])
  }
  scale(x: number, y = x, [cx, cy]: Point = [0, 0]) {
    return this.transform([x, 0, 0, y, cx * (1 - x), cy * (1 - y)])
  }
  rotate(degrees: number, [x, y]: Point = [0, 0]) {
    const r = (degrees * Math.PI) / 180,
      c = Math.cos(r),
      s = Math.sin(r)
    return this.transform([c, s, -s, c, x - x * c + y * s, y - x * s - y * c])
  }
  /** Fit a reusable straight-baseline profile to a new chord, retaining perpendicular depth by default. */
  fit(a: Point, b: Point, depth = 1) {
    if (this.contours.length !== 1 || this.contours[0].closed)
      throw Error('fit() expects one open edge profile. Use .open().')
    const [x, y] = this.start,
      [u, v] = this.end,
      length = distance(this.start, this.end),
      span = distance(a, b)
    if (!length || !span) throw Error('Cannot fit a zero length chord')
    const c = (u - x) / length,
      s = (v - y) / length,
      C = (b[0] - a[0]) / span,
      S = (b[1] - a[1]) / span
    return this.map(([i, j]) => {
      const t = (((i - x) * c + (j - y) * s) * span) / length,
        h = ((j - y) * c - (i - x) * s) * depth
      return [a[0] + t * C - h * S, a[1] + t * S + h * C]
    })
  }
  /** SVG path data in design coordinates. */
  get d() {
    return (this.#svg ??= this.contours
      .map(({ edges, closed }) => {
        const parts = ['M' + xy(edges[0][0])]
        for (const e of edges)
          parts.push(e.length === 2 ? 'L' + xy(e[1]) : 'C' + xy(e[1]) + ' ' + xy(e[2]) + ' ' + xy(e[3]))
        return parts.join('') + (closed ? 'Z' : '')
      })
      .join(''))
  }
}
/** Mutable until open() or close() takes an immutable snapshot. */
export class Pen {
  #last: Point
  #edges: Edge[] = []
  constructor(x: number, y: number) {
    this.#last = point(x, y)
  }
  get current() {
    return this.#last
  }
  line(x: number, y: number) {
    const p = point(x, y)
    this.#edges.push(line(this.#last, p))
    this.#last = p
    return this
  }
  cubic(x1: number, y1: number, x2: number, y2: number, x: number, y: number) {
    const p = point(x, y)
    this.#edges.push(cubic(this.#last, point(x1, y1), point(x2, y2), p))
    this.#last = p
    return this
  }
  quad(cx: number, cy: number, x: number, y: number) {
    const c = point(cx, cy)
    return this.cubic(...mix(this.#last, c, 2 / 3), ...mix([x, y], c, 2 / 3), x, y)
  }
  /** Continue with matching tangent and signed curvature (G²).
   * Give only the far control and destination. Pass an explicit length for
   * tangent-only continuity (G¹), e.g. on an inflection or after a line. */
  smooth(cx: number, cy: number, x: number, y: number, length?: number) {
    const e = this.#edges.at(-1)
    if (!e) throw Error('Draw an edge before smooth()')
    const [u, v] = tangent(e, 1),
      [a, b] = this.current
    if (length === undefined) {
      const normal = (i: number, j: number) => u * (j - b) - v * (i - a)
      const before = e.length === 4 ? normal(...e[1]) : 0,
        after = normal(cx, cy)
      if (Math.abs(before) < 1e-8 || Math.abs(after) < 1e-8 || before * after < 0)
        throw Error('Cannot match signed curvature. Give smooth() a positive length to keep only the tangent.')
      length = distance(this.current, e[e.length - 2]) * Math.sqrt(after / before)
    }
    if (!(finite(length) > 0)) throw Error('A smooth handle needs positive length')
    return this.cubic(a + length * u, b + length * v, cx, cy, x, y)
  }
  /** Endpoint tangents in degrees, handle lengths in units. */
  bend(x: number, y: number, leave: number, arrive: number, outLength: number, inLength = outLength) {
    const a = (leave * Math.PI) / 180,
      b = (arrive * Math.PI) / 180
    return this.cubic(
      this.#last[0] + outLength * Math.cos(a),
      this.#last[1] + outLength * Math.sin(a),
      x - inLength * Math.cos(b),
      y - inLength * Math.sin(b),
      x,
      y,
    )
  }
  append(profile: Shape) {
    const c = profile.contours[0]
    if (profile.contours.length !== 1 || c.closed) throw Error('Use .open() for a reusable edge')
    if (distance(this.#last, profile.start) > 1e-6)
      throw Error('Gap before edge. Move its start to ' + xy(this.#last) + ' with .fit() or .translate()')
    this.#edges.push(...c.edges)
    this.#last = profile.end
    return this
  }
  open() {
    return Shape.from(this.#edges, false)
  }
  close() {
    return Shape.from(this.#edges, true)
  }
}
export const path = (x: number, y: number) => new Pen(x, y)
export function rect(x: number, y: number, width: number, height: number) {
  if (!(width > 0 && height > 0)) throw Error('Rectangle width and height must be positive')
  return path(x, y)
    .line(x + width, y)
    .line(x + width, y + height)
    .line(x, y + height)
    .close()
}
export function oval(x: number, y: number, rx: number, ry = rx, k = 0.5522847498307936, ky = k) {
  if (!(rx > 0 && ry > 0 && k > 0 && ky > 0)) throw Error('Oval radii and tension must be positive')
  const a = rx * k,
    b = ry * ky
  return path(x + rx, y)
    .cubic(x + rx, y + b, x + a, y + ry, x, y + ry)
    .cubic(x - a, y + ry, x - rx, y + b, x - rx, y)
    .cubic(x - rx, y - b, x - a, y - ry, x, y - ry)
    .cubic(x + a, y - ry, x + rx, y - b, x + rx, y)
    .close()
}
