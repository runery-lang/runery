import { sources } from './oldstyle-source.mjs'
import { controlValues, form, measure } from './foundation-controls.mjs'
import { fillRows, nativeRecipe, renderNative, sourceRows } from './native-source.mjs'

export const oldstyleRegistry = Object.freeze({
  width: measure('Width', 'Proportions', 1, 0.86, 1.14, 0.01, 'Horizontal skeleton scale. Stems keep their weight.'),
  capHeight: measure('Cap height', 'Proportions', 680, 640, 730, 1, 'Height of the capitals and lining figures in font units.'),
  xHeight: measure('X-height', 'Proportions', 442, 405, 490, 1, 'Height of the lowercase in font units. Small values look older.'),
  ascender: measure('Ascender', 'Proportions', 742, 700, 805, 1, 'Height of b, d, f, h, k and l, normally above the capitals.'),
  descender: measure('Descender', 'Proportions', 236, 195, 285, 1, 'Depth of g, j, p, q and y below the baseline.'),
  stem: measure('Stem', 'Stroke', 84, 66, 112, 1, 'Lowercase stem thickness. Capitals follow at 112 percent.'),
  hair: measure('Hairline', 'Stroke', 33, 24, 46, 1, 'Thinnest stroke of the nib. Raise it for sturdy text.'),
  stress: measure('Stress angle', 'Stroke', 24, 8, 32, 1, 'Angle of the nib in degrees. Leans the axis of every bowl and turn to the left.'),
  roundness: measure('Roundness', 'Curves', 1, 0.95, 1.05, 0.01, 'Fullness of bowls and shoulders.'),
  shoulderJoin: measure('Branch height', 'Curves', 0, -18, 22, 1, 'Raise or lower the point where arches and bowls grow out of a stem.'),
  aperture: measure('Aperture', 'Curves', 0, -14, 22, 1, 'Open the mouths of a, c, e, C and G.'),
  serifStyle: form('Serif style', 'Serifs', ['bracketed', 'wedge', 'slab', 'flare'], 'Transition from stem to serif.'),
  reach: measure('Serif reach', 'Serifs', 44, 30, 58, 1, 'Projection of a serif beyond its stem.'),
  lip: measure('Serif lip', 'Serifs', 19, 14, 28, 1, 'Thickness at the tip of a serif.'),
  bracket: measure('Bracket rise', 'Serifs', 40, 24, 56, 1, 'Height of the curve from the lip into the stem.'),
  tension: measure('Bracket tension', 'Serifs', 0.6, 0.45, 0.75, 0.01, 'Length of the handles at the bracket.'),
  cup: measure('Cup depth', 'Serifs', 4, 0, 8, 0.5, 'Hollow under the feet.'),
  asymmetry: measure('Serif asymmetry', 'Serifs', 0.16, 0, 0.3, 0.01, 'Lengthens the outgoing side of a serif and shortens the incoming side.'),
  flag: measure('Head slope', 'Serifs', 34, 18, 48, 1, 'Drop of the sloping serif at the top of i, n, b and l.'),
  crossbar: measure('Crossbar', 'Construction', 350, 318, 382, 1, 'Height of the bars and waists of the capitals at the standard cap height.'),
  eBar: measure('e bar slope', 'Construction', 0, 0, 40, 1, 'Rise of the bar of e across its bowl. High values recall Venetian type.'),
  splay: measure('M splay', 'Construction', 1, 0, 1.8, 0.05, 'Spread of the outer strokes of M.'),
  legLength: measure('Leg length', 'Construction', 1, 0.92, 1.12, 0.01, 'Reach of the legs of K and R.'),
  tailLength: measure('Q tail length', 'Construction', 1, 0.7, 1.35, 0.01, 'Reach of the tail of Q.'),
  aForm: form('Lowercase a', 'Construction', ['double', 'single'], 'Number of storeys.'),
  gForm: form('Lowercase g', 'Construction', ['double', 'single'], 'A closed lower loop with an ear, or an open tail.'),
  uForm: form('Lowercase u', 'Construction', ['stem', 'round'], 'A returning shoulder with an upright, or a continuous round bottom.'),
  legForm: form('R leg', 'Construction', ['swept', 'straight'], 'A leg that swells and lifts at its end, or a straight diagonal on a serif.'),
  terminalForm: form('Terminals', 'Details', ['teardrop', 'cut'], 'End a, c, f, g, j, r, y and the round figures in a drop or in a plain cut of the pen.'),
  terminalSize: measure('Terminal size', 'Details', 1, 0.86, 1.16, 0.01, 'Weight of those terminals in relation to the stem.'),
  dotForm: form('Dot shape', 'Details', ['round', 'square', 'diamond'], 'Shape of the dots on i, j and related punctuation.'),
  dotScale: measure('Dot size', 'Details', 1, 0.8, 1.24, 0.01, 'Size of the dots in relation to the stem.'),
  dotLift: measure('Dot lift', 'Details', 0, -28, 44, 1, 'Move the dots above i and j.'),
  figureForm: form('Figure height', 'Figures', ['lining', 'oldstyle'], 'Stand at the capitals, or rise and hang with the lowercase.'),
  zeroForm: form('Zero', 'Figures', ['plain', 'slashed', 'dotted'], 'How zero is told apart from O.'),
  fourForm: form('4 construction', 'Figures', ['closed', 'open'], 'Close the top of the figure or leave it open.'),
  sevenBar: form('7 crossbar', 'Figures', ['plain', 'crossed'], 'Add a bar through the diagonal.'),
  slant: measure('Slant', 'Posture', 0, -10, 12, 1, 'Oblique angle in degrees.'),
  spacing: measure('Letter spacing', 'Spacing', 1, 0.8, 1.45, 0.01, 'Scale the optical targets and model sidebearings before pair fitting.'),
  wordSpace: measure('Word space', 'Spacing', 1, 0.7, 1.55, 0.01, 'Set the blank between words independently of letter spacing.'),
})

