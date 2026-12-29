import { loopRows } from './serif-loop.mjs'
import { spineRow } from './serif-spine.mjs'
import { openRow } from './serif-open.mjs'
import { refineOne } from './figure-one.mjs'
import {
  romanAxes,
  romanDefaults,
  romanShoulder,
  configureRoman,
  varyRoman,
  shapeRoman,
  projectRoman,
  singleStoreys,
} from './roman-variation.mjs'
// Shared serif program. Keep the family live until the final
// .letters snapshot so that linked posts, bowls and pinned feet still work.
import { band, glyph, path, rect, serif, Shape } from '../dist/index.js'
import { pressureArch } from './pressure-arch.mjs'
import { ash, eth } from './roman-signs.mjs'
import { romanRows } from './roman-components.mjs'
import { makeRoman } from '../examples/roman.js'
import { diagonal, romanControls } from '../examples/parts.js'
import { ops } from '../scripts/runtime.mjs'
import { bases } from './latin.mjs'
import { freeFoot, refineRoman } from './roman-details.mjs'

function field(key, label, group, min, max, description) {
  const { value, step } = romanControls[key]
  return Object.freeze({ label, group, default: value, min, max, step, description })
}

// Expose the overlapping ranges of the two cuts. Accent placement in the
// Roman example belongs to a different mark system from the Western pass.
export const romanRegistry = Object.freeze({
  ...romanAxes,
  stem: field('stem', 'Stem', 'Stroke', 72, 124, 'Vertical stroke thickness in font units.'),
  hair: field('hair', 'Hairline', 'Stroke', 17, 40, 'Thin stroke thickness in font units.'),
  reach: field('reach', 'Serif reach', 'Serifs', 42, 76, 'Projection of the foot beyond a stem.'),
  bracket: field('bracket', 'Bracket rise', 'Serifs', 20, 56, 'Height of the curve above the serif lip.'),
  tension: field('tension', 'Bracket tension', 'Serifs', 0.45, 0.8, 'Length of the handles at the bracket.'),
  cup: field('cup', 'Cup depth', 'Serifs', 0, 8, 'Depth of the hollow under a free foot.'),
  roundness: field(
    'roundness',
    'Roundness',
    'Curves',
    0.515,
    0.6,
    'Handle length relative to the radius of a bowl.',
  ),
  shoulder: field('shoulder', 'Shoulder', 'Curves', 0.51, 0.72, 'Fullness of the arches on n, h and m.'),
  crossbar: field('crossbar', 'Crossbar', 'Construction', 288, 365, 'Capital crossbar position in font units.'),
})

