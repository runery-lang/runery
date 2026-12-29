import { fitDrop } from './roman-signs.mjs'
import {
  balanceRomanTurns,
  flareFlags,
  roundCounter,
  shapeWedges,
  turnArm,
  turnFigure,
  turnFreeEnds,
} from './roman-turns.mjs'
import { repairGlyph } from './finish.mjs'
import { tidy } from './weld.mjs'
import { Shape, glyph, path, rect } from '../dist/index.js'
import { proportion } from './vertical-metrics.mjs'

const field = (label, group, initial, min, max, step, description) =>
  Object.freeze({ label, group, default: initial, min, max, step, description })
const choice = (label, group, values, description) =>
  Object.freeze({ label, group, default: values[0], choices: Object.freeze(values), description })
export const romanAxes = Object.freeze({
  width: field(
    'Width',
    'Proportions',
    1,
    0.75,
    1.24,
    0.01,
    'Horizontal scale of the Roman outlines and their sidebearings.',
  ),
  slant: field('Slant', 'Posture', 0, -10, 14, 1, 'Oblique angle in degrees.'),
  capHeight: field('Cap height', 'Proportions', 700, 640, 770, 1, 'Top of flat capitals and lining figures.'),
  xHeight: field('X-height', 'Proportions', 490, 400, 555, 1, 'Lowercase body height above the baseline.'),
  ascender: field(
    'Ascender',
    'Proportions',
    730,
    680,
    830,
    1,
    'Height of upright ascenders above the baseline.',
  ),
  descender: field(
    'Descender',
    'Proportions',
    226,
    145,
    290,
    1,
    'Distance from baseline to the descender line.',
  ),
  aperture: field(
    'Aperture',
    'Curves',
    0,
    -18,
    18,
    1,
    'Lower the open ends of c, e and C to widen their apertures.',
  ),
  lip: field(
    'Lip weight',
    'Serifs',
    1,
    0.75,
    1.35,
    0.01,
    'Scale exposed serif thickness relative to the chosen style.',
  ),
  serifStyle: choice(
    'Serif style',
    'Serifs',
    ['bracketed', 'wedge', 'slab', 'hairline', 'flare'],
    'Select the sectional shape of the serif transition.',
  ),
  aForm: choice('Lowercase a', 'Construction', ['double', 'single'], 'Choose the number of storeys.'),
  gForm: choice('Lowercase g', 'Construction', ['double', 'single'], 'Choose the number of storeys.'),
  tailLength: field(
    'Q tail length',
    'Construction',
    1,
    0.65,
    1.5,
    0.01,
    'Extend or retract the tail beyond the bowl.',
  ),
  legForm: choice('R leg', 'Construction', ['swept', 'straight'], 'Finish R with a sweeping or straight leg.'),
})
export const romanDefaults = Object.freeze(
  Object.fromEntries(Object.entries(romanAxes).map(([name, a]) => [name, a.default])),
)
// Project both authored layers and completed outlines through the same
// optical adjustments. The original cuts bypass projection entirely.
export function projectRoman(key, shape, values) {
  if (values.serifStyle === 'wedge' && 'AKMNWXYVkvwxy'.includes(key)) shape = shapeWedges(shape)
  if (
    !(key === '7' && values.sevenAspect) &&
    values.width === 1 &&
    values.slant === 0 &&
    values.xHeight === 490 &&
    values.capHeight === 700 &&
    values.ascender === 730 &&
    values.descender === 226
  )
    return shape
  let result = proportion(key, adjustTurns(key, prepare(key, shape, values), values), romanDefaults, values)
  if (key === '7') result = sevenExit(result, values)
  if ('bdhijklmnpqruþ'.includes(key) && values.serifStyle === 'wedge')
    result = shapeWedges(result, values.width)
  if ('adijlmnpru'.includes(key) && values.serifStyle === 'flare' && values.slant < 0)
    result = flareFlags(key, result, values)
  if (key === 'a' || key === 'æ') result = fitDrop(key, result, values)
  if ('oœð'.includes(key)) result = roundCounter(result, values)
  const projected = values.width === 1 ? result : result.scale(values.width, 1)
  if (key === 'r' && projected.contours[0].edges.length === 7 && projected.contours[0].edges[0].length === 4)
    return turnArm(projected, values)
  if (key === 'r' || key === 'l' || (key === '4' && values.serifStyle === 'flare'))
    return turnFreeEnds(projected, values)
  if ('569'.includes(key)) return turnFigure(key, projected, values)
  return balanceRomanTurns(key, projected, values)
}
export function shapeRoman(key, shape, values, advance, repaired, projected = false) {
  const normal = projected ? shape : projectRoman(key, shape, values)
  const affectsInk =
    values.lip !== 1 ||
    values.serifStyle !== 'bracketed' ||
    (values.aperture && 'Cceæœ'.includes(key)) ||
    (key === 'R' && values.legForm === 'straight') ||
    (key === 'Q' && values.tailLength !== 1)
  if (!projected && !values.slant && normal === shape && !affectsInk) return normal
  // Inspect the user's actual inclination. Only invert the slant after a
  // verified repair, since the .letters renderer applies it once at ink time.
  const slope = Math.tan((values.slant * Math.PI) / 180)
  // Inspect the same upright outline .letters delivers. In particular,
  // intersections at a sloped serif can leave tiny numerical fragments
  // which are merged at render time, before the slant is applied.
  const clean = tidy(normal).shape
  const ink = slope ? clean.transform([1, 0, slope, 1, 0, 0]) : clean
  const fixed = repairGlyph(key, glyph(advance * values.width, ink))
  if (!fixed.record?.accepted) return normal
  repaired.add(key)
  const final = fixed.glyph.layers[0]
  return slope ? final.transform([1, 0, -slope, 1, 0, 0]) : final
}

