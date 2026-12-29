// Every snippet is run by the reference builder. Keep each one independent.
const primary = (imports, code) => 'import { ' + imports + " } from 'runery-lang'\n\n" + code
const type = primary(
  'family, range, stem, punch, oval, svg',
  `const font = family('Port', {
  weight: range(82, 54, 128)
})

const end = { reach: 66, rise: 60, lip: 26 }
font.letter('I', p =>
  stem([0, 0], [0, 700], p.weight, { top: end, bottom: end })
)
font.letter('O', p => punch(
  oval(0, 350, 300, 362),
  oval(0, 350, 300 - p.weight, 328)
))

font.edit({ weight: 110 })
console.log(svg(font, 'IOI'))`,
)
const binding = primary(
  'family, range, rect',
  `const font = family('Page', {
  width: range(94, 56, 134)
})
const half = font.part('half', p => p.width / 2)
const post = font.part('post', p =>
  rect(-half(), 0, p.width, 700)
)
const fixed = post.with({ width: 80 })

font.letter('I', () => fixed(), 40)
font.letter('H', () => [
  post(), post().translate(380, 0), rect(0, 330, 380, 40)
], 40)
console.log(font.users('width')) // ['H']
console.log(font.trace('I'))`,
)
const bowls = primary(
  'oval, punch, zones',
  `const { center, radius } = zones(0, 700, 12)
const body = oval(0, center, 300, radius)
const hole = oval(0, center, 214, radius - 34)
const bowl = punch(body, hole)
console.log(bowl.bounds)`,
)
const pen = primary(
  'outline, point, line, bow, cubic',
  `const shoulder = outline(
  point(0, 0),
  line(0, 380),
  bow(170, 520, 20),
  cubic(300, 520, 360, 460, 360, 320),
  line(360, 0)
)
console.log(shoulder.d)`,
)
const stem = primary(
  'stem',
  `const foot = { reach: 62, rise: 52, lip: 24, ease: true }
const post = stem([0, 0], [60, 700], 88, {
  bottom: foot,
  top: { ...foot, reach: 48 }
})
console.log(post.bounds)`,
)
const check = primary(
  'family, contracts, oval, punch',
  `import { review } from 'runery-lang/compose'

const font = family('Round')
font.letter('O', () => punch(
  oval(0, 350, 300, 362),
  oval(0, 350, 216, 330)
), 40)
const policy = contracts({
  defaults: { bodies: 1, counters: 1, top: 712 }
})(font.keys)
console.log(review(font, policy).summary)`,
)
const save = primary(
  'family, rect',
  `import { compile, shape } from 'runery-lang/export'
import { webfont, fontFace } from 'runery-lang/web'

const font = family('Beam')
font.letter('I', () => rect(0, 0, 80, 700), 40)
const result = compile(font, { strict: true })
console.log(shape(result, 'II').advance)
const { bytes, web } = webfont(result)
console.log(fontFace(web, 'Beam.woff2'), bytes.length)`,
)
const variable = primary(
  'family, rect, interpolate',
  `import { axis, inspectVariable } from 'runery-lang/variable'

const design = {
  axes: [axis('wght', 100, 400, 900)],
  draw({ wght }) {
    const w = interpolate(wght, { 100: 32, 400: 86, 900: 158 })
    return family('Beam').letter('I', () => rect(0, 0, w, 700), 35)
  }
}
console.log(inspectVariable(design).ok)`,
)
const rim = primary(
  'profile, stroke, outline',
  `const rim = profile(stroke(
  [0, 0], [60, -18, 160, -18, 220, 0]
))
const bar = outline(
  [0, 0], rim(340, 0), [340, 60], rim(0, 60, 0.6)
)
console.log(bar.d)`,
)
const curve = primary(
  'path, at, split',
  `const arc = path(0, 0)
  .cubic(0, 200, 240, 200, 240, 0)
  .open()
const edge = arc.contours[0].edges[0]
const [left, right] = split(edge, 0.5)
console.log(at(edge, 0.5), left, right)`,
)
const publishing = primary(
  'family, rect',
  `import { writeFont } from 'runery-lang/export'

const font = family('Rail')
font.letter('I', () => rect(0, 0, 72, 700), 48)
const report = writeFont('Rail.woff2', font, {
  strict: true,
  opentype: { metadata: { weight: 450, style: 'Book' } }
})
console.log(report.web.css)`,
)
const exchange = primary(
  'family, rect',
  `import { writeUFO, readUFO } from 'runery-lang/ufo'

const font = family('Station')
font.letter('I', () => rect(0, 0, 92, 700), 40)
writeUFO('Station.ufo', font, { strict: true })
const edited = readUFO('Station.ufo')
console.log(edited.font.get('I').advance, edited.warnings)`,
)
const probes = primary(
  'rect, checkProbe, measure, section',
  `const shape = rect(0, 0, 84, 700)
const probe = {
  name: 'Upright',
  at: [42, 350], direction: [1, 0],
  min: 80, max: 88
}
console.log(section(shape, [0, 350]).ink)
console.log(measure(shape, probe).width)
console.log(checkProbe(shape, probe)) // no findings`,
)
const axes = primary(
  'family, rect',
  `import { axis, writeVariable } from 'runery-lang/variable'

const design = {
  axes: [axis('wght', 100, 400, 900)],
  draw: ({ wght }) => family('Meter')
    .letter('I', () => rect(0, 0, 30 + wght / 8, 700), 42)
}
const report = writeVariable('Meter.woff2', design)
console.log(report.samples, report.web.css)`,
)
const samples = [
  ['writeFont', publishing],
  ['readUFO writeUFO', exchange],
  ['checkProbe measure section', probes],
  ['writeVariable', axes],
  [
    'selectFont',
    primary(
      'family, rect, range',
      `import { selectFont } from 'runery-lang/agent'

const font = family('Mark', { stem: range(72, 48, 120) })
font.letter('I', p => rect(0, 0, p.stem, 700), 60)
const result = selectFont('Mark.otf', font, [
  { stem: 64 }, { stem: 98 }
], { policy: { expect: { I: { minInk: 50000 } } } })
if (result.ok) console.log(result.selected, result.values)`,
    ),
  ],
  [
    'project evaluate',
    `import { project, evaluate } from 'runery-lang/compose'

const plan = project({
  name: 'Pitch', keys: 'I', groups: { caps: 'I' },
  controls: { thickness: 78 }
})
const modules = {
  caps: ({ G, rect, p }) => G('I', rect(0, 0, p.thickness, 700))
}
const edition = plan.render(modules, { thickness: 90 })
console.log(edition.review().ok, edition.font.get('I').advance)
console.log(evaluate(plan, modules, [{ thickness: 100 }]).passed)`,
  ],
  [
    'part',
    primary(
      'part, rect',
      `const foot = part({ reach: 40, height: 26 }, p =>
  rect(-p.reach, 0, 80 + 2 * p.reach, p.height)
)
const shorter = foot.with({ reach: 24 })
console.log(foot().bounds, shorter().bounds)`,
    ),
  ],
  [
    'guard reviewer',
    primary(
      'family, rect, guard, reviewer',
      `import { ops } from 'runery-lang/compose'

const font = family('Signal', { width: 80 })
font.letter('I', p => rect(0, 0, p.width, 700))
const policy = { ops, expect: { I: { minInk: 50000 } } }
const inspect = reviewer(policy)
console.log(inspect(font).ok)
const change = guard(font, policy).edit({ width: 60 })
console.log(change.committed, font.values.width)`,
    ),
  ],
  [
    'proofSVG compileVariable saveFont',
    primary(
      'family, rect',
      `import { axis, compileVariable } from 'runery-lang/variable'
import { proofSVG } from 'runery-lang/export'
import { saveFont } from 'runery-lang/web'

const result = compileVariable({
  axes: [axis('wght', 100, 400, 900)],
  draw: ({ wght }) => family('Mark')
    .letter('I', () => rect(0, 0, 20 + wght / 10, 700), 42)
})
saveFont('Mark.woff2', result)
console.log(proofSVG(result, 'III', { variations: { wght: 650 } }))`,
    ),
  ],
  [
    'Family.kern Family.pair Family.spacing Family.adjustment clearance layout',
    primary(
      'family, rect, clearance, layout',
      `const font = family('Grid')
font.letter('I', () => rect(0, 0, 90, 700), 40)
font.kern('I', 'I', -76)
font.spacing(clearance(18))
console.log(font.pair('I', 'I'))
console.log(font.adjustment('I', 'I'))
console.log(layout(font, 'III').advance)`,
    ),
  ],
  [
    'band serif capped smoothBracket',
    primary(
      'band, serif, capped, smoothBracket',
      `const post = band([0, 0], [100, 700], 82)
const spec = {
  left: 60, right: 54, lip: 24, rise: 52, profile: smoothBracket
}
const shape = capped(
  serif(post, { ...spec, y: 0, end: 'bottom' }),
  serif(post, { ...spec, y: 700, end: 'top' })
)
console.log(shape.bounds)`,
    ),
  ],
  [
    'asset readAsset',
    primary(
      'asset, readAsset, path',
      `const curve = path(0, 0).cubic(60, -8, 140, -8, 200, 0).open()
const data = JSON.stringify(asset('scoop', curve))
const copy = readAsset(JSON.parse(data))
console.log(copy.d)`,
    ),
  ],
  [
    'Family.redraw Part.replace',
    primary(
      'family, rect, glyph',
      `const font = family('Ink', { width: 84 })
const post = font.part('post', p => rect(0, 0, p.width, 700))
font.letter('I', () => post())
console.log(font.get('I').bounds.top)
post.replace(p => rect(0, 0, p.width, 680))
console.log(font.get('I').bounds.top)
font.redraw('I', () => glyph(188, post().translate(52, 0)))
console.log(font.get('I').advance)`,
    ),
  ],

  [
    'checkpoint',
    primary(
      'family, rect, checkpoint',
      `const face = family('Door', { width: 72 })
face.letter('I', p => rect(0, 0, p.width, 700), 30)
const original = checkpoint(face)
face.letter('L', p => rect(0, 0, p.width, 680), 30)
console.log(original.compare(face).added)`,
    ),
  ],
  [
    'proposalSchema',
    primary(
      'family, range',
      `import { proposalSchema } from 'runery-lang/agent'

const font = family('Bar', { stem: range(78, 60, 110), cap: 700 })
const edits = proposalSchema(font, { locked: ['cap'] })
console.log(edits.items.properties)`,
    ),
  ],
  [
    'designBrief compareProposals',
    primary(
      'family, range, rect',
      `import { designBrief, compareProposals } from 'runery-lang/agent'

const font = family('Bar', {
  weight: range(82, 56, 110)
})
font.letter('I', p => rect(0, 0, p.weight, 700), 30)
console.log(designBrief(font).controls.weight.users)
const review = compareProposals(font, [
  { weight: 124 }, { weight: 104 }
])
console.log(review.trials.map(t => t.error ?? 'pass'))
console.log(font.values)`,
    ),
  ],

  ['family Family range Family.letter Family.edit rect svg', type],
  ['Family.part Part.with Family.users Family.trace', binding],
  ['oval zones punch O C', bowls],
  ['outline point line bow cubic D', pen],
  ['stem', stem],
  ['contracts review', check],
  ['compile shape webfont fontFace', save],
  ['axis interpolate inspectVariable', variable],
  ['profile stroke Shape.fit', rim],
  ['path Pen Pen.cubic Pen.open Shape at split', curve],
  [
    'Family.group',
    primary(
      'family, rect',
      `const font = family('Parts', { stem: 94 })
font.group('straight', 'IL', letter => {
  letter('I', p => rect(0, 0, p.stem, 700))
  letter('L', p => [rect(0, 0, p.stem, 700), rect(0, 0, 380, 32)])
})
console.log(font.owner('L'))`,
    ),
  ],
  [
    'letters',
    `import { letters } from 'runery-lang/letters'

// Pieces only. The names after the dot belong to you.
const face = letters(\`
thick 90 thin 60
_post: stem=0,0 0,700
x.one: _post; second=_post +240,0
x.two: x.one; second 700>500
\`)
console.log(face.keys, face.errors)
console.log(face.links().using, 'of', face.links().letters, 'borrow a piece')`,
  ],
  [
    'latin',
    `import { latin } from 'runery-lang/letters'

const { errors } = latin('x.one: stem=0,0 0,700')
console.log(errors[0].slice(0, 44) + '...')`,
  ],
  [
    'characters logo',
    `import { characters, logo } from 'runery-lang/letters'

// One stroke, posing as a dash. Draw your own letters here.
const mark = \`
thick 90 thin 60
-: bar=0,300 240,300
\`
console.log(logo(mark, '--').svg.length > 0, characters(mark, '-Q').undrawn)`,
  ],
  [
    'pen fill soften tidy outline',
    `import { pen, fill, soften, tidy, outline } from 'runery-lang/letters'
import { weld } from 'runery-lang/compose'

const wave = pen([[0, 0, 30, { d: 60 }], [160, 120, 90, { d: 0 }], [320, 0, 30, { d: -60 }]])
const wedge = fill([0, 0], [60, 0], [30, 90])
const box = soften(outline('M0 0L300 0L300 200L0 200Z'), { out: 40 })
console.log(wave.bounds, wedge.bounds)
console.log(tidy(weld(box)).edges, 'tiny edges in the softened box')`,
  ],
  [
    'lean',
    `import { rect } from 'runery-lang'
import { lean } from 'runery-lang/compose'

const tee = lean(0.2, rect(0, 0, 90, 700), rect(0, 300, 260, 60))
console.log(tee.contours.length, tee.bounds)`,
  ],
  [
    'weld withBearings',
    `import { rect, withBearings } from 'runery-lang'
import { weld } from 'runery-lang/compose'

const slant = 0.22
const joint = weld(rect(0, 0, 95, 700), rect(0, 0, 412, 60))
const italic = joint.transform([1, 0, slant, 1, 0, 0])
const letter = withBearings(italic, { left: 42, right: 26, slant })
console.log(letter.advance, letter.bounds)`,
  ],
  [
    'bases western accents baseLetter',
    `import { bases, western, accents, baseLetter } from 'runery-lang/latin'

console.log([...bases].length, [...western].length, accents.size)
console.log(baseLetter('Ś'), baseLetter('ó'))`,
  ],
  [
    'latinMarks',
    `import { glyph, oval, punch } from 'runery-lang'
import { latinMarks } from 'runery-lang/latin'

const marks = latinMarks({
  cap: 700, x: 475, stem: 88, hair: 40,
  slant: 0, mark: 'round', word: 235
})
const o = glyph(546, punch(oval(273, 238, 232, 249), oval(273, 238, 144, 209)))
const acute = marks.decorate('ó', o.anchor('top', 306, 537), { anchor: 'top' })
console.log(acute.advance, acute.bounds)`,
  ],
  [
    'ribbon',
    primary(
      'ribbon, stroke, sweep',
      `const flourish = stroke([0, 0], ...sweep(
  [0, 0, 38], [270, 98, 'E'], [610, 42, 'E'], [790, 108, 38]
))
const ink = ribbon(flourish, [14, 73, 38, 10])
console.log(ink.bounds)`,
    ),
  ],
  [
    'sweep',
    primary(
      'stroke, sweep',
      `const arch = stroke([0, 0], ...sweep(
  [0, 0, 'N'], [200, 180, 'E'], [400, 0, 'S']
))
console.log(arch.d)`,
    ),
  ],
  [
    'route',
    primary(
      'route',
      `const block = route([0, 0], {
  left: [[0, 700]],
  rim: [[200, 700, 12]],
  right: [[200, 0]]
})
const flatter = block.replace({ rim: [[200, 700, 6]] })
console.log(flatter.close().d)`,
    ),
  ],
  [
    'changes',
    primary(
      'family, changes, rect',
      `const font = family('Port', { width: 70 })
font.letter('I', p => rect(0, 0, p.width, 700), 36)
const delta = changes(font, { width: 100 })
console.log(delta.glyphs[0].advance)
console.log(font.values.width) // still 70`,
    ),
  ],
  [
    'glyph Family.glyph Glyph Glyph.anchor',
    primary(
      'family, rect, glyph',
      `const font = family('Paper')
font.glyph(' ', () => glyph(250))
font.glyph('I', () => glyph(160, rect(40, 0, 80, 700))
  .anchor('top', 80, 725))
console.log(font.get('I').get('top'))`,
    ),
  ],
  [
    'strokeWidth',
    primary(
      'strokeWidth, stem',
      `const from = [0, 0], to = [340, 700]
const width = strokeWidth(from, to, {
  vertical: 90, horizontal: 42, diagonal: -3
})
console.log(stem(from, to, width).d)`,
    ),
  ],
]
export const examples = Object.fromEntries(
  samples.flatMap(([names, code]) => names.split(' ').map((name) => [name, code])),
)

