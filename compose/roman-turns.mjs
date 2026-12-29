import { Shape } from '../dist/index.js'

const mix = (a, b, amount) => a + (b - a) * amount
function rebuild(shape, contours) {
  let result = contours[0].compound(...contours.slice(1))
  for (const [name, p] of Object.entries(shape.anchors)) result = result.anchor(name, ...p)
  return result
}
const depth = (knot, other, axis) => Math.abs(knot[1 - axis] - other[1 - axis])

// Normalize only the orthogonal quarter turns of a bowl. The shoulder,
// diagonal, and curves with a deliberate reverse bend keep their profile.
function quarter([a, b, c, d], amount, minimum) {
  if (!d) return
  const axis = a[0] === b[0] && c[1] === d[1] ? 1 : a[1] === b[1] && c[0] === d[0] ? 0 : -1
  if (axis < 0 || Math.min(Math.abs(a[0] - d[0]), Math.abs(a[1] - d[1])) < 25) return
  const across = 1 - axis
  const first = (b[axis] - a[axis]) / (d[axis] - a[axis])
  const second = (c[across] - d[across]) / (a[across] - d[across])
  if (Math.min(first, second) < 0.28 || Math.max(first, second) > 1.05 || (first + second) / 2 < minimum) return
  b[axis] = mix(b[axis], mix(a[axis], d[axis], 0.55), amount)
  c[across] = mix(c[across], mix(d[across], a[across], 0.55), amount)
}

// For a horizontal or vertical tangent, curvature is proportional to the
// depth of the far control divided by the squared handle length. Split the
// change across both handles and cap it. Every knot and tangent stays put.
function pair(previous, next, amount) {
  if (previous.length !== 4 || next.length !== 4) return
  const [, u, v, joint] = previous
  const [, a, b] = next
  const axis = joint[0] === v[0] && joint[0] === a[0] ? 1 : joint[1] === v[1] && joint[1] === a[1] ? 0 : -1
  if (axis < 0) return
  const center = joint[axis],
    left = v[axis] - center,
    right = a[axis] - center
  const before = depth(joint, u, axis),
    after = depth(joint, b, axis)
  if (left * right >= 0 || Math.min(Math.abs(left), Math.abs(right), before, after) < 12) return
  const ratio = Math.abs(left / right) * Math.sqrt(after / before)
  if (ratio < 0.44 || ratio > 2.2) return
  const adjust = Math.min(1.2, Math.max(1 / 1.2, ratio ** (amount / 2)))
  v[axis] = center + left / adjust
  a[axis] = center + right * adjust
}

// Both sides of a 3 turn on vertical tangents. A dense upper bowl
// or a narrow backslanted figure has less run into those turns.
// Scale each pair together to keep the curvature already matched.
function figureFlanks(edges, p, amount) {
  const clamp = (x) => Math.max(0, Math.min(1, x))
  const density = 0.125 * amount * clamp((p.stem - 72) / 20)
  const aspect = p.capHeight / (700 * p.width)
  const narrow = 0.08 * clamp((aspect - 1.08) / 0.22) * clamp(-p.slant / 8) * clamp((p.hair - 24) / 10)
  for (let i = 0; i < edges.length; i++) {
    const a = edges.at(i - 1),
      b = edges[i],
      [x, y] = b[0]
    if (a.length !== 4 || b.length !== 4) continue
    // On a short, broad figure the same problem moves to the crown.
    if (y > 0.86 * p.capHeight && y < p.capHeight && a[2][1] === y && b[1][1] === y) {
      const low = 0.065 * clamp((1 - aspect) / 0.12) * clamp((p.hair - 24) / 10)
      for (const h of [a[2], b[1]]) h[0] = mix(h[0], x, low)
    }
    if (x < 320 * p.width || a[2][0] !== x || b[1][0] !== x) continue
    const inner = y > p.capHeight * 0.65 && x < 440 * p.width
    const adjust = inner ? Math.max(density, narrow) : narrow
    for (const h of [a[2], b[1]]) h[1] = mix(h[1], y, adjust)
  }
}

