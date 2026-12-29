import { Shape } from '../dist/index.js'

// Editorial is drawn at its native proportions. Modify only the selected
// contours here, before applying the width and slant transforms.
// Cubic endpoints are the construction landmarks in collection/aubade. Match
// by height because cup depth changes both the edge order and the sidebearings.
// Fractional landmarks occur where the artist's boolean merges intersect.
function details(shape, adjust) {
  let changed = false
  const contours = shape.contours.map(({ edges, closed }) => {
    const result = edges.map((edge) => {
      const next = adjust(edge)
      if (edge !== next) changed = true
      return next
    })
    return Shape.from(result, closed)
  })
  if (!changed) return shape
  let refined = contours[0].compound(...contours.slice(1))
  for (const [name, point] of Object.entries(shape.anchors)) refined = refined.anchor(name, ...point)
  return refined
}

// The rising hairline enters the heavier downstroke on a common tangent.
// Match the curvature on both sides using the squared handle-length ratio.
function shoulder(key, edge) {
  if (edge.length !== 4) return edge
  const [p, b, c, q] = edge
  const [x, y] = p,
    [u, v] = q
  if (key === 'u') {
    if (y === 251 && v === 15) return [p, b, [u + 75, v], q]
    if (y === 15 && v === 111) return [p, [x - 44, y], [u, y + 96 * (44 / 75) ** 2], q]
    if (y === 142 && v === -11) return [p, [x, v + 66 * (78 / 86) ** 2], [u - 78, v], q]
  } else {
    const reach = key === 'm' ? 64 : 80
    if (y === 231 && v === 455) return [p, b, [u - reach, v], q]
    if (y === 455 && v === 353) return [p, b, [u, y - 95 * (43 / reach) ** 2], q]
    if (y === 350 && v === 481) return [p, b, [u + 82 * Math.sqrt(52 / 56), v], q]
  }
  return edge
}

// Open the narrow gap below g's upper bowl. Carry the shallower bridge into
// both turns of the lower loop, leaving the eye, ear and baseline intact.
function link(shape) {
  const center = (shape.bounds.right + shape.bounds.left) / 2
  return shape.map(([x, y]) => {
    if (y === 89) return [x > center + 100 ? x - 9 : x, 76]
    if (y === 100) return [x, 93]
    if (y === 127) return [x, 122]
    if (y === 43) return [x, 34]
    if (y === -175) return [x, -170]
    if (y === -221 && x < center - 100) return [x + 11, y]
    if (y === -26) return [x, -31]
    if (y === 0 && x < center - 140) return [x + 7, y]
    return [x, y]
  })
}

// Preserve the teardrop and smooth both sides of the narrow neck.
function aCurve(edge) {
  if (edge.length !== 4) return edge
  const [p, b, c, q] = edge
  const [x, y] = p,
    [u, v] = q
  if (y === 12 && v === 95) return [p, [u + 96 * (45 / 85) ** 2, y], [u, v - 45], q]
  if (y === 95 && v > 240 && v < 244) return [p, [x, y + 85], [u - 64, v - 24], q]
  if (y === 429 && v === 465) return [p, [x, v - 33 * (49 / 60) ** 2], c, q]
  if (y === 465 && v === 355) return [p, [x + 60, y], [u, 432], q]
  if (y < 270 && y > 260 && v === 208) return [p, [x - 33, y - 26], c, q]
  return edge
}

function innerBowl(key, edge) {
  if (edge.length !== 4) return edge
  const [p, b, c, q] = edge
  const [x, y] = p,
    [u, v] = q
  // The B, P, R and Þ counters share an elliptical return against the stem.
  if (Math.abs((b[0] - x) / (u - x) - 0.644) < 0.0001 && b[1] === y && c[0] === u)
    return [p, [x + (u - x) * 0.58, y], [u, v + (y - v) * 0.58], q]
  if (Math.abs((c[0] - u) / (x - u) - 0.644) < 0.0001 && c[1] === v && b[0] === x)
    return [p, [x, y + (v - y) * 0.58], [u + (x - u) * 0.58, v], q]
  if (key === 'R' && y === 18 && v === 189) return [p, b, [u + 25, 75], q]
  if (key === 'R' && y === 169 && v === -12) return [p, b, [u - 84, v], q]
  if (key === 'R' && y === -12 && v === 42) return [p, [x + 45, y], c, q]
  return edge
}

