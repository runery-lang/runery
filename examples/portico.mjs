// An example to read, not a starting point. Draw your own letters for a new font.
// Change reach, then compare H and I. Add a letter by declaring its key
// in a group and registering its recipe. Coordinates increase upward.
import { family, range, rect, stem, oval, punch, zones, contracts } from 'runery-lang'

const font = family('Portico', {
  stem: range(86, 62, 122),
  hair: range(32, 24, 48),
  reach: range(62, 42, 82),
  bowl: range(292, 260, 328),
})

const post = font.part('post', { x: 0 }, (p, { x }) => {
  const end = { reach: p.reach, rise: 32 + 0.44 * p.reach, lip: 25, cup: 3, ease: true, tension: 0.65 }
  return stem([x, 0], [x, 700], p.stem, { bottom: end, top: end })
})
const short = post.with({ reach: 48 })

font.group('straight', 'HI', (letter) => {
  letter('H', (p) => [post(), post({ x: 418 }), rect(0, 350 - p.hair / 2, 418, p.hair)], 40)
  letter('I', () => short(), 40)
})

font.letter(
  'O',
  (p) => {
    const { center, radius } = zones(0, 700, 12)
    return punch(oval(0, center, p.bowl, radius), oval(0, center, p.bowl - p.stem, radius - p.hair))
  },
  30,
)

const policy = contracts({
  separated: true,
  defaults: { bodies: 1, counters: 0, top: 700, bottom: 0 },
  classes: [['O', { counters: 1, top: 712, bottom: -12 }]],
})(font.keys)

const parameters = {
  stem: { label: 'Stem width', group: 'Stroke', pair: 'hair' },
  hair: { label: 'Hairline', group: 'Stroke' },
  reach: { label: 'Serif reach', group: 'Details', description: 'H follows this value. I keeps its shorter foot.' },
  bowl: { label: 'Bowl radius', group: 'Details' },
}
export default { font, policy, parameters, word: 'OHIO' }
