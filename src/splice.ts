import { stitched } from './boundary.js'
import { type Edge, type Point, Shape, split, at } from './geometry.js'
import { area, contains } from './boolean.js'
import { crosscuts } from './intersections.js'

type Cut = { t: number; point: Point }
type Span = { end: Point; edges: Edge[] }

function endpoints(e: Edge, a: Point, b: Point): Edge {
  return e.length === 2 ? [a, b] : [a, e[1], e[2], b]
}

/** Trim a crossing feature directly into an existing drawing, preserving
 * original cubic edges. Requires simple closed, consistently wound shapes
 * with transverse interior crossings. Fails closed on ambiguous topology.
 * For arbitrary overlaps use ops.union instead. */
export function graft(body: Shape, feature: Shape): Shape {
  const oriented = (s: Shape) => {
    if (s.contours.some((c) => !c.closed)) throw Error('A graft requires closed shapes')
    return s.contours.reduce((total, c) => total + area(c), 0) > 0 ? s : s.reverse()
  }
  const a = oriented(body),
    b = oriented(feature)
  const cuts = new Map<Edge, Cut[]>()
  function add(e: Edge, cut: Cut) {
    const list = cuts.get(e) ?? []
    list.push(cut)
    cuts.set(e, list)
  }
  let count = 0
  for (const c of a.contours)
    for (const e of c.edges) {
      for (const d of b.contours)
        for (const f of d.edges) {
          for (const { t, u, point } of crosscuts(e, f)) {
            add(e, { t, point })
            add(f, { t: u, point })
            count++
          }
        }
    }
  if (!count || count % 2) throw Error('Expected paired crossings. Use union for disjoint or nested shapes.')
  const spans = new Map<Point, Span>()
  const complete: Shape[] = []
  function trim(shape: Shape, other: Shape) {
    for (const contour of shape.contours) {
      const edges: Edge[] = [],
        indices: number[] = []
      for (const edge of contour.edges) {
        let start = 0,
          e = edge
        for (const { t, point } of cuts.get(edge)?.sort((x, y) => x.t - y.t) ?? []) {
          const [left, right] = split(e, (t - start) / (1 - start))
          edges.push(endpoints(left, e[0], point))
          indices.push(edges.length)
          e = endpoints(right, point, right[right.length - 1])
          start = t
        }
        edges.push(e)
      }
      if (!indices.length) {
        if (!contains(other, at(edges[0], 0.5))) complete.push(Shape.from(edges, true))
        continue
      }
      if (indices.length % 2) throw Error('Unpaired cut in a contour. Use union for a tangent contact.')
      for (let j = 0; j < indices.length; j++) {
        const i = indices[j],
          k = indices[(j + 1) % indices.length]
        const start = edges[i][0],
          end = edges[k][0]
        if (contains(other, at(edges[i], 0.5))) continue
        if (spans.has(start)) throw Error('Overlapping branches at a cut')
        spans.set(start, { end, edges: i < k ? edges.slice(i, k) : [...edges.slice(i), ...edges.slice(0, k)] })
      }
    }
  }
  trim(a, b)
  trim(b, a)
  if (spans.size !== count) throw Error('Incomplete boundary at a cut. Check contour directions and contact.')
  while (spans.size) {
    const start = spans.keys().next().value!
    const edges: Edge[] = []
    let p = start
    do {
      const span = spans.get(p)
      if (!span) throw Error('A cut failed to close')
      edges.push(...span.edges)
      spans.delete(p)
      p = span.end
    } while (p !== start)
    complete.push(Shape.from(edges, true))
  }
  complete.sort((a, b) => area(b.contours[0]) - area(a.contours[0]))
  let result = complete.length === 1 ? complete[0] : complete[0].compound(...complete.slice(1))
  for (const [key, p] of Object.entries(body.anchors)) result = result.anchor(key, ...p)
  stitched.add(result)
  return result
}