// A wide or inclined shoulder can go flat at the crest, especially on
// the inverted u. Shorten its horizontal handles gradually while retaining
// the effect of the shoulder control, even at the widest setting.
export function romanShoulder(shoulder, returning, { width, slant, xHeight } = romanDefaults, followed=false) {
  const aspect = (width * 490) / xHeight
  const spread = Math.max((aspect - 1) / 0.25, slant / 12)
  // A backslant already turns the heavier outgoing stroke inward.
  // The inverted shoulder also has a shorter span above the turn.
  const lean = 1 - clamp(-slant / 5)
  const broad = returning ? 0 : 0.03 * clamp((aspect - 1.04) / 0.23)
  const fullness = Math.min(1, (shoulder - 0.45) / 0.235)
  const nominal = 0.55 + (shoulder - 0.6) * (returning ? 0.15 : 0.33)
  const k = nominal - lean * 0.026 * clamp(spread) * fullness - (0.2 + 0.8 * lean) * broad
  // The first shoulder in m turns earlier. In a tall or compressed
  // opening keep some of its crown width instead of tightening it twice.
  return followed ? k + .5 * Math.max(0,.55-k) * clamp((1.22-aspect)/.16) : k
}

export function romanLip(hair, cup, { serifStyle: style, lip: weight }) {
  const amount = { bracketed: 1, wedge: 0.86, slab: 1.6, hairline: 0.57, flare: 0.72 }[style]
  return Math.max(cup + 5, Math.round((10 + hair * 0.48) * weight * amount))
}
export function configureRoman({ font, bracket, lip }, values) {
  const profile = Math.min(
    1,
    (Math.abs(values.slant) / 14 + Math.abs(values.width - 1) / 0.24 + Math.abs(values.xHeight - 490) / 78) / 2,
  )
  if (profile > 0) font.set({ roundness: values.roundness + (0.553 - values.roundness) * profile * 0.7 })
  if (values.slant)
    font.set({
      tension: values.tension + (0.85 - values.tension) * Math.min(0.9, Math.abs(values.slant) * 0.075),
    })
  const { serifStyle: style, lip: weight } = values
  if (style === 'bracketed' && weight === 1) return
  lip.replace((p) => romanLip(p.hair, p.cup, values))
  if (style === 'bracketed') return
  bracket.replace((p, { run }) => {
    const h = p.bracket
    if (style === 'slab' || style === 'hairline') return path(0, 0).line(run, 0).line(run, h).open()
    if (style === 'wedge') {
      const span = Math.min(run * 0.88, h * 1.12)
      const rise = Math.min(h * 0.88, run * 1.12)
      return path(0, 0)
        .line(run - span, 0)
        .line(run, rise)
        .line(run, h)
        .open()
    }
    // A flare leaves the lip nearly flat and enters the upright early.
    // Carry both tangents through the bend, even on a compressed rise.
    return path(0, 0)
      .cubic(run * 0.75, 0, run, h * 0.08, run, h)
      .open()
  })
}

