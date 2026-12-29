import { sources } from './humanist-source.mjs'
import { controlValues, form, measure } from './foundation-controls.mjs'
import { fillRows, nativeRecipe, renderNative, sourceRows } from './native-source.mjs'

export const humanistRegistry = Object.freeze({
  width: measure('Width', 'Proportions', 1, 0.86, 1.16, 0.01, 'Scale of the counters. Stems keep their weight.'),
  capHeight: measure('Cap height', 'Proportions', 676, 640, 730, 1, 'Height of flat capitals and figures in font units.'),
  xHeight: measure('X-height', 'Proportions', 490, 440, 535, 1, 'Height of the lowercase in font units.'),
  ascender: measure('Ascender', 'Proportions', 742, 690, 810, 1, 'Height of b, d, f, h, k and l. They normally pass the capitals.'),
  descender: measure('Descender', 'Proportions', 224, 180, 275, 1, 'Depth of g, j, p, q, y and thorn below the baseline.'),
  classic: measure('Classical widths', 'Proportions', 0.6, 0, 1, 0.05, 'Move the capitals from even widths toward inscriptional ones, with wide rounds and narrow B, E, F, L, P, R and S.'),
  weight: measure('Weight', 'Stroke', 84, 50, 124, 1, 'Lowercase stem thickness in font units.'),
  contrast: measure('Contrast', 'Stroke', 0.21, 0.06, 0.36, 0.01, 'Fraction removed from level strokes. Rising diagonals lose part of it.'),
  capWeight: measure('Capital weight', 'Stroke', 1.1, 1.02, 1.18, 0.01, 'Capital stems relative to the lowercase.'),
  stress: measure('Pen angle', 'Stroke', 0.15, 0, 0.24, 0.01, 'Lean of the counters. Zero is upright, larger values thin 11 and 5 o’clock like a broad nib.'),
  roundness: measure('Roundness', 'Curves', 1.01, 0.98, 1.06, 0.01, 'Fullness of every bowl. 1 is elliptical.'),
  aperture: measure('Aperture', 'Curves', 0, -24, 28, 1, 'Open the mouths of a, c, e, s, C, G, S and the figures.'),
  branch: measure('Branch height', 'Curves', 0, -28, 26, 1, 'Raise or lower the point where arches and bowls leave their stems.'),
  shoulder: measure('Shoulder', 'Curves', 0, -20, 24, 1, 'Larger values carry the arches of n, h, m and u further before they turn down.'),
  penCut: measure('Pen cut', 'Terminals', 0.16, 0, 0.3, 0.01, 'Slope of the cut on stem tops and descenders, as a fraction of the stem.'),
  terminalCut: measure('Terminal lean', 'Terminals', 0.26, 0, 0.42, 0.01, 'Lean of the free cuts on a, c, e, f, r, s and the bars, away from vertical.'),
  flare: measure('Stem flare', 'Terminals', 3, 0, 9, 1, 'Swelling at the free ends of upright stems, in font units.'),
  crossbar: measure('Crossbar', 'Construction', 0, -30, 36, 1, 'Move the bars and waists of the capitals.'),
  eSlope: measure('e bar slope', 'Construction', 0, 0, 0.2, 0.01, 'Rise of the bar of e, as in the earliest romans.'),
  mSplay: measure('M splay', 'Construction', 0.4, 0, 1, 0.05, 'Spread of the outer strokes of M.'),
  mVertex: measure('M vertex', 'Construction', 0.12, 0, 0.42, 0.01, 'Height of the middle of M as a fraction of cap height.'),
  legLength: measure('R leg length', 'Construction', 1, 0.9, 1.16, 0.01, 'Reach of the leg of R.'),
  tailLength: measure('Tail length', 'Construction', 1, 0.84, 1.18, 0.01, 'Reach of the tails of Q, g and y.'),
  earLength: measure('g ear length', 'Construction', 1, 0.6, 1.4, 0.01, 'Length of the ear on a double-storey g.', 'gForm', 'double'),
  aForm: form('Lowercase a', 'Alternates', ['double', 'single'], 'Choose the number of storeys.'),
  gForm: form('Lowercase g', 'Alternates', ['single', 'double'], 'Use an open hook or a closed lower loop with a link and an ear.'),
  yForm: form('Lowercase y', 'Alternates', ['straight', 'swept'], 'Continue the diagonal or turn it into a tail.'),
  uForm: form('Lowercase u', 'Alternates', ['stem', 'round'], 'Keep the right stem to the baseline or join both sides in one curve.'),
  lForm: form('Lowercase l', 'Alternates', ['straight', 'hooked'], 'Keep a plain stem or curve its exit.'),
  legForm: form('R leg', 'Alternates', ['straight', 'swept'], 'A straight falling stroke or a leg that lands level.'),
  zeroForm: form('Zero', 'Alternates', ['plain', 'slashed', 'dotted'], 'Distinguish zero from the capital O.'),
  fourForm: form('Four', 'Alternates', ['closed', 'open'], 'Keep the triangle or separate the strokes at the top.'),
  sevenBar: form('Seven', 'Alternates', ['plain', 'crossed'], 'Add a bar through the diagonal.'),
  dotForm: form('Dot shape', 'Details', ['round', 'square', 'diamond'], 'Shape of the dots on i, j and related punctuation.'),
  dotScale: measure('Dot size', 'Details', 1, 0.8, 1.25, 0.01, 'Size of the dots in relation to the stem.'),
  dotLift: measure('Dot lift', 'Details', 0, -26, 44, 1, 'Move the dots above i and j.'),
  slant: measure('Slant', 'Posture', 0, -8, 14, 1, 'Oblique angle in degrees.'),
  spacing: measure('Letter spacing', 'Spacing', 1, 0.8, 1.45, 0.01, 'Scale the optical targets before pair fitting.'),
  wordSpace: measure('Word space', 'Spacing', 1, 0.7, 1.55, 0.01, 'Set the blank between words independently of letter spacing.'),
})

