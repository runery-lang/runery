import { finite, lerp, type Point } from './geometry.js'

/** Piecewise linear interpolation through numeric stops. No silent extrapolation. */
export function interpolate(value: number, stops: Readonly<Record<number, number>>) {
  finite(value, 'interpolation coordinate')
  if (!stops || typeof stops !== 'object' || Array.isArray(stops))
    throw Error('Supply a map of coordinates to values, e.g. {100: 28, 400: 86, 900: 210}')
  const entries = Object.entries(stops)
    .map(([k, v]) => {
      if (!k.trim()) throw Error('Empty stop coordinate')
      return [finite(Number(k), 'stop coordinate'), finite(v, 'stop value')] as const
    })
    .sort(([a], [b]) => a - b)
  if (entries.length < 2) throw Error('Interpolation needs at least two stops')
  for (let i = 1; i < entries.length; i++)
    if (entries[i][0] === entries[i - 1][0]) throw Error('Repeated stop at ' + entries[i][0])
  const min = entries[0][0],
    max = entries[entries.length - 1][0]
  if (value < min || value > max)
    throw Error('Coordinate ' + value + ' outside interpolation range [' + min + ', ' + max + ']')
  const i = entries.findIndex(([x]) => x >= value)
  const [right, end] = entries[i]
  if (value === right) return end
  const [left, start] = entries[i - 1]
  return finite(lerp(start, end, (value - left) / (right - left)), 'interpolated value')
}

/** Flats, overshoots and the implied center and radius for a pair of alignment zones. */
export function zones(
  bottom: number,
  top: number,
  overshoot: number | readonly [below: number, above: number] = 0,
) {
  if (finite(top, 'top') <= finite(bottom, 'bottom')) throw Error('Place the top zone above the bottom')
  const [below, above] = typeof overshoot === 'number' ? [overshoot, overshoot] : overshoot
  if (finite(below, 'bottom overshoot') < 0 || finite(above, 'top overshoot') < 0)
    throw Error('Use nonnegative overshoots')
  const roundTop = top + above,
    roundBottom = bottom - below
  return Object.freeze({
    bottom,
    top,
    roundBottom,
    roundTop,
    center: (roundTop + roundBottom) / 2,
    radius: (roundTop - roundBottom) / 2,
  })
}

/** Normal width at a given direction, using an elliptical pen plus an optional
 * signed correction at 45 degrees. Vertical and horizontal values are exact. */
export function strokeWidth(
  from: Point,
  to: Point,
  weights: { vertical: number; horizontal: number; diagonal?: number },
) {
  const dx = finite(to[0]) - finite(from[0]),
    dy = finite(to[1]) - finite(from[1])
  const { vertical, horizontal, diagonal = 0 } = weights
  if (finite(vertical, 'vertical weight') <= 0 || finite(horizontal, 'horizontal weight') <= 0)
    throw Error('Use positive stroke weights')
  const span = Math.hypot(dx, dy)
  if (!span) throw Error('A stroke needs two distinct points')
  const x = dx / span,
    y = dy / span
  const w =
    Math.hypot(vertical * y, horizontal * x) + 4 * x * x * y * y * finite(diagonal, 'diagonal correction')
  if (!(w > 0)) throw Error('Diagonal correction removed the stroke')
  return w
}
