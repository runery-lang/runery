// Align the fine horizontal strokes of the hand-drawn curves with the
// hairline set by the upright and ring skeletons. Keep external extrema fixed.
import { Shape } from '../dist/index.js'
const clamp = (t) => Math.max(0, Math.min(1, t))
function lined(k, y, dt, p) {
  if ('BDEFPRTLÐÆŒÞ'.includes(k)) {
    if (y === 684 && k !== 'Þ') return y - dt
    if (y === 16 && 'BDELÐÆŒ'.includes(k)) return y + dt
    if ('ÆŒEF'.includes(k) && y === 343) return y + dt
    if (k === 'Æ' && Math.abs(y - (224 + (p.crossbar - 318) * 0.4)) < 0.001) return y + dt
    if (k === 'Ð' && y === 345) return y + dt
    if (k === 'B' && y === 351) return y - dt / 2
    if (k === 'B' && y === 367) return y + dt / 2
    if ((k === 'P' && y === 309) || (k === 'R' && y === 348) || (k === 'Þ' && y === 164)) return y + dt
    if (k === 'Þ' && y === 543) return y - dt
  }
  if ('SJCGeacæœs'.includes(k)) {
    if (y === 695 || y === 465) return y - dt
    if (y === 5 || y === 8 || y === 12) return y + dt
  }
  if ('hnmr'.includes(k) && y === 455) return y - dt * 0.68
  if (k === 'r' && (y === 442 || y === 451)) return y - dt * 0.68
  if (k === 'u' && y === 15) return y + dt * 0.68
  if ('bdpqþ'.includes(k) || (k === 'a' && p.aForm === 'single') || (k === 'g' && p.gForm === 'single')) {
    if (y === 7) return y + dt
    if (y === 463) return y - dt
  }
  if ('eæœ'.includes(k) && y === 269) return y + dt
  if ('235'.includes(k)) {
    if (y === 695) return y - dt
    if (y === 5) return y + dt
  }
  if (k === '3' && y === 386) return y + dt
  if (k === '4' && y === 173) return y - dt
  if (k === '7' && y === 602) return y - dt
  if ('fß'.includes(k) && y === 710) return y - dt
  return y
}
// Moving a thick right rail changes the span of its return. Carry each
// horizontal handle by its share of that span and do the same for the
// adjoining vertical handle when a hairline shifts.
function numeralTurns(shape, weight, hair) {
  const left = shape.bounds.left
  const corrections = []
  for (const edge of shape.contours[0].edges) {
    if (edge.length !== 4) continue
    const [a, b, c, d] = edge[0][0] === edge[1][0] ? edge : edge.slice().reverse()
    const offset = a[0] - left
    if ((offset !== 316 && offset !== 341) || d[1] !== c[1]) continue
    const dx = -(offset === 316 ? 113 : 116) * weight
    const dy = lined('3', d[1], hair) - d[1]
    corrections.push(
      [c, (dx * 0.9 * (c[0] - d[0])) / (a[0] - d[0]), 0],
      [b, 0, (dy * (b[1] - a[1])) / (d[1] - a[1])],
    )
  }
  return corrections
}