// Change the pressure at an existing turn without moving the knot,
// its tangent, or the curvature ratio of the two adjoining segments.
function turn(edges, knot, amount) {
  const before = edges.at(knot - 1),
    after = edges[knot]
  const [x, y] = after[0]
  for (const handle of [before[2], after[1]]) {
    handle[0] = mix(handle[0], x, amount)
    handle[1] = mix(handle[1], y, amount)
  }
}

// A steep backslant compresses the return into the bulb. Give the
// inside handle more run and carry the other handle along its tangent.
// The six shares the nine's adjustment after a half turn.
export function turnFigure(key, shape, p) {
  const load = Math.max(0, Math.min(1, (-p.slant - 6.5) / 3.5))
  if (!load) return shape
  const [outer, ...holes] = shape.contours
  const e = outer.edges.map((edge) => edge.map((point) => [...point]))
  const five = key === '5'
  const entry = five ? 6 : 0
  const pressure = (key === '6' ? -1 : 1) * load * (five ? 1.1 : 0.4)
  const hook = e[entry + 2]
  hook[1][1] -= 6 * pressure
  hook[2][0] -= 10 * p.width * pressure
  turn(e, entry + 1, (five ? 0.08 : 0.04) * load)
  if (five) turn(e, entry + 3, 0.05 * load)
  else e[0][1][0] = mix(e[0][1][0], e[0][0][0], 0.05 * load)
  return rebuild(shape, [Shape.from(e, true), ...holes.map((c) => Shape.from(c.edges, c.closed))])
}

// In a compressed eight the flanks can go flat between the crossing
// and the round end. Seat the two turns closer to that end, keeping
// both handles with each knot. The lower opening faces downwards.
function figureBends(edges, contour, amount) {
  const [first] = edges[0]
  const [second] = edges[2]
  const end = edges[contour === 0 ? 1 : 3][0]
  const rise = 2 * end[1] - first[1] - second[1]
  const aspect = Math.abs(rise / (second[0] - first[0]))
  const shift = 15 * amount * Math.sign(rise) * Math.max(0, Math.min(1, (aspect - 1) / 0.35))
  for (const i of [0, 2]) {
    const before = edges.at(i - 1)
    const after = edges[i]
    for (const point of [before[2], before[3], after[0], after[1]]) point[1] += shift
  }
}

// The wide lower bowls lose curvature as they spread. Keep each flat
// landing short and give the hanging stroke of & room to turn around.
// Work on the named original contours, while the knots are still stable.
function pressureTurns(key, edges, contour, p, amount) {
  const clamp = (x) => Math.max(0, Math.min(1, x))
  const scale = key === 'ß' ? 730 / p.ascender : 700 / p.capHeight
  const spread = clamp((p.width * scale - 1) / 0.15)
  const heavy = clamp((p.stem - 102) / 22)
  if (key === 'ß') {
    // The other layer is the foot.
    if (edges.length !== 17) return
    turn(edges, 3, 0.055 * amount)
    turn(edges, 13, (0.08 + 0.11 * heavy) * amount)
    const relief = 12 * heavy * p.width * amount
    for (const point of [edges[12][2], edges[12][3], edges[13][0], edges[13][1]]) point[0] += relief
    edges[13][2][0] += 0.55 * relief
    edges[12][1][0] -= relief / 6
    turn(edges, 5, 0.08 * spread)
    turn(edges, 6, 0.035 * spread)
    const light = clamp((92 - p.stem) / 18)
    turn(edges, 9, -(0.02 + 0.1 * light) * spread)
    turn(edges, 10, -(0.035 + 0.1 * light) * spread)
    // Carry both sides of the landing outward on a broad cut. The
    // terminal stays put, so ease the handles closest to its cut face.
    const run = 16 * p.width * clamp((p.width * scale - 1) / 0.12)
    for (const i of [6, 9]) {
      const incoming = edges[i - 1],
        outgoing = edges[i]
      incoming[3][0] += run
      outgoing[0][0] += run
      incoming[2][0] += i === 6 ? run : 0.75 * run
      outgoing[1][0] += i === 9 ? run : 0.75 * run
    }
  } else if (contour === 0 && edges.length === 16 && edges[1].length === 4 && edges[5].length === 4) {
    const back = clamp(-p.slant / 9) * clamp((p.width - 0.9) / 0.14)
    const floor = Math.max(clamp(p.slant / 10), back, spread)
    for (const i of [12, 13]) turn(edges, i, 0.08 * floor)
    for (const i of [8, 10]) turn(edges, i, 0.05 * amount)
    const crossing = 0.15 + 0.055 * clamp(p.slant / 10) * clamp((1 - p.width) / 0.18)
    const [, rise, , , , fall] = edges
    rise[2][0] = mix(rise[2][0], rise[3][0], -crossing * amount)
    fall[1][0] = mix(fall[1][0], fall[0][0], -crossing * amount)
  } else if (contour === 1 && edges.length === 4 && edges.every((e) => e.length === 4)) {
    // Lean compresses the forward side. A backslant or a thicker
    // horizontal stroke instead uses up room on the return.
    const forward = 0.08 * clamp(p.slant / 11)
    const reverse = Math.max(clamp(-p.slant / 4), clamp((p.hair - 21) / 8))
    turn(edges, 1, (0.065 - forward) * amount)
    turn(edges, 2, -forward * 0.3)
    turn(edges, 3, (0.065 + 0.09 * clamp((1 - p.width) / 0.14) * reverse) * amount)
    // Keep the rising stroke directed through the crossing. Extra
    // diagonal weight needs a longer approach through the upper counter.
    const [, , handle, crossing] = edges[3]
    const extension = 0.16 * heavy * spread
    for (const axis of [0, 1]) handle[axis] = mix(handle[axis], crossing[axis], -extension)
  }
}

