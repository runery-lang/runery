import { sources } from './mono-source.mjs'
import { controlValues, form, measure } from './foundation-controls.mjs'
import { fillRows, nativeRecipe, renderNative, sourceRows } from './native-source.mjs'

export const monoRegistry = Object.freeze({
  width: measure('Width', 'Proportions', 1, 0.9, 1.1, 0.01, 'Cell width relative to 600 units. Every character keeps the same cell, and stems keep their weight.'),
  capHeight: measure('Cap height', 'Proportions', 700, 660, 740, 1, 'Height of capitals and figures in font units.'),
  xHeight: measure('X-height', 'Proportions', 520, 480, 560, 1, 'Height of the lowercase in font units.'),
  ascender: measure('Ascender', 'Proportions', 750, 700, 810, 1, 'Height of b, d, f, h, k and l. Brackets follow it.'),
  descender: measure('Descender', 'Proportions', 190, 160, 230, 1, 'Depth of g, j, p, q and y below the baseline.'),
  weight: measure('Weight', 'Stroke', 84, 48, 124, 1, 'Stem thickness of the lowercase. Capitals, crowded letters and signs follow at their own rates.'),
  contrast: measure('Contrast', 'Stroke', 0.1, 0.02, 0.2, 0.01, 'Fraction removed from horizontal strokes.'),
  signWeight: measure('Sign weight', 'Stroke', 1, 0.9, 1.15, 0.01, 'Weight of brackets and operators relative to the letters.'),
  squareness: measure('Squareness', 'Curves', 0.575, 0.55, 0.66, 0.005, 'Handle length of every bowl and shoulder. 0.55 is elliptical and 0.66 nearly boxed.'),
  aperture: measure('Aperture', 'Curves', 0, -30, 36, 1, 'Open the mouths of a, c, e, C, G, 3, 6 and 9.'),
  shoulderJoin: measure('Shoulder join', 'Curves', 0, -36, 36, 1, 'Raise or lower the point where arches and bowls leave their posts.'),
  crossbar: measure('Crossbar', 'Construction', 0, -30, 36, 1, 'Move the bars and waists of the capitals.'),
  mVertex: measure('M vertex', 'Construction', 0.36, 0, 0.48, 0.01, 'Height of the vertex of M as a fraction of cap height.'),
  wVertex: measure('W vertex', 'Construction', 0.64, 0.5, 1, 0.01, 'Height of the middle of W as a fraction of cap height.'),
  footLength: measure('Foot length', 'Construction', 1, 0.7, 1.06, 0.01, 'Length of the feet and flags that let i, j, l, r and 1 hold a cell.'),
  tailLength: measure('Tail length', 'Construction', 1, 0.6, 1.14, 0.01, 'Length of the level exits on f, g, j, l and t.'),
  axis: measure('Operator height', 'Signs', 318, 270, 360, 1, 'Center line shared by plus, minus, equals, angles, tilde and arrows.'),
  dotForm: form('Dot shape', 'Details', ['round', 'square', 'diamond'], 'Shape of tittles, periods and colons.'),
  dotScale: measure('Dot size', 'Details', 1, 0.8, 1.22, 0.01, 'Size of every dot in relation to the stem.'),
  dotLift: measure('Dot lift', 'Details', 0, -30, 36, 1, 'Move the tittles above i and j.'),
  aForm: form('Lowercase a', 'Alternates', ['double', 'single'], 'Number of storeys.'),
  gForm: form('Lowercase g', 'Alternates', ['single', 'double', 'book', 'open', 'square', 'tilt'], 'Single storey, original double, swept ear, open loop, square bowls or tilted link.'),
  iForm: form('Lowercase i', 'Alternates', ['slab', 'tail'], 'Stand on a foot or leave with a curved tail.'),
  lForm: form('Lowercase l', 'Alternates', ['tail', 'slab', 'hook'], 'A flag with a curved tail, a flag with a foot, or a tail alone.'),
  rForm: form('Lowercase r', 'Alternates', ['slab', 'plain'], 'Add a foot under the post.'),
  yForm: form('Lowercase y', 'Alternates', ['straight', 'swept'], 'Two diagonals, or a u with the tail of g.'),
  zeroForm: form('Zero', 'Alternates', ['slashed', 'dotted', 'plain'], 'How zero is told apart from O.'),
  oneForm: form('One', 'Alternates', ['slab', 'plain'], 'Add a foot under the figure.'),
  threeForm: form('Three', 'Alternates', ['round', 'flat'], 'A round or an angular upper half.'),
  fourForm: form('Four', 'Alternates', ['closed', 'open'], 'Close the top of the figure or leave it open.'),
  sevenBar: form('Seven', 'Alternates', ['plain', 'crossed'], 'Add a bar through the diagonal.'),
  tailForm: form('Tail of Q', 'Alternates', ['crossing', 'short'], 'A diagonal through the bowl or a short drop under it.'),
  starForm: form('Asterisk', 'Alternates', ['operator', 'raised'], 'Center the asterisk with the operators or hang it at the capitals.'),
})

