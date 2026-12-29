import { path } from '../dist/index.js'
import { tip as joinTip } from './tip.mjs'

function ease(t) {
  t = Math.max(0, Math.min(1, t))
  return t * t * (3 - 2 * t)
}

// Descending hooks need room to turn below the baseline. In a short,
// heavy descender the inside of a constant-width turn fills that space.
// Ease some weight out at the floor, returning to full weight at the tip.
function descent(base, high, depth, thin, span) {
  const active = ease((-base / thin - 1) / 0.75)
  const excess = thin - (-base * 0.33 + depth * 0.1)
  const relief = Math.max(0, excess) + Math.max(0, 5 - Math.abs(excess)) ** 2 / 20
  const trim = active * Math.min(0.24 * thin, relief)
  // Broader counters need an earlier departure from the straight.
  // Narrow ones need a little more horizontal tangent instead.
  const pressure = active * ease((thin / depth - 0.42) / 0.07)
  const room = Math.min(span * 1.45, -base * 0.62) - (depth - thin + trim)
  const extension = pressure * Math.min(Math.max(0, room), (high - base - depth) * 0.8)
  const reach = pressure * 0.08 * Math.min(span, Math.max(0, (depth - thin) * 0.72 - span))
  return { trim, extension, reach }
}

// A straight stem rounds into a short flick or a deep open return. Work on
// one upright skeleton before turning the hook left or pointing it up.
// At the low tangent, match the curvature of both neighboring cubic arcs.
export function hook(
  base,
  high,
  center,
  length,
  {
    half,
    thin,
    slant = 0,
    turn = 'right',
    depth = Math.min(center * 1.5, (high - base) * 0.8),
    k = 0.55,
    entry,
    lift,
    tip,
    cut,
    follow,
    cap = 'cut',
  },
) {
  const deep = tip !== undefined
  if (deep && lift !== undefined) throw Error('Choose a tip height or lift for the hook')
  if (!deep && follow !== undefined) throw Error('Set a tip height before changing the approach to it')
  if (!(center > half && depth > thin && high - base >= depth && length > 0 && k >= 0.25 && k <= 0.8))
    throw Error('Give the hook more room to turn between its stem and floor')
  if (cut !== undefined && !(cut >= -45 && cut <= 75))
    throw Error('Choose a terminal cut from -45 to 75 degrees')
  const slope = lift ?? 0.22
  const approach = follow ?? 0.88
  if (!(slope >= 0.02 && slope <= 0.8 && approach >= 0.15 && approach <= 1.75))
    throw Error('Give the hook a moderate lift or approach')
  if (entry !== undefined && !(entry >= 0.2 && entry <= 0.8)) throw Error('Use a hook entry between .2 and .8')
  const y = base + depth
  const rounded = cap === 'round'
  if (deep && rounded) throw Error('Use lift with a round hook')
  const { trim, extension, reach } =
    deep || turn === 'up' ? { trim: 0, extension: 0, reach: 0 } : descent(base, high, depth, thin, center - half)
  // A circular cap must meet the steeper inside exit squarely. Keep
  // the intended lift, with a short horizontal run reserved at the floor.
  const heading = slope + trim / (length - Math.min(0.12 * length, (center - half) * 0.09))
  const angle = rounded
    ? Math.atan2(2 * heading, 1 + 2 * heading * Math.tan((slant * Math.PI) / 180) * (turn === 'right' ? 1 : -1))
    : (cut * Math.PI) / 180
  // An explicit blade angle belongs to the finished drawing. Undo the
  // projected drift before the final shear, including reflected hooks.
  const shear = Math.tan((slant * Math.PI) / 180) * (turn === 'right' ? 1 : -1)
  const dy = thin * (!rounded && cut === undefined ? (deep ? 0.33 : 0.5 - 0.205 * slope) : Math.cos(angle) / 2)
  const dx =
    !rounded && cut === undefined ? thin * (deep ? 0.37 : 0.205) : (thin * Math.sin(angle)) / 2 + shear * dy
  // A steep terminal cut can send the inside end below the floor.
  // Bring the whole cut up by the minimum needed, keeping its angle.
  if (rounded) {
    // A short inside tangent cannot carry the whole change of direction
    // into a round tip. Extend the exit enough to hold both handles.
    const turnRise = thin / 2 - dy
    const tangentRoom = (turnRise + 0.13 * thin * Math.sin(angle)) / heading
    const room = Math.max(tangentRoom, Math.abs(dx) * 1.75, 2 * dx - turnRise / heading + 14)
    length = (length + room + Math.hypot(room - length, 3)) / 2
  }
  const minRise = thin / 2 - dy + (length - dx) * 0.07
  const height = length * slope
  const top = tip ?? base + thin / 2 + (minRise + height + Math.hypot(minRise - height, 0.35)) / 2
  function arc(side) {
    const edge = half * side
    const start = side < 0 ? y : y + extension
    const floor = side < 0 ? base : base + thin - trim
    const radius = (center - edge) * k + (side < 0 ? 0 : reach)
    const run = length - side * dx
    const rise = top + side * dy - floor
    if (!(run > 0 && rise > 0 && rise < high - floor))
      throw Error('Keep the hook tip above the floor and clear of the turn')
    const drop = (start - floor) * (entry !== undefined ? 1 - entry : deep ? k : 1 - k)
    const minimum = rounded
      ? 1 / (2 * heading)
      : cut === undefined || deep
        ? 0
        : Math.max(0, Math.tan(((43 - cut) * Math.PI) / 180) - shear)
    if (minimum * rise >= run) throw Error('Give the hook more exit room for this cut and lift')
    // Reserve more tangent at the cap when a lifted inner rail has
    // farther to travel. The rest is available for the floor handle.
    const available = rounded && side > 0 ? 0.9 - (0.7 * trim) / thin : 0.9
    const back = deep
      ? Math.min(run * 0.57, radius * Math.sqrt((rise * 0.48) / drop))
      : Math.min(run * 0.355, available * (run - minimum * rise), radius * Math.sqrt(rise / (3 * drop)))
    // The distance to the next handle is proportional to the square of
    // the tangent length at equal curvature. Reserve room on the outgoing
    // tangent so a narrow, high return never folds back on itself.
    const h = drop * (back / radius) ** 2
    const ratio = rounded
      ? minimum
      : deep
        ? Math.min(approach, (0.88 * (run - back)) / rise)
        : Math.max(minimum, run / (2 * rise))
    const last = run - (rise - h) * ratio
    return path(edge, high)
      .line(edge, start)
      .cubic(edge, floor + drop, center - radius, floor, center, floor)
      .cubic(center + back, floor, center + last, floor + h, center + run, floor + rise)
  }
  const inside = arc(1).open(),
    outside = arc(-1).open()
  const end = joinTip(outside.end, inside.end, cap, shear)
  const body = path(...outside.start)
    .append(outside)
    .append(end.arc)
    .append(inside.reverse())
    .close()
  const sx = turn === 'left' ? -1 : 1,
    sy = turn === 'up' ? -1 : 1
  return {
    path: turn === 'right' ? body : body.scale(sx, sy),
    landmarks: {
      head: [0, high * sy],
      turn: [0, y * sy],
      floor: [center * sx, base * sy],
      tip: [end.point[0] * sx, end.point[1] * sy],
    },
  }
}
