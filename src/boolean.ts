import { complete, stitched } from './boundary.js'
/** Optional adapter to Skia PathKit. All native allocations die in this call.
 * Converts even-odd results to a consistent nonzero orientation for type. */
import { type Point, type Contour, type Pen, path, Shape, extrema, at, distance } from './geometry.js'
import { type Glyph } from './family.js'
import { last, cross, velocity } from './metrics.js'
import { missingInk, visibleInk } from './ink.js'
interface SkPath {
  simplify(): SkPath | null
  op(other: SkPath, op: unknown): SkPath | null
  toCmds(): number[][]
  delete(): void
}
export interface PathKit {
  FromCmds(rows: number[][]): SkPath | null
  PathOp: { UNION: unknown; DIFFERENCE: unknown; INTERSECT: unknown; XOR: unknown }
}
/** Signed area by exact (degree 5) Gauss quadrature on each cubic. */
export function area(c: Contour) {
  let sum = 0
  for (const e of c.edges) {
    if (e.length === 2) {
      sum += cross(...e)
      continue
    }
    const integrate = (t: number) => cross(at(e, t), velocity(e, t))
    const offset = Math.sqrt(0.15)
    sum += (5 * integrate(0.5 - offset) + 8 * integrate(0.5) + 5 * integrate(0.5 + offset)) / 18
  }
  return sum / 2
}
/** Ray test by monotone pieces. Use points off the tested contour. */
export function winding(c: Contour, [x, y]: Point) {
  let count = 0
  for (const e of c.edges) {
    if (e.every((p) => p[1] <= y) || e.every((p) => p[1] > y) || e.every((p) => p[0] <= x)) continue
    const ts = [0, ...extrema(e), 1]
    for (let i = 1; i < ts.length; i++) {
      let a = ts[i - 1],
        b = ts[i]
      const up = at(e, a)[1] <= y
      if (up === at(e, b)[1] <= y) continue
      for (let j = 0; j < 36; j++) {
        const m = (a + b) / 2
        if (at(e, m)[1] <= y === up) a = m
        else b = m
      }
      if (at(e, (a + b) / 2)[0] > x) count += up ? 1 : -1
    }
  }
  return count
}
export function contains(shape: Shape, p: Point) {
  return shape.contours.reduce((n, c) => n + winding(c, p), 0) !== 0
}
function commands(shape: Shape) {
  const result: number[][] = []
  for (const c of shape.contours) {
    if (!c.closed) throw Error('Boolean operations require closed contours')
    result.push([0, ...c.edges[0][0]])
    for (const e of c.edges) {
      if (e.length === 2) result.push([1, ...e[1]])
      else result.push([4, ...e[1], ...e[2], ...e[3]])
    }
    result.push([5])
  }
  return result
}
function unpack(rows: number[][]) {
  const contours: Shape[] = []
  let active: Pen | undefined
  for (const [verb, ...v] of rows) {
    if (verb === 0) {
      active = path(v[0], v[1])
      continue
    }
    if (!active) throw Error('PathKit returned an unstarted contour')
    if (verb === 1) active.line(v[0], v[1])
    else if (verb === 2) active.quad(v[0], v[1], v[2], v[3])
    else if (verb === 4) active.cubic(v[0], v[1], v[2], v[3], v[4], v[5])
    else if (verb === 5) {
      contours.push(active.close())
      active = undefined
    } else throw Error('Unexpected conic in cubic-only boolean result')
  }
  if (active) throw Error('Unclosed result from PathKit')
  if (!contours.length) return null
  const oriented = contours.map((s, i) => {
    // A nontrivial edge avoids point contacts at an extreme or a contour seam.
    const edges = s.contours[0].edges
    const edge = edges.reduce((a, b) => (distance(a[0], last(a)) > distance(b[0], last(b)) ? a : b))
    const q = at(edge, 0.43)
    let depth = 0
    contours.forEach((other, j) => {
      if (i !== j && winding(other.contours[0], q)) depth++
    })
    return area(s.contours[0]) > 0 === (depth % 2 === 0) ? s : s.reverse()
  })
  return oriented[0].compound(...oriented.slice(1))
}
export function booleans(kit: PathKit) {
  const cache = new WeakMap<Glyph, Shape | null>()
  function run(layers: readonly Shape[], op: keyof PathKit['PathOp']) {
    if (!layers.length) return null
    const make = (s: Shape) => {
      const p = kit.FromCmds(commands(s))
      if (!p) throw Error('PathKit could not read this shape')
      return p
    }
    const result = make(layers[0])
    try {
      for (let i = 1; i < layers.length; i++) {
        const p = make(layers[i])
        try {
          if (!result.op(p, kit.PathOp[op])) throw Error('PathKit failed during ' + op)
        } finally {
          p.delete()
        }
      }
      if (!result.simplify()) throw Error('PathKit could not normalize the filled boundary')
      return unpack(result.toCmds())
    } finally {
      result.delete()
    }
  }
  // PathKit works in single precision. Nearly coincident edges can make it
  // drop a whole lobe (e.g. the translated e of œ) or most of a stem while the
  // outer dimensions still match. Measure the ink itself. Retry in another
  // order or a tilted frame, and accept a retry only when no visible ink is lost.
  function union(...layers: Shape[]) {
    const first = run(layers, 'UNION')
    if (layers.length < 2) return first
    const whole = (ink: Shape | null) => ink !== null && !missingInk(layers, ink)
    const reaches = (ink: Shape | null) => {
      if (!ink) return false
      const { left, right, top, bottom } = ink.bounds
      return layers.every(
        ({ bounds: b }) =>
          left <= b.left + 0.25 && right >= b.right - 0.25 && top >= b.top - 0.25 && bottom <= b.bottom + 0.25,
      )
    }
    const accept = (ink: Shape) => {
      complete.add(ink)
      return ink
    }
    const intact = whole(first)
    if (first && intact && reaches(first)) return accept(first)
    const retries = [() => run([...layers].reverse(), 'UNION')]
    if (layers.length > 2) retries.push(() => run([...layers.slice(1), layers[0]], 'UNION'))
    // A shape may contain zero-area spurs, so a loss of bounds alone is not
    // proof of missing ink. Only a real loss needs the tilted frames, which
    // keep area and are undone exactly.
    if (!intact)
      for (const [x, y] of [
        [-0.25, 0],
        [0, -0.25],
        [0.25, 0],
        [0, 0.25],
      ])
        retries.push(
          () =>
            run(
              layers.map((s) => s.transform([1, y, x, 1, 0, 0])),
              'UNION',
            )?.transform([1, -y, -x, 1, 0, 0]) ?? null,
        )
    // Prefer an exact merge. A sliver too thin to see is the next best result.
    let close: Shape | undefined
    for (const retry of retries) {
      let next: Shape | null = null
      try {
        next = retry()
      } catch {
        // PathKit can fail outright in one frame. The others may still work.
      }
      if (!next) continue
      if (whole(next) && (!intact || reaches(next))) return accept(next)
      if (!close && !intact && !missingInk(layers, next, visibleInk)) close = next
    }
    if (first && (intact || !missingInk(layers, first, visibleInk))) return accept(first)
    return close ? accept(close) : first
  }
  function outline(g: Glyph): Shape | null {
    if (g.layers.length === 1 && stitched.has(g.layers[0])) return g.layers[0]
    if (!cache.has(g)) cache.set(g, union(...g.layers))
    return cache.get(g) ?? null
  }
  return {
    outline,
    union,
    subtract: (a: Shape, b: Shape) => run([a, b], 'DIFFERENCE'),
    intersect: (a: Shape, b: Shape) => run([a, b], 'INTERSECT'),
    xor: (a: Shape, b: Shape) => run([a, b], 'XOR'),
  }
}
export type Operations = ReturnType<typeof booleans>