function openings(font, aperture) {
  for (const key of 'Cce') {
    const form = font.get(key)
    const open = key === 'C' ? aperture * 1.3 : aperture
    const shape = form.layers[0].map(([x, y]) => {
      const threshold = key === 'C' ? 500 : 400
      if (x < threshold || y < 30 || y > (key === 'C' ? 215 : 140)) return [x, y]
      const amount = open * (y < (key === 'C' ? 150 : 100) ? 0.5 : 1)
      return [x - amount * 0.5, y - amount]
    })
    font.redraw(key, () => glyph(form.advance, shape))
  }
}
// A single live bowl and rising spur feed all three short forms.
// Keep the part names in the source for tool-assisted edits.
export function singleStoreys({ font }, p) {
  const rows = new Map()
  if (p.aForm !== 'single' && p.gForm !== 'single') return rows
  const x = 400
  const { stem, hair } = font.values
  const w = Math.round(stem * 0.885)
  const [bowl, , spur] = font.get('q').layers
  const shared = [bowl, spur].map((s) => projectRoman('q', s, p))
  if (p.aForm === 'single') {
    const heel = font.get('d').layers[3]
    const ending = [rect(x, 18, w, 359), heel].map((s) => projectRoman('a', s, p))
    rows.set('a', { roles: 'Bowl Spur Post Heel', layers: [...shared, ...ending] })
  }
  if (p.gForm === 'single') {
    const hook = descendingHook(x, w, hair, p).scale(p.width, 1)
    rows.set('g', { roles: 'Bowl Spur tail', layers: [...shared, hook] })
  }
  return rows
}

// Draw the single-storey return at its final depth. Stretching its terminal
// with the post makes a deep g look flat and a shallow one look pinched.
function descendingHook(x, weight, hair, { descender: depth, xHeight, width, slant }) {
  const foot = -depth
  const contrast = clamp((weight / hair - 3) / 1.8)
  const back = clamp(-slant / 8)
  const bottom = foot + Math.round(hair * 0.97) - 1.6 * contrast
  // Start turning earlier when the thick return uses up most of
  // a shallow descender. The two outside tangents stay at full depth.
  const shallow = clamp(((width * 226) / depth - 1.2) / 0.5)
  const start = (-39 * depth) / 226 + 18 * shallow * clamp((hair - 25) / 15),
    end = (-22 * depth) / 226
  const height = Math.min(depth * 0.47, 97)
  const ball = foot + height
  // A broad, shallow descender still needs a rounded terminal. Ease off
  // horizontal expansion before the two sides of the ball flatten.
  const short = Math.max(0, 226 - depth)
  const diameter = 87 * (1 - 0.4 * Math.max(0, width - 1) * Math.min(1, short / 16))
  const edge = 169 - diameter
  // A single cubic runs across the top of the ball. Its two vertical
  // handles must be long enough for the final horizontal diameter.
  const arc = Math.max((5 * height) / 9, 0.59 * diameter * width)
  const down = Math.min((ball - bottom) / 2, height * (29 / 96 + 0.04 * back * clamp((28 - hair) / 10)))
  // Match the curvature at the ball and then solve for the horizontal
  // tangent point that balances the two sides of the inner turn.
  const left = 169 - diameter * (down / arc) ** 2
  const k = 0.54 - 0.01 * back
  const ratio = k * Math.sqrt((ball - bottom - down) / ((start - bottom) * (1 - k)))
  // Give the fine return of a high-contrast heavy stem a little more
  // room without thickening the outline at the point of contact.
  const pressure = contrast * (8 + 0.06 * Math.max(0, weight - 90))
  const inside = (left + x * ratio) / (1 + ratio) + 0.025 * short + pressure
  const right = 0.55 * (x + weight - 244)
  const approach = right * Math.sqrt(height / (end - foot))
  // Average the quarter-turn handle and the exact matching curvature at
  // the ball. This keeps a narrow, steeply inclined hook from stepping.
  const match = arc * Math.sqrt((244 - approach - edge) / diameter)
  const fit = (height * 0.55 + match) / 2
  const join = xHeight - 113
  return path(x, join)
    .line(x, start)
    .cubic(x, start + (bottom - start) * k, inside + (x - inside) * k, bottom, inside, bottom)
    .cubic(left, bottom, 169, ball - down, 169, ball)
    .cubic(169, ball + arc, edge, ball + arc, edge, ball)
    .cubic(edge, ball - fit, 244 - approach, foot, 244, foot)
    .cubic(244 + right, foot, x + weight, end - (end - foot) * 0.55, x + weight, end)
    .line(x + weight, join)
    .close()
}

