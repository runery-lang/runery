import { fields, coordinate } from './validation.js'
/** Line–curve cross sections in design coordinates. Find monotone intervals
 * analytically, then bisect for the crossing. Half-open endpoints count once.
 * Designed for measurements through ink, away from collinear edges. */
import { type Point, type Shape, type Edge, at, distance, finite } from './geometry.js'
import { type Family, type Schema, type Glyph } from './family.js'
import { type Operations, area } from './boolean.js'
import { type Finding, velocity, roots, sub, dot, cross, norm, round, finding } from './metrics.js'
export type Interval = readonly [start: number, end: number]
export type Section = { at: Point; direction: Point; ink: Interval[] }
export type Probe = {
  name: string
  at: Point
  direction: Point
  mode?: 'ink' | 'gap'
  min?: number
  max?: number
  centerTolerance?: number
}

function normalize(v: Point): Point {
  const d = finite(norm(v), 'direction length')
  if (d < 1e-9) throw Error('A section needs a nonzero direction')
  return [v[0] / d, v[1] / d]
}
function value(nums: number[], t: number) {
  if (nums.length === 2) return nums[0] + (nums[1] - nums[0]) * t
  const [a, b, c, d] = nums,
    u = 1 - t
  return u * u * (u * a + 3 * t * b) + t * t * (3 * u * c + t * d)
}
export function rayHits(e: Edge, p: Point, u: Point) {
  const y = e.map((v) => cross(u, sub(v, p)))
  if (y.every((z) => z <= 0) || y.every((z) => z > 0)) return []
  const x = e.map((v) => dot(u, sub(v, p))),
    cut = [0, 1],
    out: number[][] = []
  if (e.length === 4) {
    const [a, b, c, d] = y
    for (const t of roots(d - 3 * c + 3 * b - a, 2 * (c - 2 * b + a), b - a)) if (t > 0 && t < 1) cut.push(t)
    cut.sort((l, r) => l - r)
  }
  for (let i = 1; i < cut.length; i++) {
    let lo = cut[i - 1],
      hi = cut[i]
    const left = value(y, lo),
      right = value(y, hi),
      up = left <= 0
    if (up === right <= 0) continue
    if (e.length === 2) out.push([value(x, left / (left - right)), up ? 1 : -1, left / (left - right)])
    else {
      for (let j = 0; j < 42; j++) {
        const mid = (lo + hi) / 2
        if (value(y, mid) <= 0 === up) lo = mid
        else hi = mid
      }
      out.push([value(x, (lo + hi) / 2), up ? 1 : -1, (lo + hi) / 2])
    }
  }
  return out
}
/** Turn signed crossings along a line into filled intervals. */
export function filled(hits: number[][]): Interval[] {
  const ink: Interval[] = []
  hits.sort((a, b) => a[0] - b[0])
  let w = 0,
    start = 0
  for (const [x, delta] of hits) {
    if (!w) start = x
    w += delta
    if (!w && x - start > 1e-7) {
      const prior = ink.at(-1)
      if (prior && start - prior[1] < 1e-7) ink[ink.length - 1] = [prior[0], x]
      else ink.push([start, x])
    }
  }
  return ink
}
export function section(shape: Shape | null, at: Point, direction: Point = [1, 0]): Section {
  const u = normalize(direction)
  finite(at[0])
  finite(at[1])
  const hits: number[][] = []
  for (const c of shape?.contours ?? []) {
    if (!c.closed) throw Error('Measure only closed contours')
    for (const e of c.edges) hits.push(...rayHits(e, at, u))
  }
  return { at, direction: u, ink: filled(hits) }
}
/** Length of the contiguous ink or bounded whitespace interval at the origin. */
export function measure(shape: Shape | null, probe: Probe) {
  const { at, direction, mode = 'ink' } = probe
  if (mode !== 'ink' && mode !== 'gap') throw Error('Probe mode must be ink or gap')
  coordinate(at, 'probe position')
  coordinate(direction, 'probe direction')
  const { ink } = section(shape, at, direction)
  const segments = mode === 'ink' ? ink : ink.slice(1).map(([l], i) => [ink[i][1], l] as Interval)
  const span = segments.find(([l, r]) => l <= 0 && r >= 0)
  if (!span) return null
  const [a, b] = span
  return { span, width: b - a, center: (a + b) / 2 }
}
export function checkProbe(shape: Shape | null, p: Probe) {
  fields(p, ['name', 'at', 'direction', 'mode', 'min', 'max', 'centerTolerance'], 'probe')
  if (!p.name || typeof p.name !== 'string') throw Error('Give the probe a name')
  if (p.max !== undefined) finite(p.max, 'maximum probe width')
  if (p.centerTolerance !== undefined) finite(p.centerTolerance, 'probe center tolerance')
  const m = measure(shape, p),
    findings: Finding[] = []
  const min = finite(p.min ?? 0),
    max = p.max ?? Infinity,
    offset = p.centerTolerance ?? Infinity
  if (!(max >= min && min >= 0 && offset >= 0)) throw Error('Invalid probe limits for ' + p.name)
  if (!m)
    findings.push(
      finding(
        'missing_section',
        p.at,
        0,
        p.name + ' lost its ' + (p.mode === 'gap' ? 'bounded white space.' : 'ink.'),
        { name: p.name },
        'error',
      ),
    )
  else {
    if (m.width < min - 1e-5 || m.width > max + 1e-5)
      findings.push(
        finding(
          'section_width',
          p.at,
          0,
          p.name + ' is outside its allowed width.',
          { name: p.name, width: round(m.width, 4), min, max: isFinite(max) ? max : null },
          'error',
        ),
      )
    if (Math.abs(m.center) > offset + 1e-5)
      findings.push(
        finding(
          'section_center',
          p.at,
          0,
          p.name + ' shifted off its intended axis.',
          { name: p.name, center: round(m.center, 4), tolerance: offset },
          'error',
        ),
      )
  }
  return findings
}

