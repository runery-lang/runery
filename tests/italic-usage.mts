import { family, range, rect, withBearings, type Bearings, type Glyph } from 'runery-lang'
import { withBearings as drawBearings } from 'runery-lang/draw'
import { fitSpacing, pens } from 'runery-lang/compose'

const slant = 0.25
const outline = rect(15, 0, 100, 700).transform([1, 0, slant, 1, 0, 0])
const frame = { left: 20, right: 28, slant } as const satisfies Bearings
const pair: Bearings = [16, 18] as const
const drawn: Glyph = withBearings(outline, frame)
const first: Glyph = drawBearings([outline], { left: 17, right: 19, slant: -0.25 })
const second: Glyph = pens.withBearings(outline, frame)
const font = family('Book', { lean: range(0.25, -1, 1), side: 24 })
font
  .letter('I', () => outline, frame)
  .letter('A', () => [outline], pair)
  .letter(
    'B',
    () => outline,
    (p) => [p.side, 24],
  )
  .letter('C', () => outline, 16)
  .letter(
    'D',
    () => outline,
    (p) => ({ left: p.side, right: 36, slant: p.lean }),
  )
  .group('lowercase', 'ij', (letter) => {
    letter('i', () => outline, { left: 22, right: 28, slant: 0.12 })
    letter(
      'j',
      () => outline,
      (p) => ({ left: 18, right: p.side, slant: p.lean }),
    )
  })
font.redraw(
  'I',
  () => outline,
  (p) => ({ left: p.side, right: p.side, slant: p.lean }),
)
fitSpacing(font, { slant, bearingFrame: 'writing' })

// @ts-expect-error specify the slant explicitly in the object form
withBearings(outline, { left: 24, right: 18 })
// @ts-expect-error only two positional bearings
withBearings(outline, [24, 18, slant])
// @ts-expect-error the writing axis is a numeric slope
font.letter('X', () => outline, { left: 24, right: 18, slant: '12deg' })
font.redraw(
  'A',
  () => outline,
  // @ts-expect-error dynamic bearings also require the right margin
  (p) => ({ left: p.side, slant: p.lean }),
)
