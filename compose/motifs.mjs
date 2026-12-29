import { path, oval } from '../dist/index.js'
import { upright, bracketProfile } from './ends.mjs'
import { fitTurns } from './turns.mjs'
export const motifs = ['split', 'slab', 'wedge', 'ball', 'beak', 'ornamental']
const item = (shape, cut = false) => ({ k: [], path: shape, cut })
const append = (p, edges) => {
  for (const e of edges) p.cubic(...e.slice(1).flat())
  return p
}
const bend = (p, knots, budget) => append(p, fitTurns(knots, budget))

// A common edge treatment, from left to right. Flip the sign of the
// depth to turn a recess into a projecting finial.
function edge(p, x, y, r, d, form) {
  if (form === 'beak') return p.line(x + r, y + d).line(x + r, y)
  if (form === 'wedge') return p.line(x, y + d).line(x + r, y)
  if (form === 'split' || form === 'ornamental')
    return p
      .cubic(x - r * 0.58, y, x - r * 0.25, y + 0.22 * d, x, y + d)
      .cubic(x + r * 0.25, y + 0.22 * d, x + r * 0.58, y, x + r, y)
  return p.line(x + r, y)
}
export function ornament(kind, args, { w, h, x, form, reach, lip, rise, depth, side, tension, past }) {
  const r = w / 2,
    b = r + reach
  if (!(reach > 0 && rise > 0 && lip > 0 && depth >= 0 && depth < lip))
    throw Error('Keep the notch shallower than the lip')
  const spec = {
    cup: 0,
    reach,
    lip,
    rise,
    profile: bracketProfile(form === 'slab' ? 'slab' : form === 'wedge' ? 'wedge' : 'smooth', tension),
  }
  if (kind === 'finial') {
    if (form === 'ball' && side === 'both') {
      const radius = r + reach * 0.55
      return { parts: [item(oval(0, radius, radius, radius))] }
    }
    const body = upright(w, 0, lip + rise + w * 0.44, side, 'none', spec)
    const parts = [item(body)]
    if (side === 'both' && form === 'split' && depth) {
      const cutter = edge(path(-b, 0), 0, 0, b, depth, form).line(b, -lip).line(-b, -lip).close()
      parts.push(item(cutter, true))
    }
    if (form === 'beak' || form === 'ornamental') {
      const left = side === 'right' ? 0 : -b,
        right = side === 'left' ? 0 : b
      const shape =
        form === 'beak'
          ? path(left, lip).line(left, 0).line(right, -depth).line(right, lip)
          : edge(path(left, 0), (left + right) / 2, 0, (right - left) / 2, -depth, form)
              .line(right, lip)
              .line(left, lip)
      parts.push(item(shape.close()))
    }
    return { parts }
  }
  if (kind === 'pennant') {
    const top = args[0] ?? x,
      drop = lip * 0.65,
      base = top - drop - lip * 0.9
    const turn = spec.profile(reach, rise).scale(1, -1).translate(-b, base)
    return item(
      path(r, base)
        .line(r, top + past)
        .cubic(r - reach, top - past * 2, -r * 0.76, top - drop, -b, top - drop)
        .line(-b, base)
        .append(turn)
        .line(r, base - rise)
        .close(),
    )
  }
  const [span, level] = args
  if (!(span > 0)) throw Error('Use a positive span')
  if (kind === 'beam') {
    const y = level ?? x / 2,
      t = h * 0.53,
      amplitude = form === 'slab' ? 0 : depth * 1.15
    const p = path(0, y - t)
    edge(p, span / 2, y - t, span / 2, -amplitude, form)
    p.line(span, y + t)
    const other = edge(path(0, y + t), span / 2, y + t, span / 2, amplitude, form)
      .open()
      .reverse()
    return item(p.append(other).close())
  }
  // Two inclined strokes. The tangent from each bracket meets the lip at
  // the intersection of the inclined rail and the horizontal landing.
  const height = level ?? x,
    top = height + past * 0.6,
    y = top - lip,
    base = -past / 2
  const mid = span / 2,
    half = h * 0.68,
    tip = height * 0.21
  if (span < 1.8 * w || height < lip * 3) throw Error('Leave room for two diagonal arms')
  const p = path(-b, top),
    small = h / 2 + reach
  edge(p, 0, top, b, -depth, form)
  p.line(b, y)
  // Map the same smooth bracket into the two local tangent directions.
  // Land on the inclined rail with three collinear controls.
  const bracket = (cx, cy, ex, ey, reverse = false) => {
    const [sx, sy] = last
    const pts = [
      [0, 0],
      [0.496, 0],
      [0.748, 0.3],
      [0.874, 0.525],
      [1, 0.75],
      [1, 0.9],
      [1, 1],
    ]
    if (reverse) pts.reverse()
    const Q = ([s, t]) =>
      reverse
        ? [ex + (cx - ex) * s + (sx - cx) * t, ey + (cy - ey) * s + (sy - cy) * t]
        : [sx + (cx - sx) * s + (ex - cx) * t, sy + (cy - sy) * s + (ey - cy) * t]
    p.cubic(...pts.slice(1, 4).flatMap(Q)).cubic(...pts.slice(4).flatMap(Q))
  }
  let last = [b, y]
  const landing = (a, c, y0, y1) => a + ((c - a) * (y1 - y0)) / (y1 - tip)
  const a = r * 0.85,
    c = span - h * 0.86,
    k = (y - tip) * 0.23
  const left = landing(a, mid, y - k, y),
    right = landing(c, mid, y - k, y)
  bracket(a, y, left, y - k)
  p.line(mid, tip).line(right, y - k)
  last = [right, y - k]
  bracket(c, y, span - small, y, true)
  p.line(span - small, top)
  edge(p, span, top, small, -depth, form)
  p.line(span + small, y)
  const outside = (a, c) => a + ((c - a) * k) / (y - base)
  const A = span + h * 0.68,
    B = -r * 0.76,
    L = mid - half,
    R = mid + half
  last = [span + small, y]
  bracket(A, y, outside(A, R), y - k)
  p.line(R, base)
    .line(L, base)
    .line(outside(B, L), y - k)
  last = [outside(B, L), y - k]
  bracket(B, y, -b, y, true)
  return item(p.close())
}