export interface Connection {
  direction: Point
  width: number
  distance?: number
  tolerance?: number
  leftAnchor?: string
  rightAnchor?: string
}
/** Check real filled ink across a cursive join, after positioning and kerning.
 * Three parallel cuts catch an open seam, pinched hairline, or change of heading. */
export function checkConnection(a: Glyph, b: Glyph, advance: number, ops: Operations, options: Connection) {
  fields(options, ['leftAnchor', 'rightAnchor', 'width', 'tolerance', 'distance', 'direction'], 'connection')
  coordinate(options.direction, 'connection direction')
  const origin = a.get(options.leftAnchor ?? 'exit'),
    entry = b.get(options.rightAnchor ?? 'entry')
  const target: Point = [finite(advance) + entry[0], entry[1]]
  const tolerance = finite(options.tolerance ?? 0.2)
  const width = finite(options.width),
    reach = finite(options.distance ?? 2)
  if (width <= 0 || tolerance < 0 || tolerance >= width || reach <= 0)
    throw Error('Expected positive width and distance, tolerance less than width')
  const u = normalize(options.direction),
    v: Point = [-u[1], u[0]]
  const findings: Finding[] = []
  const gap = distance(origin, target)
  if (gap > tolerance)
    findings.push({
      ...finding(
        'join_position',
        origin,
        0,
        'Cursive anchors miss after spacing.',
        { gap: round(gap, 4) },
        'error',
      ),
      other: target,
    })
  const A = ops.outline(a),
    B = ops.outline(b)?.translate(advance, 0)
  if (!A || !B) throw Error('Both connected glyphs need ink')
  const united = ops.union(A, B)
  const widths: number[] = []
  for (const d of [-reach, 0, reach]) {
    const p: Probe = {
      name: 'Connector ' + d,
      at: [origin[0] + d * u[0], origin[1] + d * u[1]],
      direction: v,
      min: width - tolerance,
      max: width + tolerance,
      centerTolerance: tolerance,
    }
    findings.push(...checkProbe(united, p))
    widths.push(measure(united, p)?.width ?? 0)
  }
  const overlap = ops.intersect(A, B)
  const overlapArea = overlap?.contours.reduce((sum, c) => sum + area(c), 0) ?? 0
  if (!overlap || overlapArea < 1e-4)
    findings.push(
      finding('join_overlap', origin, 0, 'No overlap at the connector.', { area: round(overlapArea) }, 'error'),
    )
  else {
    const near = measure(overlap, { name: 'Overlap', at: origin, direction: u })
    if (!near)
      findings.push(
        finding(
          'join_overlap',
          origin,
          0,
          'The overlap misses the connector.',
          { area: round(overlapArea) },
          'error',
        ),
      )
    if (
      overlap.contours.some(
        (c) => area(c) > 0 && c.edges.every((e) => distance(e[0], origin) > width * 2 + reach),
      )
    )
      findings.push(
        finding(
          'join_collision',
          origin,
          0,
          'Another part of the pair collides beyond the connector.',
          { area: round(overlapArea) },
          'error',
        ),
      )
  }
  if (!findings.length && united) findings.push(...connectorFindings(united, origin, u, width))
  return { findings, widths, overlapArea }
}
export function pairConnection<S extends Schema>(
  face: Family<S>,
  a: string,
  b: string,
  ops: Operations,
  contract: Connection,
) {
  const g = face.get(a)
  return checkConnection(g, face.get(b), g.advance + face.pair(a, b), ops, contract)
}

