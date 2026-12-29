// Optional construction helpers. Each one returns the same editable Shape
// as the freehand pen. A typeface can mix these at any layer or scale.
import { band, serif, smoothBracket, capped, joinError, Shape, distance, path, finite } from '../dist/index.js'
import { choices, hint } from '../dist/validation.js'
import { sweep } from './paths.mjs'

const cap = ['reach', 'left', 'right', 'ease', 'tension', 'profile', 'lip', 'rise', 'cup', 'rim']
export function stem(from, to, width, options = {}) {
  choices(options, ['bottom', 'top', 'measure'], 'stem()')
  const { bottom, top, measure = 'normal' } = options
  if (!['normal', 'horizontal'].includes(measure)) throw Error('Use normal or horizontal weight')
  if (from[1] === to[1]) throw Error('For horizontal strokes supply a path or rotate a stem')
  const [low, high] = from[1] < to[1] ? [from, to] : [to, from]
  const rails = band(low, high, width, measure)
  function end(where, y, spec) {
    if (!spec)
      return path(...rails.left.at(y))
        .line(...rails.right.at(y))
        .open()
    choices(spec, cap, 'the ' + where + ' of stem()')
    const { reach, left = reach, right = reach, ease = false, tension, profile, ...rest } = spec
    if (ease && profile) throw Error('Choose either ease or a custom bracket profile')
    return serif(rails, {
      ...rest,
      left,
      right,
      y,
      end: where,
      tension,
      profile: ease ? (run, rise) => smoothBracket(run, rise, tension) : profile,
    })
  }
  const a = end('bottom', low[1], bottom),
    b = end('top', high[1], top)
  if (bottom && top) return capped(a, b)
  if (a.start[1] >= b.start[1]) throw Error('Overlapping caps')
  return path(...a.start)
    .append(a)
    .line(...b.end)
    .append(b.reverse())
    .close()
}

// Draw the sections the designer cares about first. Compute a cubic for
// the intervening gap, with directions inherited from both actual edges.
function validate(s) {
  if (!(s instanceof Shape) || s.contours.length !== 1 || s.contours[0].closed)
    throw Error('Use a single open profile')
  return s.contours[0].edges
}
function degrees(e, outgoing) {
  const a = outgoing ? e.at(-1) : e[0],
    b = outgoing ? e.at(-2) : e[1]
  if (distance(a, b) < 1e-7) throw Error('An attachment needs a tangent')
  const sign = outgoing ? 1 : -1
  return (Math.atan2(sign * (a[1] - b[1]), sign * (a[0] - b[0])) * 180) / Math.PI
}
export function bridge(before, after, options = {}) {
  choices(options, ['leave', 'arrive', 'maxGap'], 'bridge()')
  const { leave = 1, arrive = 1, maxGap = Infinity } = options
  const a = validate(before).at(-1),
    b = validate(after)[0],
    d = distance(before.end, after.start)
  if (d < 1e-7) throw Error('Endpoints coincide. Append directly or use splice().')
  if (!(d <= maxGap)) throw Error('Attachment exceeds gap limit')
  const [edge] = sweep([...before.end, degrees(a, true), leave], [...after.start, degrees(b, false), arrive])
  return path(...before.end)
    .cubic(...edge)
    .open()
}
export function splice(parts, options = {}) {
  choices(options, ['joins', 'close'], 'splice()')
  const { joins = [], close = false } = options
  if (!parts.length) throw Error('Use at least one profile')
  parts.forEach(validate)
  const pen = path(...parts[0].start).append(parts[0])
  const count = parts.length - (close ? 0 : 1)
  if (joins.length > count) throw Error('More joins than attachments')
  for (let i = 0; i < count; i++) {
    const a = parts[i],
      b = parts[(i + 1) % parts.length]
    const settings = joins[i] ?? {}
    if (settings === 'line') {
      if (distance(a.end, b.start) > 1e-7) pen.line(...b.start)
    } else if (typeof settings !== 'object') throw Error('Use line or a bridge configuration')
    else if (distance(a.end, b.start) < 1e-7) {
      const { degrees } = joinError(a.contours[0].edges.at(-1), b.contours[0].edges[0])
      if (degrees > 1e-3)
        throw Error('Tangent mismatch at attachment ' + i + '. Choose line for an intentional corner.')
    } else pen.append(bridge(a, b, settings))
    if (i + 1 < parts.length) pen.append(b)
  }
  return close ? pen.close() : pen.open()
}

// A local override is isolated. A named version can safely be reused by
// another font. Snapshot arguments at creation, never mutate user objects.
export function part(defaults, draw) {
  if (typeof draw !== 'function') throw Error('Expected a part drawing function')
  function settings(input) {
    if (!input || typeof input !== 'object' || ![Object.prototype, null].includes(Object.getPrototypeOf(input)))
      throw Error('Pass a plain object of part settings')
    const copy = Object.freeze({ ...input })
    for (const [k, v] of Object.entries(copy)) {
      if (typeof v === 'number') finite(v, k)
      else if (typeof v !== 'string' && typeof v !== 'boolean')
        throw Error('Use a number, string or boolean for part setting ' + k)
    }
    return copy
  }
  const base = settings(defaults)
  const names = Object.keys(base)
  function bind(overrides) {
    const patch = settings(overrides)
    for (const [k, v] of Object.entries(patch)) {
      if (!names.includes(k)) throw Error('Unknown part setting ' + k + hint(k, names))
      if (typeof v !== typeof base[k]) throw Error('Wrong type for ' + k)
    }
    return Object.freeze({ ...base, ...patch })
  }
  const use = (overrides = {}) => draw(bind(overrides))
  return Object.freeze(Object.assign(use, { with: (overrides) => part(bind(overrides), draw), defaults: base }))
}
