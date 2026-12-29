import { path } from '../dist/index.js'

// End a stroke at two rails going in the same direction. For a round cap
// the prescribed diameter and tangent belong to the final writing frame.
// Undo the shear on the controls so the projected contour stays circular.
export function tip(a, b, cap = 'cut', shear = 0) {
  const dx = (b[0] - a[0]) / 2,
    dy = (b[1] - a[1]) / 2
  const mid = [a[0] + dx, a[1] + dy]
  const s = path(...a)
  if (cap === 'cut') return { arc: s.line(...b).open(), point: mid }
  const u = dy,
    v = -(dx + shear * dy),
    tx = u - shear * v,
    ty = v
  if (cap === 'hollow') {
    const k = -0.14
    const arc = s
      .cubic(
        a[0] + 0.62 * dx + k * tx,
        a[1] + 0.62 * dy + k * ty,
        b[0] - 0.62 * dx + k * tx,
        b[1] - 0.62 * dy + k * ty,
        ...b,
      )
      .open()
    return { arc, point: [mid[0] + k * 0.75 * tx, mid[1] + k * 0.75 * ty] }
  }
  if (cap !== 'round') throw Error('Choose a cut, hollow or round terminal')
  const x = mid[0] + tx,
    y = mid[1] + ty
  const k = (4 / 3) * Math.tan(Math.PI / 8)
  const arc = s
    .cubic(a[0] + k * tx, a[1] + k * ty, x - k * dx, y - k * dy, x, y)
    .cubic(x + k * dx, y + k * dy, b[0] + k * tx, b[1] + k * ty, ...b)
    .open()
  return { arc, point: [x, y] }
}
