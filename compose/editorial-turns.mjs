import { Shape } from '../dist/index.js'
import { matchHandle } from './piece-values.mjs'

const n = (x) => +x.toFixed(8)
const point = ([x, y]) => n(x) + ' ' + n(y)
export const amount = (v) => Math.max(0, Math.min(1, v))

function pressureGain(p, capital = false) {
  const height = capital ? p.capHeight - 700 : p.xHeight - 470
  return amount(Math.max(
    Math.abs(p.width - 1) / 0.08,
    Math.abs(p.stem - 112) / 15,
    Math.abs(p.hair - 16) / 5,
    Math.abs(p.slant) / 7,
    Math.abs(height) / 28,
  ))
}

function refit(shape, adjust) {
  const [body, ...holes] = shape.contours.map(({ edges, closed }, i) => {
    const copy = edges.map((edge) => edge.map((pt) => pt.slice()))
    adjust(copy, i)
    return Shape.from(copy, closed)
  })
  let result = holes.length ? body.compound(...holes) : body
  for (const [key, point] of Object.entries(shape.anchors)) result = result.anchor(key, ...point)
  return result
}

export function pull(edge, i, scale) {
  const start = edge[i === 1 ? 0 : 3]
  edge[i] = edge[i].map((v, d) => start[d] + (v - start[d]) * scale)
}

function turn(edges, i, scale) {
  pull(edges.at(i - 1), 2, scale)
  pull(edges[i], 1, scale)
}

// The curvature of a cubic at a horizontal or vertical join depends on
// the opposite handle's depth divided by the squared tangent length.
// Share a radius correction between handles without moving the join.
function share(edges, i, axis, gain) {
  const before = edges.at(i - 1)
  const after = edges[i]
  const join = after[0]
  const a = join[axis] - before[2][axis]
  const b = after[1][axis] - join[axis]
  const x = before[1][1 - axis] - join[1 - axis]
  const y = after[2][1 - axis] - join[1 - axis]
  const matched = matchHandle(Math.abs(a), Math.abs(x), Math.abs(y))
  const ratio = (matched / Math.abs(b)) ** (gain / 2)
  pull(before, 2, 1 / ratio)
  pull(after, 1, ratio)
}

function quarter(edge, horizontal, vertical, gain) {
  for (const i of [1, 2]) {
    const [start, end] = i === 1 ? [edge[0], edge[3]] : [edge[3], edge[0]]
    const d = edge[i][0] === start[0] ? 1 : 0
    const span = (end[d] - start[d]) * (d ? vertical : horizontal)
    edge[i][d] += (start[d] + span - edge[i][d]) * gain
  }
}

// The long free flare repeats at the baseline and at the descender.
// A single matched bend prevents a second swelling above the flat lip.
export function footFlare(key, shape, p) {
  if (p.serifStyle !== 'flare' || !'fkrßpqþ'.includes(key)) return shape
  const lip = p.lip + ('pqþ'.includes(key) ? 10 - p.descender : 0)
  const tension = (p.tension - 0.55) / 0.33
  return refit(shape, (edges, i) => {
    if (i) return
    for (const edge of edges) {
      if (edge.length !== 4) continue
      const [a, b, c, d] = edge
      const left = a[0] === b[0] && c[1] === d[1] && Math.abs(d[1] - lip) < 0.01
      const right = a[1] === b[1] && c[0] === d[0] && Math.abs(a[1] - lip) < 0.01
      if (left || right) quarter(edge, 0.9 + 0.05 * tension, 0.91 + 0.05 * tension, 1)
    }
  })
}

// X and Y expose the two radii without asking an editor to locate and
// move all four coordinates of the adjacent handles in a path.
function turnPath(shape, controls) {
  const draw = (edge, name) => {
    if (!name) return (edge.length === 4 ? 'C' : 'L') + edge.slice(1).map(point).join(' ')
    const [a, b, c, d] = edge
    const u = a[1] === b[1] ? 0 : 1
    const fraction = (from, at, to, axis) =>
      '$(' + name + '*' + n((at[axis] - from[axis]) / (to[axis] - from[axis])) + ')'
    return (u ? 'Y' : 'X') + point(d) + ' ' + fraction(a, b, d, u) + ' ' + fraction(d, c, a, 1 - u)
  }
  const path = shape.contours.map(({ edges }, i) =>
    'M' + point(edges[0][0]) + edges.map((e, j) => draw(e, controls[i]?.[j])).join('') + 'Z',
  ).join('')
  const names = new Set(controls.flatMap((row) => Object.values(row)))
  return 'params ' + Array.from(names, (name) => name + '=1').join(' ') + '; ink=path ' + path
}

