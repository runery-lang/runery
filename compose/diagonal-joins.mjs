import { band, path, serif } from '../dist/index.js'
import { stem } from './parts.mjs'
import { tip as joinTip } from './tip.mjs'

// Extend v's rising arm through the baseline. Build both sides of the
// descending hook from the actual rails to keep that junction seamless.
export function diagonalReturn({
  side,
  height,
  weight,
  thin,
  rim,
  width,
  descender = 210,
  exit = 101 * width,
  lift = 0.19,
  cut = 0.13,
  rounding = 'cut',
  shear = 0,
}) {
  const rails = band([side, 0], [2 * side, height], weight)
  const cap = rim
    ? serif(rails, { ...rim, y: height, end: 'top' })
    : path(...rails.left.at(height))
        .line(...rails.right.at(height))
        .open()
  const slope = side / height
  const turn = -20
  const end = -descender - 5
  const thickness = thin * 0.93
  const tip = side - slope * (-end - thickness / 2) - exit - 0.56 * weight

  const rounded = rounding === 'round'
  const angle = Math.atan2(lift, 1 - shear * lift)
  const dx = (thickness * (Math.sin(angle) - shear * Math.cos(angle))) / 2
  const dy = (thickness * Math.cos(angle)) / 2
  function arc(rail, inner) {
    const [start] = rail.at(turn)
    const base = end + (inner ? thickness : 0)
    const x = rounded ? tip + (thickness * cut) / 2 + (inner ? dx : -dx) : tip + (inner ? thickness * cut : 0)
    const fall = turn - base
    const reach = (start - x - slope * fall) * (inner ? 0.58 : 0.73)
    const drop = fall * (inner ? 0.84 : 0.75)
    const rise = reach * lift
    const y = rounded ? end + thickness / 2 + lift * exit * 0.43 + (inner ? dy : -dy) : base + 0.56 * rise
    return path(start, turn)
      .cubic(start - slope * drop, turn - drop, x + reach, y - rise, x, y)
      .open()
  }
  const outer = arc(rails.right, false)
  const inner = arc(rails.left, true)
  const terminal = joinTip(inner.end, outer.end, rounding, shear)
  return path(...cap.start)
    .append(cap)
    .line(...outer.start)
    .append(outer)
    .append(terminal.arc.reverse())
    .append(inner.reverse())
    .close()
    .anchor('tip', ...terminal.point)
}

// K and k are constructed at their own size. A horizontal cut across a
// diagonal is wider than the upright. End the rise on a vertical cut
// inside the stem and tuck the top of the leg inside the rising stroke.
export function branchingArms({ height, join, fork, top, bottom, weight, upstroke=weight, shear = 0, rim }) {
  if (!(top > 0 && height > fork && fork > join && join > 0 && weight > 0))
    throw Error('A branch needs a rising arm with the crossing between its start and top')
  const head = (rails, end, y) =>
    rim
      ? serif(rails, { ...rim, end, y })
      : path(...rails.left.at(y))
          .line(...rails.right.at(y))
          .open()
  const axis = top / (height - join)
  const upperWeight = projectedWeight(upstroke, axis, shear)
  const reach = 0.5 * upperWeight * Math.hypot(1, axis)
  const rising = band([0, join], [top, height], upperWeight)
  const high = head(rising, 'top', height)
  const arm = path(0, join + reach / axis)
    .line(...high.start)
    .append(high)
    .line(0, join - reach / axis)
    .close()
  const crossing = axis * (fork - join)
  if (bottom <= crossing) throw Error('The lower branch must project past the crossing')
  const slope = (bottom - crossing) / fork
  const lowerWeight = projectedWeight(weight, -slope, shear)
  const falling = band([bottom, 0], [crossing, fork], lowerWeight)
  const extra = Math.max(0, (0.5 * lowerWeight * Math.hypot(1, slope) - reach + 2) / (slope + axis))
  const low = head(falling, 'bottom', 0)
  // On a backslant the fall may be wider than the rising arm. Its two
  // corners then need opposite offsets to land inside the receiving rails.
  const leg = path(...low.start)
    .append(low)
    .line(...falling.right.at(fork + extra))
    .line(...falling.left.at(fork - extra))
    .close()
  return { arm, leg, crossing }
}