function lettering(k, s, p) {
  const dt = p.hair - 16,
    scale = p.stem / 112,
    d = scale - 1
  const { left, right } = s.bounds
  const aperture = p.aperture
  const terminal = 'ceæœ'.includes(k)
  const returns = k === '3' ? numeralTurns(s, d, dt) : []
  const socket = []
  if (dt && 'BDEFPRTLÐÆŒ'.includes(k)) {
    for (const { edges } of s.contours)
      for (let e of edges) {
        if (e.length !== 4) continue
        const [p, b, c, q] = e
        for (let [level, sign] of [
          [16, 1],
          [684, -1],
        ]) {
          const bracket = (point, control) =>
            point[0] === control[0] && sign * (point[1] - level) > 0 && sign * (point[1] - level) < 100
          if (p[1] === level && bracket(q, c)) socket.push([q, sign], [c, sign])
          if (q[1] === level && bracket(p, b)) socket.push([p, sign], [b, sign])
        }
      }
  }
  return s.map(([x, y]) => {
    let X = x,
      Y = dt ? lined(k, y, dt, p) : y
    if (dt) {
      // The ball and its entrance turn are shared by a and æ. Translate
      // the entire inside of the turn with a heavier horizontal hairline.
      // Keep the vertical run to the crest open as the lip thickens.
      if (dt > 0 && (k === 'æ' || (k === 'a' && p.aForm === 'double'))) {
        const crestHandle = 465 - 33 * (49 / 60) ** 2
        if (y === 429 || Math.abs(y - crestHandle) < 0.001 || y === 432) Y -= 1.4 * dt
        if (y === 412) Y -= 1.22 * dt
        if (y === 398) Y -= 0.18 * dt
      }
      const near = socket.find(([[u, v]]) => x === u && y === v)
      if (near) Y = y + near[1] * dt
      if (k === 'J' && (y === 14 || y === 30 || y === 53)) Y = y + dt
    }
    if (aperture) {
      if (terminal && y > 24 && y < 192 && x > right - 120) {
        const u = clamp((x - right + 120) / 72)
        X -= aperture * u * 0.4
        Y -= aperture * u
      }
      if ((k === 'C' || k === 'G') && y === 466) Y += aperture * 0.7
      if (k === 'C' && (y === 236 || y === 231)) Y -= aperture * 0.7
    }
    // The five's upper arm is a broad stroke. Let the stem below it
    // follow hairline pressure while both edges keep their original slope.
    if (k === '5') {
      const x0 = x - left
      if (y === 700 && x0 === 63) X -= dt
      if (y === 355 && x0 === 35) {
        const slope = 28 / 345
        const shift = (5 * dt) / (16 + 5 * slope)
        X += shift * slope - dt
        Y += shift
      }
      if (y === 603) {
        Y -= 97 * d
        X -= d * (x0 === 410 ? 20 : (97 * 14) / 226)
      }
    }
    if (d) {
      const x0 = x - left
      if (k === 'æ') {
        if (x0 === 358 || x0 === 362) X += 101 * d
        if (x0 === 558 || x0 === 534) X -= 101 * d
      }
      // The lining numerals use narrower stems and a fine top turn.
      if (k === '2' && (x0 === 327 || x0 === 319 || x0 === 302 || (x0 === 245 && y === 261)))
        X -= 114 * d * 0.75
      if (k === '3' && x0 === 316) X -= 113 * d
      if ((k === '3' && x0 === 341) || (k === '5' && x0 === 333)) X -= 116 * d
      if (k === '7' && x0 === 270) X += 61 * d
      if (k === '7' && x0 === 148) X -= 61 * d
      if ((k === 'S' || k === 's') && y > 0 && y < (k === 'S' ? 700 : 439)) {
        const w = k === 'S' ? 72 : 59
        if (Math.abs(x0 - (k === 'S' ? 90 : 65)) < 0.01) X += w * d
        if (Math.abs(right - x - w) < 0.01) X -= w * d
      }
    }
    for (const [[u, v], dx, dy] of returns) {
      if (u === x && v === y) return [X + dx, Y + dy]
    }
    return [X, Y]
  })
}
// Vary the flanks, keeping the entry, exit and tangent of a crossed stroke
// fixed. The bowls of 8 and the ampersand meet at a narrow angled junction.
function counterPressure(k, s, p) {
  const [outer, ...counters] = s.contours
  const body = Shape.from(outer.edges, true)
  const dw = p.stem / 112 - 1,
    dt = p.hair - 16
  return body.compound(
    ...counters.map((c) => {
      const hole = Shape.from(c.edges, true)
      const { left, right, bottom, top } = hole.bounds
      const stem = k === '8' ? 70 : k === '&' ? 66 : k === 'ð' ? 101 : 108
      if (k === '8' || k === '&')
        return hole.map(([x, y]) => {
          // On the lower loop of &, the far right extremum is a
          // crossing that needs to stay on its diagonal.
          const crossing = k === '&' && bottom < 40 && Math.abs(x - right) < 0.01
          const dx = crossing ? 0 : Math.abs(x - left) < 0.01 ? 1 : Math.abs(x - right) < 0.01 ? -1 : 0
          const dy = bottom < 40 && y === bottom ? 1 : top > 650 && y === top ? -1 : 0
          return [x + dx * stem * dw * 0.6, y + dy * dt]
        })
      const x = (left + right) / 2,
        y = (bottom + top) / 2
      const w = right - left,
        h = top - bottom
      return hole
        .translate(-x, -y)
        .scale(1 - (2 * stem * dw) / w, 1 - (2 * dt) / h)
        .translate(x, y)
    }),
  )
}
export function adapt(k, shape, p) {
  const stroke = p.hair !== 16 || p.stem !== 112
  const countered = '689&ð'.includes(k)
  if (stroke && countered) return counterPressure(k, shape, p)
  if (stroke && k === 'g' && p.gForm === 'double') {
    // The bridge holds the top of the open loop. The bottom follows the
    // hairline and the sides contract in proportion to their original ink.
    const parts = shape.contours.map((c) => {
      const loop = Shape.from(c.edges, true)
      const { top, bottom, left, right } = loop.bounds
      if (top > 1) return loop
      const weight = p.stem / 112 - 1
      const upper = -0.45 * 76 * weight,
        lower = bottom + p.hair - 16
      return loop.map(([x, y]) => [
        x + weight * (64 - (111 * (x - left)) / (right - left)),
        upper + ((lower - upper) * y) / bottom,
      ])
    })
    return parts[0].compound(...parts.slice(1))
  }
  if (!stroke && !p.aperture) return shape
  return lettering(k, shape, p)
}

