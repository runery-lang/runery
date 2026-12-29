import { path } from '../dist/index.js'

// Short curved stroke connecting the side of a bowl to the crown of a loop.
// Work relative to the landing point. The outside rail finishes on the top
// tangent and the return ends inside the ink, clear of the lower counter.
export function loopLink(run, rise, entry, thickness, { landing = 1.025, reach = 0.56, angle = 33 } = {}) {
  const r = thickness / 2
  if (!(r > 0 && run > 2 * r && rise > 2 * r && entry > 0 && entry < run))
    throw Error('A link needs room for the bend and a positive stroke')
  if (!(angle > 0 && angle < 80 && landing > 0.65 && landing < 1.4 && reach > 0.2 && reach < 0.9))
    throw Error('Use a moderate angle, reach and landing for the link')
  angle = (angle * Math.PI) / 180
  const dx = r * Math.sin(angle),
    dy = r * Math.cos(angle)
  const turn = rise * 0.5
  function side(sign) {
    const x = -run + sign * r
    const y = sign > 0 ? r : -0.55 * r
    const start = [-run + entry + sign * dx, rise - sign * dy]
    const sweep = start[0] - x
    const top = (start[1] - turn) * 0.47
    // Carry the returning curve through the landing tangent where it
    // meets the crown of the loop. The outside rail continues into ink.
    const bottom = (turn - y) * (sign === 1 ? landing : 0.72)
    // Match the curvature on each side of the vertical tangent.
    const h = Math.min(sweep * 0.62, (turn - y) * 0.83)
    const last = sign === 1 ? -x * reach : Math.min(-x * 0.67, -x - (sweep - h) * (bottom / top) ** 2)
    return path(...start)
      .cubic(start[0] - h, start[1] - h * Math.tan(angle), x, turn + top, x, turn)
      .cubic(x, turn - bottom, -Math.max(-x * 0.39, last), y, 0, y)
      .open()
  }
  const first = side(1),
    last = side(-1)
  return path(...first.start)
    .append(first)
    .line(...last.end)
    .append(last.reverse())
    .close()
}