function transitions(key, edge, center, style) {
  if (edge.length !== 4) return edge
  const [p, b, c, q] = edge
  const [x, y] = p,
    [u, v] = q
  // Keep the heavy lower curves sweeping through the vertical tangent.
  if (key === 'J' && y === 151) return [p, [x, 51], c, q]
  if ((key === 'S' && y === 193) || (key === 's' && y === 127)) return [p, [x, y + (b[1] - y) * 0.93], c, q]
  if (key === 'c' && y === 424) return [p, [x, 404], c, q]
  // The hairline of U has a longer, asymmetrical bracket than its
  // broad post. Extend both tangents by a fraction of their own run.
  if (key === 'U' && Math.min(x, u) > center && Math.min(y, v) > 500) {
    const gain = style === 'bracketed' ? 1 : style === 'wedge' ? 0.28 : 0
    const extend = (gap, reference) => {
      const scale = gap / (reference * 0.19)
      return gain * (Math.abs(scale - 1) < 0.00001 ? 1 : scale)
    }
    if (x === b[0] && c[1] === v) return [p, b, [c[0] - 9 * extend(c[0] - x, 91), v], q]
    if (y === b[1] && c[0] === u) return [p, [b[0] + 3 * extend(u - b[0], 106), y], c, q]
  }
  if (key === 'z') return [p, [x + (b[0] - x) * 0.92, y + (b[1] - y) * 0.92], [u + (c[0] - u) * 0.76, v], q]
  return edge
}

// Shorten the mirrored 6/9 handles equally and ease the waist of 8.
function counter(key, edge) {
  if (edge.length !== 4) return edge
  const [p, b, c, q] = edge
  const [x, y] = p,
    [u, v] = q
  if ((key === '6' && y === 265) || (key === '9' && y === 435))
    return [p, [x, y + Math.sign(v - y) * 83], c, q]
  if ((key === '6' && v === 265 && y === 5) || (key === '9' && v === 435 && y === 695))
    return [p, b, [u, v + Math.sign(y - v) * 125], q]
  if (key === '8' && y === 165) return [p, [x, 234], [u - 64, v - 37], q]
  if (key === '8' && y === 5) return [p, [b[0] + 1, y], c, q]
  if (key === '8' && y === 134) return [p, b, [u + 106, v], q]
  if (key === '8' && y === 578) return [p, b, [u - 89, v], q]
  if (key === '8' && y === 551) return [p, [x, 485], [u + 54, v + 34], q]
  return edge
}

// Shift the inner extrema of 3 and 5 toward the open side. Both figures
// have the same lower terminal and use the same turn into it.
function loop(key, shape) {
  const three = key === '3'
  const adjusted = shape.map(([x, y]) => {
    if (y === 5 || (three && y === 695)) return [x - 18, y]
    if (three && y === 614) return [x - 6, 612]
    return [x, y]
  })
  return details(adjusted, (edge) => {
    if (edge.length !== 4) return edge
    const [p, b, c, q] = edge
    const [x, y] = p,
      [u, v] = q
    if (three) {
      // Let the curl rise from the ball into the crown. These tangents
      // keep the curl open even when width and slant pull opposite ways.
      if (y === 546) return [p, [x, 594], [u, v - 27.5], q]
      if (y === 612) return [p, [x, y + 35.5], [u - 67.5, v], q]
      if (y === 695) return [p, [x + 82, y], [u, v + 78], q]
      if (y === 552) return [p, [x, y - 83], [u + 76.5, v], q]
    }
    // The 3 turns from a flat waist. The 5 enters from its round elbow.
    if ((y === 368 && v === 186) || (y === 388 && v === 199))
      return [p, [x + (u - x) * (three ? 0.55 : 0.58), y], [u, v + (y - v) * (three ? 0.57 : 0.58)], q]
    if (y === 186 || y === 199)
      return [p, [x, y + (v - y) * (three ? 0.55 : 0.58)], [u + (x - u) * (three ? 0.625 : 0.62), v], q]
    if (y === 5) return [p, [x - 57, y], [u, v - 30], q]
    if (y === 75) return [p, [x, y + 21], c, q]
    return edge
  })
}

// A common crossbar through æ. Replace the two curves at the top of the
// original lower bowl with a single arm tangent to e's bar at both joins.
function ligature(shape) {
  const outer = 0.55,
    inner = 0.54
  const aligned = shape.map(([x, y]) => [x, Math.abs(y - 265) < 1 ? 269 : Math.abs(y - 242) < 1 ? 253 : y])
  const fitted = details(aligned, (e) => {
    if (e.length !== 4) return e
    const [p, b, c, q] = e
    const [x, y] = p,
      [u, v] = q
    if (y === 12 && v === 95) return [p, [u + 25, y], [u, v - 42], q]
    if (y === 95 && v === 253) return [p, [x, y + (v - y) * inner], [u + (x - u) * inner, v], q]
    return aCurve(e)
  })
  const loops = fitted.contours.map(({ edges, closed }) =>
    Shape.from(
      edges.flatMap((e, i) => {
        const [p] = e,
          [x, y] = p
        if (y === 269 && e.at(-1)[1] === 208) {
          const q = edges[(i + 1) % edges.length].at(-1)
          return [[p, [x + (q[0] - x) * outer, y], [q[0], q[1] + (y - q[1]) * outer], q]]
        }
        if (y === 208 && e.at(-1)[1] === 91) return []
        return [e]
      }),
      closed,
    ),
  )
  let result = loops[0].compound(...loops.slice(1))
  for (const [name, point] of Object.entries(shape.anchors)) result = result.anchor(name, ...point)
  return result
}