// When a short descender follows a tall x-height, the continuous diagonal
// supplies a different tangent. Fit the return in the final drawing frame.
export function tailJoin(s, depth) {
  const phase = depth === undefined ? 1 : clamp(Math.abs(depth - 220) / 27)
  const gain = phase * phase * (3 - 2 * phase)
  const move = (from, to) => from + gain * (to - from)
  const { edges, closed } = s.contours[0]
  const adjust = (e, prev, next) => {
    if (e.length !== 4) return e
    if (prev.length === 4 && next.length === 2) {
      const reversed = adjust(e.slice().reverse(), next.slice().reverse(), prev.slice().reverse())
      return reversed.slice().reverse()
    }
    if (prev.length !== 2 || next.length !== 4) return e
    const [p, b, c, q] = e
    if (p[1] > -10 || q[1] >= p[1] || q[1] !== c[1] || p[1] === prev[0][1]) return e
    const slope = (p[0] - prev[0][0]) / (p[1] - prev[0][1])
    const onLine = (y) => p[0] + slope * (y - p[1])
    const room = onLine(q[1]) - q[0]
    const neighbor = next[1][0] - q[0]
    if (room < 10 || Math.abs(neighbor) < 1) return e
    const run = Math.min(c[0] - q[0], room * 0.91)
    const rise = Math.abs(next[2][1] - q[1]) * (run / neighbor) ** 2
    const y = q[1] + Math.max(12, Math.min((p[1] - q[1]) * 0.55, rise))
    return [p, [move(b[0], onLine(y)), move(b[1], y)], [move(c[0], q[0] + run), q[1]], q]
  }
  return Shape.from(
    edges.map((e, i) => adjust(e, edges.at(i - 1), edges[(i + 1) % edges.length])),
    closed,
  )
}

