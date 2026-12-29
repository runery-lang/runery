// Authors can pass immutable design modules to both static and variable compilers.
import { family, rect, glyph } from 'runery-lang'
import { compile, writeFont, shape, proofSVG, ExportError, type OpenTypeOptions } from 'runery-lang/export'
import { axis, compileVariable } from 'runery-lang/variable'
import { webfont } from 'runery-lang/web'

const draw = ({ wght }: { wght: number }) => {
  const f = family('Example', { stem: wght / 4 })
  f.letter('a', (p) => glyph(500, rect(100, 0, p.stem, 500)).anchor('top', 250, 550))
  f.letter('a.ss01', (p) => glyph(500, rect(200, 0, p.stem, 530)))
  f.letter('acute', () => glyph(0, rect(0, 0, 90, 40)).anchor('_top', 45, 0))
  return f
}
const opentype = {
  glyphs: { 'a.ss01': { unicode: null }, acute: { unicode: 0x301 } },
  metadata: { weight: 400, designer: 'Demo', version: '1.000' },
  features: { ss01: [{ from: 'a', to: 'a.ss01' }] },
  marks: ['top'],
  proofs: [{ text: 'a', features: { ss01: true }, glyphs: ['a.ss01'] }],
} as const satisfies OpenTypeOptions

const font = draw({ wght: 400 })
const compiled = compile(font, { opentype, strict: true })
const proof: string = proofSVG(compiled, 'a', { fill: '#333', title: 'A proof' })
const key: string = shape(compiled, 'a', { features: { ss01: true } }).glyphs[0]
const url: string | undefined = writeFont('example.woff2', font, { opentype }).web?.css
const variable = compileVariable({ axes: [axis('wght', 200, 400, 600)], draw, opentype })
const advance: number = shape(variable, 'a', { variations: { wght: 450 } }).advance
const ink: string = proofSVG(variable, 'a', { variations: { wght: 300 } })
const { bytes, web } = webfont(variable)
const webProof: string = proofSVG({ bytes, verification: { ...variable.verification, web } }, 'a')
const wrong = (error: unknown) => {
  if (error instanceof ExportError) console.log(error.stage, error.origins, error.findings)
  // @ts-expect-error Choose a replacement or a set of alternates, not both.
  compile(font, { opentype: { features: { salt: [{ from: 'a', to: 'b', alternates: ['c'] }] } } })
  // @ts-expect-error A replacement sequence cannot consume multiple input glyphs.
  compile(font, { opentype: { features: { calt: [{ from: ['a', 'b'], to: ['b', 'a'] }] } } })
  // @ts-expect-error Typo in a metadata field.
  compile(font, { opentype: { metadata: { weightClass: 500 } } })
  // @ts-expect-error Shape expects compiled bytes, not a live family.
  shape(font, 'a')
}