// Which drawing each choice selects. A choice that is absent here is the row
// already drawn for that character.
const alternates = Object.freeze({
  aForm: { single: ['a', '_a_single'] },
  gForm: { single: ['g', '_g_single'] },
  uForm: { round: ['u', '_u_round'] },
  legForm: { straight: ['R', '_R_straight'] },
  zeroForm: { slashed: ['0', '_zero_slashed'], dotted: ['0', '_zero_dotted'] },
  fourForm: { open: ['4', '_four_open'] },
  sevenBar: { crossed: ['7', '_seven_bar'] },
})

// Horizontal and vertical pull from the tension, and the share of lip, rise and reach each
// style keeps. A wedge starts from a fixed pull, or low tension would leave a visible elbow.
const styles = Object.freeze({
  bracketed: { across: [0.3, 0.45], up: [0.24, 0.6], lip: 1, rise: 1, reach: 1 },
  wedge: { across: [0.25, 0.28], up: [0.25, 0.4], lip: 0.72, rise: 1.12, reach: 0.96 },
  slab: { across: [0, 1.18], up: [0, 0.86], lip: 1.42, rise: 0.56, reach: 1.02 },
  flare: { across: [0, 0.6], up: [0, 1.12], lip: 0.8, rise: 1.7, reach: 0.79 },
})

export function oldstyleParameters(patch = {}) {
  return controlValues('oldstyle', oldstyleRegistry, patch)
}

const n = (v) => +v.toFixed(4)
/** The complete editable source for these controls, as ordinary .letters rows. */
export function oldstyle(patch = {}) {
  return generate(oldstyleParameters(patch))
}

export function generate(p) {
  const style = styles[p.serifStyle],
    hanging = p.figureForm === 'oldstyle',
    // A wider alphabet needs proportionally more air. Heavy stems need slightly less.
    air = p.spacing * (0.55 + 0.45 * p.width) * (1 - (p.stem - 84) * 0.0024)
  const side = (v) => Math.round(v * air)
  // Settings accept plain numbers only, so everything derived is written out.
  const settings = {
    cap: p.capHeight,
    x: p.xHeight,
    asc: p.ascender,
    desc: -p.descender,
    thick: p.stem,
    thin: p.hair,
    stress: p.stress,
    lip: n(p.lip * style.lip),
    rise: n(p.bracket * style.rise),
    cup: p.cup,
    gap: side(78),
    // Leave room for a word break even at narrow widths with loose tracking.
    space: Math.round(Math.max(214 * (0.4 + 0.6 * p.width) * p.wordSpace, p.xHeight * 0.21 + 84 * p.spacing)),
    marks: p.dotForm === 'round' ? 'round' : p.dotForm,
    dot: Math.round((68 + p.stem * 0.48) * p.dotScale),
    bar: Math.round(p.hair * 0.75 + p.stem * 0.25),
    slant: p.slant,
  }
  const lets = {
    wd: p.width,
    kr: p.roundness,
    run: n(p.reach * style.reach),
    pullA: n(Math.min(0.86, style.across[0] + p.tension * style.across[1])),
    pullB: n(Math.min(0.86, style.up[0] + p.tension * style.up[1])),
    skew: p.asymmetry,
    fd: p.flag,
    join: p.shoulderJoin,
    aperture: p.aperture,
    crossbar: p.crossbar,
    eTilt: p.eBar,
    splay: p.splay,
    leg: p.legLength,
    tail: p.tailLength,
    drop: n(p.terminalSize * (p.terminalForm === 'cut' ? 0.72 : 1)),
    dotScale: p.dotScale,
    dotLift: p.dotLift,
    figT: p.capHeight,
    lowT: hanging ? p.xHeight : p.capHeight,
    figD: hanging ? p.xHeight - p.capHeight : 0,
  }
  const rows = sourceRows(sources)
  const bodies = new Map(
    rows.filter((row) => /^_\w+: /.test(row)).map((row) => [row.slice(0, row.indexOf(':')), row]),
  )
  const swap = new Map()
  // Both returns use a single authored contour. Change only the turn.
  if (p.terminalForm === 'cut') {
    const body = bodies.get('_fall').slice('_fall: '.length)
    if (!body.includes('U $r $slant')) throw Error('Missing Old Style return')
    swap.set('_fall', body.replace('U $r $slant', 'L$cutX $desc'))
  }
  for (const [key, choices] of Object.entries(alternates)) {
    const pick = choices[p[key]]
    if (pick) swap.set(pick[0], bodies.get(pick[1]).slice(pick[1].length + 2))
  }
  return fillRows('oldstyle', rows, settings, lets, (row) => {
    if (row.startsWith('_dot: ')) return row.replace('form=round', 'form=' + p.dotForm)
    const key = row.slice(0, row.indexOf(': '))
    const body = swap.get(key) ?? row.slice(key.length + 2)
    // A drop is a round end of the pen. The other choice cuts the same stroke square to its path.
    return key + ': ' + (p.terminalForm === 'cut' ? body.replace(/ ([se])=round\b/g, ' $1=cut') : body)
  }, (row) => row.replace(/([noHO])=(\d+),(\d+)/g, (_, key, l, r) => key + '=' + side(+l) + ',' + side(+r)))
}

export function oldstyleRecipe(input = {}) {
  return nativeRecipe('oldstyle', oldstyleParameters, input)
}

export function renderOldstyle(input) {
  return renderNative(generate, oldstyleRecipe(input))
}
