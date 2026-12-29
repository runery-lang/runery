import { choices } from './validation.js'
import { type Point, type Edge, Shape, distance, path, finite } from './geometry.js'
import { turn, sub, last, norm } from './metrics.js'

/** Infinite straight boundary x = x0 + (y-y0)·slope. Useful for clipping a branch. */
export class Rail {
  constructor(
    readonly x: number,
    readonly y: number,
    readonly slope: number,
  ) {
    finite(x)
    finite(y)
    finite(slope)
    Object.freeze(this)
  }
  at(y: number): Point {
    return [this.x + this.slope * (finite(y) - this.y), y]
  }
  atX(x: number): Point {
    if (Math.abs(this.slope) < 1e-10) throw Error('A vertical edge has no unique intersection with x=' + x)
    return [x, this.y + (finite(x) - this.x) / this.slope]
  }
  meet(other: Rail): Point {
    const d = this.slope - other.slope
    if (Math.abs(d) < 1e-8) throw Error('Parallel edges have no unique join')
    return this.at(this.y + (other.at(this.y)[0] - this.x) / d)
  }
}
export type Band = Readonly<{ left: Rail; right: Rail; span: number }>
/** Use normal distance for true stroke weight. Use 'horizontal' for a fixed x span. */
export function band(from: Point, to: Point, width: number, measure: 'normal' | 'horizontal' = 'normal'): Band {
  if (finite(width) <= 0 || Math.abs(to[1] - from[1]) < 1e-7)
    throw Error('Use a positive width and distinct y positions for a band')
  const m = (to[0] - from[0]) / (to[1] - from[1])
  const span = measure === 'normal' ? width * Math.hypot(m, 1) : width
  return Object.freeze({
    left: new Rail(from[0] - span / 2, from[1], m),
    right: new Rail(from[0] + span / 2, from[1], m),
    span,
  })
}
export function joinError(left: Edge, right: Edge) {
  const p = last(left),
    q = right[0]
  const u = sub(p, left[left.length - 2]),
    v = sub(right[1], q)
  return { gap: distance(p, q), degrees: norm(u) && norm(v) ? Math.abs(turn(u, v)) : 180 }
}
export type BracketOptions = {
  y: number
  end: 'top' | 'bottom'
  /** Both sides at once. left and right take precedence. */
  reach?: number
  left?: number
  right?: number
  lip: number
  rise: number
  tension?: number
  cup?: number
  /** Local (0,0) to (reach,rise). Starts horizontal, ends vertical. */
  profile?: (reach: number, rise: number) => Shape
  rim?: Shape
}
/** Open end from the left rail to the right. Exactly splice into the stem or leg.
 * run is measured on the lip line. A shear sends each bracket's vertical handle
 * to its actual rail and keeps the horizontal handle on the lip. */
export function serif(stroke: Band, options: BracketOptions) {
  choices(
    options,
    ['y', 'end', 'reach', 'left', 'right', 'lip', 'rise', 'tension', 'cup', 'profile', 'rim'],
    'serif()',
  )
  const {
    y,
    end,
    reach = NaN,
    left = reach,
    right = reach,
    lip,
    rise,
    tension = 0.57,
    cup = 0,
    profile,
    rim,
  } = options
  if (![left, right, lip, rise, tension].every((n) => finite(n) > 0) || tension >= 1 || Math.abs(cup) >= lip)
    throw Error('A bracket needs positive reaches, lip and rise, |cup| < lip and 0 < tension < 1')
  const sign = end === 'top' ? -1 : 1
  const level = y + sign * lip,
    shoulder = level + sign * rise
  const L = stroke.left.at(level)[0] - left,
    R = stroke.right.at(level)[0] + right
  function side(r: Rail, run: number, start: number, direction: number) {
    const shape = profile
      ? profile(run, rise)
      : path(0, 0)
          .cubic(tension * run, 0, run, (1 - tension) * rise, run, rise)
          .open()
    if (
      shape.contours.length !== 1 ||
      shape.contours[0].closed ||
      distance(shape.start, [0, 0]) > 1e-5 ||
      distance(shape.end, [run, rise]) > 1e-5
    )
      throw Error('Bracket profile must run from (0,0) to (reach,rise)')
    const s = shape.transform([direction, 0, r.slope * sign, sign, start, level])
    const es = s.contours[0].edges
    const baseline: Edge = [
      [start - direction, level],
      [start, level],
    ]
    const outgoing: Edge = [r.at(shoulder), r.at(shoulder + sign * 100)]
    if (Math.max(joinError(baseline, es[0]).degrees, joinError(last(es), outgoing).degrees) > 1e-4)
      throw Error('Bracket tangent mismatch. Start horizontal and finish vertical in the local profile.')
    return s
  }
  const a = side(stroke.left, left, L, 1).reverse(),
    b = side(stroke.right, right, R, -1)
  const builder = path(...a.start)
    .append(a)
    .line(L, y)
  if (rim) builder.append(rim.fit([L, y], [R, y], sign))
  else if (cup)
    builder.cubic(
      L + (R - L) * 0.28,
      y + (sign * cup * 4) / 3,
      L + (R - L) * 0.72,
      y + (sign * cup * 4) / 3,
      R,
      y,
    )
  else builder.line(R, y)
  return builder.line(R, level).append(b).open()
}
/** A single closed stroke between two cap profiles. */
export function capped(a: Shape, b: Shape) {
  if (a.start[1] >= b.start[1] || a.end[1] >= b.end[1]) throw Error('The brackets overlap. Reduce the rise.')
  const out = path(...a.start)
    .append(a)
    .line(...b.end)
    .append(b.reverse())
    .close()
  const e = out.contours[0].edges,
    n = a.contours[0].edges.length
  for (const j of [0, n, n + 1, e.length - 1]) {
    if (joinError(e[(j + e.length - 1) % e.length], e[j]).degrees > 0.001)
      throw Error('Mismatched end profiles. Build both profiles on the same band.')
  }
  return out
}

/** Optional G² easing into a straight stem. The first two handles are on the
 * lip, the last two on the rail. Mirrored halves match at the diagonal tangent.
 * Tension has the same midpoint displacement as the one-cubic profile. */
export function smoothBracket(run: number, rise: number, tension = 0.62) {
  if (finite(run) <= 0 || finite(rise) <= 0 || !(finite(tension) > 0 && tension < 1))
    throw Error('Use positive run and rise with tension between zero and one')
  const d = 0.75 * tension,
    m = (1 + d) * 0.5,
    c = 0.62 * d
  return path(0, 0)
    .cubic(run * c, 0, run * d, 0, run * m, rise * (1 - m))
    .cubic(run, rise * (1 - d), run, rise * (1 - c), run, rise)
    .open()
}
