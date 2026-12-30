import { fields } from './validation.js'
import { strokePinch } from './weight.js'
import { intersections } from './intersections.js'
import { section, checkProbe, type Probe } from './section.js'
import { type Family, type Glyph, type Schema } from './family.js'
import { type Shape, type Point, distance } from './geometry.js'
import { area, type Operations } from './boolean.js'
import { type Finding, finding, round } from './metrics.js'
import { structures, source } from './structural.js'
import { flow } from './flow.js'
import { continuity } from './continuity.js'
import { strokeChecks } from './stroke.js'
export type { Finding, Measure } from './metrics.js'

export interface Expectations {
  /** Explicit design contracts on the union, independent of style. */
  counters?: number
  bodies?: number
  minCounterArea?: number
  height?: number
  hairline?: number
  minInk?: number
  maxInk?: number
  probes?: readonly Probe[]
}
export type Report = {
  key: string
  measured: 'source' | 'visible'
  findings: Finding[]
  measurements: Finding[]
  ink?: number
  bodies?: number
  counters?: number
}
/** Fast, dependency-free local feedback on a profile or a whole shape. */
export function lint(shape: Shape, { notes = false, smooth = false } = {}) {
  const result = intersections(shape)
  shape.contours.forEach((c, id) => {
    result.push(...source(c, id, notes, smooth))
    if (c.closed && Math.abs(area(c)) < 1)
      result.push(finding('zero_area', c.edges[0][0], id, 'Negligible signed area.', {}, 'error'))
  })
  return result
}
export function curveChecks(shape: Shape) {
  return shape.contours.flatMap((c, i) => flow(c, i))
}
/** Input must be the exposed union, CCW outer, CW counter. */
function validateExpectations(key: string, expect: Expectations) {
  fields(
    expect,
    ['bodies', 'counters', 'minCounterArea', 'minInk', 'maxInk', 'height', 'hairline', 'probes'],
    key + ' expectation',
  )
  for (const k of ['bodies', 'counters', 'minCounterArea', 'minInk', 'maxInk', 'height', 'hairline'] as const) {
    const v = expect[k]
    if (v === undefined) continue
    if (
      !Number.isFinite(v) ||
      v < 0 ||
      (['bodies', 'counters'].includes(k) && !Number.isInteger(v)) ||
      (['height', 'hairline'].includes(k) && v === 0)
    )
      throw Error('Invalid ' + key + ' expectation ' + k + ': ' + v)
  }
  if ((expect.minInk ?? 0) > (expect.maxInk ?? Infinity)) throw Error(key + ' minInk exceeds maxInk')
  if (expect.probes !== undefined && !Array.isArray(expect.probes))
    throw Error('Use an array of probes for ' + key)
}
// A diagonal ending across the descender can leave two shelves at the fork.
// Neither shelf by itself proves a defect. Measure the finished ink on both
// sides of the cut and require the outer corner to turn back into the stroke.
function forkSpur(shape: Shape, height: number): Finding[] {
  const { bottom, top } = shape.bounds
  const span = top - bottom
  if (span < height * 0.55) return []
  for (const [id, contour] of shape.contours.entries()) {
    for (const [index, edge] of contour.edges.entries()) {
      if (edge.length !== 2) continue
      const [[x, y], [end, y2]] = edge
      if (Math.abs(y - y2) > 0.05 || Math.abs(x - end) < 2) continue
      if (y - bottom < span * 0.15 || y - bottom > span * 0.56) continue
      const slice = (dy: number) => section(shape, [0, y + dy]).ink
      const above = slice(0.1),
        below = slice(-0.1)
      if (above.length !== 1 || below.length !== 1) continue
      const [[left, right]] = above,
        [[l, r]] = below
      if (Math.abs(Math.max(x, end) - right) > 0.5) continue
      const a = l - left,
        b = right - r,
        stem = r - l
      if (stem < 4 || Math.min(a, b) < Math.max(2, stem * 0.08) || Math.max(a, b) > stem * 1.5) continue
      // Ignore broad crossbars and flat-ended tails. The two branches must
      // separate above the junction and the tail must continue below it.
      if (slice((top - y) * 0.65).length !== 2 || slice(-span * 0.08).length !== 1) continue
      const inset = slice(Math.min(b, stem) * 0.65)
      if (inset.length !== 1 || inset[0][1] >= right - 1) continue
      return [
        {
          ...finding(
            'fork_spur',
            [right, y],
            id,
            'The arm projects past the descending stroke. Trim the diagonal to the receiving edge.',
            {
              leftShelf: round(a),
              rightShelf: round(b),
              tailWidth: round(stem),
            },
            'error',
          ),
          other: [left, y],
          edge: index,
        },
      ]
    }
  }
  return []
}