function straightLeg(font) {
  const form = font.get('R')
  const layers = form.layers.slice()
  const edges = layers.at(-1).contours[0].edges
  const intercept = ([[x, y], [a, b]]) => [x - (y * (a - x)) / (b - y), 0]
  const outer = intercept(edges[3]),
    inner = intercept(edges[8])
  layers[layers.length - 1] = Shape.from(
    [...edges.slice(0, 3), [edges[3][0], outer], [outer, inner], [inner, edges[8][1]], ...edges.slice(9)],
    true,
  )
  font.redraw('R', () => glyph(form.advance, ...layers))
}
function tail(font, length) {
  const form = font.get('Q')
  const shape = form.layers[0].map(([x, y]) => {
    const extend = y < 0 ? (length - 1) * Math.max(0, x - 475) : 0
    return [x + extend, y - extend * 0.14]
  })
  font.redraw('Q', () => glyph(form.advance, shape))
}
// Compensate the return from the terminal to the post. As the
// descender deepens or narrows, the original inside handle projects
// too far back into the ball and leaves a kink at the low point.
function balanceHook(font, p) {
  const deep = clamp((p.descender - 226) / 40)
  const amount = clamp(Math.max((1 - p.width) / 0.16, deep, Math.abs(p.slant) / 10))
  const short = clamp((226 - p.descender) / 60)
  const spread = 0.7 * (p.descender / 226 - p.width) * Math.max(clamp(short * 2), deep)
  if (!amount && !spread && !short) return
  const {
    advance,
    layers: [head, dot, hook],
  } = font.get('j')
  const form = hook.map(([x, y]) => {
    // Keep the ball's attachment fixed. Compensating its outer side
    // by part of the difference in scale preserves a rounded terminal.
    if (x <= -71) return [x + (x + 26) * spread, y]
    if (y === -202 && x === -39) return [x + 10 * amount, y]
    if (y === -202 && x === 48) return [x - 7 * short, y]
    return [x, y]
  })
  font.redraw('j', () => glyph(advance, head, dot, form))
}
// C and G share the return from the top of the bowl into the serif.
// Match the two horizontal tangents as the added width approaches the
// rise of that return. Sliding the far handle along the final tangent
// preserves both the angle of the cut and every authored knot.
function openCapReturn(font, width) {
  if (width <= 1) return
  const cap = font.get('C').layers[0]
  const [start, high, approach] = cap.contours[0].edges.at(-5)
  const [join, leave, far, tip] = cap.contours[0].edges.at(-4)
  const pressure = clamp(((width - 1) * (tip[0] - cap.bounds.left)) / (tip[1] - join[1]))
  const ratio = (leave[0] - join[0]) / (join[0] - approach[0])
  // Curvature is proportional to rise divided by squared handle length.
  // Split its correction geometrically between the bowl and the return.
  const rise = far[1] - join[1]
  const balance = ratio * Math.sqrt((high[1] - join[1]) / rise)
  const move = rise * (balance - 1) * pressure
  const slope = (tip[0] - far[0]) / (tip[1] - far[1])
  const lead = (approach[0] - join[0]) * (1 + (Math.sqrt(balance) - 1) * pressure)
  // C is welded before projection and G retains its separate layers.
  // Share the pair at the same precision as the Boolean operation.
  const crown = [start, high, [Math.fround(join[0] + lead), join[1]], join]
  const cut = [join, leave, [far[0] + move * slope, far[1] + move].map(Math.fround), tip]
  for (const key of 'CG') {
    const {
      advance,
      layers: [bowl, ...rest],
    } = font.get(key)
    const edges = [...bowl.contours[0].edges]
    edges.splice(-5, 2, crown, cut)
    font.redraw(key, () => glyph(advance, Shape.from(edges, true), ...rest))
  }
}

