import { contracts, range } from '../../compose/index.mjs'
export default {
  name: 'Print Room',
  keys: 'HIO',
  groups: { straight: 'HI', round: 'O' },
  controls: {
    reach: range(62, 48, 76),
    stem: range(86, 72, 104),
    hair: range(29, 22, 42),
    bowl: range(280, 250, 310),
  },
  parts: ({ stem, part, p, route }) => {
    // The setting is read when the part is used. A local override only
    // changes the selected end. Full replacements can use any custom rim.
    const post = (x, options = {}) => {
      const foot = part({ reach: p.reach, rise: 58, lip: 25, cup: 3 }, (spec) => ({ ...spec, ease: true }))
      const end = foot(options)
      return stem([x, 0], [x, 700], p.stem, { bottom: end, top: end })
    }
    const shoulder = (rx, ry) =>
      route([0, ry], {
        upper: [[rx, 0, 'hv', 0.55228475]],
        lower: [[0, -ry, 'vh', 0.55228475]],
        return: [
          [-rx, 0, 'hv', 0.55228475],
          [0, ry, 'vh', 0.55228475],
        ],
      })
    return { post, shoulder }
  },
  policy: (keys, p) =>
    contracts({
      defaults: { bodies: 1, counters: 0, top: 700, bottom: 0 },
      classes: [
        [
          'O',
          {
            top: 712,
            bottom: -12,
            counters: 1,
            minCounterArea: 90000,
            rows: [{ y: 350, ink: [p.stem, p.stem], tolerance: 0.001 }],
          },
        ],
        [
          'H',
          {
            rows: [
              { y: 130, ink: [p.stem, p.stem], gaps: [418 - p.stem], tolerance: 0.001 },
              { y: 350, count: 1 },
            ],
          },
        ],
      ],
      separated: true,
      unique: true,
    })(keys),
  repair: true,
  spacing: { mode: 'fit', minimum: 24 },
}
