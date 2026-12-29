// The two original ones have different stem compensation and overshoot.
// Keep a section of that drawing as the master for either new ending.
const form = (label, choices, description) =>
  Object.freeze({ label, group: 'Figures', default: 'original', choices: Object.freeze(choices), description })
const scale = (label, min, max, dependsOn, when, description) =>
  Object.freeze({
    label,
    group: 'Figures',
    default: 1,
    min,
    max,
    step: 0.01,
    description,
    dependsOn,
    when: Object.freeze(when),
  })

const flags = ['diagonal', 'curved', 'shelf']
const feet = ['slab', 'flare', 'bracketed']

export const figureOneControls = Object.freeze({
  oneFlag: form(
    '1 flag',
    ['original', ...flags],
    'Keep the drawn entry or choose a rising stroke, curved flag or horizontal shelf.',
  ),
  oneFlagReach: scale(
    '1 flag reach',
    0.72,
    1.35,
    'oneFlag',
    flags,
    'Scale the projection to the left of the upright.',
  ),
  oneFlagDrop: scale(
    '1 flag drop',
    0.68,
    1.4,
    'oneFlag',
    ['diagonal', 'curved'],
    'Set how far below the crown the entry starts.',
  ),
  oneFoot: form(
    '1 foot',
    ['original', 'bare', ...feet],
    'Keep the drawn base, strip it to the upright or choose an independent serif.',
  ),
  oneFootReach: scale(
    '1 foot reach',
    0.68,
    1.34,
    'oneFoot',
    feet,
    'Extend both sides of the foot beyond the upright.',
  ),
  oneFootWeight: scale(
    '1 foot weight',
    0.76,
    1.35,
    'oneFoot',
    feet,
    'Scale the exposed edge thickness of the foot.',
  ),
})

const n = (x) => +x.toFixed(6)

// Cut the free end normal to the finished inclined stroke. Bring that
// offset back into drawing coordinates before the language applies slant.
const diagonal = [
  '_oneDiagonal: params rail=$thick projection=135 descent=142 pressure=$thin crest=$cap',
  'let lean=$(tan(slant)) ledge=$(rail*.58) run=$(projection+ledge) bevel=$((rail-ledge)*smoothMax(lean,0,.04)/(1+lean*lean))',
  'let angle=$(atan2(descent,run+lean*descent)) dy=$(pressure*cos(angle)) dx=$(pressure*sin(angle)+lean*dy)',
  'let join=$(crest-dy-(ledge+dx)*descent/run) tip=$(crest-descent) low=$(cap*.42)',
  'ink=fill 0,$low $rail,$low $rail,$(crest-bevel) $ledge,$crest $(-projection),$tip:tip $(dx-projection),$(tip-dy) 0,$join:join',
].join('; ')

const rail = '$(&shaft[row50%].thickness)'
const center = '$(&shaft[row50%].x)'

function flag(form, p, params) {
  const shelf = form === 'shelf'
  const projection = shelf ? 99 : form === 'curved' ? 117 : 140
  params.push('projection=' + n(projection * p.width * (p.oneFlagReach ?? 1)))
  if (!shelf) {
    const drop = p.oneFlagDrop ?? 1
    // Preserve a substantial turn between the crown and the upper edge
    // of a flag as a wide, inclined upright brings their tangents closer together.
    const depth =
      form === 'curved'
        ? '(thick*.79+projection*.075)/(1.2-tan(slant))+cap*' + n(0.093 * (drop - 0.6))
        : 'cap*' + n(0.236 * drop)
    params.push('descent=$(' + depth + ')')
  }
  if (form === 'diagonal') {
    return (
      '_oneDiagonal(rail=' +
      rail +
      ',projection=$projection,descent=$descent,pressure=$(thin*.79+thick*.11),crest=$(cap+5)) pin $(&shaft[row50%].thickness/2),0 at ' +
      center +
      ',0'
    )
  }
  const style = shelf
    ? 'top=straight,drop=0,rise=$(thick*.22),lip=$(thin*.85+thick*.18)'
    : 'top=curved,drop=$descent,rise=$(14+thick*.128),lip=$(thin*.85+thick*.05),u=.76,v=.72'
  const top = shelf ? 'cap' : 'cap+8+descent*.18'
  return (
    'flag(' +
    rail +
    ',$projection,' +
    style +
    ',depth=$(' +
    top +
    '-cap*.42))' +
    (shelf ? '' : ' below=$(-descent*.18)') +
    ' pin stem at ' +
    center +
    ',$(cap*.42)'
  )
}