export function varyRoman(kit, values) {
  openCapReturn(kit.font, values.width)
  balanceHook(kit.font, values)
  if (values.aperture) openings(kit.font, values.aperture)
  if (values.legForm === 'straight') straightLeg(kit.font)
  if (values.tailLength !== 1) tail(kit.font, values.tailLength)
}

// Optical compensation at the working coordinates of the native
// construction. Move the knots before their metric and slant transforms.
// These positions are the shared program's anchors in examples/roman.js
// and roman-details.mjs, independent of the order of a welded contour.
function prepare(key, shape, p) {
  const sx = p.width
  const lean = Math.min(1, Math.abs(p.slant) * 0.1)
  const narrow = Math.min(1, Math.max(0, 1 - sx) * 5)
  const wide = Math.min(1, Math.max(0, sx - 1) * 5)
  const tall = Math.min(1, Math.max(0, (p.capHeight - 700) / 65))
  const small = Math.min(1, Math.max(0, (490 - p.xHeight) / 85))
  const tallBody = Math.min(1, Math.max(0, (p.xHeight - 490) / 65))
  const contracted = Math.max(narrow, p.slant > 0 ? lean : 0, tall)
  const gain = Math.max(lean, narrow, wide, small, tallBody, tall)
  if (key === '1' && p.slant > 0) {
    const rise = 15 * Math.tan((p.slant * Math.PI) / 180)
    return shape.map(([x, y]) => (y === 712 && x > 266 + 0.65 * p.stem - 1 ? [x, y - rise] : [x, y]))
  }
  if (key === 'y' && p.descender > 226) {
    const extra = p.descender - 226
    return shape.map(([x, y]) => (y === -225 && (x === 48 || x === 180) ? [x + extra * 0.17, y] : [x, y]))
  }
  if (!gain) return shape
  const forward = p.slant > 0 ? lean : 0
  const reverse = p.slant < 0 ? lean : 0
  const widening = (wide * Math.max(0, p.stem - 94)) / 30
  // Figures lose turning room where a curved stroke meets a diagonal
  // or reverses into a counter. The same correction turns through 6/9.
  if (key === '3')
    return shape.map(([x, y]) => {
      if (y === 434) return [x, y + forward * (11 + 6 * wide)]
      if (y === p.hair - 12 && x < 155) return [x - 3 * reverse, y]
      if (y === 77 && x === 506) return [x, y + 7 * reverse]
      return [x, y]
    })
  if (key === '5') return shape.map(([x, y]) => (y === 150 && x < 200 ? [x, y - 3 * forward] : [x, y]))
  if (key === '6' || key === '9') {
    // The original nine is rotated in the family, so the two numerals'
    // corresponding points need the same tolerance for floating rotation.
    const [cx, cy, sign] = key === '6' ? [407, 427, -1] : [148, 273, 1]
    return shape.map(([x, y]) => (Math.hypot(x - cx, y - cy) < 0.001 ? [x + sign * 8 * forward, y] : [x, y]))
  }
  if (key === '8')
    return shape.map(([x, y]) => (x > 87 && x < 150 && y > 50 && y < 105 ? [x, y - 10 * reverse] : [x, y]))
  if (key === '&')
    return shape.map(([x, y]) => (x > 350 && x < 427 && y >= 470 && y < 482 ? [x, y + 13 * forward] : [x, y]))
  // Keep the cap, neck and stem return distinct in a backslant.
  if (key === 'ß')
    return shape.map(([x, y]) => {
      if (y === 730 - Math.round(p.hair * 0.89) && x === 196) return [x + 7 * reverse * narrow, y]
      if (y === 668 && x === 458) return [x, y - 2 * reverse * narrow]
      if (y === 364 && x === 362) return [x - 5 * forward, y + 2 * forward]
      if (y === 443 && x === 333) return [x - 16 * forward, y - 2 * forward]
      if (y === 730 && x === 396) return [x - 4 * reverse, y]
      return [x, y]
    })
  if (key === '2') return shape.map(([x, y]) => (x === 176 && y === 172 ? [x, y - 46 * contracted] : [x, y]))
  if (key === '7') return shape.map(([x, y]) => (y === 417 ? [x, y + 96 * contracted] : [x, y]))
  if (key === 'a' && p.aForm === 'double') {
    // A broad, heavy counter already has enough run into the stem.
    // Lifting its last handle again would reverse the curve at the exit.
    const weight = clamp((p.stem - 100) / 15) * clamp((p.width - 0.96) / 0.12)
    const rise = contracted * 0.4 * (1 - weight)
    return shape.map(([x, y]) =>
      x > 180 && x < 350 && y > 55 && y < 90 && y !== 66 ? [x, y + (93 - y) * rise] : [x, y],
    )
  }
  if (key === 'G')
    return shape.map(([x, y]) => {
      // Balance the lower sweep against the square spur.
      if (x === 469 && y === -12) return [x - 17 * reverse * narrow, y]
      // The outer handle at y=22 can lie inside the post on a thin cut.
      // Only the inside handle above both floors follows the approach to that post.
      if (x > 440 && x < 642 - p.stem && y < 72 && y > Math.max(22, p.hair - 12))
        return [x - (72 - y) * 0.68 * contracted, y]
      return [x, y]
    })
  if (key === 'g' && p.gForm === 'double')
    return shape.map(([x, y]) => {
      // Ease the outside of the lower loop and clear its inner return.
      if (x === 486 && y === 41) return [x, y - 14 * reverse * narrow]
      if (x === 113 && y === -20) return [x + 6 * wide, y]
      if (x === 86 && y === -38) return [x, y - 20 * wide]
      if (x === 478) return [x - 2 * widening, y]
      if (x === 486 && y === -146) return [x, y - 17 * reverse]
      if (x === 427 && y === 13) return [x, y - 12 * reverse]
      if (x >= 80 && x < 118 && y > 135 && y < 171) return [x, y - 23 * Math.max(wide, small)]
      return [x, y]
    })
  // Each capital lobe uses an orthogonal quarter turn. Draw the long
  // handles back toward their endpoints without changing their tangents.
  if ('BPRÞ'.includes(key)) {
    const shapes = shape.contours.map(({ edges }) =>
      Shape.from(
        edges.map((edge) => {
          if (edge.length !== 4) return edge
          const [a, b, c, d] = edge,
            dx = d[0] - a[0],
            dy = d[1] - a[1]
          if (Math.abs(dx) < 100 || Math.abs(dy) < 100) return edge
          const amount = Math.max(lean, wide, narrow)
          const control = (u, v) => u + (v - u) * (1 - 0.115 * amount)
          if (a[1] === b[1] && c[0] === d[0])
            return [a, [control(a[0], b[0]), b[1]], [c[0], control(d[1], c[1])], d]
          if (a[0] === b[0] && c[1] === d[1])
            return [a, [b[0], control(a[1], b[1])], [control(d[0], c[0]), c[1]], d]
          return edge
        }),
        true,
      ),
    )
    return shapes[0].compound(...shapes.slice(1))
  }
  return shape
}

