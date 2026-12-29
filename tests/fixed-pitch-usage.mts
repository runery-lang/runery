import { family, glyph, rect } from 'runery-lang'
import { compile, type OpenTypeMetadata } from 'runery-lang/export'
import { axis, compileVariable } from 'runery-lang/variable'

const metadata: OpenTypeMetadata = { fixedPitch: 600 }
const draw = ({ wght = 400 } = {}) =>
  family('Grid', {}).glyph('I', () => glyph(600, rect(220, 0, wght / 5, 700)))
const saved = compile(draw(), { opentype: { metadata } })
const cell: number | undefined = saved.verification.opentype.metadata.fixedPitch
compileVariable({ axes: [axis('wght', 100, 400, 900)], draw, opentype: { metadata } })

// @ts-expect-error A boolean flag cannot specify the expected cell advance.
metadata.fixedPitch = true
