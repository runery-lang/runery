// Four letters with a weight and a width axis. Try HOT at wght=650,wdth=96.
// H, I and T share one post. The O thins at its top and bottom.
import { family, glyph, oval, punch, rect } from 'runery-lang'
import { axis, interpolate } from 'runery-lang/variable'

const letters = 'HIOT'
const hairline = (wght) => interpolate(wght, { 300: 40, 500: 66, 850: 118 })

export function draw({ wght, wdth }) {
  const scale = wdth / 100
  const font = family('Signal', {
    thick: interpolate(wght, { 300: 48, 500: 84, 850: 152 }),
    hair: hairline(wght),
    span: 400 * scale,
    side: interpolate(wght, { 300: 70, 850: 44 }) * scale,
  })
  const post = font.part('post', (p) => rect(0, 0, p.thick, 700))
  font.group('straight', 'HIT', (letter) => {
    letter(
      'H',
      (p) => [post(), post().translate(p.span, 0), rect(0, 350 - p.hair / 2, p.span + p.thick, p.hair)],
      (p) => p.side,
    )
    letter('I', () => post(), (p) => p.side)
    letter(
      'T',
      (p) => [
        post().translate((p.span + p.thick) / 2 - p.thick / 2, 0),
        rect(0, 700 - p.hair, p.span + p.thick, p.hair),
      ],
      (p) => p.side * 0.4,
    )
  })
  font.letter(
    'O',
    (p) => {
      const rx = p.span * 0.72 + p.thick / 2
      return punch(oval(rx, 350, rx, 362), oval(rx, 350, rx - p.thick, 362 - p.hair))
    },
    (p) => p.side * 0.6,
  )
  font.glyph(' ', () => glyph(220 * scale))
  font.kern('O', 'T', -18 * scale)
  font.kern('T', 'O', -24 * scale)
  return font
}

export default {
  axes: [axis('wght', 300, 500, 850), axis('wdth', 82, 100, 122)],
  draw,
  strict: true,
  instances: [
    { name: 'Light', location: { wght: 300 } },
    { name: 'Medium', location: { wght: 500 } },
    { name: 'Black Expanded', location: { wght: 850, wdth: 122 } },
  ],
  maxDrawError: 3.5,
  policy: ({ wght }) => ({
    required: letters + ' ',
    separated: true,
    expect: Object.fromEntries(
      [...letters].map((key) => [
        key,
        { bodies: 1, counters: Number(key === 'O'), minCounterArea: 8000, hairline: hairline(wght) },
      ]),
    ),
  }),
  opentype: {
    metadata: { style: 'Medium', weight: 500 },
    proofs: ['HOT', 'TOTO HI'].map((text) => ({ text, glyphs: [...text] })),
  },
}