// The language shears completed paths. A stroke whose center moves dx
// per unit of rise must have this normal weight *before* the shear to
// have the requested thickness on the final page.
export const projectedWeight = (weight, dx, shear) => (weight * Math.hypot(1, dx + shear)) / Math.hypot(1, dx)

// The two arms have different horizontal spans once compensated. Place
// the outside left edge at the exact corner of the rising arm. Trim the
// hidden corner inside the rising stroke before uniting the two shapes.
export function descendingArm({ side, height, left, right, rim }) {
  const slope = side / height
  const offset = ((left - right) * Math.hypot(1, slope)) / 2
  const rails = band([side + offset, 0], [offset, height], left)
  const top = rim
    ? serif(rails, { ...rim, y: height, end: 'top' })
    : path(...rails.left.at(height))
        .line(...rails.right.at(height))
        .open()
  const trim = offset > 0 ? (offset + 1) / slope : 0
  return path(...rails.left.at(0))
    .line(...top.start)
    .append(top)
    .line(...rails.right.at(trim))
    .close()
}

// Fork arms land exactly on the upright's two outside edges. An oblique
// changes their normal thicknesses by different amounts. Solve the two
// slopes against the same target pressure before fitting their heads.
export function forkArm(spread, joint, { top, stem, pressure, upstroke=pressure, shear, side, rim }) {
  const rise = top - joint
  if (!(spread > stem * 0.55 && rise > pressure * 1.45 && pressure > 0 && pressure < rise))
    throw Error('Give the fork enough height and spread for the two arms')
  const half = stem / 2
  function arm(sign, pressure) {
    // Let a be the unsigned slope dx/dy. The projected horizontal width is
    // pressure * hypot(1,a+sign*shear). Half lies outside the center line.
    let a = spread / rise
    for (let i = 0; i < 12; i++) a = (spread - half + 0.5 * pressure * Math.hypot(1, a + sign * shear)) / rise
    const span = pressure * Math.hypot(1, a + sign * shear)
    const x = sign * (half - span / 2)
    const rails = band([x, joint], [sign * spread, top], span / Math.hypot(1, a))
    return { sign, rails, span, a }
  }
  const left = arm(-1,pressure),
    right = arm(1,upstroke)
  const height = (left.span + right.span - stem) / (left.a + right.a)
  const crown = joint + height
  const cross = half - right.span + right.a * height
  if (!(height > 4 && crown < top - (rim ? rim.lip + rim.rise : 0)))
    throw Error('Keep the fork opening clear of the end brackets')
  const { sign, span, rails } = side === 'left' ? left : right
  const foot = [sign * half, joint]
  const head = rim
    ? serif(rails, {
        ...rim,
        reach: rim.reach + (Math.max(left.span, right.span) - span) / 2,
        y: top,
        end: 'top',
      })
    : path(...rails.left.at(top))
        .line(...rails.right.at(top))
        .open()
  // Stop the inside edge just inside its opposite arm. The overlap avoids
  // an accidental hairline at a butt joint in a rounded or tilted outline.
  const inner = (sign === -1 ? rails.right : rails.left).at(crown - Math.min(6, height * 0.2))
  const start = sign === -1 ? foot : inner
  const shape = path(...start)
    .line(...head.start)
    .append(head)
    .line(...(sign === -1 ? inner : foot))
    .line(0, joint)
    .close()
  return {
    path: shape,
    landmarks: { base: [0, joint], rail: foot, crotch: [cross, crown], tip: [sign * spread, top] },
  }
}