// All forms of b d p q þ and the single-storey a and g use this one
// bowl. The lower return leads into a shorter shoulder than the upper.
export function bowlPart(shape, p) {
  const gain = pressureGain(p)
  const bowl = refit(shape, (edges) => {
    for (const i of [8, 9]) quarter(edges[i], 0.63, 0.61, gain)
    share(edges, 3, 0, 0.65 * gain)
  })
  return turnPath(bowl, [{ 8: 'inside', 9: 'inside' }])
}

export function ampersandRow(shape, p) {
  const gain = pressureGain(p, true)
  const fitted = refit(shape, (edges, i) => {
    if (i === 0) {
      // Ease the approach to the shelf at the right, holding the two
      // ends of the crossing and their tangent directions fixed.
      turn(edges, 10, 1 - 0.02 * gain)
      share(edges, 17, 1, gain)
    } else if (i === 1) {
      // Center the lower counter wall between floor and intersection.
      const [entry, , , floor] = edges
      const mid = (entry[3][1] + floor[0][1]) / 2
      const shift = (mid - entry[0][1]) * gain
      for (const pt of [entry[0], entry[1], floor[2], floor[3]]) pt[1] += shift
      quarter(floor, 0.55, 0.55, gain)
      const [start, a, b, end] = entry
      a[1] += gain * (start[1] + (end[1] - start[1]) * 0.4 - a[1])
      b[0] += gain * (start[0] + (end[0] - start[0]) * 0.33 - b[0])
      share(edges, 0, 1, 0.8 * gain)
      share(edges, 3, 0, 0.15 * gain)
    } else {
      for (const j of [2, 3]) quarter(edges[j], 0.585, 0.58, gain)
      share(edges, 0, 1, 0.9 * gain)
      share(edges, 3, 0, 0.9 * gain)
    }
  })
  const calls = [{}, { 3: 'lower' }, { 2: 'upper', 3: 'upper' }]
  return '_editorialAmp: ' + turnPath(fitted, calls) + '\n&: body=_editorialAmp'
}

// The drop and the crown of double-storey a survive in æ, offset by
// the eye. The narrow version needs reach at both ends of the turn.
export function crownA(body, i, p) {
  const hair = amount((p.hair - 18) / 10)
  const tight = amount((0.95 - p.width) / 0.1) * (0.45 + 0.55 * hair)
  const forward = amount((p.width - 0.89) / 0.07) * amount(p.slant / 12)
  const fine = amount((p.stem - 92) / 16) * amount((24 - p.hair) / 5)
  const lean = amount((0.98 - p.width) / 0.12) * amount(p.slant / 12)
  turn(body, i, 1 + 0.04 * tight - 0.03 * forward * fine + 0.02 * lean)
  pull(body[i], 2, 1 - 0.02 * lean)
  turn(body, i - 3, 1 + 0.095 * hair * amount((p.xHeight - 445) / 60) * amount((1 - p.width) / 0.12))
}

// On a wide reverse italic, carry the lowest tangent of the drop a
// little farther. This is the arm alone, without its upright or head.
export function armDrop(shape, p) {
  const back = amount(-p.slant / 8) * amount((p.width - 0.99) / 0.1)
  if (!back) return shape
  return refit(shape, (edges) => {
    const bottom = edges.findIndex(([a, b], i) =>
      a[1] > 0.65 * p.xHeight && a[1] < 0.84 * p.xHeight && a[1] === b[1] &&
      edges[i].length === 4 && edges.at(i - 1).length === 4 && edges.at(i - 1)[2][1] === a[1])
    if (bottom >= 0) turn(edges, bottom, 1 + 0.03 * back)
  })
}

function doubleA(body, p) {
  crownA(body, 11, p)
  const forward = amount(p.slant / 12)
  // On the freestanding a, the inside of the arch enters a second
  // bowl. Keep its approach a little longer than the ligature's.
  const tight = forward * amount((0.98 - p.width) / 0.12)
  pull(body[10], 1, 1 + 0.03 * tight)
  pull(body[11], 2, 1 + 0.015 * tight)
  // Leave an intentional corner under the stem. The available run
  // shortens by about two units in a narrow right-leaning cut.
  const notch = amount((0.98 - p.width) / 0.13) * forward
  body[13][1][0] -= notch
  body[13][1][1] += notch
  turn(body, 6, 1 - 0.03 * forward)
  pull(body[5], 1, 1 - 0.06 * forward)
  const crowded = forward * amount((p.hair - 18) / 10)
  turn(body, 9, 1 + 0.03 * crowded)
  pull(body[8], 1, 1 - 0.05 * crowded)
}

