import { automatic } from './auto-brush.mjs'
// Explicit trajectories with two independent offsets in the local normal frame.
// Width positions are percentages of travelled distance. Splitting a cubic or
// changing its parametrization must not change the placement of the ink.
import { Shape, at, split } from '../dist/index.js'
import { arc, pressure, rail } from './pen.mjs'

const { atan2, sin, cos, hypot, abs, PI } = Math
const gap = (a, b) => hypot(a[0] - b[0], a[1] - b[1])
const angle = (a, b) => atan2(b[1] - a[1], b[0] - a[0])
const turn = (a, b) => atan2(sin(b - a), cos(b - a))
const move = ([x, y], g, r) => [x + r * cos(g), y + r * sin(g)]
const tangent = (e, tail = false) => {
  const pts = tail ? [...e].reverse() : e
  const v = pts.find((p) => gap(p, pts[0]) > 1e-9)
  if (!v) throw Error('Empty brush segment')
  return tail ? angle(v, pts[0]) : angle(pts[0], v)
}

// Resolve small rounding errors at joins without displacing a landmark.
// Keep straight lines fixed. Sharp changes need separate strokes.
function align(edges) {
  for (let i = 1; i < edges.length; i++) {
    const a = edges[i - 1],
      b = edges[i],
      p = b[0]
    const g = tangent(a, true),
      delta = turn(g, tangent(b))
    if (abs(delta) < 1e-7) continue
    if (abs(delta) > PI / 12 || (a.length === 2 && b.length === 2))
      throw Error(
        'Brush turns ' +
          Math.round((abs(delta) * 180) / PI) +
          '° at ' +
          p +
          '. Align handles or split the stroke.',
      )
    const dir = g + (a.length === 2 ? 0 : b.length === 2 ? delta : delta / 2)
    if (a.length === 4) a[2] = move(p, dir, -gap(p, a[2]))
    if (b.length === 4) b[1] = move(p, dir, gap(p, b[1]))
  }
}

// Subdivide by length AND tangent rotation. Midpoint alone misses balanced S bends.
export function sampleBrush(edges) {
  const line = []
  let s = 0
  function push(p, g) {
    if (line.length) s += gap(p, line.at(-1).p)
    if (line.length > 30000) throw Error('Brush path too long')
    line.push({ p, g, s })
  }
  function visit(e, depth) {
    const length = gap(e[0], e.at(-1))
    if (e.length === 2) {
      const n = Math.max(4, Math.ceil(length / 2.5))
      for (let i = 1; i <= n; i++) push(at(e, i / n), tangent(e))
      return
    }
    const a = tangent(e),
      b = tangent(e, true)
    const m = gap(e[1], e[2]) < 1e-9 ? a : angle(e[1], e[2])
    const rotation = abs(turn(a, m)) + abs(turn(m, b))
    if (length <= 2.5 && rotation < 0.055 && depth >= 2) {
      push(e[3], b)
      return
    }
    if (depth >= 22) throw Error('Cusp inside brush. Split the path at the reversal.')
    for (const half of split(e, 0.5)) visit(half, depth + 1)
  }
  push(edges[0][0], tangent(edges[0]))
  for (const e of edges) visit(e, 0)
  if (s < 2) throw Error('Brush needs at least two units of travel')
  return line
}