// A short, wide counter has longer horizontal tangents than it can
// sustain. Apply the same correction to the shared o in œ and ð.
export function roundCounter(shape, p) {
  const [outside, inside] = shape.contours
  if (inside?.edges.length !== 4 || outside.edges.length !== 4) return shape
  const spread = Math.min(1, Math.max(0, (p.width * 490 / p.xHeight - 1) / 0.16))
  if (!spread) return shape
  const edges = inside.edges.map((e) => e.map((q) => [...q]))
  for (let i = 0; i < edges.length; i++) turn(edges, i, 0.035 * spread)
  return rebuild(shape, [Shape.from(outside.edges, true), Shape.from(edges, true)])
}

export function balanceRomanTurns(key, shape, p) {
  if (!'gß&3sBr8'.includes(key) || (key === 'g' && p.gForm === 'single')) return shape
  const lower = 'gßsr'.includes(key)
  const amount = Math.min(
    1,
    Math.max(
      Math.abs(p.width - 1) / 0.15,
      Math.abs(p.slant) / 5,
      lower ? Math.abs(p.xHeight - 490) / 45 : Math.abs(p.capHeight - 700) / 45,
      key === 'g' ? Math.abs(p.descender - 226) / 44 : 0,
      key === 'ß' ? Math.abs(p.ascender - 730) / 55 : 0,
    ),
  )
  if (!amount) return shape
  // The wide turns of the ampersand and sharp s need more help as
  // stem pressure grows. In lighter cuts keep the original asymmetry.
  const pressure = key === '&' ? (p.stem - 88) / 25 : (p.stem / p.hair - 4) / 1.5
  const compound = 0.35 + 0.55 * Math.min(1, Math.max(0, pressure))
  const strength = key === 's' ? 0.5 : 'Br'.includes(key) ? 0 : '&ß'.includes(key) ? compound : 0.9
  const contours = shape.contours.map((c, index) => {
    const edges = c.edges.map((e) => e.map((q) => [...q]))
    for (const edge of edges) quarter(edge, strength * amount, key === 'g' ? 0.59 : 0)
    for (let i = 0; i < edges.length; i++)
      pair(edges.at(i - 1), edges[i], ('Br'.includes(key) ? 0.9 : 0.7) * amount)
    if (key === '3') figureFlanks(edges, p, amount)
    if (key === '8') figureBends(edges, index, amount)
    if ('ß&'.includes(key)) pressureTurns(key, edges, index, p, amount)
    return Shape.from(edges, c.closed)
  })
  return rebuild(shape, contours)
}

