// Flèche, a five-glyph sign. The posts are 88 units. Measure across the
// diagonal at right angles even while the width of the letter changes.
import { family, band, range, glyph, path, rect, oval, punch, contracts, clearance } from 'runery-lang'

const stem = 88
const cap = 700

function crossing(width) {
  const { left, right } = band([60, cap], [width - 60, 0], stem * 0.98)
  return path(...left.at(cap))
    .line(...right.at(cap))
    .line(...right.at(0))
    .line(...left.at(0))
    .close()
}

export function sign(diagonal = crossing) {
  const font = family('Flèche', {
    width: range(486, 408, 554),
    bar: range(65, 39, 92),
    cut: range(45, 24, 98),
    waist: range(348, 315, 407),
    tension: range(0.64, 0.53, 0.75, 0.01),
  })
  const post = font.part('post', { x: 0 }, (p, { x }) => rect(x, 0, stem, cap))
  const beak = font.part('beak', { y: 0, inset: 0 }, (p, { y, inset }) => {
    const end = p.width - inset
    return path(0, y)
      .line(end - p.cut, y)
      .line(end, y + p.bar)
      .line(0, y + p.bar)
      .close()
  })
  const short = beak.with({ cut: 28 })
  const accent = font.part('acute', () =>
    path(-88, 0).line(26, 111).line(128, 111).line(-32, 0).close().anchor('base', 0, 0),
  )
  font.group('sign', 'NEÉ', (letter) => {
    letter('N', (p) => [post(), post({ x: p.width - stem }), diagonal(p.width)], 42)
    letter('E', (p) =>
      glyph(
        p.width + 76,
        post({ x: 42 }),
        beak({ y: cap - p.bar, inset: 14 }).translate(42, 0),
        short({ y: p.waist - p.bar / 2, inset: 92 }).translate(42, 0),
        beak().translate(42, 0),
      ).anchor('top', 42 + p.width * 0.47, 750),
    )
    letter('É', () => {
      const e = font.get('E')
      return glyph(e.advance, ...e.layers, accent().place('base', e.get('top')))
    })
  })
  font.letter(
    'O',
    (p) => {
      const r = p.width * 0.55
      return punch(oval(0, 350, r, 362, p.tension), oval(0, 350, r - stem, 362 - p.bar, p.tension))
    },
    32,
  )
  font.glyph(' ', () => glyph(228))
  font.kern('E', 'O', -24).kern('É', 'O', -24).kern('O', 'N', -5).spacing(clearance(18))

  const policy = contracts({
    separated: true,
    defaults: { bodies: 1, counters: 0, top: cap, bottom: 0 },
    classes: [
      ['É', { bodies: 2, top: 861 }],
      ['O', { counters: 1, top: 712, bottom: -12 }],
    ],
    rules: [
      // Count intervals from left to right. Interval 1 is the middle stroke.
      ({ stroke }) =>
        stroke('N', 'diagonal_weight', { from: [0, 418], to: [0, 282], count: 7, index: 1 }, [81, 91], {
          tolerance: 0.1,
        }),
      ({ stroke }) => stroke('E', 'weight', { from: [0, 580], to: [0, 460] }, 88, { tolerance: 0.1 }),
    ],
  })('NEÉO')
  return { font, policy, word: 'NÉON NEON' }
}

export default sign()
