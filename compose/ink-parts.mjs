// These operations act on actual filled parts, in the coordinate system
// before the final slant. A skeleton query such as [50%] is independent.
import { section, rect } from '../dist/index.js'
import { ops } from '../scripts/runtime.mjs'
import { fill } from './pen.mjs'

function shapeOf(q, where) {
  if (q.path) return q.path
  if (q.fill && q.k.length >= 3) return fill(...q.k.map((p) => p.slice(0, 2)))
  throw Error(where + ' needs a filled part. Use post, fill or a closed outline.')
}

export function inkCenter(items, axis, f, where) {
  if (!(f > 0 && f < 1)) throw Error('Measure inside the shape between 0% and 100%')
  if (items.some((i) => i.cut)) throw Error('Measure a positive shape before cutting')
  const shapes = items.map((q) => shapeOf(q, where))
  const shape = shapes.length === 1 ? shapes[0] : ops.union(...shapes)
  if (!shape) throw Error('Missing ink for ' + where)
  const { left, right, bottom, top } = shape.bounds
  const row = ['row', 'west', 'east'].includes(axis)
  const at = row ? bottom + (top - bottom) * f : left + (right - left) * f
  const { ink } = row ? section(shape, [0, at]) : section(shape, [at, 0], [0, 1])
  if (!ink.length) throw Error(where + ' found no ink')
  if ((axis === 'row' || axis === 'col') && ink.length !== 1)
    throw Error(where + ' needs one stroke (found ' + ink.length + ')')
  const [a, b] = axis === 'east' || axis === 'north' ? ink.at(-1) : ink[0]
  const center = (a + b) / 2
  return row ? [center, at, b - a] : [at, center, b - a]
}

export function clipPart(items, side, n) {
  if (!Number.isFinite(n)) throw Error(side + ' needs a number')
  const vertical = side === 'below' || side === 'above'
  const lower = side === 'below' || side === 'leftOf'
  const keep = ([x, y]) => (lower ? (vertical ? y : x) <= n : (vertical ? y : x) >= n)
  const result = items.flatMap((q) => {
    const shape = shapeOf(q, side)
    const { left, right, bottom, top } = shape.bounds
    const low = vertical ? bottom : left,
      high = vertical ? top : right
    if (lower ? n <= low : n >= high) return []
    if (lower ? n >= high : n <= low) return [q]
    const a = lower ? low - 1 : n,
      d = lower ? n - low + 1 : high - n + 1
    const mask = vertical ? rect(left - 1, a, right - left + 2, d) : rect(a, bottom - 1, d, top - bottom + 2)
    const path = ops.intersect(shape, mask)
    if (!path) return []
    const landmarks = Object.fromEntries(Object.entries(q.landmarks ?? {}).filter(([, p]) => keep(p)))
    for (const [x, y, , tag] of q.k) if (tag?.name && keep([x, y])) landmarks[tag.name] = [x, y]
    const { fill: _fill, ...rest } = q
    return [{ ...rest, k: [], path, landmarks }]
  })
  if (!result.length) throw Error('No ink left after ' + side + '=' + n)
  return result
}