// Draw bevels on the diagonal posts before the metric move. Rebalance
// straight bevels on upright posts once their vertical rise is known.
// An inclined outer rail already leans into the wedge. A second straight
// bevel there makes an accidental shallow kink. Keep the angular inside,
// then let the outside leave the lip flat and arrive tangent to the rail.
export function shapeWedges(shape, projectedWidth) {
  const contours = shape.contours.map(({ edges, closed }) => {
    const revised = edges.slice()
    for (let i = 0; i < edges.length; i++) {
      if (edges[i].length !== 2) continue
      for (const direction of [-1, 1]) {
        const edge = (j) => edges[(i + j * direction + edges.length) % edges.length]
        if (edge(-1).length !== 2 || edge(1).length !== 2 || edge(2).length !== 2) continue
        const [lip, start, end, rail] = [-1, 0, 1, 2].map((j) => edge(j)[direction === 1 ? 0 : 1])
        const dx = end[0] - start[0],
          dy = end[1] - start[1]
        const u = rail[0] - end[0],
          v = rail[1] - end[1]
        if (lip[1] !== start[1] || !dy || Math.abs(dy) > 65 || Math.hypot(dx, dy) < 9) continue
        if ((start[0] - lip[0]) * dx <= 0 || dy * v <= 0) continue
        if (projectedWidth) {
          // A short ascender or descender compresses the bracket more
          // than the lip. Keep at least one unit of rise per two of run.
          // The two feet of an upright retain matching projections.
          // Reserve a visible landing for the exposed lip. A thin shelf
          // under a long bevel leaves the serif looking like a point.
          const tip = edge(-2)
          const length = Math.abs(end[0] - lip[0])
          const shelf =
            tip.length === 2 && tip[0][0] === tip[1][0]
              ? Math.min(0.25 * length, (0.7 * Math.abs(tip[1][1] - tip[0][1])) / projectedWidth)
              : 0
          const run = Math.min(length - shelf, (2 * Math.abs(dy)) / projectedWidth)
          if (u !== 0 || Math.abs(dx) <= run) continue
          const corner = [end[0] - Math.sign(dx) * run, start[1]]
          const adjacent = (i - direction + edges.length) % edges.length
          revised[i] = direction === 1 ? [corner, end] : [end, corner]
          revised[adjacent] = direction === 1 ? [lip, corner] : [corner, lip]
          break
        }
        if (dx * u <= 0) continue
        const k = (0.35 * Math.hypot(dx, dy)) / Math.hypot(u, v)
        const curve = [start, [start[0] + dx * 0.35, start[1]], [end[0] - u * k, end[1] - v * k], end]
        revised[i] = direction === 1 ? curve : curve.reverse()
        break
      }
    }
    return Shape.from(revised, closed)
  })
  return rebuild(shape, contours)
}

// Keep the approach to a projecting flag round in a wide backslant.
// The single-storey a carries the inverted flag of d and u.
export function flareFlags(key, shape, p) {
  const aspect = (p.width * 490) / p.xHeight
  const pressure = Math.min(1, -p.slant / 8) * Math.max(0, Math.min(1, (aspect - 1) / 0.3))
  if (!pressure) return shape
  const contours = shape.contours.map(({ edges, closed }) => {
    const adjust = (e, i) => {
      if (e.length !== 4) return e
      const [a, b, c, d] = e
      const lip = edges[(i + 1) % edges.length]
      if (a[0] !== b[0] || c[1] !== d[1] || lip.length !== 2 || d[0] !== lip[1][0]) return e
      const heel = 'adu'.includes(key) && d[0] > a[0] && a[1] > d[1] && d[1] < 40 && a[1] < 105
      const head =
        'ijlmnpru'.includes(key) &&
        d[0] < a[0] &&
        a[1] < d[1] &&
        d[1] > p.xHeight - 55 &&
        a[1] > p.xHeight - 120
      if (!heel && !head) return e
      return [a, [b[0], mix(b[1], a[1], 0.11 * pressure)], c, d]
    }
    return Shape.from(edges.map(adjust), closed)
  })
  return rebuild(shape, contours)
}

