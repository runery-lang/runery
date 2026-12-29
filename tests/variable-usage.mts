import { family, rect } from 'runery-lang'
import { shape, proofSVG } from 'runery-lang/export'
import {
  axis,
  compileVariable,
  inspectVariable,
  writeVariable,
  interpolate,
  type VariableDesign,
  type Location,
} from 'runery-lang/variable'

const weight = axis('wght', 100, 400, 900, { stops: [650] })
const width = axis('wdth', 75, 100, 150)
const design = {
  axes: [weight, width],
  draw: ({ wght, wdth }) => {
    const f = family('Checks', { thick: interpolate(wght, { 100: 30, 400: 70, 900: 180 }) })
    return f.letter('I', (p) => rect(0, 0, (p.thick * wdth) / 100, 700))
  },
  policy: ({ wdth }) => ({ expect: { I: { bodies: 1, minInk: wdth * 100 } } }),
  instances: [{ name: 'Expanded', location: { wdth: 150 } }],
  samples: [{ wght: 524, wdth: 83 }],
  maxDrawError: 0.005,
  opentype: { proofs: [{ text: 'II', glyphs: ['I', 'I'] }] },
} satisfies VariableDesign<'wght' | 'wdth'>

const report = inspectVariable(design)
const location: Location<'wght' | 'wdth'> = report.masters[0]
const optional: number | undefined = report.drawComparison?.error
const result = compileVariable(design)
const sha: string = result.verification.sha256
const s: number = shape(result, 'II', { variations: location }).advance
const proof: string = proofSVG(result, 'I', { variations: location })
const css: string | undefined = writeVariable('result.woff2', design).web?.css

inspectVariable({
  axes: [weight],
  draw: (at) => {
    // @ts-expect-error only the declared axis is available
    at.wdth
    // @ts-expect-error drawing coordinates are read-only
    at.wght = 800
    return family('Single', {}).letter('I', () => rect(0, 0, at.wght, 700))
  },
  // @ts-expect-error sample names must use declared axes
  samples: [{ wgth: 500 }],
})
