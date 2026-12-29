import { path } from '../dist/index.js'
import { tip as joinTip } from './tip.mjs'
import { uprightEnd } from './ends.mjs'

// A loose entry above a counter. The span is measured to the center of
// the receiving stem. Either half can be used independently and both halves
// accept the same dimensions. Keep the upper tip clear of the opening.
export function freeArch(
  span,
  height,
  {
    weight,
    thin,
    roundness,
    aperture = 0,
    past = 10,
    spec,
    legacy = false,
    historicalEnd,
    turn = height * 0.62,
    tip = height * 0.884 + aperture * 0.38,
    start = (span * (legacy ? 17 : 28)) / 392,
    k = legacy ? 0.55 + (roundness - 1) * 0.25 : 0.57 + (roundness - 1) * 0.1,
    foot = 'right',
  },
) {
  const right = span + weight / 2
  const rail = span - weight / 2
  const center = right * 0.48
  const crown = height + past
  const stroke = Math.min(thin, height * 0.184)
  const high = crown - stroke
  const inset = stroke * (legacy ? 0.53 : 0.31)
  const terminal = tip - stroke * 0.78
  const base = (historicalEnd ?? uprightEnd(weight, 0, foot, spec)).reverse().translate(span, 0)
  if (
    !(
      start >= 0 &&
      start + inset < center &&
      center < rail &&
      turn < high &&
      turn > Math.max(base.start[1], base.end[1]) &&
      terminal > turn &&
      tip < crown &&
      stroke > 0 &&
      k > 0.25 &&
      k < 0.85
    )
  )
    throw Error('Leave room for the free entry between the foot, turn and crown')
  const ratio = (center * 0.4) / ((right - center) * k)
  const lift = legacy ? tip + height * 0.092 : crown - (crown - turn) * (1 - k) * ratio ** 2
  const entry = (rail - center) * k
  return path(start, tip)
    .cubic((span * 66) / 392, lift, center * 0.6, crown, center, crown)
    .cubic(center + (right - center) * k, crown, right, turn + (crown - turn) * k, right, turn)
    .line(...base.start)
    .append(base)
    .line(rail, turn)
    .cubic(rail, turn + (high - turn) * k, center + entry, high, center, high)
    .cubic(
      center - entry * 0.74,
      high,
      start + (span * (legacy ? 21 : 19)) / 392 + inset,
      high - (high - turn) * (1 - k) * 0.74 ** 2,
      start + inset,
      terminal,
    )
    .close()
    .anchor('tip', start, tip)
    .anchor('crown', center, crown)
    .anchor('turn', span, turn)
    .anchor('base', span, 0)
}

