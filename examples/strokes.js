// Design-space windows, chosen to avoid the feet, terminals and crossings.
// These recipes see only the finished ink and the independent type brief.
// A stroke specifies expected weight without knowing its slope or x position.
export function romanStrokes(font) {
  return ({ stroke }) => {
    const { stem: w, hair: t } = font.values
    const small = Math.round(w * 0.885),
      thin = Math.round(t * 0.89)
    const inspect = (keys, top, bottom, entries, start = 0) => {
      for (const key of keys)
        for (const [i, [name, width]] of entries.entries()) {
          const guide = { from: [0, top], to: [0, bottom], index: start + i, count: 5, step: 4 }
          stroke(key, name + '_width', guide, width, { tolerance: 0.15 })
        }
    }
    const post = ['stem', w],
      lower = ['stem', small]
    inspect('K', 248, 165, [post, ['leg', w * 0.97]])
    inspect('K', 552, 505, [['arm', t * 1.12]], 1)
    inspect('k', 158, 127, [lower])
    inspect('k', 182, 143, [['leg', small * 0.95]], 1)
    inspect('k', 360, 348, [['arm', thin * 1.11]], 1)
    const two = (left, right) => [
      ['left', left],
      ['right', right],
    ]
    const four = (a, b) => [
      ['outer_left', a],
      ['inner_left', b],
      ['inner_right', a],
      ['outer_right', b],
    ]
    inspect('V', 492, 370, two(w, 1.18 * t))
    inspect('v', 337, 265, two(small, 1.17 * thin))
    inspect('W', 462, 376, four(0.92 * w, 1.1 * t))
    inspect('w', 318, 267, four(0.92 * small, 1.09 * thin))
    inspect('Y', 551, 495, two(w, 1.19 * t))
    inspect('y', 330, 251, two(small, 1.17 * thin))
    inspect('X', 540, 465, two(w, 1.19 * t))
    inspect('x', 343, 334, two(0.93 * small, 1.17 * thin))
    inspect('A', 407, 365, two(1.17 * t, w))
    inspect('BDPR', 470, 426, [post])
    inspect('EFL', 236, 147, [post])
    inspect('H', 223, 148, two(w, w))
    inspect('TIY', 245, 146, [post])
    inspect('J', 483, 211, [post])
    inspect('hńn', 283, 155, two(small, small))
    inspect('m', 286, 142, [
      ['left', small],
      ['middle', small],
      ['right', small],
    ])
    inspect('l', 283, 155, [lower])
    inspect('u', 316, 195, two(small, small))
    inspect('f', 285, 165, [lower])
    inspect('bip', 295, 200, [lower])
    inspect('dq', 295, 200, [lower], 1)
  }
}