// Follow the finished rail across segment boundaries. A hook sweeping left
// should gain leftward slope as it descends. Compare with the incoming rail
// so that a slanted stem or a diagonal arm is not itself a reversal.
function tailTurn(shape: Shape, id: number, j: boolean): Finding[] {
  const depth = -shape.bounds.bottom
  if (depth < 50 || id < 0) return []
  const rail = (t: number) => {
    const ink = section(shape, [0, depth * t]).ink
    if (!ink.length || (j && ink.length !== 1)) return NaN
    return j ? ink[0][0] : ink[ink.length - 1][1]
  }
  const slope = (t: number, step: number) => (rail(t + step) - rail(t)) / (depth * step)
  const incoming = slope(0.22, 0.24)
  // Stop before the cap or ball. Ignore straight strokes and tips.
  if (!(slope(-0.76, 0.14) - incoming > 0.15)) return []
  // A spliced tail can also turn in the correct direction all at once.
  // Compare adjacent secants above the terminal, across the whole union.
  for (let i = -8; i <= 2; i++) {
    const t = i / 20
    const before = Math.atan(slope(t, 0.1))
    const after = Math.atan(slope(t - 0.1, 0.1))
    const bend = (after - before) * 180 / Math.PI
    if (bend > 18) {
      return [finding('tail_hinge', [rail(t), depth * t], id,
        'The tail turns abruptly at the stem. Match the entering tangent, then distribute the bend over more of the descent.',
        { degrees: round(bend), span: round(depth * 0.2) })]
    }
  }
  let worst = 0,
    at = 0
  for (let i = -11; i <= 3; i++) {
    const t = i / 20
    const back = incoming - slope(t, 0.1)
    if (back > worst) {
      worst = back
      at = t
    }
  }
  // A small bend across a tenth of the descent can be sub-unit. Require
  // measurable displacement as well as a change in direction.
  if (worst < 0.01 || worst * depth * 0.1 < 0.22) return []
  return [
    finding(
      'tail_reversal',
      [rail(at), depth * at],
      id,
      'The ' +
        (j ? 'inner' : 'outer') +
        ' edge bends away before the tail turns. Continue the incoming tangent and increase the turn gradually on both edges.',
      {
        incomingSlope: round(incoming, 3),
        reversedSlope: round(incoming - worst, 3),
        drift: round(worst * depth * 0.1),
      },
    ),
  ]
}

// Compare chords a decade apart. An elliptical floor grows roughly as
// sqrt(height). A much broader first chord signals a stalled bottom turn.
function loopFloor(shape: Shape, id: number): Finding[] {
  const depth = -shape.bounds.bottom
  if (depth < 50 || id < 0) return []
  const chord = (fraction: number) => {
    const ink = section(shape, [0, depth * (fraction - 1)]).ink
    return ink.length ? [ink[0][0], ink[ink.length - 1][1]] : []
  }
  const [l, r] = chord(0.02),
    [a, b] = chord(0.2)
  if (!(b > a && r - l > 0.39 * (b - a))) return []
  // A deliberately straight base, as on a squared loop, has its own rail.
  const edge = shape.contours[id].edges
  if (
    edge.some((e) => e.length === 2 && e.every((p) => Math.abs(p[1] + depth) < 0.1) && distance(...e) > 0.1 * (b - a))
  )
    return []
  return [
    {
      ...finding(
        'flat_loop_floor',
        [l, -0.98 * depth],
        id,
        'The lower loop spreads too quickly near the floor. Shorten the horizontal handles or raise the flanks so the curve turns through the bottom.',
        {
          nearWidth: round(r - l),
          upperWidth: round(b - a),
          ratio: round((r - l) / (b - a), 3),
        },
      ),
      other: [r, -0.98 * depth],
    },
  ]
}

