import { loopRows } from './serif-loop.mjs'
import { spineRow } from './serif-spine.mjs'
import { openRow } from './serif-open.mjs'
import { joinedRow } from './serif-ligature.mjs'
import { ampersandRow, footFlare, turnRow } from './editorial-turns.mjs'
import { refineOne } from './figure-one.mjs'
import { editorialRows } from './editorial-components.mjs'
import { family, range, path } from '../dist/index.js'
import { romanControls, romanParts } from '../examples/parts.js'
import { joinery } from '../examples/joinery.js'
import { capitals } from '../collection/aubade/capitals.mjs'
import { lowercase } from '../collection/aubade/lowercase.mjs'
import { figures } from '../collection/aubade/figures.mjs'
import original from '../collection/aubade/art.mjs'
import { nativeEditorial } from './editorial-native.mjs'
import { bases } from './latin.mjs'
import { capitalBrackets } from './editorial-cap-brackets.mjs'
import { fitSerifRims } from './serif-rim.mjs'
import { refineEditorial } from './editorial-details.mjs'
import { ops } from '../scripts/runtime.mjs'
import { skeletons } from './editorial-skeletons.mjs'
import { proportion } from './vertical-metrics.mjs'
import { adapt, tailJoin, tuneTurns } from './editorial-pressure.mjs'
const field = (label, group, base, min, max, step, description) =>
  Object.freeze({ label, group, default: base, min, max, step, description })
const choice = (label, group, choices, description) =>
  Object.freeze({ label, group, default: choices[0], choices: Object.freeze(choices), description })