// An open bowl has two ends hidden in a stem. The inside and outside share
// a vertical tangent at the belly and horizontal tangents at the floor.
// Scale corrections by the available counter and the relative pen weight.
export function openBowl(
  span,
  height,
  {
    weight,
    thin,
    roundness,
    aperture = 0,
    past = 10,
    legacy = false,
    shoulder = height * 0.59 - aperture * 0.24,
    belly = height * 0.286,
    stretch = legacy ? 1.18 : 1.1,
    overlap = weight * 0.2,
    k,
  },
) {
  const rail = span - weight / 2
  const width = span / 392
  // The usable radius depends on the actual bowl, including the width
  // of its stem. Tall, compressed bowls need a shorter vertical handle.
  const compression = Math.max(0, 0.985 - (rail * 0.54) / (belly + past))
  const curve =
    k ?? (legacy ? 0.55 + (roundness - 1) * 0.25 : 0.552285 + (roundness - 1) * 0.022 - 0.08 * compression)
  const stroke = Math.min(thin, height * 0.184)
  const base = -past + stroke * 0.91
  const inside = shoulder - stroke * 0.87
  const left = weight * 0.97
  const low = Math.max(rail * 0.46, Math.min(rail * 0.54, belly + past))
  const end = rail + overlap
  if (
    !(
      height > 0 &&
      rail > left &&
      inside > belly &&
      belly > base &&
      base > -past &&
      curve > 0.25 &&
      curve < 0.85 &&
      overlap > 0 &&
      overlap < weight &&
      stretch > 0.5 &&
      stretch < 2 &&
      shoulder < height
    )
  )
    throw Error('Leave a positive counter, stem overlap and opening in the bowl')
  const lowerHandle = low * curve
  const joinHeight = (belly + past) * (1 - curve) * 0.82 ** 2 - past
  const innerLow = left + (rail - left) * (0.4 + 0.36 * Math.max(0, 1 - width))
  const innerReach = (innerLow - left) * curve
  const innerTop = inside - (inside - belly) * 0.27
  const innerBottom = belly - (belly - base) * curve
  const innerTurn = base + (belly - base) * (1 - curve) * 1.25 ** 2
  return path(end, shoulder)
    .cubic(
      (low - lowerHandle) * stretch,
      shoulder,
      0,
      belly + (belly + past) * curve * Math.sqrt(stretch),
      0,
      belly,
    )
    .cubic(0, belly - (belly + past) * curve, low - lowerHandle, -past, low, -past)
    .cubic(low + lowerHandle * 0.82, -past, rail - height * 0.044, joinHeight, end, height * 0.182)
    .line(end, height * 0.4)
    .line(rail, height * 0.4)
    .cubic(rail, innerTurn, innerLow + innerReach * 1.25, base, innerLow, base)
    .cubic(innerLow - innerReach, base, left, innerBottom, left, belly)
    .cubic(
      left,
      innerTop,
      left + (innerLow - innerReach - left) * ((innerTop - belly) / (belly - innerBottom)) ** 2,
      inside,
      end,
      inside,
    )
    .close()
    .anchor('shoulder', end, shoulder)
    .anchor('belly', 0, belly)
    .anchor('floor', low, -past)
    .anchor('base', span, 0)
}

