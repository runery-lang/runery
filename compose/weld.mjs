import { Shape, area, at, distance, extrema, portion, section, split } from '../dist/index.js'
import { stitched } from '../dist/boundary.js'
import { dot, last, mix, polygonLength, sub, unit, velocity } from '../dist/metrics.js'
import { ops } from '../scripts/runtime.mjs'

const fragment = 0.125
const key = (p) => p.map(Math.fround).join() // Match authored knots at PathKit precision.
const chord = (e) => sub(last(e), e[0])
const normal = ([x, y]) => [-y, x]
const cubic = (e) => (e.length === 4 ? e : [e[0], mix(...e, 1 / 3), mix(...e, 2 / 3), e[1]])
function close(a, b, limit) {
  const points = cubic(b)
  return cubic(a).every((p, i) => distance(p, points[i]) <= limit)
}

// A continuous replacement must stay disjoint from every other edge,
// including other islands. Test the whole swept hull. These axes suffice
// for common cases. Inconclusive tests simply leave the fragment in place.
function clear(hull, edge) {
  return [[1, 0], [0, 1], normal(chord(hull)), normal(chord(edge))].some((d) => {
    const axis = unit(d)
    const a = hull.map((p) => dot(p, axis)),
      b = edge.map((p) => dot(p, axis))
    return Math.max(...a) + 1e-8 < Math.min(...b) || Math.max(...b) + 1e-8 < Math.min(...a)
  })
}

// At an existing joint require a separating line through that point.
function diverge(hull, [p, a], [q, ...other]) {
  if (distance(p, q)) return false
  const axis = sub(unit(sub(a, p)), unit(sub(other[0], p)))
  const side = (v) => dot(sub(v, p), axis)
  return hull.every((v) => v === p || side(v) > 1e-8) && other.every((v) => side(v) < -1e-8)
}

function isolated(contours, edges, start, joined) {
  const edge = (k) => edges[(start + k + edges.length) % edges.length]
  const a = edge(0),
    b = edge(1)
  const hull = [...a, ...joined.slice(1, -1), ...b.slice(1)]
  function safe(e) {
    if (e === a || e === b) return true
    if (e === edge(-1)) return diverge(hull, a, [...e].reverse())
    if (e === edge(2)) return diverge(hull, [...b].reverse(), e)
    return clear(hull, e)
  }
  return contours.every((c) => c.every(safe))
}

// Try extending one edge through a very short following fragment. The
// two outside knots stay fixed. Restrict the candidate back to each old
// interval and compare ALL controls, bounding the error for every t.
function extend(edge, tip, length) {
  const v = velocity(edge, 1)
  const extra = dot(chord(tip), v) / dot(v, v)
  if (!(extra > 0 && extra <= 1 / 16 && 1 + extra > 1)) return
  const joined = [...portion(edge, 0, 1 + extra).slice(0, -1), last(tip)]
  const [a, b] = split(joined, 1 / (1 + extra))
  const limit = Math.min(0.001, length / 32)
  if (!close(edge, a, limit) || !close(tip, b, limit)) return
  // A common strictly increasing projection prevents a loop or fold
  // throughout the replacement, even when a fragment is itself a curve.
  const axis = unit(chord(joined))
  if ([edge, tip, joined].every((e) => e.slice(1).every((p, i) => dot(sub(p, e[i]), axis) > 1e-8)))
    return joined
}

function clean(raw, knots) {
  const contours = raw.contours.map((c) => [...c.edges])
  const used = new Set() // Each interval gets one error budget, including at the seam.
  for (const edges of contours) {
    for (const tip of [...edges]) {
      const length = polygonLength(tip)
      if (length > fragment || edges.length < 4) continue
      const n = edges.length,
        i = edges.indexOf(tip)
      for (const reverse of [false, true]) {
        const j = (i + (reverse ? 1 : -1) + n) % n
        const neighbor = edges[j]
        if (knots.has(key(reverse ? last(tip) : tip[0]))) continue
        if (used.has(neighbor) || polygonLength(neighbor) < 1.5) continue
        const candidate = reverse
          ? extend([...neighbor].reverse(), [...tip].reverse(), length)
          : extend(neighbor, tip, length)
        if (!candidate) continue
        const joined = reverse ? candidate.reverse() : candidate
        if (!isolated(contours, edges, reverse ? i : j, joined)) continue
        used.add(joined)
        edges[j] = joined
        edges.splice(i, 1)
        break
      }
    }
  }
  const [first, ...rest] = contours.map((es) => Shape.from(es, true))
  return first.compound(...rest)
}