function profile(text, length) {
  const caps = ['round', 'round'],
    stops = []
  for (const token of text.trim().split(/[\s,]+/)) {
    const cap = token.match(/^([se])=(round|cut)$/)
    if (cap) {
      caps[+(cap[1] === 'e')] = cap[2]
      continue
    }
    const match = token.match(/^(?:(\d*\.?\d+):)?(\d*\.?\d+)(?:\/(\d*\.?\d+))?$/)
    if (!match) throw Error('Expected brush widths, e.g. W 8 90 12 or W 0:8 35:90 100:12')
    const [, t, a, b] = match
    stops.push([t === undefined ? null : +t, b === undefined ? a / 2 : +a, b === undefined ? a / 2 : +b])
  }
  if (!stops.length || stops.length > 128) throw Error('Use 1 to 128 brush widths')
  if (stops.length === 1 && stops[0][0] === null) stops.push([...stops[0]])
  stops[0][0] ??= 0
  stops.at(-1)[0] ??= 100
  if (stops[0][0] !== 0 || stops.at(-1)[0] !== 100) throw Error('Brush widths must span 0 to 100')
  for (let i = 1, prev = 0; i < stops.length; i++) {
    if (stops[i][0] === null) continue
    const step = (stops[i][0] - stops[prev][0]) / (i - prev)
    if (!((step * length) / 100 >= 0.1)) throw Error('Brush width positions must increase with distance')
    for (let j = prev + 1; j < i; j++) stops[j][0] = stops[prev][0] + step * (j - prev)
    prev = i
  }
  if (stops.every(([, a, b]) => !a && !b)) throw Error('Brush needs a positive width')
  stops.forEach(([t, a, b], i) => {
    if (!Number.isFinite(a + b) || a + b > 10000) throw Error('Brush width out of range')
    if (!a && !b) {
      if (i && i !== stops.length - 1) throw Error('Zero width is only allowed at a brush tip')
      caps[+!!i] = 'point'
    }
    stops[i][0] = (t * length) / 100
  })
  return { caps, stops }
}

// Estimate signed curvature from unwrapped tangent differences. The sheet uses
// the same local reversal detector on the transformed brush and landmark pens.
export function brushSpine(edges) {
  const line = sampleBrush(edges)
  return line.map((q, i) => {
    const a = line[Math.max(0, i - 1)],
      b = line[Math.min(line.length - 1, i + 1)]
    const delta = turn(a.g, b.g)
    return { ...q, k: abs(delta) < 1e-10 || b.s === a.s ? 0 : delta / (b.s - a.s) }
  })
}

// Resolve a short pressure event even when its entire span would fit between
// adjacent samples of a long straight path.
function resolveStops(line, stops) {
  const targets = []
  for (let i = 1; i < stops.length; i++) {
    const a = stops[i - 1][0],
      span = stops[i][0] - a
    if (span < 25) for (let j = 0; j <= 10; j++) targets.push(a + (span * j) / 10)
  }
  if (!targets.length) return line
  let j = 0
  const result = [line[0]]
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1],
      b = line[i]
    while (j < targets.length && targets[j] <= b.s) {
      const s = targets[j++]
      if (s - result.at(-1).s < 1e-6 || b.s - s < 1e-6) continue
      const t = (s - a.s) / (b.s - a.s)
      result.push({ s, g: a.g + t * turn(a.g, b.g), p: a.p.map((v, k) => v + t * (b.p[k] - v)) })
    }
    result.push(b)
  }
  return result
}

export function brush(text, read) {
  const match = text.match(/^(M[MLHVQCS\d.,\s-]+?)\s+W\s*(.*)$/)
  if (!match) throw Error('Use brush M… C… W 8 90 12 with one open path')
  const edges = read(match[1], true)
  align(edges)
  if (match[2].startsWith('auto')) return automatic(edges, match[2].trim(), brushSpine)
  let line = sampleBrush(edges)
  const { caps, stops } = profile(match[2], line.at(-1).s)
  line = resolveStops(line, stops)
  const [left, right] = [1, 2].map((side) => {
    const w = pressure(
      stops.map((q) => [q[0], q[side]]),
      line,
      0,
      false,
      caps.map((c) => c === 'round'),
      true,
    )
    const pts = line.map(({ p, g }, i) => move(p, g + PI / 2, side === 1 ? w[i] : -w[i]))
    return rail(pts, 0.14, false)
  })
  if (!left.length || !right.length) throw Error('Brush edge collapsed. Ease the bend or reduce width.')
  function cap(i, a, b) {
    if (caps[i] === 'point') return []
    if (caps[i] === 'cut') return [[a, b]]
    const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
    const theta = angle(mid, a)
    const edges = arc(mid, gap(a, b) / 2, theta, theta + PI)
    edges[0][0] = a
    edges.at(-1)[3] = b
    return edges
  }
  const path = Shape.from(
    [
      ...right,
      ...cap(1, right.at(-1).at(-1), left.at(-1).at(-1)),
      ...[...left].reverse().map((e) => [...e].reverse()),
      ...cap(0, left[0][0], right[0][0]),
    ],
    true,
  )
  return { path, brushEdges: edges }
}