// Counter and body stay separate through the Boolean stage.
export function eye(span, height, { w, h, past, bar, opening, budget }) {
  const left = w * 1.05,
    right = span - w,
    mid = span * 0.52,
    top = height + past,
    bottom = -past
  const deck = bar + h * 0.9,
    roof = top - h * 0.94
  if (!(left < mid && mid < right && deck < roof && bar > bottom + h && opening < height * 0.7))
    throw Error('Leave space inside the eye')
  const p = path(span, bar).line(left, bar)
  bend(
    p,
    [
      [left, bar, -90],
      [span * 0.57, bottom + h, 0],
      [span - h * 0.85, opening, 56],
    ],
    budget,
  )
  p.line(span, opening - h * 0.52)
  bend(
    p,
    [
      [span, opening - h * 0.52, -120],
      [span * 0.535, bottom, 180],
      [0, height * 0.5, 90],
      [mid, top, 0],
      [span, bar, -90],
    ],
    budget,
  )
  const cut = path(left, deck)
  bend(
    cut,
    [
      [left, deck, 90],
      [mid, roof, 0],
      [right, deck, -90],
    ],
    budget,
  )
  return { parts: [item(p.close()), item(cut.close(), true)] }
}

// One sweep runs from a terminal through the spine to the opposite bowl.
// The second reverses the construction in a slightly different optical box.
export function scroll(span, height, { w, h, past, budget, tilt }) {
  const t = h * 0.91,
    top = height + past,
    base = -past,
    weight = w * 0.81
  if (!(weight < span * 0.4 && height > 4 * t)) throw Error('Leave space inside the scroll')
  const p = path(span * 0.92, top - h * 0.1)
  function half(flip) {
    const point = (a, b) => (flip ? [span - a, height - b] : [a, b])
    const mark = (a, b, theta) => [...point(a, b), theta + (flip ? 180 : 0)]
    const offset = flip ? w * 0.08 : 0
    const peak = span * (flip ? 0.48 : 0.49),
      y = height * (flip ? 0.72 : 0.745)
    const outer = span - offset,
      wall = weight + offset * 0.45 + w * 0.045
    const bar = span * 0.92 - t * 0.94
    p.line(...point(span * 0.92, height * 0.67)).line(...point(bar, height * 0.67))
    bend(
      p,
      [
        mark(bar, height * 0.67, 100),
        mark(peak, top - t, 180),
        mark(wall, y + height * 0.035, 270),
        [...mark(span * 0.54, height * 0.5 + weight * 0.55, -tilt), true],
        mark(outer, height - y, -90),
        mark(span * 0.51, base, 180),
        mark(span * 0.195, base + t * 0.48, 158),
      ],
      budget,
    )
    p.line(...point(span * 0.08, base + h * 0.1))
  }
  half(false)
  half(true)
  return item(p.close())
}