// The arch and the terminal meet on two horizontal tangents. Hold their
// pressure as the terminal gets wider, sharing one curvature at each of
// the four joints. Depth divided by squared handle length is the same
// on the two sides of each tangent.
export function turnArm(shape, { width, xHeight, slant }) {
  const [contour] = shape.contours
  const [outer, shoulder, side, returnEdge, inner, rail, close] = contour.edges
  const [stem, join] = inner[3]
  const crest = shoulder[0][1]
  const aspect = (width * 490) / xHeight
  const spread = Math.min(1, Math.max(0, (aspect - 0.94) / 0.56))
  const narrow = Math.min(1, Math.max(0, (0.94 - aspect) / 0.12))
  const pivot = stem + 140 * width
  const x = (e) => mix(e[0][0], pivot, 0.3 * spread)
  const y = (e) => mix(e[0][1], crest, -0.08 * spread)
  const apex = x(shoulder),
    tip = x(side),
    bulb = x(returnEdge),
    neck = x(inner)
  const end = y(side),
    bottom = y(returnEdge),
    counter = y(inner)
  const rise = outer[1][1]
  const turnY = mix(join, counter, 0.52)
  const fall = 0.56 * (tip - apex)
  const riseX = 0.54 * (tip - bulb)
  const down = (0.56 + 0.01 * narrow) * (end - bottom)
  const up = down * Math.sqrt((tip - apex - fall) / (tip - bulb - riseX))
  const pull = fall * Math.sqrt((crest - rise) / (crest - end - up))
  const lead = riseX * Math.sqrt((counter - bottom) / (end - bottom - down))
  const exit = 0.44 * (bulb - neck)
  const entry = exit * Math.sqrt((counter - turnY) / (counter - bottom))
  const adjusted = [
    [outer[0], outer[1], [apex - pull, crest], [apex, crest]],
    [
      [apex, crest],
      [apex + fall, crest],
      [tip, end + up],
      [tip, end],
    ],
    [
      [tip, end],
      [tip, end - down],
      [bulb + riseX, bottom],
      [bulb, bottom],
    ],
    [
      [bulb, bottom],
      [bulb - lead, bottom],
      [neck + exit, counter],
      [neck, counter],
    ],
    [[neck, counter], [neck - entry, counter], [stem, turnY], inner[3]],
    rail,
    close,
  ]
  const amount = Math.min(
    1,
    Math.max(Math.abs(width - 1) / 0.1, Math.abs(xHeight - 490) / 36, Math.abs(slant) / 6),
  )
  const edges = adjusted.map((edge, i) =>
    edge.map((point, j) => point.map((v, k) => mix(contour.edges[i][j][k], v, amount))),
  )
  return Shape.from(edges, true)
}

// A long free foot turns almost a quarter circle before the stem.
// Under slant, carry the horizontal tangent farther into that bend.
// Wide forward projections already have more room on the return.
export function turnFreeEnds(shape, p) {
  const [c] = shape.contours
  const { edges } = c
  const foot = edges.length === 8 && edges[2].length === 4 && edges[6].length === 4
  const flag = edges.length === 6 && edges[4].length === 4
  if (!foot && !flag) return shape
  const clamp = (n) => Math.max(0, Math.min(1, n))
  const wide = clamp((p.width - 1) / 0.18)
  const pressure = Math.max(wide, clamp(Math.abs(p.slant) / 4)) * clamp((p.bracket - 22) / 16)
  if (!pressure) return shape
  const forward = clamp(p.slant / 10)
  const long = clamp((p.reach - 62) / 14)
  const across = 1 + 0.18 * pressure * (1 - 0.33 * forward * long)
  // A thick lip foreshortens the upright tangent on a steep forward lean.
  const lift = clamp((p.slant - 8) / 5) * clamp((p.lip - 1) / 0.3)
  const up = 1 + pressure * (0.025 * (1 - forward) + 0.04 * lift)
  const adjusted = edges.map((e, i) => {
    if (i !== 2 && i !== 6 && !(flag && i === 4)) return e
    if (e.length !== 4) return e
    const [a, b, c, d] = i === 2 ? e : e.slice().reverse()
    const u = Math.min(0.96, ((b[0] - a[0]) / (d[0] - a[0])) * across)
    const v = Math.min(0.98, ((c[1] - d[1]) / (a[1] - d[1])) * up)
    const curve = [a, [mix(a[0], d[0], u), a[1]], [d[0], mix(d[1], a[1], v)], d]
    return i === 2 ? curve : curve.reverse()
  })
  return rebuild(shape, [Shape.from(adjusted, c.closed)])
}