// A brace lands between two uprights. A second height folds it back up
// through a shared vertex. Solve horizontal spans AFTER shear, keeping the
// cut inside the receiving upright even on a light or backslanted arm.
export function brace(span, vertex, { base, top, rail, pressure, shear }) {
  const dy = top - (vertex ?? base),
    folded = vertex !== undefined
  if (!(span > rail * 4 && dy > pressure * 1.7 && pressure > 0))
    throw Error('Leave enough room between the posts and above the vertex')
  const fit = (width) => 2 + Math.hypot(rail - width / 2, 2) - width / 2
  // The expression is 2 + a smoothed max(-rail, rail-width).
  // Keep the cap end inside the post with a little overlap on either side.
  if (!folded) {
    let width = pressure
    for (let i = 0; i < 16; i++) width = pressure * Math.hypot(1, shear - (span - 2 * fit(width) - width) / dy)
    const x = fit(width),
      end = span - x
    const stroke = path(x, top)
      .line(x + width, top)
      .line(end, base)
      .line(end - width, base)
      .close()
    return { path: stroke, k: [], landmarks: { start: [x + width / 2, top], end: [end - width / 2, base] } }
  }
  let left = pressure,
    right = pressure
  function geometry() {
    const valley = (left + right) / 2
    const x = (span - valley) / 2
    return { x, fall: (x - fit(left)) / dy, rise: (x - fit(right)) / dy }
  }
  for (let i = 0; i < 12; i++) {
    const { fall, rise } = geometry()
    left = pressure * Math.hypot(1, shear - fall)
    right = pressure * Math.hypot(1, shear + rise)
  }
  const { x, fall, rise } = geometry()
  const height = (left + right) / (2 * (fall + rise))
  if (!(x > rail && fall > 0 && rise > 0 && height < dy)) throw Error('Give the folded brace more room to open')
  const marks = { vertex: [span / 2, vertex], crotch: [x + left - fall * height, vertex + height] }
  function half(name, w, slope, flip) {
    const point = (u, v) => [flip ? span - u : u, v]
    // The two inner rails cross before the common horizontal cut.
    // Tuck the rest of each rail inside its partner, preserving a single
    // flat without adding tiny collinear pieces to the finished outline.
    const start = fit(w)
    const inside = height * 0.62
    const outline = path(...point(start, top))
      .line(...point(start + w, top))
      .line(...point(x + w - inside * slope, vertex + inside))
      .line(...point(span - x, vertex))
      .line(...point(x, vertex))
      .close()
    return { name, k: [], path: outline, landmarks: { ...marks, tip: point(start + w / 2, top) } }
  }
  return { parts: [half('down', left, fall, false), half('up', right, rise, true)] }
}

// Both arms are fitted in the finished writing angle. Keep their pressure,
// inside notch and top spans together even when drawing just one arm.
// The right arm can continue past the vertex as a straight or curved tail.
export function chevron(
  spread,
  height,
  {
    pressure,
    upstroke=pressure,
    thin,
    shear,
    rim,
    side = 'both',
    tail = 'none',
    depth = 210,
    exit = (spread * 101) / 209,
    lift = 0.19,
    cut = 0.13,
    cap = 'cut',
  },
) {
  if (!(spread > 0 && pressure > 0 && height > pressure * 1.6 && thin > 0))
    throw Error('Give the chevron positive arm pressure and enough height')
  const slope = spread / height
  const a = projectedWeight(pressure, -slope, shear)
  const b = projectedWeight(upstroke, slope, shear)
  const span = Math.max(a, b) * Math.hypot(1, slope)
  if (2 * spread <= span + 2 * (rim?.reach ?? 0)) throw Error('Separate the two chevron heads')
  if (tail !== 'none' && !(depth > thin + 24)) throw Error('Leave depth for the chevron tail')
  if (tail === 'swept' && !(exit > 0 && lift >= 0 && lift <= 1 && Math.abs(cut) < 0.75))
    throw Error('Check the exit, lift and cut of the chevron tail')
  const head = (weight) => rim && { ...rim, reach: rim.reach + (span - weight * Math.hypot(1, slope)) / 2 }
  function make(name) {
    const left = name === 'left'
    const offset = ((a - b) * Math.hypot(1, slope)) / 2
    const top = [left ? offset : 2 * spread, height]
    const vertex = [spread + (left ? offset : 0), 0]
    const landmarks = { head: top, vertex }
    let ink
    if (left) {
      ink = descendingArm({ side: spread, height, left: a, right: b, rim: head(a) })
    } else if (tail === 'swept') {
      ink = diagonalReturn({
        side: spread,
        height,
        weight: b,
        thin,
        rim: head(b),
        descender: depth,
        exit,
        lift,
        cut,
        rounding: cap,
        shear,
      })
      landmarks.tip = ink.anchors.tip
    } else {
      const tip = tail === 'straight' ? [spread - slope * depth, -depth] : vertex
      ink = stem(tip, top, b, { top: head(b), bottom: tail === 'straight' ? head(b) : undefined })
      if (tail === 'straight') landmarks.tip = tip
    }
    return { name, k: [], path: ink, landmarks }
  }
  return side === 'both' ? { parts: [make('left'), make('right')] } : make(side)
}