function complete({ font: f, foot, head, lip, bracket: profile, underside }, refine, axes) {
  // Borrow the P loop and p side without their old stems. The shared
  // posts and caps keep the proportions of their respective cases.
  f.glyph('Þ', () => glyph(600, ...f.get('I').layers, f.get('P').layers[3].translate(14, -150)))
  f.glyph('þ', (p) => {
    const w = Math.round(p.stem * 0.885)
    return glyph(
      457 + w,
      f.get('p').layers[0],
      rect(74, -195, w, 904),
      head({ width: w }).translate(74, 721),
      (refine ? freeFoot(foot, p) : foot({ width: w, left: 0.77, right: 0.77 })).translate(74, -213),
    )
  })
  f.glyph('Ð', ({ hair, crossbar }) => glyph(722, ...f.get('D').layers, rect(0, crossbar, 297, hair * 1.1)))
  f.glyph('ð', ({ stem, hair }) => {
    if (refine) return eth(f.get('o').layers[0], hair, axes)
    const w = Math.round(stem * 0.885)
    return glyph(
      527,
      ...f.get('o').layers,
      path(497, 245)
        .cubic(497, 484, 358, 650, 122, 725)
        .line(112, 725 - hair)
        .cubic(298, 617, 497 - w * 1.05, 483, 497 - w * 1.05, 245)
        .close(),
      diagonal(127, 500, 406, 701, hair * 1.85),
    )
  })
  // Attach the E to the back of a reversed D. Its stem also receives
  // a thin diagonal in AE. The left foot borrows the family's bracket.
  f.glyph('Œ', ({ stem }) => {
    const e = 500 - 93
    return glyph(
      974,
      f
        .get('D')
        .layers[3].scale(-0.83, 1)
        .translate(500 + stem / 2 + 78, 0),
      ...f.get('E').layers.map((shape) => shape.translate(e, 0)),
    )
  })
  f.glyph('Æ', ({ stem, hair, crossbar, bracket, reach }) => {
    const thin = hair * 1.32
    const left = 89
    const right = 439 + stem / 2
    const y = 220 + (crossbar - 320) * 0.5
    const cut = left + (right - left) * (y / 700)
    const e = f.get('E').layers.map((shape) => shape.translate(346, 0))
    if (refine) {
      // At the cap the inclined rail cuts across the E's vertical
      // bracket. Redraw that one edge tangent to the actual diagonal.
      const topEdges = e[4].contours[0].edges
      const corner = Shape.from(topEdges.slice(0, topEdges.length / 2), false)
      const start = corner.start[0]
      const slope = (right - left) / 688
      const x = right - thin / 2 - hair * slope
      const join = Math.min(435, Math.max(442 - thin, start + 10, x - slope * bracket))
      const level = 700 - hair
      const rise = (x - join) / slope
      e[0] = path(439, 11)
        .line(439, level - rise)
        .line(right, level - rise + 12)
        .line(439 + stem, 689)
        .line(439 + stem, 11)
        .close()
      e[4] = path(...corner.start)
        .append(corner)
        .line(right, level - rise)
        .line(join, level - rise)
        .cubic(
          join + slope * rise * 0.68,
          level - rise * 0.32,
          start + (join - start) * 0.75,
          level,
          start,
          level,
        )
        .close()
      const rail = band([left, 12], [right, 700], thin, 'horizontal')
      const footRise = bracket + Math.max(0, 30 - bracket) * 0.85
      const base = serif(rail, {
        y: 0,
        end: 'bottom',
        left: reach * 1.16,
        right: reach * 0.85,
        lip: lip(),
        rise: footRise,
        rim: underside(),
        profile: (run) => profile.with({ bracket: footRise })({ run }),
      })
      const leg = path(...base.start)
        .append(base)
        .line(...rail.right.at(700))
        .line(...rail.left.at(700))
        .close()
      return glyph(913, ...e, leg, rect(cut, y, 460 - cut, hair))
    }
    return glyph(
      913,
      ...e,
      diagonal(left, 12, right, 700, thin),
      foot({ width: thin, left: 1.16, right: 0.85 }).transform([
        1,
        0,
        (right - left) / 688,
        1,
        left - thin / 2 - (12 * (right - left)) / 688,
        0,
      ]),
      rect(cut, y, 460 - cut, hair),
    )
  })
  f.glyph('œ', ({ stem }) => {
    const common = Math.round(stem * 0.885)
    const offset = 497 - common - 30
    return glyph(488 + offset, ...f.get('o').layers, f.get('e').layers[0].translate(offset, 0))
  })
  f.glyph('æ', (p) => ash(f.get('a').layers[0], f.get('e').layers[0], p, axes, refine))
  f.glyph('ß', ({ stem, hair }) => {
    const w = Math.round(stem * 0.885)
    const t = Math.round(hair * 0.89)
    const l = 74 + w
    // Both bends of the lower counter meet on a vertical tangent.
    const radius = 511 - w - 315
    const back = 315 + (refine ? radius * 0.55 : 32 * Math.sqrt((94 - t) / 16))
    const exit = refine ? 315 - (back - 315) * Math.sqrt(16 / (94 - t)) : 283
    const turn = refine ? 151 + 68 * Math.sqrt((511 - w - 362) / (511 - w - back)) : 284
    return glyph(
      546,
      foot({ width: w, left: 0.77, right: 0.48 }).translate(74, 0),
      path(74, 13)
        .line(74, 486)
        .cubic(74, 647, 158, 730, 284, 730)
        .cubic(396, 730, 458, 668, 458, 576)
        .cubic(458, 492, 390, 447, 304, 420)
        .cubic(429, 379, 511, 300, 511, 181)
        .cubic(511, 70, 422, -11, 310, -11)
        .cubic(264, -11, 246, 6, 230, 38)
        .line(244, 53)
        .cubic(260, t + 5, exit, t - 11, 315, t - 11)
        .cubic(back, t - 11, 511 - w, 83, 511 - w, 151)
        .cubic(511 - w, turn, 362, 364, 255, 401)
        .line(255, 401 + t)
        .cubic(333, 443, 458 - w, 502, 458 - w, 584)
        .cubic(458 - w, 666, 333, 730 - t, 281, 730 - t)
        .cubic(196, 730 - t, l, 638, l, 513)
        .line(l, 13)
        .close(),
    )
  })
}