export const editorialRegistry = Object.freeze({
  width: field(
    'Width',
    'Proportions',
    1,
    0.85,
    1.12,
    0.01,
    'Scale the original editorial outlines horizontally.',
  ),
  capHeight: field('Cap height', 'Proportions', 700, 660, 750, 1, 'Capital alignment in font units.'),
  xHeight: field('X-height', 'Proportions', 470, 435, 515, 1, 'Height of the lowercase body.'),
  ascender: field(
    'Ascender',
    'Proportions',
    730,
    680,
    790,
    1,
    'Height of the tall lowercase strokes above the baseline.',
  ),
  descender: field(
    'Descender',
    'Proportions',
    220,
    175,
    270,
    1,
    'Depth below the baseline, measured as a positive distance.',
  ),
  stem: field('Stem', 'Stroke', 112, 88, 132, 1, 'Thickness of a capital upright before width scaling.'),
  hair: field('Hairline', 'Stroke', 16, 13, 28, 1, 'Fine stroke thickness in font units.'),
  serifStyle: choice(
    'Serif style',
    'Serifs',
    ['bracketed', 'wedge', 'slab', 'flare'],
    'Choose the profile where stems meet the feet.',
  ),
  reach: field(
    'Serif reach',
    'Serifs',
    74,
    50,
    88,
    1,
    'Projection of a standard capital serif beyond the stem.',
  ),
  lip: field(
    'Serif lip',
    'Serifs',
    15,
    13,
    27,
    1,
    'Edge thickness of a bracketed serif. Slabs add eight units.',
  ),
  bracket: field('Bracket rise', 'Serifs', 25, 16, 44, 1, 'Height of the transition above the lip.'),
  tension: field(
    'Bracket tension',
    'Serifs',
    0.81,
    0.55,
    0.88,
    0.01,
    'Fullness of the curve from the serif tip to the upright.',
  ),
  cup: field('Cup depth', 'Serifs', 0, 0, 10, 1, 'Depth of the hollow on bracketed posts.'),
  roundness: field(
    'Roundness',
    'Curves',
    1,
    0.93,
    1.07,
    0.01,
    'Handle scale on round bowls and their counters.',
  ),
  shoulder: field('Shoulder', 'Curves', 1, 0.84, 1.16, 0.01, 'Shift the inner crown of n, h, m and u.'),
  aperture: field(
    'Aperture',
    'Curves',
    0,
    -24,
    26,
    1,
    'Increase to open the mouth of c, e and related forms.',
  ),
  crossbar: field(
    'Crossbar',
    'Construction',
    318,
    272,
    366,
    1,
    'Height of the H crossbar, with related adjustment on A and Æ.',
  ),
  tailLength: field(
    'Tail length',
    'Construction',
    1,
    0.73,
    1.26,
    0.01,
    'Scale the exit strokes on Q, R and y.',
  ),
  aForm: choice('Lowercase a', 'Construction', ['double', 'single'], 'Choose the number of storeys.'),
  gForm: choice('Lowercase g', 'Construction', ['double', 'single'], 'Choose the looped or open descender.'),
  legForm: choice(
    'Capital R leg',
    'Construction',
    ['swept', 'straight'],
    'Choose a sweeping or straight leg.',
  ),
  slant: field('Slant', 'Posture', 0, -10, 14, 1, 'Oblique angle in degrees.'),
})
const defaults = Object.fromEntries(Object.entries(editorialRegistry).map(([k, v]) => [k, v.default]))
function plate(p) {
  const { serifStyle: s, tension } = p
  const lip = p.lip + (s === 'slab' ? 8 : 0)
  const rise = p.bracket * (s === 'slab' ? 0.45 : s === 'flare' ? 1.6 : 1)
  const profile = (run, rise, diagonal = false) => {
    const t = tension / 0.81
    // A low, nearly straight centre between two rounded corners gives
    // the blade its bevel without a kink at either end.
    if (s === 'wedge') {
      const start = 0.465 + 0.28 * (tension - 0.71)
      return path(0, 0)
        .cubic(run * start, 0, run, rise * (0.955 - start), run, rise)
        .open()
    }
    // A high bracket needs a longer approach to the stem than a compact
    // one. Share the gain between both tangents so the radius changes
    // smoothly, retaining the full requested rise.
    const flare = s === 'flare'
    const ramp = (v) => Math.max(0, Math.min(1, v))
    const tall = ramp((rise - 25) / (flare ? 24 : 17))
    // The long, sweeping U needs its full open throat. A tilted stroke
    // already stretches its own outside tangent, so use less gain there.
    const extra = ramp((p.bracket - 25) / 7)
    const amount = flare
      ? diagonal
        ? 0.45
        : 0.8 - 0.28 * ramp((rise - 53) / 15)
      : 0.82 * extra * extra * (3 - 2 * extra)
    const ease = tall * amount
    const adjust = (v) => v + (1 - v) * ease
    const a = adjust(flare ? 0.37 * t : tension)
    const b = adjust(flare ? 0.77 * t : diagonal ? tension + 0.03 : tension)
    if (s === 'slab') {
      let r = Math.min(rise * 0.62, run * 0.2)
      return path(0, 0)
        .line(run - r, 0)
        .cubic(run - r * 0.43, 0, run, r * 0.43, run, r)
        .line(run, rise)
        .open()
    }
    return path(0, 0)
      .cubic(run * a, 0, run, (1 - b) * rise, run, rise)
      .open()
  }
  return { lip, rise, profile }
}
const diagonals = 'AKVWXYxy'
function kit(pen, p) {
  const { D, O, C, stem } = pen
  const { lip, rise, profile } = plate(p)
  const scale = p.stem / 112,
    thin = p.hair / 16
  function diagonal(stem, reach) {
    const f = family('Editorial angles', {
      ...romanControls,
      stem: range(100, 45, 165),
      hair: range(16, 10, 44),
      reach: range(74, 20, 120),
      bracket: range(25, 1, 100),
    })
    const r = (reach * p.reach) / 74
    f.set({ stem: stem * scale, reach: r, hair: p.hair, bracket: rise, tension: 0.72, cup: 0 })
    const parts = romanParts(f)
    parts.lip.replace(() => lip)
    parts.bracket.replace((q, { run }) => profile(run, q.bracket, true))
    parts.underside.replace(() => path(0, 0).line(1, 0).open())
    const a = joinery(f, parts)
    const ink = (key, options) => {
      const settings = { ...options }
      for (let attr of ['w', 'width', 'hair', 't'])
        if (attr in settings) settings[attr] *= settings[attr] > 40 ? scale : thin
      if (key === 'branch') settings.x *= scale
      return a[key](settings)
    }
    return {
      ...a,
      ...Object.fromEntries(
        ['slash', 'wedge', 'doubleV', 'branch', 'forkY'].map((k) => [k, (o) => ink(k, o)]),
      ),
      terminal: (old, ...args) => a.terminal({ ...old, reach: r, bracket: rise }, ...args),
    }
  }
  const capAngles = diagonal(112, 74),
    lowAngles = diagonal(94, 57)
  const end = (left, right = left, b = 25) => ({
    left: (left * p.reach) / 74,
    right: (right * p.reach) / 74,
    lip,
    rise: (b * rise) / 25,
    profile,
    cup: p.cup,
  })
  const post = (x, w, base, top, foot, head) =>
    stem([x + w / 2, base], [x + w / 2, top], w, { bottom: foot, top: head })
  const ring = (x, y, rx, ry, w, t = 16, out = 0.543, inside = 0.616) =>
    C(O(x, y, rx, ry, out * p.roundness), O(x, y, rx - w * scale, ry - t * thin, inside * p.roundness))
  const spur = (x, y, d, h, side = 1) =>
    D([0, 0], [d, 0], [d + 12, h], [d - 2, h], [d - 13, 16 + (h - 16) * 0.21, d * 0.78, 16, 0, 16])
      .scale(side, 1)
      .translate(x, y)
  const transform = (layers, dx, dy = 0, sx = 1, sy = 1) =>
    layers.map((s) => s.scale(sx, sy).translate(dx, dy))
  const kit = { ...pen, post, end, ring, capAngles, lowAngles, spur, transform, lip, rise }
  const replacements = skeletons(kit, p)
  // Place the intended tangents before native repair so a later pass
  // can judge the intended contours. The original art enters unchanged.
  const G = (key, ink, ...args) => {
    const drawing = replacements(key, ink)
    const shape = diagonals.includes(key) ? [drawing].flat().map((s) => refineEditorial(key, s, p)) : drawing
    pen.G(key, shape, ...args)
  }
  return { ...kit, G }
}
export function editorial(settings, prior = false) {
  const p = { ...defaults, ...settings }
  const old =
    prior ||
    Object.keys(defaults).every((key) => ['width', 'slant', 'cup'].includes(key) || p[key] === defaults[key])
  const draw = (pen) => {
    if (old)
      return original({
        ...pen,
        stem: (a, b, w, { bottom, top }) =>
          pen.stem(a, b, w, {
            bottom: bottom && { ...bottom, cup: p.cup },
            top: top && { ...top, cup: p.cup },
          }),
      })
    const k = kit(pen, p)
    capitals(k)
    lowercase(k)
    figures(k)
  }
  const font = nativeEditorial(draw, prior)
  const rows = [
    'cap ' + p.capHeight + ' x ' + p.xHeight + ' asc ' + p.ascender + ' desc -' + p.descender,
    'thick ' + p.stem * p.width + ' thin ' + p.hair + ' slant ' + p.slant,
    'gap 48 minimum 40 attach 0 space ' + Math.round(236 * p.width) + ' marks round',
  ]
  const fit = (k, shape) => (old ? shape : proportion(k, shape, defaults, p))
  const widen = (shape) => (p.width === 1 ? shape : shape.scale(p.width, 1))
  // A detached head has its own lip and bracket. Bowl-pressure corrections
  // at the same height must never move a point of this component.
  const fitHead = (k, shape) => widen(fit(k, shape))
  const finish = (k, shape) => {
    const rim = prior ? shape : fitSerifRims(shape, p.cup, k === 'Æ' ? 11 * p.cup : 0)
    const native = prior || (!old && diagonals.includes(k)) ? rim : refineEditorial(k, rim, p)
    const moved = fit(k, old ? native : adapt(k, native, p))
    const ink = old
      ? moved
      : k === 'y' && p.descender !== 220
        ? tailJoin(moved, p.descender)
        : tuneTurns(k, moved, p)
    return widen(prior || (old && !'AKRUVWY'.includes(k)) ? ink : capitalBrackets(k, footFlare(k, ink, p), p))
  }
  const drawings = new Map()
  for (const k of bases) {
    const loop = !prior && k === 'g' && p.gForm === 'double'
    drawings.set(k, loop ? loopRows('editorial', p) : finish(k, ops.outline(font.get(k))))
  }
  if (!prior) drawings.set('1', refineOne(drawings.get('1'), p))
  if (!prior) drawings.set('s', spineRow('editorial', drawings.get('s'), p))
  if (!prior) drawings.set('c', openRow('editorial', drawings.get('c'), p))
  if (!prior) for (const k of 'æœ') drawings.set(k, joinedRow(k, drawings.get(k), p))
  if (!prior) drawings.set('&', ampersandRow(drawings.get('&'), p))
  if (!prior) for (const k of 'aßftyð2') drawings.set(k, turnRow(k, drawings.get(k), p))
  if (prior) for (let [k, s] of drawings) rows.push(k + ': body=path ' + s.d)
  else rows.push(...editorialRows(drawings, font, p, finish, fitHead))
  // Keep the live bowls and strokes in correspondence across masters.
  if (p.serifStyle === 'bracketed') rows.push('curveFit brackets')
  return rows.join('\n') + '\n'
}
