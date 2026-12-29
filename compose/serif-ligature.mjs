import { Shape } from '../dist/index.js'
import { amount, crownA, pull } from './editorial-turns.mjs'

const copy = (contour) => contour.edges.map((edge) => edge.map((pt) => pt.slice()))
const n = (x) => +x.toFixed(7)
const pt = ([x, y]) => n(x) + ' ' + n(y)

// Both ligatures carry the same e eye at different offsets. Opening
// it by a few units leaves the entire crossbar and both its ends fixed.
// Keep this as the third contour so a slant does not reorder the parts.
function eyePath([entry, exit], weight) {
  pull(entry, 2, 1 - weight * 0.04)
  const top = ([x, y]) => n(x) + ' $(' + n(y) + '+lift)'
  return 'M' + pt(entry[0]) + 'C' + pt(entry[1]) + ' ' + top(entry[2]) + ' ' + top(entry[3]) +
    'C' + top(exit[1]) + ' ' + pt(exit[2]) + ' ' + pt(exit[3]) + 'Z'
}

export function joinedRow(key, shape, p) {
  const [body, bowl, eye] = shape.contours.map(copy)
  const hair = amount((p.hair - 18) / 10)
  const form = key === 'æ' ? '_joinedAE' : '_joinedOE'
  if (key === 'œ') {
    // A low roundness setting can loosen both sides of the exposed
    // left wall. Ease the two quarter turns towards a round shoulder.
    const blend = amount((1 - p.roundness) / 0.07) * 0.8
    for (const edge of body.slice(0, 2)) {
      for (const i of [1, 2]) {
        const [start, end] = i === 1 ? [edge[0], edge[3]] : [edge[3], edge[0]]
        const d = edge[i][0] === start[0] ? 1 : 0
        edge[i][d] += (start[d] + (end[d] - start[d]) * 0.54 - edge[i][d]) * blend
      }
    }
  } else {
    crownA(body, 14, p)
    // A backslant shifts the outer bottom of the bowl to the right of
    // its wall. Share the shear between the two sides of the bottom
    // and move its handles with it to preserve the matched radii.
    const lean = Math.min(0, Math.tan((p.slant * Math.PI) / 180))
    const shift = (lean * (body[17][0][1] - body[18][0][1])) / 2
    for (const pt of [body[17][2], body[17][3], body[18][0], body[18][1]]) pt[0] += shift
    // Extend the horizontal tangent under the bridge into a wide post.
    pull(bowl[2], 2, 1 + 0.09 * amount((p.stem - 100) / 32) * amount((1 - p.width) / 0.15))
  }
  const left = Shape.from(body, true).compound(Shape.from(bowl, true))
  const right = eyePath(eye, hair * amount((p.stem - 108) / 24))
  return form + ': params lift=0; ink=path ' + left.d + right + '\n' + key + ': body=' + form
}