const clamp = (x) => Math.min(1, Math.max(0, x))
// Scale incoming and outgoing handles together, preserving the knot and
// tangent. The end of a horizontal arm has its own two-handle profile.
function adjustTurns(key, shape, p) {
  const squeeze = clamp((1 - p.width) / 0.24)
  const stretch = clamp((p.width - 1) / 0.24)
  const lean = clamp(p.slant / 13),
    back = clamp(-p.slant / 10)
  const tall = clamp((p.xHeight - 490) / 65)
  let vertical = 1,
    horizontal = 1
  if (key === 'S') vertical -= squeeze * 0.12
  if (key === 's') horizontal += squeeze * 0.18
  if (key === 'ß') {
    horizontal += squeeze * 0.15 - back * 0.16
    vertical -= stretch * 0.08
  }
  if (key === '&') horizontal -= Math.max(back * 0.05, squeeze * 0.08)
  const doubleArch = key === 'a' && p.aForm === 'double'
  if (doubleArch) {
    vertical -= Math.max(tall * 0.08, back * 0.06)
    horizontal -= lean * 0.24
  }
  if (key === 'c') horizontal += Math.max(tall * 0.08, squeeze * 0.09)
  if ('ETFLZzÆŒ7'.includes(key)) return projectSpurs(key, shape, p)
  if (vertical === 1 && horizontal === 1) return shape
  const shapes = shape.contours.map(({ edges }) =>
    Shape.from(
      edges.map((edge) => {
        if (edge.length !== 4) return edge
        const [a, b, c, d] = edge
        const resize = ([x, y], [u, v]) => {
          // The shared drop has its own pressure model after projection.
          if (doubleArch && y > 300 && x < 260) return [u, v]
          if (y === v) return [x + (u - x) * horizontal, v]
          if (x === u) return [u, y + (v - y) * vertical]
          return [u, v]
        }
        return [a, resize(a, b), resize(d, c), d]
      }),
      true,
    ),
  )
  return shapes[0].compound(...shapes.slice(1))
}