// Evaluated only at build time, against variables in the example above.
// Turn those same results into small, offline illustrations in the manual.
export const illustrations = new Map([
  [type, ['__draw.svg(font, "IOI")', 'Port at weight 110']],
  [binding, ['__draw.svg(font, "HI")', 'Live H and pinned I']],
  [bowls, ['__ink(bowl)', 'Oval with an open counter']],
  [pen, ['__ink(shoulder)', 'A shoulder drawn with lines, bow and cubic']],
  [stem, ['__ink(post)', 'A slanted post with two serifs']],
  [check, ['__draw.svg(font, "O")', 'The reviewed O']],
  [rim, ['__ink(bar)', 'Two fitted rims']],
  [examples['Family.group'], ['__draw.svg(font,"IL")', 'Both letters in group straight']],
  [
    examples.latinMarks,
    ["__draw.svg(__draw.family('Mark').glyph('ó',()=>acute),'ó')", 'An acute accent on a lowercase o'],
  ],
  [
    examples.weld,
    [
      '__draw.svg(__draw.family("Lean").glyph("L",()=>letter),"LL")',
      'Italic margins measured in the writing frame',
    ],
  ],
  [examples.ribbon, ['__ink(ink)', 'A swash with four pressure settings']],
  [examples.band, ['__ink(shape)', 'Capped diagonal with smooth brackets']],
  [examples.clearance, ['__draw.svg(font,"III")', 'Three columns at minimum clearance']],
  [examples.strokeWidth, ['__ink(stem(from,to,width))', 'Weight measured normal to the stroke']],
  ...[variable, axes].map((code) => [
    code,
    [
      '__draw.svg([100,400,900].reduce((result,wght)=>{const snapshot=design.draw({wght}).get("I");return result.glyph(String(wght),()=>snapshot)},__draw.family("Weights")),["100","400","900"])',
      'The masters at weights 100, 400 and 900',
    ],
  ]),
])
