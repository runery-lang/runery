import { choices, hint } from '../dist/validation.js'
import { area, path, Shape, distance, finite } from '../dist/index.js'
const flip = (s) => Math.sign(area(s.contours[0]))
export function punch(outer, ...holes) {
  return outer.compound(...holes.map((h) => (flip(h) === flip(outer) ? h.reverse() : h)))
}

// Both notations compile to the same instructions, including in the browser.
export const point = (x, y) => Object.freeze([finite(x), finite(y)])
export const line = point
export const bow = (x, y, bend) => Object.freeze([finite(x), finite(y), finite(bend, 'bow depth')])
export const cubic = (x1, y1, x2, y2, x, y) =>
  Object.freeze([finite(x1), finite(y1), finite(x2), finite(y2), finite(x), finite(y)])

// A signed sagitta in design units works on a chord of any length or angle.
function trace(start, edges) {
  if (!Array.isArray(start) || start.length !== 2) throw Error('Start a contour at point(x, y) or [x, y]')
  const pen = path(...start)
  for (const [index, e] of edges.entries()) {
    try {
      if (!Array.isArray(e)) throw Error('Expected a line, bow, corner, profile or cubic instruction')
      const [x, y] = e
      if (e.length === 2) pen.line(x, y)
      else if (e.length === 3) {
        const [u, v] = pen.current,
          dx = x - u,
          dy = y - v,
          len = Math.hypot(dx, dy)
        if (!len) throw Error('Empty arc at ' + [x, y])
        const b = (4 * finite(e[2], 'bow depth')) / (3 * len)
        pen.cubic(u + dx / 3 + b * dy, v + dy / 3 - b * dx, x - dx / 3 + b * dy, y - dy / 3 - b * dx, x, y)
      } else if (e.length === 4 && typeof e[2] === 'string') {
        finite(e[3], 'corner tension')
        const [u, v] = pen.current,
          dx = (x - u) * e[3],
          dy = (y - v) * e[3]
        if (e[2] === 'hv') pen.cubic(u + dx, v, x, y - dy, x, y)
        else if (e[2] === 'vh') pen.cubic(u, v + dy, x - dx, y, x, y)
        else throw Error('Unknown corner ' + e[2])
      } else if (e.length === 4) {
        if (!(e[2] instanceof Shape)) throw Error('Expected a fitted profile, horizontal() or vertical()')
        pen.append(e[2].fit(pen.current, [x, y], finite(e[3], 'profile depth')))
      } else if (e.length === 6) pen.cubic(...e)
      else throw Error('Use a point, arc, profile or cubic at ' + [x, y])
    } catch (error) {
      throw Error('Edge ' + (index + 1) + ' from [' + pen.current.join(', ') + '] → ' + error.message, {
        cause: error,
      })
    }
  }
  return pen
}
export const outline = (start, ...edges) => trace(start, edges).close()
export const stroke = (start, ...edges) => trace(start, edges).open()
// Fitted profiles retain their absolute depth on short or rotated chords.
export const profile =
  (shape) =>
  (x, y, amount = 1) => [x, y, shape, amount]
export const horizontal = (x, y, k = 0.55) => [x, y, 'hv', k]
export const vertical = (x, y, k = 0.55) => [x, y, 'vh', k]

// Promote any contiguous portion of an existing outline to a fitted edge.
// Mapping retains the whole cubic, including its nonuniform handle lengths.
export function extract(shape, first, count = 1, contour = 0) {
  const c = shape.contours[contour],
    n = c?.edges.length
  if (
    !c ||
    ![first, count, contour].every(Number.isInteger) ||
    first < 0 ||
    first >= n ||
    count <= 0 ||
    count > n ||
    (!c.closed && first + count > n)
  )
    throw Error('Select a valid run of edges')
  const edges = Array.from({ length: count }, (_, j) => c.edges[(first + j) % n])
  const result = Shape.from(edges, false)
  if (distance(result.start, result.end) < 1e-7) throw Error('An edge profile needs two distinct ends')
  return result
}

// Regions are local, immutable variations of a route. Tracing a replacement
// never silently stretches the next region. Detach or change the neighbor to
// permit a different attachment. Edge parameters are ordinary JS values.
export function route(start, sections) {
  const names = Object.keys(sections)
  if (!names.length) throw Error('Name at least one region')
  const snapshot = Object.fromEntries(Object.entries(sections).map(([k, es]) => [k, es.map((e) => e.slice())]))
  const origin = start.slice()
  const groups = {}
  const pathSegments = []
  let point = origin
  for (const k of names) {
    if (!/^[A-Za-z][\w-]*$/.test(k)) throw Error('Use a unique region name')
    const edges = snapshot[k]
    let chain
    try {
      chain = stroke(point, ...edges)
    } catch (error) {
      throw Error('Region ' + k + ' → ' + error.message, { cause: error })
    }
    groups[k] = chain
    point = chain.end
    pathSegments.push(...edges)
  }
  function part(k) {
    if (!Object.hasOwn(groups, k)) throw Error('Unknown region ' + k + hint(k, names))
    return groups[k]
  }
  const replace = (patch, options = {}) => {
    choices(options, ['detach'], 'replace()')
    const { detach = false } = options
    for (const k of Object.keys(patch)) part(k)
    const next = route(origin, { ...snapshot, ...patch })
    if (!detach)
      for (const k of names) {
        const a = part(k),
          b = next.part(k)
        if (distance(a.start, b.start) > 1e-6 || distance(a.end, b.end) > 1e-6)
          throw Error('Changed connection at ' + k + '. Supply detach to move a boundary.')
      }
    return next
  }
  return Object.freeze({
    names: Object.freeze(names),
    part,
    replace,
    edge: (k) => profile(part(k)),
    close: () => outline(origin, ...pathSegments),
    open: () => stroke(origin, ...pathSegments),
  })
}

// Interpolate through knots with explicit travel directions. Keep the
// direction fixed at a join while giving each neighbor its own tension.
// Quarter-circles use the usual cubic circular-arc handle ratio.
export function sweep(...knots) {
  if (knots.length < 2) throw Error('Use two or more directed knots')
  const directions = { E: 0, N: 90, W: 180, S: 270 }
  const parsed = knots.map(([x, y, angle, incoming = 1, outgoing = incoming]) => {
    const a = Object.hasOwn(directions, angle) ? directions[angle] : angle
    if (![x, y, a, incoming, outgoing].every(Number.isFinite) || incoming <= 0 || outgoing <= 0)
      throw Error('Use [x,y,angle in degrees or compass point,optional tension in,optional tension out]')
    const radians = (a * Math.PI) / 180
    const norm = (n) => (Math.abs(n) < 1e-12 ? 0 : n)
    return { x, y, u: norm(Math.cos(radians)), v: norm(Math.sin(radians)), incoming, outgoing }
  })
  return parsed.slice(1).map((b, i) => {
    const a = parsed[i],
      length = Math.hypot(b.x - a.x, b.y - a.y)
    if (!length) throw Error('Consecutive knots coincide')
    const cos = Math.max(-1, Math.min(1, a.u * b.u + a.v * b.v))
    const reach = (2 * length) / (3 * (1 + Math.sqrt((1 + cos) / 2)))
    const l = reach * a.outgoing,
      r = reach * b.incoming
    return [a.x + a.u * l, a.y + a.v * l, b.x - b.u * r, b.y - b.v * r, b.x, b.y]
  })
}
