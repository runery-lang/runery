import { at, portion } from '../dist/geometry.js'
import { velocity } from '../dist/metrics.js'

// Both drawings use restrictions of the same two cubics, including a
// common stretch of ink. Cuts are perpendicular after applying slant.
export function connectorSweep(text, slant) {
  const gap = text.match(/^(.*)\s+capGap=(-?\d+)$/)
  if (gap) {
    const join = connectorSweep(gap[1], slant)
    join.sweep.text = text
    return { ...join, capGap: Number(gap[2]) }
  }
  const raised = text.match(/^(.*)\s+high=(-?\d+(?:\.\d+)?)(?:@(-?\d+(?:\.\d+)?))?$/)
  if (raised) {
    const join = connectorSweep(raised[1], slant)
    join.sweep.text = text
    return { ...join, high: { y: +raised[2], d: +(raised[3] ?? 0) } }
  }
  const parts = text.match(/^sweep\s+top\(([^()]*)\)\s+bottom\(([^()]*)\)$/)
  if (!parts) throw Error('Use join sweep top(x0,y0,x1,y1,x2,y2,x3,y3) bottom(...)')
  const curves = parts.slice(1).map((raw) => {
    const values = raw.split(',').map((x) => (x.trim() ? Number(x) : NaN))
    if (values.length !== 8 || !values.every(Number.isFinite))
      throw Error('Each sweep edge needs four x,y points')
    return [0, 2, 4, 6].map((i) => values.slice(i, i + 2))
  })
  const slope = Math.tan((slant * Math.PI) / 180)
  const lean = ([x, y]) => [x + slope * y, y]
  function cut(edge, project, target) {
    if (project(edge[0]) >= target || project(edge[3]) <= target)
      throw Error('Sweep both edges left to right across x=0, leaving room for overlap')
    // A cut must cross the edge exactly once. Test the minimum of
    // the quadratic projected derivative, including its interior vertex.
    const q = edge.map(project)
    const a = q[3] - 3 * q[2] + 3 * q[1] - q[0],
      b = 2 * (q[2] - 2 * q[1] + q[0]),
      c = q[1] - q[0]
    const t = a > 0 ? Math.max(0, Math.min(1, -b / (2 * a))) : 0
    if (Math.min(c, q[3] - q[2], (a * t + b) * t + c) < -1e-7)
      throw Error('Keep sweep handles moving forward through the join')
    let lo = 0,
      hi = 1
    for (let i = 0; i < 44; i++) {
      const t = (lo + hi) / 2
      if (project(at(edge, t)) < target) lo = t
      else hi = t
    }
    return (lo + hi) / 2
  }
  const mid = curves.map((c) => cut(c, (p) => p[0], 0))
  const y = curves.reduce((sum, c, i) => sum + at(c, mid[i])[1] / 2, 0)
  const angles = curves.map((c, i) => {
    const [dx, dy] = velocity(c, mid[i])
    if (dx <= 0) throw Error('Sweep must head right at the join')
    return Math.atan2(dy, dx)
  })
  const angle = (angles[0] + angles[1]) / 2
  const [x1, y1] = lean([Math.cos(angle), Math.sin(angle)])
  const scale = Math.hypot(x1, y1),
    u = x1 / scale,
    v = y1 / scale
  const project = ([x, h]) => u * x + (u * slope + v) * (h - y)
  const sections = curves.map((c) => {
    const [x, h] = lean(at(c, cut(c, project, 0)))
    return u * (h - y) - v * (x - slope * y)
  })
  const w = sections[0] - sections[1]
  if (!(sections[0] > 0 && sections[1] < 0 && w > 1)) throw Error('Keep the top sweep above the bottom sweep')
  const overlap = Math.min(3.4, w / 3)
  // Give both letters exactly the same short cubic at the overlap.
  // Two different subdivisions of the same curve can disagree after
  // rounding in the boolean engine, creating phantom open seams.
  const pieces = curves.map((c) => {
    const lo = cut(c, project, -overlap),
      hi = cut(c, project, overlap)
    const shared = portion(c, lo, hi)
    return [
      [...shared, ...portion(c, hi, 1).slice(1)],
      [...portion(c, 0, lo), ...shared.slice(1)],
    ]
  })
  const incoming = pieces.map((p) => p[0]),
    outgoing = pieces.map((p) => p[1])
  return { y, d: (angle * 180) / Math.PI, w, sweep: { incoming, outgoing, text } }
}

export function sweepPath(path, join) {
  if (!/\bsweep(In|Back|Out)\b/.test(path)) return path
  if (!join?.sweep) throw Error('Declare join sweep top(...) bottom(...) before using sweep paths')
  const {
    incoming: [upper, lower],
    outgoing: [a, b],
  } = join.sweep
  const coords = (points, dx = 0) => points.map(([x, y]) => (x + dx).toFixed(7) + ' ' + y.toFixed(7)).join(' ')
  const start = (edge, dx) => 'M' + coords([edge[0]], dx) + ' C' + coords(edge.slice(1), dx)
  const back = (edge, dx) => 'C' + coords(edge.slice(0, -1).reverse(), dx)
  // Retarget only the far end of the incoming cubic. Its vertical tangent
  // meets a stem while the shared overlap and its tangent stay unchanged.
  const land = (edge, raw) => {
    if (raw === undefined) return edge
    const x = Number(raw)
    if (!raw.trim() || !Number.isFinite(x)) throw Error('Use sweepIn(x) or sweepBack(x)')
    return [...edge.slice(0, -2), ...edge.slice(-2).map(([, y]) => [x, y])]
  }
  return path
    .replace(/\bsweepIn\b(?:\(([^()]*)\))?/g, (_, n) => start(land(upper, n), 0))
    .replace(/\bsweepBack\b(?:\(([^()]*)\))?/g, (_, n) => {
      const edge = land(lower, n)
      return 'L' + coords([edge.at(-1)]) + ' ' + back(edge, 0)
    })
    .replace(/\bsweepOut\(([^()]*)\)/g, (_, n) => {
      const dx = Number(n)
      if (!n.trim() || !Number.isFinite(dx)) throw Error('Use sweepOut(advance)')
      return start(a, dx) + ' L' + coords([b.at(-1)], dx) + ' ' + back(b, dx)
    })
}

// The encoded form can finish a word. A .next drawing supplies the
// outgoing stroke only in front of a joining neighbor. The preceding
// substitution is already visible to the next glyph in a chaining lookup.
export function pairParts(key) {
  const match = key.match(/^([A-Za-z])\.with_([a-z])$/)
  return match && match.slice(1)
}
export function scriptPairs(joins, font) {
  const pairs = new Map()
  const available = new Set(font.keys)
  for (const key of joins.keys()) {
    const parts = pairParts(key)
    if (parts && parts.every(k => available.has(k))) pairs.set(parts.join(''), key)
  }
  return pairs
}
export function scriptShaper(joins, alternates, font) {
  const pairs = scriptPairs(joins, font)
  return text => {
    let previous
    const input = [...text], shaped = []
    for (let i = 0; i < input.length; i++) {
      const pair = pairs.get(input[i] + input[i+1])
      shaped.push(pair ?? input[i])
      if (pair) i++
    }
    return shaped.map((key, i, keys) => {
      const linked = joins.get(keys[i + 1])?.in && joins.has(key + '.next') ? key + '.next' : key
      previous = joins.get(previous)?.out === 'high' ? alternates.get(linked) ?? linked : linked
      return previous
    })
  }
}