// The boolean can omit a whole lobe when an almost straight rail coincides
// with a post. The cheap test uses cached bounds. A retraced spur also has
// bounds, so require an actual interval of absent ink before retrying.
function missingInk(shapes, result) {
  const stations = [new Set(), new Set()]
  for (const s of result ? [...shapes, result] : shapes)
    for (const { edges } of s.contours)
      for (const e of edges)
        for (const t of [0, ...extrema(e)]) {
          const [x, y] = t ? at(e, t) : e[0]
          stations[0].add(x)
          stations[1].add(y)
        }
  for (const [axis, set] of stations.entries()) {
    const levels = [...set].sort((a, b) => a - b)
    const direction = axis ? [1, 0] : [0, 1]
    for (let i = 1; i < levels.length; i++) {
      if (levels[i] - levels[i - 1] < fragment) continue
      const y = (levels[i] + levels[i - 1]) / 2
      const point = (x) => (axis ? [x, y] : [y, x])
      const spans = (shape) => section(shape, point(0), direction).ink
      // Union the *filled* intervals in each input separately. In particular
      // a counter in one layer is not a cut through every other layer.
      const wanted = shapes.flatMap(spans).sort(([a], [b]) => a - b)
      const actual = spans(result)
      for (const [from, to] of [
        [wanted, actual],
        [actual, wanted],
      ]) {
        for (const [a, b] of from) {
          let covered = a
          for (const [left, right] of to) {
            if (left - covered > fragment) break
            covered = Math.max(covered, right)
            if (covered >= b) break
          }
          if (b - covered > fragment) return point(covered + fragment / 2)
        }
      }
    }
  }
}

function unite(shapes) {
  const result = ops.union(...shapes)
  if (shapes.length === 1) return result
  if (result) {
    const { left, bottom, right, top } = result.bounds
    if (
      shapes.every(
        ({ bounds: b }) =>
          left <= b.left + 0.25 && bottom <= b.bottom + 0.25 && right >= b.right - 0.25 && top >= b.top - 0.25,
      )
    )
      return result
  }
  const lost = missingInk(shapes, result)
  if (!lost) return result
  // The shear changes the numerical frame of the crossing while retaining
  // area. Apply its inverse and check the ink again in design coordinates.
  for (const [x, y] of [
    [0.25, 0],
    [0, 0.25],
    [-0.25, 0],
    [0, -0.25],
  ]) {
    const tilted = ops.union(...shapes.map((s) => s.transform([1, y, x, 1, 0, 0])))
    if (!tilted) continue
    const restored = tilted.transform([1, -y, -x, 1, 0, 0])
    if (!missingInk(shapes, restored)) return restored
  }
  throw Error('weld() lost ink near ' + lost.map(Math.round).join(',') + '. Check nearly coincident edges.')
}

export function weld(...shapes) {
  if (!shapes.length || shapes.some((s) => !(s instanceof Shape) || s.contours.some((c) => !c.closed)))
    throw Error('weld() needs one or more closed Shapes')
  let result = unite(shapes)
  if (!result?.contours.some((c) => area(c) > 0)) throw Error('weld() has no filled ink')
  if (result.contours.some((c) => c.edges.some((e) => polygonLength(e) <= fragment))) {
    const knots = new Set()
    for (const s of shapes)
      for (const c of s.contours)
        for (const e of c.edges) {
          knots.add(key(e[0]))
          knots.add(key(last(e)))
        }
    result = clean(result, knots)
  }
  for (const [name, p] of Object.entries(shapes[0].anchors)) result = result.anchor(name, ...p)
  stitched.add(result)
  return result
}

/** Merge upright shapes, then lean the finished outline. Slant is sideways travel per
 *  unit of height. Leaning last keeps every crossing where the upright drawing had it. */
export function lean(slant, ...shapes) {
  if (!Number.isFinite(slant) || Math.abs(slant) > 1) throw Error('Use a slant between -1 and 1')
  const result = weld(...shapes).transform([1, 0, slant, 1, 0, 0])
  // An affine move can't create a crossing, so the outline needs no second merge.
  stitched.add(result)
  return result
}

