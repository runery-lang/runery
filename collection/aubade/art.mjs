import { family } from '../../dist/index.js'
import { romanControls, romanParts } from '../../examples/parts.js'
import { joinery } from '../../examples/joinery.js'
import { capitals } from './capitals.mjs'
import { lowercase } from './lowercase.mjs'
import { figures } from './figures.mjs'
import { theme } from './design.mjs'

export default function art(pen) {
  const { D, O, C, stem, path } = pen
  // Use Runery's shared wedge and diagonal intersection solver. The same
  // pressure profile governs the cut at both ends of the oblique strokes.
  function diagonal(stem, reach) {
    const f = family('Aubade angles', romanControls)
    f.set({ stem, reach, hair: theme.hair, bracket: 25, tension: 0.72, cup: 0 })
    const parts = romanParts(f)
    parts.lip.replace(() => 15)
    parts.bracket.replace((p, { run }) =>
      path(0, 0)
        .cubic(0.81 * run, 0, run, 4, run, p.bracket)
        .open(),
    )
    parts.underside.replace(() => path(0, 0).line(1, 0).open())
    return joinery(f, parts)
  }
  const capAngles = diagonal(112, 74),
    lowAngles = diagonal(94, 57)
  const end = (left, right = left, rise = 25) => ({ left, right, lip: 15, rise, tension: 0.81 })
  const post = (x, w, base, top, foot, head) =>
    stem([x + w / 2, base], [x + w / 2, top], w, { bottom: foot, top: head })
  // A narrow hollow and a full outside curve keep the stress upright.
  const ring = (x, y, rx, ry, w, t = 16, outer = 0.543, inner = 0.616) =>
    C(O(x, y, rx, ry, outer), O(x, y, rx - w, ry - t, inner))
  // Fine bar with a deepening spur. Reflect the entire part for a crown.
  function spur(x, y, d, h, side = 1) {
    return D([0, 0], [d, 0], [d + 12, h], [d - 2, h], [d - 13, 16 + (h - 16) * 0.21, d * 0.78, 16, 0, 16])
      .scale(side, 1)
      .translate(x, y)
  }
  const transform = (layers, dx, dy = 0, sx = 1, sy = 1) => layers.map((s) => s.scale(sx, sy).translate(dx, dy))
  const kit = { ...pen, post, end, ring, capAngles, lowAngles, spur, transform }
  capitals(kit)
  lowercase(kit)
  figures(kit)
}