export function visible(key: string, shape: Shape | null, expect: Expectations = {}, deep = true): Report {
  validateExpectations(key, expect)
  const contours = shape?.contours ?? [],
    findings: Finding[] = []
  const areas = contours.map(area),
    ink = areas.reduce((a, b) => a + b, 0),
    counters = areas.filter((a) => a < 0).length,
    bodies = areas.length - counters
  const origin: Point = shape?.start ?? [0, 0]
  const height = expect.height ?? (/^[a-z]$/.test(key) ? 490 : 700)
  const baseKey = key
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .split('.')[0]
  if (shape && ['j', 'y', 'g'].includes(baseKey)) {
    if (baseKey === 'y') findings.push(...forkSpur(shape, height))
    const id = contours.findIndex(
      (c, i) => areas[i] > 0 && c.edges.some((e) => e.some((p) => p[1] <= shape.bounds.bottom + 0.1)),
    )
    if (baseKey === 'g') {
      if (counters === 2 && bodies === 1) findings.push(...loopFloor(shape, id))
    } else findings.push(...tailTurn(shape, id, baseKey === 'j'))
  }
  if (expect.bodies !== undefined && expect.bodies !== bodies)
    findings.push(
      finding(
        'body_count',
        origin,
        0,
        'The number of ink islands changed.',
        { expected: expect.bodies, actual: bodies },
        'error',
      ),
    )
  if (expect.counters !== undefined && expect.counters !== counters)
    findings.push(
      finding(
        'counter_count',
        origin,
        0,
        'An opening disappeared or a new one formed.',
        { expected: expect.counters, actual: counters },
        'error',
      ),
    )
  if (ink < (expect.minInk ?? 0) || ink > (expect.maxInk ?? Infinity))
    findings.push(
      finding('ink_area', origin, 0, 'Ink area outside the declared range.', { area: round(ink) }, 'error'),
    )
  contours.forEach((c, i) => {
    if (areas[i] < 0 && -areas[i] < (expect.minCounterArea ?? 4))
      findings.push(
        finding(
          'pinched_counter',
          c.edges[0][0],
          i,
          'The opening is below its minimum area.',
          { area: round(-areas[i]) },
          'error',
        ),
      )
    if (areas[i] >= 0 && areas[i] < 1)
      findings.push(
        finding(
          'speck',
          c.edges[0][0],
          i,
          'Isolated, negligible fragment of ink.',
          { area: round(areas[i]) },
          'error',
        ),
      )
    if (areas[i] > 0) findings.push(...structures(c, i, height))
    // A boolean operation can introduce new knots. The exposed boundary is
    // also the path we intend to ship, so check short fragments and handles.
    findings.push(...source(c, i))
    if (deep) findings.push(...flow(c, i))
  })
  if (deep && shape && expect.hairline !== undefined) {
    const pinch = strokePinch(shape, expect.hairline)
    if (pinch) findings.push(pinch)
  }
  for (const p of expect.probes ?? []) findings.push(...checkProbe(shape, p))
  const measurements = deep ? continuity(contours, key) : []
  for (const m of measurements) if (Number(m.evidence.ratio) < 1) m.severity = 'note'
  findings.push(...measurements.filter((f) => Number(f.evidence.ratio) >= 1))
  return { key, measured: 'visible', findings, measurements, ink: round(ink), bodies, counters }
}
export type AuditOptions = { ops?: Operations; deep?: boolean; notes?: boolean; expect?: Expectations }
// A path operation can split a perfectly good source edge very close
// to its end. Point to the boundary that was actually measured.
function locateShortEdge(issue: Finding, layer?: number): Finding {
  if (issue.rule !== 'micro_segment' && issue.rule !== 'zero_segment') return issue
  const boundary = layer === undefined ? 'outline' : 'layer'
  const advice =
    layer === undefined
      ? 'On the merged outline. Check where layers meet or nearly touch.'
      : 'In source layer ' + layer + '. Check adjacent knots in the drawing.'
  return { ...issue, detail: issue.detail + ' ' + advice, evidence: { ...issue.evidence, boundary } }
}
export function inspect(key: string, g: Glyph, options: AuditOptions = {}): Report {
  const findings = g.layers.flatMap((s, layer) =>
    [
      ...lint(s, { notes: options.notes }).map((f) => locateShortEdge(f, layer)),
      ...(options.deep === false ? [] : strokeChecks(s, options.notes)),
    ].map((f) => ({ ...f, layer })),
  )
  if (!options.ops) {
    if (options.expect) throw Error('Supply ops to check visible geometry contracts')
    return { key, measured: 'source', findings, measurements: [] }
  }
  const s = options.ops.outline(g)
  const result = visible(key, s, options.expect, options.deep)
  if (g.layers.length && !s)
    result.findings.push(finding('empty_union', [0, 0], 0, 'Source ink vanished in the union.', {}, 'error'))
  // Merge only the same observation on the same boundary point.
  result.findings = result.findings
    .filter((v) => !findings.some((f) => f.rule === v.rule && distance(f.at, v.at) < 0.02))
    .map((v) => locateShortEdge(v))
  result.findings.unshift(...findings)
  return result
}
export type Contracts = Readonly<Record<string, Expectations>>
export interface AuditSetup extends Omit<AuditOptions, 'expect'> {
  expect?: Contracts | (() => Contracts)
}
/** Memoize immutable glyphs, never family names or axis locations. */
export function auditor(options: AuditSetup = {}) {
  const cache = new WeakMap<Glyph, Map<string, Report>>()
  if (options.expect === null) throw Error('Expected a glyph-to-expectations object')
  const source = typeof options.expect === 'function' ? options.expect : structuredClone(options.expect ?? {})
  const settings = { ops: options.ops, notes: options.notes, deep: options.deep }
  return function audit<S extends Schema>(face: Family<S>, keys: Iterable<string> = face.keys) {
    const contracts = typeof source === 'function' ? source() : source
    if (
      !contracts ||
      typeof contracts !== 'object' ||
      ![Object.prototype, null].includes(Object.getPrototypeOf(contracts))
    )
      throw Error('Expected a glyph-to-expectations object')
    const reports: Report[] = []
    let checked = 0
    for (const key of keys) {
      const g = face.get(key)
      const entries = cache.get(g) ?? new Map<string, Report>()
      const expect = Object.hasOwn(contracts, key) ? contracts[key] : undefined
      const tag = typeof source === 'function' ? JSON.stringify([key, expect]) : key
      if (!entries.has(tag)) {
        const report = inspect(key, g, { ...settings, expect })
        for (const f of [...report.findings, ...report.measurements]) {
          Object.freeze(f.at)
          if (f.other) Object.freeze(f.other)
          Object.freeze(f.evidence)
          Object.freeze(f)
        }
        Object.freeze(report.findings)
        Object.freeze(report.measurements)
        Object.freeze(report)
        entries.set(tag, report)
        cache.set(g, entries)
        checked++
      }
      reports.push(entries.get(tag)!)
    }
    const findings = reports.flatMap((r) => r.findings.map((f) => ({ key: r.key, ...f })))
    return {
      reports,
      findings,
      checked,
      expected: Object.keys(contracts),
      ok: !findings.some((f) => f.severity === 'error'),
    }
  }
}