// Sample the exposed flanks in the connector frame. Estimate turning over
// finite distances to ignore tiny edges created by boolean overlap.
export function connectorTurns(shape: Shape, origin: Point, direction: Point, width: number) {
  const [x, y] = normalize(direction)
  const step = width / 4
  const rows: Interval[] = []
  const half: Interval[] = []
  for (let i = -6; i <= 6; i += 0.5) {
    if (!Number.isInteger(i) && Math.abs(i) > 2.5) continue
    const at: Point = [origin[0] + i * step * x, origin[1] + i * step * y]
    const span = section(shape, at, [-y, x]).ink.find(([l, r]) => l <= 0 && r >= 0)
    if (!span || span[1] - span[0] > 1.55 * width || span[1] - span[0] < 0.55 * width) return []
    if (Number.isInteger(i)) rows.push(span)
    else half.push(span)
  }
  return [0, 1].map((side) => {
    const angles = rows.slice(1).map((r, i) => Math.atan2(r[side] - rows[i][side], step))
    // Signed radians turned per stroke width.
    const turns = angles.slice(1).map((a, i) => 4 * (a - angles[i]))
    const mean = (i: number) => (turns[i] + turns[i + 1]) / 2
    const before = mean(2),
      after = mean(7)
    const jump = Math.abs(before - after)
    const reversal = before * after < 0 ? Math.min(Math.abs(before), Math.abs(after)) : 0
    // Interleave a second set of central cuts. A peak halfway between
    // stations otherwise looks like two much shallower bends.
    const shifted = half.slice(1).map((r, i) => Math.atan2(r[side] - half[i][side], step))
    const peaks = shifted.slice(1).map((a, i) => 4 * (a - shifted[i]))
    const spike =
      Math.max(...[...turns.slice(3, 8), ...peaks].map(Math.abs)) - Math.max(Math.abs(before), Math.abs(after))
    return {
      turns,
      jump,
      reversal,
      spike,
      spread: Math.max(...[...rows, ...half].map(([a, b]) => Math.abs((b - a) / width - 1))),
      slope: Math.max(...angles.slice(4, 8).map(Math.abs)),
    }
  })
}