// A free exit grows out of the same upright as a joined arch. Keep the
// outside crest and inside turn independent of the terminal treatment.
export function freeExit(
  span,
  height,
  {
    weight,
    thin,
    rail,
    spec,
    shear = 0,
    radius: outerRadius,
    cap = 'cut',
    past = 10,
    join = height * 0.42,
    entry = height * 0.618,
    turn = (height + past - thin + join) / 2,
    apex = (span * 220) / 272,
    inside = (span * 202) / 272,
    drop = 1,
    lean = 0.045,
    fullness = 0,
    innerPull,
  },
) {
  const crest = height + past
  const low = crest - thin
  const s = span / 272
  const rise = height * (0.972 + fullness * 0.12)
  const across = inside - (inside - rail) * (innerPull ?? 0.53)
  const flare = (spec?.reach ?? 0) * 0.39
  const depth = (8 + flare) * drop
  if (
    !(
      span > weight * 1.45 &&
      join > 0 &&
      entry > join &&
      entry < crest &&
      depth > 0 &&
      low > join + depth &&
      (innerPull === undefined || (innerPull > 0.2 && innerPull < 0.9))
    )
  )
    throw Error('Leave space for the two turns and terminal of the free arch')
  const start = path(0, join).line(0, entry)
  const begin = (x) => start.cubic(weight * 0.39, rise, x * (0.52 - fullness * 0.18), crest, x, crest)
  let tip
  if (cap === 'round') {
    // Draw the two sides of a circular shoulder to the same angle and
    // finish on their common normal. Undo the slant across both arcs so
    // the exposed cap and the joins stay tangent in the final drawing.
    const r = outerRadius ?? Math.max((thin + span) / 2, thin + Math.max(span * 0.28, thin * 0.78))
    const radius = r - thin * 0.5
    if (!(r > thin && depth < radius)) throw Error('Give the rounded arch a larger radius or a shallower drop')
    const c = 1 - depth / radius,
      sine = Math.sqrt(1 - c * c)
    const k = ((4 / 3) * sine) / (1 + c + Math.sqrt(2 + 2 * c))
    const off = radius * sine + thin / 2
    apex = Math.max(span * 0.6, span - off)
    inside = apex + shear * thin
    if (!(inside > rail)) throw Error('Leave space inside the rounded arch')
    function arc(x, y, r) {
      const shift = r * (1 - c)
      const u = x + r * sine + shear * shift,
        v = y - shift
      return path(x, y)
        .cubic(x + k * r, y, u - k * r * (c + shear * sine), v + k * r * sine, u, v)
        .open()
    }
    const a = arc(apex, crest, r),
      b = arc(inside, low, r - thin)
    const { arc: end, point } = joinTip(b.end, a.end, 'round', shear)
    const gain = (1 - c - sine * k) / (k * k)
    const left = Math.min(apex * 0.44, Math.sqrt(((crest - entry) * r) / gain) * 0.84)
    const right = Math.min(
      (inside - rail) * 0.55,
      Math.sqrt(((low - join) * (r - thin)) / gain) * (innerPull ?? 0.69),
    )
    const y = crest - (gain * left ** 2) / r
    const t = low - (gain * right ** 2) / (r - thin)
    return start
      .cubic(weight * 0.39, y, apex - left, crest, apex, crest)
      .append(a)
      .append(end.reverse())
      .append(b.reverse())
      .cubic(inside - right, low, rail, t, rail, join)
      .close()
      .anchor('join', rail, join)
      .anchor('crest', apex, crest)
      .anchor('counter', inside, low)
      .anchor('tip', ...point)
  } else {
    if (
      !(
        rise > entry &&
        rise < crest &&
        turn > join &&
        turn < low - depth &&
        apex > rail &&
        apex < span &&
        inside > across &&
        inside < apex &&
        Math.abs(lean) < 0.5
      )
    )
      throw Error('Keep the turn below the free arch and the tip beyond its crest')
    begin(apex)
    const head = span,
      tooth = head - thin * (cap === 'beak' ? lean + 0.27 : lean)
    const extra = cap === 'beak' ? thin * 0.18 : 0
    const forward = ((span - apex) * 20) / 52
    const fall = (crest - rise) * (forward / (apex * (0.48 + fullness * 0.18))) ** 2
    const back = Math.min(
      (inside - across) * Math.sqrt(((depth + extra) * 0.44) / (low - turn)),
      cap === 'beak' ? (tooth - inside) * 0.32 : apex - inside,
    )
    const returnDrop = (low - turn) * (back / (inside - across)) ** 2
    if (!(tooth > inside && back > 0)) throw Error('Keep the cut beyond the inner arch')
    start
      .cubic(apex + forward, crest, head - 15 * s, crest - fall, head, crest - 4)
      .line(tooth, low - depth - extra)
    const handle = cap === 'beak' ? tooth - (tooth - inside) * 0.06 : span - 24 * s
    if (!(handle > inside && handle < tooth)) throw Error('Leave room for the free tip to turn back')
    start.cubic(handle, low - returnDrop, inside + back, low, inside, low)
    tip = [tooth, low - depth - extra]
  }
  return start
    .cubic(across, low, rail, turn, rail, join)
    .close()
    .anchor('join', rail, join)
    .anchor('crest', apex, crest)
    .anchor('counter', inside, low)
    .anchor('tip', ...tip)
}

// Stop at a pair of horizontal tangents so a separately drawn terminal
// can land on both. Here x=0 is the visible rail, x<0 overlaps its ink.
export function bareExit(
  span,
  height,
  {
    thin,
    past = 0,
    inside = span * 0.75,
    entry = height * 0.62,
    join = height * 0.47,
    overlap = thin * 0.12,
    approach = span * 0.15,
    rise = height * 0.83,
    pull = span * 0.5,
    innerPull = 0.475,
    turn = (height + past - thin + join) / 2,
  },
) {
  const crest = height + past,
    low = crest - thin
  if (
    !(
      span > 0 &&
      inside > 0 &&
      inside <= span &&
      overlap >= 0 &&
      entry > join &&
      entry < rise &&
      rise <= crest &&
      pull > 0 &&
      pull < span &&
      approach >= -overlap &&
      approach < pull &&
      turn > join &&
      turn < low &&
      innerPull > 0 &&
      innerPull < 1
    )
  )
    throw Error('Leave room for the two turns and a positive landing on a bare arch')
  const out = path(-overlap, entry)
    .cubic(approach, rise, pull, crest, span, crest)
    .line(inside, low)
    .cubic(inside * (1 - innerPull), low, 0, turn, 0, join)
  if (overlap) out.line(-overlap, join)
  return out
    .close()
    .anchor('crest', span, crest)
    .anchor('counter', inside, low)
    .anchor('entry', -overlap, entry)
    .anchor('join', 0, join)
}