// Keep the serif kit's feet, head, advances and three callers of arch.
// The shoulder leaves the stem steeply and broadens through a horizontal crest.
// Its inside edge has its own apex, so the counter stays open under heavy stems.
function shoulders({ font, arch, head }, refine, axes) {
  arch.replace((p, { span, drop = 0, second = false, followed = false, returning = false }) => {
    const w = Math.round(p.stem * 0.885)
    const t = Math.round(p.hair * 0.89)
    const crest = 499
    const start = 332 - drop
    const turn = returning ? 344 : followed ? 282 : 306
    const k = romanShoulder(p.shoulder, returning, refine ? axes : romanDefaults, refine && followed)
    // A wide entry handle on an inverted shoulder pinches the stroke
    // before the right post, especially at high contrast. Keep the lower
    // return nearly as upright as the approach to n.
    return pressureArch(span, crest, {
      weight: w,
      thin: t * 1.15,
      join: start,
      turn,
      k,
      inside: span * (returning ? 0.566 : 0.552),
      approach: returning ? 0.2 : 0.165,
      opening: start - t * 2.3 - 69,
      overlap: second ? 24 : 8,
      foot: 11,
    })
  })
  font.redraw('u', ({ stem }) => {
    const w = Math.round(stem * 0.885)
    const r = 395
    return glyph(
      r + w + 71,
      head({ width: w }).translate(70, 490),
      head({ width: w }).translate(r, 490),
      arch({ span: r - 70 - w, drop: refine ? -9 : 8, returning: refine })
        .scale(-1, -1)
        .translate(r, 489),
      rect(r, 24, w, 449),
      head({ width: w })
        .scale(-1, -1)
        .translate(r + w, 0),
    )
  })
}

// Carry forward the original reference letters' sidebearings. The ordinary
// Runery fitter derives pairs from these four models after any hand edits.
export function romanFoundation(values, { beforeShoulders = false, beforeRefinement = false, roundU = false, draftKeys } = {}) {
  const kit = makeRoman()
  const font = kit.font
  const axes = { ...romanDefaults, ...values }
  font.set(
    Object.fromEntries(
      Object.entries(values).filter(
        ([key]) => Object.hasOwn(romanRegistry, key) && !Object.hasOwn(romanAxes, key),
      ),
    ),
  )
  if (!beforeShoulders) shoulders(kit, !beforeRefinement, axes)
  const refine = !beforeShoulders && !beforeRefinement
  if (refine) configureRoman(kit, axes)
  if (refine) refineRoman(kit, axes)
  complete(kit, refine, refine ? axes : romanDefaults)
  if (refine) varyRoman(kit, axes)
  const { width, slant, capHeight, xHeight, ascender, descender } = refine ? axes : romanDefaults
  const sides = [...'noHO'].map((key) => {
    const g = font.get(key)
    const { left, right } = ops.outline(g).bounds
    return key + '=' + Math.round(left * width) + ',' + Math.round((g.advance - right) * width)
  })
  const rows = [
    `cap ${capHeight} x ${xHeight} asc ${ascender} desc -${descender}`,
    `thick ${values.stem * width} thin ${values.hair}${slant ? ' slant ' + slant : ''}`,
    `gap 62 minimum 40 attach 0 space ${Math.round(244 * width)} marks round`,
    'sides ' + sides.join(' '),
  ]
  const repaired = new Set()
  const drawings = new Map()
  const alternates = refine ? singleStoreys(kit, axes) : new Map()
  // Live proofs only need the word, spacing models, shared figures and borrowed pieces.
  const subset = draftKeys && new Set([...draftKeys, ...'noHO69I'])
  for (const key of bases) {
    if (subset && !subset.has(key)) continue
    if (refine && key === 'g' && axes.gForm === 'double') {
      drawings.set(key, loopRows('roman', axes))
      continue
    }
    if (alternates.has(key)) {
      drawings.set(key, ops.union(...alternates.get(key).layers))
      continue
    }
    const g = font.get(key)
    // The turned numerals already have one complete outline. Welding
    // them before a metric change splits the return at an extremum,
    // leaving two tiny adjacent curves when .letters welds it again.
    // Keep historical snapshots at the original working coordinates.
    const projectTurn = refine && '3569'.includes(key)
    // Keep the tangent pairs and the intersections with a borrowed
    // bowl in their original layers. Fit what .letters will render.
    const layered = refine && '4alrðœß&æ'.includes(key)
    const native = layered
      ? ops.union(...g.layers.map((s) => projectRoman(key, s, axes)))
      : projectTurn
        ? g.layers[0]
        : ops.outline(g)
    // A round u borrows only the upper portion of these named layers.
    // Repairing the discarded lower turn would collapse them into a path
    // and prevent a live change of weight or entry. Check the new u whole.
    if (refine && roundU && key === 'u') drawings.set(key, native)
    else if (subset) drawings.set(key, layered ? native : projectRoman(key, native, axes))
    else if (refine) drawings.set(key, shapeRoman(key, native, axes, g.advance, repaired, layered))
    else rows.push(key + ': body=path ' + native.d)
  }
  if (refine && drawings.has('1')) drawings.set('1', refineOne(drawings.get('1'), axes))
  if (refine && drawings.has('s')) drawings.set('s', spineRow('roman', drawings.get('s'), axes))
  if (refine && drawings.has('c')) drawings.set('c', openRow('roman', drawings.get('c'), axes))
  if (refine) rows.push(...romanRows(kit, axes, drawings, repaired, alternates))
  if (refine) rows.push('curveFit serifs')
  return rows.join('\n') + '\n'
}