// A turn into a downstroke or a deliberate swell is not a uniform
// connector. Leave those to the section and collision checks.
export function uniformConnector(profiles: ReturnType<typeof connectorTurns>) {
  return (
    profiles.length === 2 &&
    profiles.every(
      ({ spread, slope, turns }) =>
        spread <= 0.085 &&
        slope <= 0.25 &&
        // A corner at the edge of the window can be a stem attachment. Its
        // tangent is not a useful reference for a bend at the central seam.
        [...turns.slice(0, 3), ...turns.slice(-3)].every((t) => Math.abs(t) < 0.6),
    )
  )
}
// Follow each long flank beyond the narrow contact window. A concentrated
// turn in the middle of the approach can survive a perfect seam. Require
// gentler shoulders on both sides so a normal terminal turn is left alone.
export function approachBends(shape: Shape, origin: Point, direction: Point, width: number) {
  const result: Finding[] = []
  const axis = normalize(direction)
  for (const contour of shape.contours)
    for (const e of contour.edges) {
      if (e.length !== 4 || distance(e[0], e[3]) < 4 * width) continue
      const reverse = distance(e[3], origin) < distance(e[0], origin)
      const start = reverse ? e[3] : e[0]
      const rel = sub(start, origin)
      if (
        Math.abs(dot(rel, axis)) > width * 0.6 ||
        Math.abs(Math.abs(cross(axis, rel)) - width / 2) > width * 0.15
      )
        continue
      const heading = velocity(e, reverse ? 1 : 0)
      if (Math.abs(dot(heading, axis)) < 0.96 * norm(heading)) continue
      const bends: number[] = []
      for (let i = 0; i <= 32; i++) {
        const t = i / 32,
          v = velocity(e, t)
        const a = (j: number) =>
          6 * ((1 - t) * (e[2][j] - 2 * e[1][j] + e[0][j]) + t * (e[3][j] - 2 * e[2][j] + e[1][j]))
        bends.push((width * Math.abs(cross(v, [a(0), a(1)]))) / Math.max(norm(v) ** 3, 1e-10))
      }
      const peak = Math.max(...bends),
        index = bends.indexOf(peak)
      if (index < 8 || index > 24 || peak < 0.055) continue
      const shoulder = Math.max(...bends.slice(1, 5), ...bends.slice(-5, -1))
      if (peak < 2.5 * shoulder) continue
      result.push(
        finding(
          'join_approach_bend',
          at(e, index / 32),
          0,
          'The connector tightens then flattens away from the seam. Spread the turn along the full edge.',
          {
            side: cross(axis, rel) > 0 ? 'upper' : 'lower',
            peak: round(peak, 4),
            shoulder: round(shoulder, 4),
          },
        ),
      )
    }
  return result
}
export function connectorFindings(shape: Shape, origin: Point, direction: Point, width: number) {
  const profiles = connectorTurns(shape, origin, direction, width)
  if (!uniformConnector(profiles)) return []
  const result = approachBends(shape, origin, direction, width)
  for (const [i, p] of profiles.entries()) {
    const side = i ? 'upper' : 'lower'
    const report = (rule: string, detail: string) =>
      result.push(
        finding(rule, origin, 0, detail, {
          side,
          jump: round(p.jump, 4),
          reversal: round(p.reversal, 4),
          spike: round(Math.max(0, p.spike), 4),
        }),
      )
    if (p.jump > 0.12 || (p.jump > 0.065 && p.reversal > 0.012))
      report('join_curvature_step', 'The ' + side + ' edge changes curvature abruptly across the connector.')
    if (p.reversal > 0.012) report('join_inflection', 'The ' + side + ' edge reverses its turn near the join.')
    if (p.spike > 0.14)
      report(
        'join_curvature_spike',
        'The ' + side + ' edge bends more sharply at the seam than on either approach.',
      )
  }
  return result
}
