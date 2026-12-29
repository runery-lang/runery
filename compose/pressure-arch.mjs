import { path } from '../dist/index.js'

// Local x=0 lies on the inside edge of the entering stem. Span is the
// clear distance to the second stem. The arch includes its own return stem
// so the join and its tangents remain controllable after a flip or turn.
export function pressureArch(
  span,
  crest,
  {
    weight = 80,
    thin = 28,
    join = crest * 0.665,
    turn = crest * 0.61,
    k = 0.55,
    apex = span * 0.545 + weight * 0.19,
    inside = span * 0.552,
    approach = 0.165,
    opening = join - 2 * thin - 0.138 * crest,
    overlap = Math.min(8, weight * 0.125),
    foot = 0,
  } = {},
) {
  const values = [span, crest, weight, thin, join, turn, k, apex, inside, approach, opening, overlap, foot]
  if (!values.every(Number.isFinite)) throw Error('Use finite shoulder dimensions')
  const inner = crest - thin
  const right = span + weight
  if (!(span > 0 && weight > 0 && thin > 0 && crest > foot && overlap >= 0))
    throw Error('Give the shoulder a positive span, weight and thin stroke with the crest above the foot')
  if (
    !(k > 0 && k < 1 && approach > 0 && approach < 1 && inside > 0 && inside < span && apex > 0 && apex < right)
  )
    throw Error('Keep both shoulder apices within their spans and use fractions between zero and one')
  const entry = join - 2 * overlap
  if (!(opening >= foot && entry > opening && join < crest && turn > foot && turn < inner && opening < inner))
    throw Error('Leave room for the shoulder counter between the foot, opening, join and crest')
  // Match curvature at the horizontal crest. Its magnitude is proportional
  // to the vertical rise divided by the square of the horizontal handle.
  const rise = join + (crest - join) * 0.56
  const ratio = Math.sqrt((crest - rise) / ((crest - turn) * (1 - k)))
  const handle = Math.sqrt(k * apex * (k * (right - apex)) * ratio)
  return path(-overlap, entry)
    .cubic(apex * approach, rise, apex - handle, crest, apex, crest)
    .cubic(apex + handle / ratio, crest, right, turn + (crest - turn) * k, right, turn)
    .line(right, foot)
    .line(span, foot)
    .line(span, turn)
    .cubic(span, turn + (inner - turn) * k, inside + (span - inside) * k * 0.91, inner, inside, inner)
    .cubic(inside * (1 - k), inner, 0, opening + (inner - opening) * k, 0, opening)
    .line(-overlap, opening)
    .close()
    .anchor('entry', -overlap, entry)
    .anchor('crest', apex, crest)
    .anchor('counter', inside, inner)
    .anchor('turn', right, turn)
    .anchor('foot', span + weight / 2, foot)
    .anchor('opening', 0, opening)
}

// In a high-contrast shoulder the two crowns are offset horizontally.
// The fine stroke enters at the inside edge of a post. Its counterpart
// turns vertically as it approaches the other post. This is the same
// construction through a half turn for a returning u.
export function fineShoulder(
  span,
  crest,
  {
    weight,
    thin,
    returning = false,
    fullness = 0,
    foot = 0,
    join = (crest * (returning ? 321 : 337)) / 481,
    turn = (crest * (returning ? 328 : 350)) / 481,
    opening = (crest * (returning ? 219 : 231)) / 481,
    overlap = Math.min(8, weight * 0.15),
    apex = (span + weight) * ((returning ? 167 : 166) / 294 + fullness * 0.112),
    inside = span * (0.64 + fullness * 0.24),
    innerTurn = (crest * (returning ? 359 : 353)) / 481,
    approach = 24 / 294,
    k = 1,
  },
) {
  const right = span + weight,
    inner = crest - thin
  if (
    !(
      span > 0 &&
      weight > 0 &&
      thin > 0 &&
      overlap >= 0 &&
      approach > 0 &&
      approach < 0.5 &&
      k > 0.6 &&
      k < 1.35
    )
  )
    throw Error('Give the fine shoulder positive dimensions and a moderate approach and tension')
  if (
    !(
      inside > 0 &&
      inside < span &&
      apex > inside &&
      apex < right &&
      foot >= 0 &&
      opening > foot &&
      opening < join &&
      join < crest &&
      turn > foot &&
      turn < crest &&
      innerTurn > foot &&
      innerTurn < inner
    )
  )
    throw Error('Keep the two fine shoulder turns above the foot and inside their spans')

  // At either crest the squared horizontal handle ratio must equal
  // the normal distance ratio. Solve once in the upright writing frame.
  const outerRise = (crest - join) * (returning ? 66 / 160 : 56 / 144)
  const outerDrop = (crest - turn) * (returning ? 1 - (66 / 153) * (78 / 86) ** 2 : 52 / 131)
  const left = apex * (returning ? 86 / 167 : 82 / 166) * k
  const across = left * Math.sqrt(outerDrop / outerRise)
  const innerRise = (inner - opening) * (returning ? 96 / 236 : 95 / 224)
  const wide = Math.min(0.045, Math.max(0, right / crest - 0.68) * 0.92)
  const last = (((span - inside) * (returning ? 44 : 43)) / 72) * k * (1 - wide)
  // As a full crown moves toward the returning upright its short half
  // can turn into a sharp elbow. Limit the longer horizontal handle so
  // the other side still has room for a smooth vertical tangent.
  const first = Math.min(
    ((inside * (returning ? 75 : 80)) / 128) * k,
    last * Math.sqrt(innerRise / ((inner - innerTurn) * (returning ? 0.33 : 0.28))),
  )
  const innerDrop = innerRise * (last / first) ** 2
  if (
    !(
      inside > first &&
      last < span - inside &&
      innerDrop < inner - innerTurn &&
      across < right - apex &&
      left < apex
    )
  )
    throw Error('The fine shoulder needs more room to turn. Reduce fullness or k')
  return path(0, join)
    .cubic(right * approach, crest - outerRise, apex - left, crest, apex, crest)
    .cubic(apex + across, crest, right, crest - outerDrop, right, turn)
    .line(right, foot)
    .line(span, foot)
    .line(span, innerTurn)
    .cubic(span, inner - innerDrop, inside + last, inner, inside, inner)
    .cubic(inside - first, inner, 0, inner - innerRise, 0, opening)
    .line(-overlap, opening)
    .line(-overlap, join)
    .close()
    .anchor('entry', 0, join)
    .anchor('crest', apex, crest)
    .anchor('counter', inside, inner)
    .anchor('turn', right, turn)
    .anchor('foot', span + weight / 2, foot)
    .anchor('opening', 0, opening)
}