// Which drawing each choice selects. A choice that is absent here is the row
// already drawn for that character.
const alternates = Object.freeze({
  aForm: { single: ['a', '_a_single'] },
  gForm: { double: ['g', '_g_double'], book: ['g', '_g_book'], open: ['g', '_g_open'], square: ['g', '_g_square'], tilt: ['g', '_g_tilt'] },
  iForm: { tail: ['i', '_i_tail'] },
  lForm: { slab: ['l', '_l_slab'], hook: ['l', '_l_hook'] },
  rForm: { plain: ['r', '_r_plain'] },
  yForm: { swept: ['y', '_y_swept'] },
  zeroForm: { dotted: ['0', '_zero_dotted'], plain: ['0', '_zero_plain'] },
  oneForm: { plain: ['1', '_one_plain'] },
  threeForm: { flat: ['3', '_three_flat'] },
  fourForm: { open: ['4', '_four_open'] },
  sevenBar: { crossed: ['7', '_seven_bar'] },
  tailForm: { short: ['Q', '_Q_short'] },
  starForm: { raised: ['*', '_star_raised'] },
})

export function monoParameters(patch = {}) {
  return controlValues('mono', monoRegistry, patch)
}

/** The complete editable source for these controls, as ordinary .letters rows. */
export function mono(patch = {}) {
  return generate(monoParameters(patch))
}

export function generate(p) {
  // The shared metrics file derives horizontal weight, dots and bars.
  const settings = {
    cap: p.capHeight,
    x: p.xHeight,
    asc: p.ascender,
    desc: -p.descender,
    thick: p.weight,
    mono: Math.round(600 * p.width),
    marks: p.dotForm,
  }
  const lets = {
    k: p.squareness,
    contrast: p.contrast,
    aperture: p.aperture,
    joint: p.shoulderJoin,
    crossbar: p.crossbar,
    mVertex: p.mVertex,
    wVertex: p.wVertex,
    slab: p.footLength,
    tail: p.tailLength,
    axis: p.axis,
    dotScale: p.dotScale,
    dotLift: p.dotLift,
    signScale: p.signWeight,
  }
  const rows = sourceRows(sources)
  const bodies = new Map(rows.filter((row) => /^_\w+: /.test(row)).map((row) => [row.slice(0, row.indexOf(':')), row]))
  const swap = new Map()
  for (const [key, choices] of Object.entries(alternates)) {
    const pick = choices[p[key]]
    if (!pick) continue
    const [letter, piece] = pick
    swap.set(letter, bodies.get(piece).slice(piece.length + 2))
  }
  return fillRows('mono', rows, settings, lets, (row) => {
    const key = row.slice(0, 1)
    return row.startsWith(key + ': ') && swap.has(key) ? key + ': ' + swap.get(key) : row
  })
}

export function monoRecipe(input = {}) {
  return nativeRecipe('mono', monoParameters, input)
}

export function renderMono(input) {
  return renderNative(generate, monoRecipe(input))
}
