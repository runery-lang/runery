import { family, glyph, oval, rect, range, contracts } from 'runery-lang'
import {
  bases,
  western,
  baseLetter,
  latinMarks,
  accents,
  completeLatin,
  type LatinTheme,
  type LatinOptions,
} from 'runery-lang/latin'
import { compile } from 'runery-lang/export'

const theme: LatinTheme = { cap: 700, x: 460, stem: 88, hair: 36, word: 260, mark: 'round', slant: 0.18 }
const f = family('Book', { width: range(105, 90, 145) })
const tools = latinMarks(theme)
const base = glyph(600, oval(250, 244, 210)).anchor('top', 360, 540)
const accented = tools.decorate('ö', base, { anchor: 'top', custom: [oval(0, 20, 25), oval(114, 20, 25)] })
const stroke: number = tools.metrics.symbolStem
const count: number = bases.length + western.length + accents.size
const key: string = baseLetter('Ē')
const options: LatinOptions = {
  overrides: { ö: accented },
  supplements: { 'a.alt': glyph(690, oval(300, 280, 290)) },
  placement: { Ú: { shift: 4, raise: 3, anchor: 'top' } },
  policy: contracts({ separated: true })(f.keys),
  spacing: { minimum: 30, targets: { CC: 108 } },
}
const draft = completeLatin(f, theme, options)
const alternate = draft.font.get('a.alt')
const signs = tools.signs(f, { dotlessI: glyph(280, rect(100, 0, 80, 510)) })
compile(draft.font, { policy: draft.policy, opentype: draft.opentype })
const fixed = completeLatin(f, theme, { fixedPitch: 600 })
const cell: number | undefined = fixed.opentype?.metadata.fixedPitch
const measured = fixed.review().summary
// @ts-expect-error A supplement supplies a glyph with its own advance.
completeLatin(f, theme, { supplements: { 'a.alt': rect(0, 0, 200, 500) } })
// @ts-expect-error Coordinates go in shift and raise. An anchor is named.
tools.decorate('ö', base, { anchor: [200, 540] })