function foot(form, p, params, familyReach) {
  const pin = ' pin 0,0 at ' + center + ',0'
  const upright = 'post(0,$(cap*.58),weight=' + rail + ',head=none'
  if (form === 'bare') return upright + ',foot=none)' + pin
  const flare = form === 'flare'
  const slab = form === 'slab'
  const projection = (flare ? 75 : slab ? 111 : 103) * p.width * Math.sqrt(p.reach / familyReach)
  const rise = flare
    ? Math.hypot(54 + p.bracket * 0.8, projection * 0.79)
    : slab
      ? p.bracket * 0.4 + 6
      : p.bracket * 0.28 + 15
  const pen = slab ? 'thin*.8+thick*.23' : 'thin*.72+thick*.09'
  params.push(
    'spread=' + n(projection * (p.oneFootReach ?? 1)),
    'lip=$((' + pen + ')*' + (p.oneFootWeight ?? 1) + ')',
  )
  const shape = slab
    ? 'profile=slab,tension=' + p.tension + ',cup=' + p.cup
    : 'cup=' +
      p.cup +
      ',lipPull=' +
      n((flare ? 0.41 : 0.63) + p.tension * 0.15) +
      ',stemPull=' +
      n((flare ? 0.4 : 0.54) + p.tension * 0.19)
  return upright + ',reach=$spread,lip=$lip,rise=' + n(rise) + ',' + shape + ')' + pin
}

export function figureOne(source, name, p) {
  if (name !== 'roman' && name !== 'editorial') return source
  const { oneFlag = 'original', oneFoot = 'original' } = p
  const top = oneFlag !== 'original',
    bottom = oneFoot !== 'original'
  if (!top && !bottom) return source

  const params = []
  const drawing = [
    'shaft=_oneOriginal' + (bottom ? ' above=$(cap*.34)' : '') + (top ? ' below=$(cap*.66)' : ''),
  ]
  if (top) drawing.push('flag=' + flag(oneFlag, p, params))
  if (bottom) drawing.push('foot=' + foot(oneFoot, p, params, name === 'roman' ? 61 : 74))
  if (params.length) drawing.unshift('params ' + params.join(' '))
  return source.replace(/^1: (.+)$/m, (_, original) =>
    [
      '_oneOriginal: ' + original,
      ...(oneFlag === 'diagonal' ? [diagonal] : []),
      '_figureOne: ' + drawing.join('; '),
      '1: body=_figureOne',
    ].join('\n'),
  )
}

// Preserve the outline and knot order of the master. Its wide projecting
// foot meets the lip horizontally and the upright vertically. Let a flare
// open into a full-radius curve. A wedge or bracket needs a shorter bend,
// with the rest of a very tall rise taken up by the straight upright.
export function refineOne(shape, { serifStyle, slant = 0 } = {}) {
  const flare = serifStyle === 'flare'
  // An oblique closes the angle on the inside of one bracket. Leave a
  // shorter approach on both sides so their contacts stay level.
  const lean = Math.tan((slant * Math.PI) / 180)
  const limit = (serifStyle === 'wedge' ? 35 : 42) / Math.hypot(1, 3.8 * lean)
  const moves = new Map()
  const high = shape.bounds.top * 0.3
  for (const { edges } of shape.contours)
    for (const e of edges) {
      if (e.length !== 4) continue
      const [a, b, c, d] = e[0][1] < e[3][1] ? e : [...e].reverse()
      const span = d[0] - a[0],
        rise = d[1] - a[1]
      if (
        a[1] <= 0 ||
        d[1] > high ||
        Math.abs(a[1] - b[1]) > 0.001 ||
        Math.abs(c[0] - d[0]) > 0.001 ||
        Math.abs(span) < 22 ||
        rise <= 0
      )
        continue
      if (!flare && rise <= limit) continue
      const u = (b[0] - a[0]) / span,
        v = (d[1] - c[1]) / rise
      const gain = flare
        ? Math.hypot(span * 0.8, rise * 0.92)
        : limit + (rise - limit) / (1 + (rise - limit) / 3)
      if (flare) moves.set(b.join(), [a[0] + span * (0.43 + 0.11 * u), a[1]])
      moves.set(c.join(), [d[0], a[1] + gain * (1 - (flare ? 0.39 + 0.15 * v : v))])
      moves.set(d.join(), [d[0], a[1] + gain])
    }
  return moves.size ? shape.map((p) => moves.get(p.join()) ?? p) : shape
}