// In a narrower or heavier six, the original high entrance stretches the
// lower counter into a long flat wall. Recover half the vertical offset,
// retaining the higher left entry. The nine uses this same loop turned.
function sixLoop(edges, gain) {
  const levels = edges.map((e) => e[0][1])
  const base = Math.min(...levels),
    top = Math.max(...levels),
    mid = (base + top) / 2
  const anchor = ([x, y]) => [x, y === base || y === top ? y : y + (mid - y) * gain * 0.5]
  const handle = (p, b, q) =>
    p.map((v, i) => {
      const t = b[i] === v ? v : v + 0.55 * (q[i] - v)
      return b[i] + (t - b[i]) * gain
    })
  return Shape.from(
    edges.map(([p, u, v, q]) => {
      const a = anchor(p),
        b = anchor(q)
      const first = [u[0], u[1] === p[1] ? a[1] : u[1]],
        last = [v[0], v[1] === q[1] ? b[1] : v[1]]
      return [a, handle(a, first, b), handle(b, last, a), b]
    }),
    true,
  )
}

// A cardinal turn has two controls on its tangent. The normal distances of
// the opposite controls determine their ratio for equal curvature. Preserve
// both anchors and tangents. Broad S turns need slightly shorter handles.
export function tuneTurns(k, shape, p) {
  const cap = p.capHeight,
    x = p.xHeight
  const at = (y) => {
    if (k === 't') return y < 30
    if (k === 'a') return p.aForm === 'double' && (Math.abs(y) < 30 || Math.abs(y - x) < 28)
    if ('ceæœ'.includes(k)) return Math.abs(y) < 30 || Math.abs(y - x) < 28
    if (k === 'C' || k === 'G') return Math.abs(y - (cap - 33)) < 0.01
    if (k === '6') return y > cap - 65
    if (k === '9') return y < 65
    if (k === 'ß') return y > p.ascender - 42
    if (k === 'g') return p.gForm === 'double' && y < 0
    if (k === 'Q') return y > 70 && y < 160
    return false
  }
  const lobe = 'BPRÞ'.includes(k)
  if (!lobe && !'aceæœ689ßgQSsJCGt&'.includes(k)) return shape
  // Taper in the correction as a turn departs from its original drawing.
  // Changing an unrelated control should leave that drawing alone.
  let gain = Math.abs(p.stem - 112) / 10 + Math.abs(p.hair - 16) / 4
  if ('aceæœgst'.includes(k)) gain += Math.abs(x - 470) / 24
  if ('ceæœ'.includes(k)) gain += Math.abs(p.aperture) / 12
  if (lobe || '689QSJCG&'.includes(k)) gain += Math.abs(cap - 700) / 24
  if (lobe) gain += Math.abs(p.roundness - 1) / 0.04
  if (k === 'Q') gain += Math.abs(p.tailLength - 1) / 0.12
  if (k === 'ß') gain += Math.abs(p.ascender - 730) / 24
  if (k === 'g') gain += Math.abs(p.descender - 220) / 24
  if (!gain) return shape
  gain = clamp(gain)
  const lean = Math.tan((p.slant * Math.PI) / 180)
  const { left: origin, right: limit } = shape.bounds
  const contours = shape.contours.map(({ edges, closed }, index) => {
    if (k === '6' && index === 1) return sixLoop(edges, gain)
    const curves = edges.map((e) => {
      // A low x-height compresses the open angle between g's bridge
      // and its upper bowl. Open that corner along the incoming curve.
      if (
        k === 'g' &&
        p.gForm === 'double' &&
        index === 0 &&
        e.length === 4 &&
        e[0][0] === e[1][0] &&
        e[0][1] > 0.2 * x &&
        e[0][1] < 0.32 * x &&
        e[3][1] > 0.35 * x &&
        e[3][1] < 0.44 * x
      ) {
        const turn = clamp((470 - x) / 30)
        return [e[0], e[1], [e[2][0], e[2][1] - 5 * turn], e[3]]
      }
      // Keep the crossing of 8 in place. Only the two right-angle
      // arcs of its lower counter take the same fullness.
      if (k !== '8' || index !== 1 || e.length !== 4) return e.slice()
      const [a, b, c, d] = e
      const forward = a[0] === b[0] && c[1] === d[1]
      if (!forward && !(a[1] === b[1] && c[0] === d[0])) return e.slice()
      const handle = (a, b, d) =>
        b.map((v, i) => v + gain * (a[i] === v ? 0 : a[i] + 0.615 * (d[i] - a[i]) - v))
      return [a, handle(a, b, d), handle(d, c, a), d]
    })
    for (let i = 0; i < curves.length; i++) {
      const left = curves.at(i - 1),
        right = curves[i]
      if (left.length !== 4 || right.length !== 4) continue
      const point = right[0]
      const normal = [0, 1].find((j) => left[2][j] === point[j] && right[1][j] === point[j])
      if (normal === undefined) continue
      const axis = 1 - normal
      const a = left[2][axis] - point[axis],
        b = right[1][axis] - point[axis]
      const h = left[1][normal] - point[normal],
        l = right[2][normal] - point[normal]
      if (a * b >= 0 || h * l <= 0 || Math.min(Math.abs(a), Math.abs(b)) < 12) continue
      let smooth = at(point[1]),
        shrink = 1
      // A high, narrow counter flattens along a long vertical handle.
      // Ease the wall without changing the pressure or either tangent.
      const fraction = (point[0] - origin) / (limit - origin)
      if (lobe && index > 0 && normal === 0) shrink = 0.9
      if (k === 'g' && p.gForm === 'double' && index === 2) shrink = 0.91
      if (k === 'C' && normal === 1 && point[1] < 35) shrink = 0.915
      if (k === 'ß' && normal === 0 && fraction > 0.62) shrink = point[1] < x * 0.6 ? 0.909 : 0.982
      if (k === '&' && index > 0 && normal === 0) shrink = 0.975
      // Where the crossing above the left wall of eight tilts, adjust
      // the controls on both sides of the wall as a matched pair.
      if (k === '8' && index === 1 && normal === 0 && fraction < 0.4) shrink = 0.99 + 0.2 * lean
      // The upper eye narrows as the two walls gain weight. The outer
      // landing stays fixed. Share the change in run between the diagonal
      // and the adjacent vertical, so the crossing still reads through.
      if (k === '8' && index === 2 && normal === 0 && fraction > 0.6) {
        const joint = right[3][0]
        // The original run spans 308 to 392. Allocate two thirds of
        // its proportional change to the diagonal and one to the wall.
        shrink = Math.cbrt((point[0] - joint) / (392 - 308))
        const inset = right[2][0] - joint
        right[2] = [right[2][0] + gain * (shrink * shrink - 1) * inset, right[2][1]]
      }
      // A light German sharp s has a narrower hairpin on the outside
      // return. Let its tangent follow the square root of the pressure.
      if (k === 'ß' && normal === 0 && fraction > 0.9 && point[1] < x * 0.6) shrink *= Math.sqrt(p.stem / 112)
      if (k === 'S') {
        shrink = normal === 0 ? 0.909 : 0.97
        if (normal === 0 && fraction < 0.1 && point[1] > 0.6 * cap) shrink *= 1 + 0.18 * lean
        if (normal === 1 && point[1] > cap) shrink *= 1.027
      }
      if (k === 's') {
        if (normal === 0 && fraction > 0.63 && fraction < 0.96 && point[1] < 0.45 * x)
          shrink = 0.96 - 0.16 * lean
        if (normal === 1 && point[1] > 0.9 * x) shrink = 1.02
      }
      if (k === 'J' && normal === 0 && point[1] < 50) smooth = true
      if (!smooth && shrink === 1) continue
      const ratio = smooth ? Math.pow((h * b * b) / (l * a * a), 0.25) : 1
      shrink = 1 - (1 - shrink) * gain
      const factor = Math.min(1.22, Math.max(1 / 1.22, ratio)) ** gain
      left[2] = [...point]
      right[1] = [...point]
      left[2][axis] += a * factor * shrink
      right[1][axis] += (b / factor) * shrink
    }
    return Shape.from(curves, closed)
  })
  return contours[0].compound(...contours.slice(1))
}