// Which piece each choice selects. The row already in the drawings is the default.
const alternates = Object.freeze({
  aForm: { single: ['a', '_a_single'] },
  gForm: { double: ['g', '_g_double'] },
  yForm: { swept: ['y', '_y_swept'] },
  uForm: { round: ['u', '_cup'] },
  lForm: { hooked: ['l', '_l_hooked'] },
  legForm: { swept: ['R', '_leg_swept', '_leg_straight'] },
  zeroForm: { slashed: ['0', '_zero_slashed'], dotted: ['0', '_zero_dotted'] },
  fourForm: { open: ['4', '_four_open'] },
  sevenBar: { crossed: ['7', '_seven_crossed'] },
})

export function humanistParameters(patch = {}) {
  return controlValues('humanist', humanistRegistry, patch)
}

const n = (v) => +v.toFixed(3)
/** The complete editable source for these controls, as ordinary .letters rows. */
export function humanist(patch = {}) {
  return generate(humanistParameters(patch))
}

export function generate(p) {
  // Settings accept plain numbers only, so the derived ones are written out.
  const settings = {
    cap: p.capHeight,
    x: p.xHeight,
    asc: p.ascender,
    desc: -p.descender,
    thick: p.weight,
    thin: n(p.weight * (1 - p.contrast)),
    slant: p.slant,
    gap: n(84 * p.spacing),
    space: Math.round(226 * p.width * p.wordSpace),
    marks: p.dotForm,
    dot: Math.round((52 + p.weight * 0.62) * p.dotScale),
    bar: Math.round(p.weight * (1 - p.contrast) * (1.02 - 0.0011 * p.weight)),
  }
  const lets = {
    wide: p.width, classic: p.classic, capWeight: p.capWeight, tilt: p.stress, full: p.roundness,
    open: p.aperture, branch: p.branch, crown: p.shoulder, penCut: p.penCut, flare: p.flare, nip: p.terminalCut,
    crossbar: p.crossbar, eSlope: p.eSlope, splay: p.mSplay, mVertex: p.mVertex, leg: p.legLength,
    tail: p.tailLength, ear: p.earLength, dotScale: p.dotScale, dotLift: p.dotLift,
  }
  const rows = sourceRows(sources)
  const swap = new Map()
  for (const [key, choices] of Object.entries(alternates)) {
    const pick = choices[p[key]]
    if (!pick) continue
    const [letter, piece, instead] = pick
    if (!rows.some((row) => row.startsWith(piece + ': '))) throw Error('No drawing for ' + piece)
    swap.set(letter, (body) => (instead ? body.replace(instead, piece) : piece))
  }
  // Bearings of the four control letters. Air follows the counters, so it grows
  // with width and shrinks as the stems fill the page.
  const air = (v) => n(v * (0.4 + 0.6 * p.width) * (1 - (p.weight - 84) * 0.0032) * p.spacing)
  const sides = 'sides n=' + air(62) + ',' + air(58) + ' o=' + air(36) + ' H=' + air(72) + ' O=' + air(42)
  return fillRows('humanist', rows, settings, lets, (row) => {
    if (row.startsWith('_dot: ')) return row.replace('form=round', 'form=' + p.dotForm)
    const key = row.slice(0, 1)
    return row.startsWith(key + ': ') && swap.has(key) ? key + ': ' + swap.get(key)(row.slice(3)) : row
  }, () => sides)
}

export function humanistRecipe(input = {}) {
  return nativeRecipe('humanist', humanistParameters, input)
}

export function renderHumanist(input) {
  return renderNative(generate, humanistRecipe(input))
}
