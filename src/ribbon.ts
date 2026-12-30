import { at, curvature, distance, Shape, split, tangent, type Point, type Edge } from './geometry.js'
import { velocity, cross, dot, sub } from './metrics.js'
import { area } from './boolean.js'
import { strokes } from './boundary.js'
import { fields } from './validation.js'

export type RibbonOptions = { start?: 'round' | 'butt'; end?: 'round' | 'butt' }

const step = (p: Point, d: Point, amount: number): Point => [p[0] + amount * d[0], p[1] + amount * d[1]]
const normal = ([x, y]: Point): Point => [-y, x]
const radius = (a: number, b: number, t: number) => (a + (b - a) * t * t * (3 - 2 * t)) / 2

// A normal offset turns back on itself once its radius reaches the local
// radius of curvature. Bound speed from below by projecting the quadratic
// velocity controls onto one direction. Its cross product with acceleration
// is also quadratic. Subdivision tightens both bounds around a tight turn.
function checkBend(e: Edge, a: number, b: number, i: number, from = 0, to = 1, depth = 0) {
  if (e.length === 2) return
  const u = velocity(e, 0),
    v = step([0, 0], sub(e[2], e[1]), 3),
    w = velocity(e, 1)
  const axis = tangent(e, 0.5)
  const speed = Math.min(dot(u, axis), dot(v, axis), dot(w, axis))
  const bend = Math.max(Math.abs(2 * cross(u, v)), Math.abs(cross(u, w)), Math.abs(2 * cross(v, w)))
  const r = Math.max(radius(a, b, from), radius(a, b, to))
  if (speed > 0 && bend * r < speed ** 3) return
  if (depth >= 12) throw Error('Ribbon folds on edge ' + (i + 1) + '. Reduce the width or open the turn.')
  const [l, h] = split(e),
    mid = (from + to) / 2
  checkBend(l, a, b, i, from, mid, depth + 1)
  checkBend(h, a, b, i, mid, to, depth + 1)
}

// The two edges are offset perpendicular to the actual tangent. Use the
// derivative of the offset itself so changing pressure keeps the ends fair.
function offset(edge: Edge, a: number, b: number, side: number) {
  const position = (t: number) => step(at(edge, t), normal(tangent(edge, t)), side * radius(a, b, t))
  const derivative = (t: number) => {
    const speed = 1 - side * radius(a, b, t) * curvature(edge, t)
    return step(
      step([0, 0], velocity(edge, t), speed),
      normal(tangent(edge, t)),
      side * 3 * (b - a) * t * (1 - t),
    )
  }
  const segments: Edge[] = []
  function fit(lo: number, hi: number, depth: number) {
    const start = position(lo),
      end = position(hi)
    if (edge.length === 2 && a === b) {
      segments.push([start, end])
      return
    }
    const h = (hi - lo) / 3
    const cubic: Edge = [start, step(start, derivative(lo), h), step(end, derivative(hi), -h), end]
    if (
      [0.125, 0.25, 0.5, 0.75, 0.875].every((t) => distance(at(cubic, t), position(lo + t * (hi - lo))) <= 0.18)
    ) {
      segments.push(cubic)
      return
    }
    if (depth >= 12) throw Error('Cannot fit the ribbon. Draw a gentler curve in font units.')
    const mid = (lo + hi) / 2
    fit(lo, mid, depth + 1)
    fit(mid, hi, depth + 1)
  }
  fit(0, 1, 0)
  return segments
}

function cap(p: Point, out: Point, r: number, style: string): Edge[] {
  const n = normal(out),
    a = step(p, n, r),
    b = step(p, n, -r)
  if (style === 'butt') return [[a, b]]
  const m = step(p, out, r),
    reach = ((r * 4) / 3) * (Math.SQRT2 - 1)
  return [
    [a, step(a, out, reach), step(m, n, reach), m],
    [m, step(m, n, -reach), step(b, out, reach), b],
  ]
}

/** Turn one smooth centerline into closed ink. Supply one full width or a
 * width at each knot, including both ends. Pressure eases across each edge.
 * Draw crossing strokes as separate layers and inspect the finished glyph. */
export function ribbon(spine: Shape, width: number | readonly number[], options: RibbonOptions = {}): Shape {
  if (!(spine instanceof Shape) || spine.contours.length !== 1)
    throw Error('Draw one continuous ribbon centerline')
  const { edges, closed } = spine.contours[0]
  fields(options, ['start', 'end'], 'ribbon')
  const { start = 'round', end = 'round' } = options
  if (![start, end].every((value) => value === 'round' || value === 'butt'))
    throw Error('Choose round or butt ribbon ends')
  if (closed && (options.start !== undefined || options.end !== undefined))
    throw Error('Closed ribbons have no end caps')
  const widths = typeof width === 'number' ? edges.map(() => width).concat(width) : width
  if (!Array.isArray(widths) || widths.length !== edges.length + 1)
    throw Error('Supply a single width or ' + (edges.length + 1) + ' knot widths for this ribbon')
  for (const n of widths)
    if (!(Number.isFinite(n) && n > 0)) throw Error('Ribbon widths must be positive and finite')
  if (closed && widths[0] !== widths.at(-1)) throw Error('Match the first and last width of a closed ribbon')
  const left: Edge[] = [],
    right: Edge[] = []
  for (const [i, e] of edges.entries()) {
    if ((i || closed) && distance(tangent(edges.at(i - 1)!, 1), tangent(e, 0)) > 1e-8)
      throw Error('Align tangents before ribbon edge ' + (i + 1) + ', or use a separate stroke for a corner')
    const a = widths[i],
      b = widths[i + 1]
    checkBend(e, a, b, i)
    left.push(...offset(e, a, b, 1))
    right.push(...offset(e, a, b, -1))
  }
  const back = Shape.from(right, closed).reverse()
  const first = tangent(edges[0], 0)
  // Match the native oval/rectangle winding and place the outer loop first.
  const front = Shape.from(left, closed)
  let ink = closed
    ? area(spine.contours[0]) > 0
      ? back.compound(front)
      : front.compound(back)
    : Shape.from(
        [
          ...left,
          ...cap(spine.end, tangent(edges.at(-1)!, 1), widths.at(-1)! / 2, end),
          ...back.contours[0].edges,
          ...cap(spine.start, [-first[0], -first[1]], widths[0] / 2, start),
        ],
        true,
      )
  ink = ink.reverse()
  strokes.set(ink, [{ edges, widths }])
  for (const [key, [x, y]] of Object.entries(spine.anchors)) ink = ink.anchor(key, x, y)
  return ink
}