const area2 = (edges) => Math.abs(area({ edges, closed: true }))
/** Loose pieces of ink too small to be a dot, usually left behind by a cut. */
export function strays(g, limit = 12) {
  const parts = g.layers.flatMap((s) => s.contours),
    size = parts.map((c) => area2(c.edges)),
    main = parts[size.indexOf(Math.max(...size))]
  if (!main) return []
  const sign = Math.sign(area(main))
  return parts.flatMap((c) => {
    const xs = c.edges.map((e) => e[0][0]),
      ys = c.edges.map((e) => e[0][1]),
      w = Math.max(...xs) - Math.min(...xs),
      h = Math.max(...ys) - Math.min(...ys)
    if (c === main || Math.sign(area(c)) !== sign || Math.max(w, h) >= limit) return []
    return [{ at: c.edges[0][0], size: Math.round(Math.max(w, h) * 100) / 100, contour: parts.indexOf(c) }]
  })
}
/** Places where the outline meets itself at a single point. The ink there has no width,
 *  and a font compiler can split it either way. */
export function pinches(g) {
  const spots = g.layers.flatMap((s) =>
      s.contours.flatMap((c, contour) => c.edges.map((e) => ({ at: e[0], contour }))),
    ),
    found = []
  for (let i = 0; i < spots.length; i++)
    for (let j = i + 1; j < spots.length; j++) {
      const [a, b] = [spots[i].at, spots[j].at]
      if (Math.abs(a[0] - b[0]) < 0.05 && Math.abs(a[1] - b[1]) < 0.05) found.push(spots[i])
    }
  return found
}
export const pinchDetail =
  'Two edges meet at one point, with no ink between them. Overlap the parts further, or move them apart.'
export const strayDetail = 'A loose piece of ink too small to read. Move it into the letter, or remove it.'

// On the line from a to b, going forward, to well under what a font can record.
const between = (m, a, b) => {
  const u = sub(b, a),
    v = sub(m, a),
    n = Math.hypot(...u),
    along = (u[0] * v[0] + u[1] * v[1]) / n
  return n > 0 && along > 0 && along < n && Math.abs(u[0] * v[1] - u[1] * v[0]) / n < 0.01
}

/** Fold away edges too short to see and drop specks, without moving anything
 *  farther than limit units. Returns the shape and what was done to it. */
export function tidy(shape, { limit = 1.5, speck = 12 } = {}) {
  if (!(limit > 0 && limit <= 4)) throw Error('tidy() works within 4 units')
  let edges = 0,
    moved = 0,
    specks = 0,
    spare = 0
  const contours = []
  for (const c of shape.contours) {
    const es = c.edges.map((e) => e.map((p) => [...p]))
    if (area2(es) < speck) {
      specks++
      continue
    }
    for (let i = 0; i < es.length && es.length > 3; ) {
      const e = es[i],
        n = es.length
      if (polygonLength(e) >= limit) {
        i++
        continue
      }
      // Close the gap toward the longer neighbor, so the shorter one keeps its place.
      const before = es[(i + n - 1) % n],
        after = es[(i + 1) % n],
        a = e[0],
        b = last(e),
        keepBefore = polygonLength(before) < polygonLength(after)
      const target = keepBefore ? a : b,
        d = keepBefore ? sub(a, b) : sub(b, a),
        shift = (p) => [p[0] + d[0], p[1] + d[1]]
      if (keepBefore) {
        after[0] = [...target]
        if (after.length === 4) after[1] = shift(after[1])
      } else {
        before[before.length - 1] = [...target]
        if (before.length === 4) before[2] = shift(before[2])
      }
      moved = Math.max(moved, distance(a, b))
      edges++
      es.splice(i, 1)
      i = 0
    }
    // A point in the middle of a straight line does nothing, and a font drops it.
    for (let i = 0; i < es.length && es.length > 3; ) {
      const j = (i + 1) % es.length,
        [a, m] = es[i],
        b = es[j][1]
      if (es[i].length === 2 && es[j].length === 2 && between(m, a, b)) {
        es[i] = [a, b]
        es.splice(j, 1)
        spare++
      } else i++
    }
    contours.push(Shape.from(es, true))
  }
  if (!edges && !specks && !spare) return { shape, edges, moved, specks }
  if (!contours.length) throw Error('Nothing is left after tidying')
  let result = contours[0].compound(...contours.slice(1))
  for (const [name, p] of Object.entries(shape.anchors)) result = result.anchor(name, ...p)
  if (stitched.has(shape)) stitched.add(result)
  return { shape: result, edges, moved, specks }
}