const handle = (p, t, factor) => p.map((x, i) => x + (t[i] - x) * factor)

// At the upper spurs the broad turn was too abrupt against the straight arm.
// Ease the tangent on both ends, also on the mirrored left arm of the T.
function arms(shape) {
  const upper = details(shape, (e) => {
    if (e.length !== 4) return e
    const [p, b, c, q] = e
    const left = p[1] === 497 && q[1] === 684
    const right = p[1] === 684 && (q[1] === 515 || q[1] === 497)
    return left || right ? [p, handle(p, b, 0.9), handle(q, c, 0.9), q] : e
  })

  // Let the middle arm flare 12 units earlier on both rails. Keep the
  // terminal, the 16-unit hairline and the proportions of its turn intact.
  const flare = upper.contours[0].edges.find((e) => e[0][1] === 327 && e.at(-1)[1] === 235)
  if (!flare) return upper
  return upper.map(([x, y]) => {
    if (y === 327 || y === 343) {
      if (x === flare[0][0]) return [x - 12, y]
      if (x === flare[1][0]) return [x - 2.4, y]
    }
    return [x, y]
  })
}

// Identify a bracket by its horizontal entry and oblique exit.
// Shorten the approach along the diagonal without changing the arm angle.
// X has less room on the short inner returns and keeps the fuller bracket.
function diagonalBracket(key, e, style) {
  if (e.length !== 4 || Math.abs(e[0][1] - e[3][1]) > 90) return e
  if ((e[0][1] === e[1][1]) === (e[3][1] === e[2][1])) return e
  const [p, b, c, q] = e
  if (p[0] === b[0] || q[0] === c[0]) return e
  if (style === 'slab' || style === 'wedge') return e
  const shallow = Math.max(0, 1 - Math.abs(p[1] - q[1]) / 25)
  const horizontal = key === 'X' ? 0.94 - 0.45 * shallow : style === 'flare' ? 0.955 : 0.84
  const oblique = key === 'X' ? 0.94 : style === 'flare' ? 0.88 : 0.62
  return [
    p,
    handle(p, b, p[1] === b[1] ? horizontal : oblique),
    handle(q, c, c[1] === q[1] ? horizontal : oblique),
    q,
  ]
}

function compoundTurns(key, e) {
  if (e.length !== 4) return e
  const [p, b, c, q] = e
  const [x, y] = p,
    [u, v] = q
  if (key === '&') {
    if (y === 282) return [p, b, [c[0] - 13, c[1] + (13 * (c[1] - v)) / (u - c[0])], q]
    if (y === 359 && v === 316) return [p, b, [u, 353], q]
    if (y === 202) return [p, [x, 254], c, q]
    if (y === 695) return [p, b, [u, v + 63], q]
  }
  if (key === 'ß') {
    if (y === 710) return [p, [x + 55, y], [u, v + 70], q]
    if (y === 584) return [p, [x, 506], [c[0] - 17, c[1] - (17 * 14) / 71], q]
    if (y === 423) return [p, b, [u, v + 92], q]
    if (y === 186) return [p, [x, 85], c, q]
  }
  return e
}

export function refineEditorial(key, shape, settings) {
  if (key.length !== 1) return shape
  const style = settings?.serifStyle ?? 'bracketed'
  if ('EFTÆŒ'.includes(key)) return arms(shape)
  if ('AKVWXYxy'.includes(key)) return details(shape, (e) => diagonalBracket(key, e, style))
  if (key === 'æ') return ligature(shape)
  if ('&ß'.includes(key)) return details(shape, (e) => compoundTurns(key, e))
  // Project the cross-stroke well past the left rail, even in condensed cuts.
  if (key === 'Ð') {
    const tip = shape.bounds.left + 10
    return shape.map(([x, y]) => [x === tip && (y === 326 || y === 345) ? x - 16 : x, y])
  }
  if ('JSUcsz'.includes(key)) {
    const center = (shape.bounds.left + shape.bounds.right) / 2
    return details(shape, (e) => transitions(key, e, center, style))
  }
  if ('689'.includes(key)) return details(shape, (e) => counter(key, e))
  if (key === '3' || key === '5') return loop(key, shape)
  if (key === '2')
    return details(shape, (edge) => {
      if (edge.length !== 4) return edge
      const [p, b, c, q] = edge
      if (p[1] === 544) return [p, b, [q[0], 597], q]
      if (p[1] === 619) return [p, [p[0], 650], c, q]
      return edge
    })
  if ('nhmu'.includes(key)) return details(shape, (edge) => shoulder(key, edge))
  if (key === 'g') return link(shape)
  if (key === 'a') return details(shape, aCurve)
  if ('BPRÞ'.includes(key)) return details(shape, (edge) => innerBowl(key, edge))
  if (key === '1')
    return details(shape, (edge) => {
      if (edge.length !== 4 || edge[0][1] !== 710) return edge
      const [p, , c, q] = edge
      return [p, [p[0] - 31, 668], c, q]
    })
  return shape
}