function baseA(counter, p, gain) {
  // A backslant moves the floor out from under the bowl. Follow the
  // projection of the left wall and blend the two tangents at the base.
  const lean = Math.min(0, Math.tan((p.slant * Math.PI) / 180))
  const shift = -0.8 * lean * (counter[2][0][1] - counter[1][0][1])
  for (const pt of [counter[0][2], counter[0][3], counter[1][0], counter[1][1]]) pt[0] += shift
  pull(counter[1], 2, 1 + 0.06 * gain)
  pull(counter[2], 2, 1 + 0.1 * gain)
  share(counter, 2, 1, 0.8 * gain)
  share(counter, 1, 0, 0.3 * gain)
}

// Use the inside turn as the landmark for each piece. Slab, cupped
// and flared feet have different knot counts.
export function turnRow(k, shape, p) {
  if (k === 'a' && p.aForm !== 'double') return shape
  const gain = pressureGain(p, k === '2')
  const parts = []
  const name = { 'ß': 'SharpS', y: 'ReturnY', a: 'DoubleA', t: 'FootT', f: 'HeadF', ð: 'Eth', 2: 'Two' }[k]
  const fitted = refit(shape, (e, i) => {
    const fields = {}
    parts[i] = fields
    if (k === 'a') {
      if (!i) {
        doubleA(e, p)
        fields[10] = fields[11] = 'arch'
      } else {
        baseA(e, p, gain)
        fields[1] = 'floor'
      }
    } else if (k === 'ß') {
      // The short line between the two chambers separates the tall
      // arch from the lower return. Keep the opening and lip intact.
      const mouth = e.findIndex(([a, b], j) =>
        e[j].length === 2 && a[0] === b[0] && a[1] > 300 && Math.abs(a[1] - b[1]) < 40)
      turn(e, mouth - 1, 1 - 0.04 * gain)
      pull(e[mouth - 1], 1, 1 - 0.09 * amount(-p.slant / 7))
      turn(e, mouth + 2, 1 - 0.055 * gain)
      share(e, mouth + 3, 0, 0.86 * gain)
      quarter(e[mouth + 6], 0.575, 0.55, gain)
      fields[mouth - 2] = 'arch'
      fields[mouth + 6] = 'floor'
    } else if (k === 'f') {
      const j = e.findIndex((a) => a.length === 4 && a[0][1] > 500 && a[3][1] === a[2][1] && a[3][0] > a[0][0])
      share(e, j + 1, 0, 0.8 * gain)
      turn(e, j + 1, 1 + 0.035 * gain)
      turn(e, j + 5, 1 - 0.02 * gain)
      fields[j] = fields[j + 1] = 'arch'
    } else if (k === 't') {
      turn(e, 3, 1 + 0.09 * gain)
      quarter(e[6], 0.61, 0.59, gain)
      fields[2] = fields[6] = 'floor'
    } else if (k === 'y') {
      // Keep the short tail round. As the descender deepens, transfer
      // part of the longer return into the side of the drop.
      const j = e.findIndex((a) => a.length === 4 && a[0][1] < -60 && a[3][1] === a[2][1] && a[3][0] > a[0][0])
      const deep = gain * amount((p.descender - 182) / 36)
      turn(e, j + 1, 1 - 0.05 * deep)
      pull(e[j + 1], 2, 1 - 0.03 * deep)
      share(e, j + 1, 0, 0.5 * deep)
      fields[j] = 'floor'
    } else if (k === 'ð' && i) {
      for (let j = 0; j < 4; j++) quarter(e[j], 0.585, 0.58, gain)
      fields[2] = fields[3] = 'arch'
    } else if (k === '2') {
      // A narrow oblique loses run on the way up to the crown.
      // Rebalance its rise before letting the shoulder descend.
      const forward = amount((0.97 - p.width) / 0.1) * amount(p.slant / 10)
      pull(e[12], 1, 1 + 0.04 * gain)
      quarter(e[12], 0.6, 0.43, forward)
      pull(e[12], 2, 1 - 0.09 * gain)
      fields[12] = fields[13] = 'arch'
    }
  })
  const piece = '_editorial' + name
  return piece + ': ' + turnPath(fitted, parts) + '\n' + k + ': body=' + piece
}
