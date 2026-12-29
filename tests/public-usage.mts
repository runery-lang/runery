import {
  ribbon,
  stroke,
  family,
  range,
  zones,
  strokeWidth,
  changes,
  point,
  line,
  bow,
  cubic,
  outline,
  contracts,
  rect,
  type Letter,
  type Trace,
  type GlyphChange,
} from 'runery-lang'
import { review } from 'runery-lang/compose'

const flourish = stroke([0, 0], [0, 130, 120, 140, 230, 140])
ribbon(flourish, [12, 55], { end: 'butt' })
// @ts-expect-error Only explicit terminal shapes are available.
ribbon(flourish, [12, 55], { start: 'square' })
import { compile, writeFont } from 'runery-lang/export'
import { fontFace, webfont } from 'runery-lang/web'
import { writeUFO, readUFO } from 'runery-lang/ufo'

const controls = { weight: range(90, 50, 120), cap: 700 }
const font = family('Test', controls)
const post = font.part('post', { x: 42 }, (p, { x }) => rect(x, 0, p.weight, p.cap))
const pin = post.with({ weight: 64 }).with({ cap: 680 }, { scope: 'self' })
const straight = (letter: Letter<typeof controls>) => {
  letter('I', () => pin(), 32)
  letter(
    'H',
    (p) => [post(), post({ x: 502 }), rect(42, p.cap * 0.49, 460, p.weight / 2)],
    (p) => [40, p.weight / 2],
  )
}
font.group('straight', 'IH', straight)
font.redraw(
  'I',
  (p) => [pin(), rect(20, 0, 122, p.weight / 3)],
  (p) => [p.weight / 4, 30],
)
font.letter(
  'R',
  (p) => outline(point(0, 0), line(0, p.cap), bow(400, 400, 24), cubic(330, 200, 470, 120, 520, 0)),
  [20, 40],
)
const graph: Trace = font.trace('I')
const changeset: GlyphChange[] = changes(font, { weight: 85 }).glyphs
const z = zones(0, 700, [12, 16])
const w = strokeWidth([0, 0], [250, 700], { vertical: 80, horizontal: 32 })
const policy = contracts({ defaults: { bodies: 1 } })(font.keys)
const healthy: boolean = review(font, policy).ok
const result = compile(font, { policy, strict: true })
const { web } = webfont(result)
const css: string = fontFace(web, 'type.woff2', { display: 'swap' })
const bytes: number | undefined = writeFont('type.woff2', font).web?.bytes
const saved = writeUFO('Source.ufo', font)
const source = readUFO('Source.ufo')
compile(source.font, { opentype: source.opentype })
// @ts-expect-error runs on declared controls only
post.with({ wieght: 65 })
// @ts-expect-error unknown binding mode
post.with({ weight: 60 }, { scope: 'some' })
// @ts-expect-error unknown argument
pin({ x0: 32 })
// @ts-expect-error bounds are numeric
font.letter('B', () => post(), [32, 'right'])
font.redraw(
  'I',
  () => post(),
  // @ts-expect-error dynamic bearings have to be numbers
  (p) => [p.weight, 'right'],
)
// @ts-expect-error only web formats
webfont(result, 'ttf')

import { designBrief, proposalSchema, compareProposals, selectFont } from 'runery-lang/agent'
const schema = proposalSchema(font, { locked: ['cap'] })
const parameter = schema.items.properties.weight
if ('minimum' in parameter) Math.round(parameter.maximum)
// @ts-expect-error control names are checked even for generated schemas
proposalSchema(font, { locked: ['weght'] })
// @ts-expect-error returned properties are the declared parameters
schema.items.properties.caps
const dependents: string[] = designBrief(font).controls.weight.users
const candidates = compareProposals(font, [{ weight: 84 }], { policy, locked: ['cap'] })
const submitted = selectFont('test.otf', font, [{ weight: 84 }], { policy })
if (submitted.ok) {
  const index: number = submitted.selected
  font.load(submitted)
}
// @ts-expect-error a proposal must use a declared control
compareProposals(font, [{ wieght: 123 }])
// @ts-expect-error a lock must name an existing control
selectFont('test.woff', font, [{}], { locked: ['wieght'] })

import { checkpoint } from 'runery-lang'
const recorded = checkpoint(font)
const change = recorded.compare(family('Other', { serif: 44 }))
const added: string[] = change.added
const stem: number = change.before.weight
const reach: number = change.after.serif
// @ts-expect-error separate schemas retain the names of their own controls
change.after.weight