// The numeral's downstroke leaves a short vertical cut. A forward
// lean on a compressed frame can close the corner until it looks like
// a kink. Keep a 40-degree cut in the final posture, moving the two
// handles together so the diagonal keeps its weight.
function sevenExit(shape, { capHeight, width, slant, sevenAspect = 1 }) {
  const edge = shape.contours[0].edges.find((e) => e.length === 4 && e[3][1] === capHeight - 29)
  if (!edge) return shape
  const [, , [x, y], [right, top]] = edge
  const angle = (slant * Math.PI) / 180
  const slope = Math.tan(angle + (40 * Math.PI) / 180) - Math.tan(angle)
  const minimum = top - (width * sevenAspect * (right - x)) / slope
  if (minimum <= y) return shape
  return shape.map(([u, v]) => [u, v === y ? minimum : v])
}

// As an arm narrows or leans, the tip of its spur approaches the
// junction with the bar. Start that turn sooner along the flat, keeping
// the tip and the outer ends fixed. The 7 has a short bar from the start,
// so it can trade handle lengths but cannot move the joint.
function projectSpurs(key, shape, p) {
  const lean = Math.tan((p.slant * Math.PI) / 180)
  const squeeze = Math.max(0, 1 - p.width)
  if (!lean && !squeeze) return shape
  const seven = key === '7'
  const lead = seven ? 0.7 : 0.45
  const depth = seven ? 0.98 : 0.84
  const moved = []
  const tip = (a, b, c, d) => {
    const span = d[0] - a[0],
      rise = d[1] - a[1]
    const collapse = 1 - p.width - (lean * rise) / span
    const amount = clamp(seven ? squeeze / 0.24 : Math.max(collapse, 0.7 * squeeze) / 0.28)
    if (!amount) return [a, b, c, d]
    // Protect a short flat before the centered post's bracket in T.
    const spare = key === 'T' ? Math.abs(a[0] - 314) - p.stem / 2 - p.reach - 10 : Infinity
    const extra = Math.min(0.33, Math.max(0, spare) / Math.abs(span))
    const delta = seven ? 0 : span * amount * extra
    const ease = (x, y) => x + (y - x) * amount
    moved.push([a, a[0] - delta])
    return [
      a,
      [ease(b[0], a[0] + span * lead) - delta * (1 - lead), b[1]],
      [ease(c[0], d[0]), ease(c[1], d[1] - rise * depth)],
      d,
    ]
  }
  const shapes = shape.contours.map(({ edges, closed }) =>
    Shape.from(
      edges.map((edge) => {
        if (edge.length !== 4) return edge
        const [a, b, c, d] = edge,
          dx = Math.abs(d[0] - a[0]),
          dy = Math.abs(d[1] - a[1])
        // Isolate the hanging spurs from the shorter central beaks and
        // foot brackets in both the live layers and the welded outlines.
        if (dx < 65 || dx > 132 || dy < (seven ? 76 : 92) || dy > 162) return edge
        if (a[1] === b[1]) return tip(a, b, c, d)
        if (c[1] === d[1]) return tip(d, c, b, a).reverse()
        return edge
      }),
      closed,
    ),
  )
  if (!moved.length) return shape
  const raw = shapes[0].compound(...shapes.slice(1))
  // Move the common endpoint on both sides of each join.
  return raw.map(([x, y]) => {
    const q = moved.find(([[u, v]]) => x === u && y === v)
    return q ? [q[1], y] : [x, y]
  })
}
