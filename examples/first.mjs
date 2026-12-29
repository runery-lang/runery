// Edit this file, then run node runery.mjs check examples/first.mjs
import { family, range, band, serif, capped, glyph, rect, clearance } from '../dist/index.js'

const font = family('First', {
  stem: range(88, 56, 132),
  reach: range(64, 30, 92),
  tension: range(0.63, 0.3, 0.86, 0.01),
})
const post = font.part('post', { x: 130 }, (p, { x }) => {
  const stroke = band([x, 0], [x, 700], p.stem)
  const end = (y, end) =>
    serif(stroke, {
      y,
      end,
      left: p.reach,
      right: p.reach,
      lip: 24,
      rise: 40,
      tension: p.tension,
    })
  return capped(end(0, 'bottom'), end(700, 'top'))
})
const short = post.with({ reach: 47 })
font.glyph('H', () => glyph(700, post(), post({ x: 570 }), rect(130, 318, 440, 36)))
font.glyph('I', () => glyph(260, short()))
font.spacing(clearance(18))
export default {
  font,
  word: 'HI',
  policy: {
    separated: true,
    expect: { H: { bodies: 1, counters: 0 }, I: { bodies: 1, counters: 0 } },
  },
}
