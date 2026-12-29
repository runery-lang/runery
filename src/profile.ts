import { fields, coordinate } from './validation.js'
import { type Shape, type Point, distance, finite } from './geometry.js'
import { section, measure } from './section.js'
import { unit, sub } from './metrics.js'

export interface Profile {
  from: Point
  to: Point
  /** Number of sections, including the two ends. */
  count?: number
  /** Ink interval along the guide normal. Negative indices count from the end. */
  index?: number
  /** Distance in design units on either side of a sample for its tangent estimate. */
  step?: number
}
export type StrokeSample = {
  at: Point
  normal: Point
  width: number
  a: Point
  b: Point
}
/** Follow one visible ink interval across a region, estimating a local tangent
 * from the moving midpoint and measuring weight across the perpendicular.
 * Use away from forks, caps and crossings. A lost interval returns null. */
export function strokeProfile(shape: Shape | null, profile: Profile): (StrokeSample | null)[] {
  const { from, to, count = 5, index = 0, step = 6 } = profile
  fields(profile, ['from', 'to', 'step', 'index', 'count'], 'stroke profile')
  coordinate(from, 'stroke start')
  coordinate(to, 'stroke end')
  const length = finite(distance(from, to))
  if (
    length < 1e-6 ||
    finite(step) <= 0 ||
    !Number.isInteger(count) ||
    count < 2 ||
    count > 4096 ||
    !Number.isInteger(index)
  )
    throw Error('Use distinct guide endpoints, 2–4096 samples, an integer interval and a positive step')
  const dir = unit(sub(to, from)),
    axis: Point = [-dir[1], dir[0]]
  const offset = (p: Point, d: Point, v: number): Point => [p[0] + d[0] * v, p[1] + d[1] * v]
  const center = (u: number) => {
    const at = offset(from, dir, u)
    const span = section(shape, at, axis).ink.at(index)
    return span ? offset(at, axis, (span[0] + span[1]) / 2) : null
  }
  return Array.from({ length: count }, (_, i) => {
    const u = (length * i) / (count - 1)
    const at = center(u),
      p = center(u - step),
      q = center(u + step)
    if (!at || !p || !q) return null
    const tangent = unit(sub(q, p)),
      normal: Point = [-tangent[1], tangent[0]]
    const span = measure(shape, { name: 'normal weight', at, direction: normal })
    if (!span) return null
    return {
      at,
      normal,
      width: span.width,
      a: offset(at, normal, span.span[0]),
      b: offset(at, normal, span.span[1]),
    }
  })
}
