// Authoring analysis and CFF2 export share the same immutable master drawings.
// The dry run does not start Python or alter any output files.
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs'
import { extname, join } from 'node:path'
import { tmpdir } from 'node:os'
import { checkData, runCompiler, errorsFirst, pitchPolicy } from './export.mjs'
import { saveFont } from './web.mjs'
import { Family, Glyph, family, reviewer, snapshot, area, distance } from '../dist/index.js'
import { metricRound } from '../dist/metrics.js'
import { brief, fields } from '../dist/validation.js'
import { ops } from './runtime.mjs'
import { origins, location as cite } from './diagnostics.mjs'
import { checkOutline } from './readback.mjs'
import { align, compound, label, neighbors, plan } from './variable-plan.mjs'

export { axis } from './variable-plan.mjs'
export { interpolate } from '../dist/index.js'

const literal = { ...ops, outline: (g) => g.layers[0] ?? null }
const asMessage = (e) => (e instanceof Error ? e.message : String(e))
const sameKeys = (a, b) => a.length === b.length && a.every((key) => b.includes(key))

function describe({ key, location, rule, detail, contour, edge, source }) {
  const where = [key, contour == null ? '' : 'contour ' + contour, edge == null ? '' : 'edge ' + edge]
    .filter(Boolean)
    .join(' / ')
  return [label(location), where, rule, detail, cite(source)].filter(Boolean).join(' · ')
}

/** Structural and policy failures expose the same records as inspectVariable. */
export class VariableError extends Error {
  constructor(findings) {
    const ordered = errorsFirst(findings)
    super(
      'Variable font checks failed.\n' +
        ordered
          .filter((f) => f.blocking)
          .slice(0, 8)
          .map(describe)
          .join('\n'),
    )
    this.name = 'VariableError'
    this.findings = ordered
  }
}

function problem(report, location, stage, fields) {
  report.ok = false
  report.findings.push({ location, stage, severity: 'error', blocking: true, ...fields })
}

function validatePolicy(value) {
  const result = brief(value)
  return result.required === undefined ? result : { ...result, required: [...result.required] }
}

function review(state, location, face, stage, trace) {
  const policy = typeof state.policy === 'function' ? validatePolicy(state.policy(location)) : state.policy
  const strict = state.strict ?? policy.strict ?? false
  if (typeof strict !== 'boolean') throw Error('strict must be true or false')
  const settings = { ...policy, strict, ops: stage === 'source' ? ops : literal }
  // Interpolation can introduce floating-point noise in a constant scalar.
  // Check exact masters and the actual integer advances from HarfBuzz.
  const checks = stage === 'interpolation' ? settings : pitchPolicy(settings, state.design.opentype, face)
  const audit = reviewer(checks)(face)
  if (!audit.ok) state.report.ok = false
  for (const f of audit.findings) {
    const blocking =
      f.severity === 'error' ||
      policy.block?.includes(f.rule) === true ||
      (strict && f.severity === 'warning' && !policy.advisory?.includes(f.rule))
    state.report.findings.push({ ...f, location, stage, blocking, ...trace(f.key) })
  }
}

function capture(state, design, location) {
  const { report, rows } = state
  const face = design.draw(location)
  if (!(face instanceof Family)) throw Error('draw(location) must return a Family, synchronously')
  const data = snapshot(face)
  const sources = new Map()
  function trace(key) {
    if (!sources.has(key)) {
      const sites = origins(face, [{ key }])
      sources.set(key, Object.hasOwn(sites, key) ? sites[key] : undefined)
    }
    return sources.get(key)
  }
  review(state, location, face, 'source', trace)
  const drawings = new Map(data.glyphs.map((g) => [g.key, g]))
  const first = rows[0]
  if (first) {
    if (data.preset.family !== first.data.preset.family)
      throw Error('Every master must draw the same family. Expected ' + first.data.preset.family)
    for (const key of new Set([...drawings.keys(), ...first.drawings.keys()])) {
      if (!drawings.has(key) || !first.drawings.has(key))
        problem(report, location, 'compatibility', {
          key,
          rule: 'glyph_set',
          ...(trace(key) ?? first.trace(key)),
          detail:
            (drawings.has(key) ? 'Extra glyph' : 'Missing glyph') +
            '. Keep the default repertoire at every master.',
        })
    }
    if (sameKeys([...drawings.keys()], [...first.drawings.keys()]))
      data.glyphs = first.data.glyphs.map(({ key }) => drawings.get(key))
  } else report.glyphs = drawings.size
  const shapes = new Map()
  for (const g of data.glyphs) {
    const { key } = g
    let shape = ops.outline(face.get(key))
    if (first?.drawings.has(key)) {
      if (!sameKeys(Object.keys(g.anchors), Object.keys(first.drawings.get(key).anchors)))
        problem(report, location, 'compatibility', {
          key,
          rule: 'anchor_set',
          ...trace(key),
          detail: 'Keep the same named anchors at every master.',
        })
      const match = align(first.shapes.get(key), shape, design.correspondence === 'strict')
      if (match.error) problem(report, location, 'compatibility', { key, ...match.error, ...trace(key) })
      else {
        shape = match.shape
        for (const change of match.changes) report.alignments.push({ key, location, ...change })
      }
    }
    shapes.set(key, shape)
    g.boundary = shape?.d ?? ''
  }
  rows.push({ data, location, shapes, trace: first ? undefined : trace, drawings })
}

function unifyPairs(rows) {
  // An omitted kern at a single master means zero. Preserve the pair in
  // every GPOS lookup so that it can fade out or change sign continuously.
  const pairs = new Map()
  const values = rows.map(
    ({ data }) =>
      new Map(
        data.pairs.map(([a, b, v]) => {
          const key = JSON.stringify([a, b])
          if (metricRound(v)) pairs.set(key, [a, b])
          return [key, v]
        }),
      ),
  )
  const keys = [...pairs.keys()].sort()
  rows.forEach(({ data }, i) => {
    data.pairs = keys.map((k) => [...pairs.get(k), values[i].get(k) ?? 0])
  })
}

function mixShape(shape, key, scalar) {
  return (
    shape &&
    compound(
      shape.contours.map(({ edges }, i) =>
        edges.map((e, j) =>
          e.map((_, k) =>
            [0, 1].map((axis) => scalar((row) => row.shapes.get(key).contours[i].edges[j][k][axis])),
          ),
        ),
      ),
    )
  )
}

// Comparing the interpolated boundary with a fresh parametric drawing is
// optional. A nonlinear recipe can pass all shape checks while diverging
// substantially between the masters chosen by its author.
function compareDraw(state, location, font) {
  const { report, design } = state
  const fresh = design.draw(location)
  if (!(fresh instanceof Family)) throw Error('draw(location) must return a Family, synchronously')
  // Sparse masters can lose a spacing-only interaction even while all
  // contours match. Allow one unit of rounding in OpenType integer metrics.
  if (design.axisGroups) {
    const limit = 1 + design.maxDrawError
    const check = (key, field, delta) => {
      if (delta > limit)
        problem(report, location, 'comparison', {
          key,
          rule: 'metric_error',
          evidence: { actual: delta, limit },
          detail: field + ' differs from the direct drawing. Group interacting axes together.',
        })
    }
    const pairs = (face) => new Map(face.pairs.map(([a, b, v]) => [JSON.stringify([a, b]), v]))
    const predicted = pairs(font),
      reference = pairs(fresh)
    for (const id of new Set([...predicted.keys(), ...reference.keys()])) {
      const [left, right] = JSON.parse(id)
      check(left, 'Kerning with ' + right, Math.abs((predicted.get(id) ?? 0) - (reference.get(id) ?? 0)))
    }
    const keys = new Set(fresh.keys)
    for (const key of font.keys) {
      if (!keys.has(key)) continue
      const expected = font.get(key),
        actual = fresh.get(key)
      check(key, 'Advance', Math.abs(expected.advance - actual.advance))
      for (const name of new Set([...Object.keys(expected.anchors), ...Object.keys(actual.anchors)])) {
        if (!Object.hasOwn(expected.anchors, name) || !Object.hasOwn(actual.anchors, name)) {
          problem(report, location, 'comparison', {
            key,
            rule: 'anchor_set',
            detail: 'Missing anchor ' + name + ' in a sampled drawing.',
          })
          continue
        }
        check(key, 'Anchor ' + name, distance(expected.anchors[name], actual.anchors[name]))
      }
    }
  }
  const expected = new Set(font.keys),
    drawn = new Set(fresh.keys)
  for (const key of new Set([...expected, ...drawn])) {
    const fail = (fields) =>
      problem(report, location, 'comparison', { key, ...fields, ...state.rows[0].trace(key) })
    if (!expected.has(key) || !drawn.has(key)) {
      fail({ rule: 'glyph_set', detail: 'The sampled recipe changed the default glyph set.' })
      continue
    }
    const outline = literal.outline(font.get(key))
    const match = align(outline, ops.outline(fresh.get(key)), design.correspondence === 'strict')
    if (match.error) {
      fail({ ...match.error, detail: 'Sampled recipe cannot align. ' + match.error.detail })
      continue
    }
    if (!outline) continue
    let worst
    for (const [contour, c] of outline.contours.entries())
      for (const [edge, e] of c.edges.entries())
        for (const [point, at] of e.entries()) {
          const other = match.shape.contours[contour].edges[edge][point]
          const error = distance(at, other)
          if (!worst || error > worst.error) worst = { error, contour, edge, point, at, other }
        }
    if (!report.drawComparison || worst.error > report.drawComparison.error)
      report.drawComparison = { key, location, ...worst }
    if (worst.error > design.maxDrawError)
      fail({
        rule: 'draw_error',
        ...worst,
        evidence: { actual: worst.error, limit: design.maxDrawError },
        detail:
          'Interpolated point differs from draw(location) by ' +
          worst.error.toFixed(5) +
          ' units. Add a master stop near this location or revise the nonlinear recipe.',
      })
  }
}

function sampled(state, sample, actual) {
  const { report, rows } = state
  const { location, weights } = sample
  const stage = actual ? 'compiled' : 'interpolation'
  const scalar = (fn) => weights.reduce((sum, [i, w]) => sum + w * fn(rows[i]), 0)
  const point = (fn) => [0, 1].map((k) => scalar((row) => fn(row)[k]))
  const base = rows[0]
  const font = family(base.data.preset.family, {})
  for (const { key, anchors } of base.data.glyphs) {
    const ref = base.shapes.get(key)
    const expected = weights.length === 1 ? rows[weights[0][0]].shapes.get(key) : mixShape(ref, key, scalar)
    const shape = actual ? compound(actual.contours[key]) : expected
    if (actual) {
      try {
        const delta = checkOutline(key, expected, shape, 0.05)
        state.maxPointChange = Math.max(state.maxPointChange, delta)
      } catch (error) {
        problem(report, location, stage, {
          key,
          rule: 'readback',
          ...base.trace(key),
          detail: asMessage(error) + '. Check for closely spaced master stops and abrupt changes.',
        })
      }
    }
    if (shape) {
      for (const [i, c] of shape.contours.entries()) {
        if (Math.sign(area(c)) !== Math.sign(area(ref.contours[i])))
          problem(report, location, stage, {
            key,
            rule: 'collapsed_contour',
            contour: i,
            at: c.edges[0][0],
            ...base.trace(key),
            detail:
              'A contour collapsed or reversed during interpolation. Check point order and add an intermediate master.',
          })
      }
      // Source layers may overlap. In exported, flattened CFF2 contours,
      // overlapping islands and escaped counters are topology changes.
      if (shape.contours.length > 1) {
        const union = ops.union(shape)
        const ink = shape.contours.reduce((s, c) => s + area(c), 0)
        const merged = union?.contours.reduce((s, c) => s + area(c), 0) ?? 0
        if (
          union?.contours.length !== shape.contours.length ||
          Math.abs(ink - merged) > Math.max(1, Math.abs(ink) * 0.0001)
        )
          problem(report, location, stage, {
            key,
            rule: 'interpolation_overlap',
            ...base.trace(key),
            detail:
              'Interpolated contours no longer form the original islands and counters. Inspect the overlap or add a master.',
          })
      }
    }
    const advance = actual?.advances[key] ?? scalar((row) => metricRound(row.drawings.get(key).advance))
    const anchorsAt = Object.fromEntries(
      Object.keys(anchors).map((k) => [k, point((row) => row.drawings.get(key).anchors[k])]),
    )
    const g = new Glyph(advance, shape ? [shape] : [], anchorsAt)
    font.glyph(key, () => g)
  }
  const pairs =
    actual?.pairs ??
    base.data.pairs.map(([a, b], j) => [a, b, scalar((row) => metricRound(row.data.pairs[j][2]))])
  for (const [a, b, value] of pairs) font.kern(a, b, value)
  review(state, location, font, stage, base.trace)
  if (!actual && state.design.maxDrawError !== undefined) compareDraw(state, location, font)
}

function probe(state, sample, actual) {
  try {
    sampled(state, sample, actual)
  } catch (error) {
    problem(state.report, sample.location, actual ? 'compiled' : 'interpolation', {
      rule: actual ? 'readback' : 'interpolation',
      detail: asMessage(error),
    })
  }
}

function prepare(design) {
  fields(
    design,
    [
      'axes',
      'draw',
      'axisGroups',
      'instances',
      'samples',
      'correspondence',
      'strict',
      'policy',
      'opentype',
      'maxDrawError',
    ],
    'variable design',
  )
  if (design.strict !== undefined && typeof design.strict !== 'boolean')
    throw Error('Expected a boolean for strict')
  if (design.opentype !== undefined) {
    fields(design.opentype, ['metadata', 'glyphs', 'marks', 'proofs', 'features'], 'opentype')
    checkData(design.opentype)
  }
  if (design.maxDrawError !== undefined && !(Number.isFinite(design.maxDrawError) && design.maxDrawError >= 0))
    throw Error('maxDrawError must be a finite nonnegative distance in design units')
  if (design.axisGroups !== undefined && design.maxDrawError === undefined)
    throw Error('Supply maxDrawError to check independent axis groups against the original drawing')
  const report = { ...plan(design), glyphs: 0, ok: true, findings: [], alignments: [] }
  const policy =
    typeof design.policy === 'function'
      ? design.policy
      : validatePolicy(design.policy === undefined ? {} : design.policy)
  const state = { design, report, policy, strict: design.strict, rows: [], maxPointChange: 0 }
  for (const location of report.masters) {
    try {
      capture(state, design, location)
    } catch (error) {
      problem(report, location, 'source', { rule: 'draw', detail: asMessage(error) })
      if (!state.rows.length) break // A default is needed to compare the rest.
    }
  }
  if (!report.ok) return state
  unifyPairs(state.rows)
  const indices = new Map(report.masters.map((loc, i) => [label(loc), i]))
  state.schedule = report.samples.map((location) => ({
    location,
    weights: neighbors(report.axes, location, design.axisGroups).map(({ at, weight }) => [
      indices.get(label(at)),
      weight,
    ]),
  }))
  for (const sample of state.schedule) if (sample.weights.length > 1) probe(state, sample)
  return state
}

export function inspectVariable(design) {
  const report = prepare(design).report
  if (!report.ok) report.findings = errorsFirst(report.findings)
  return report
}

export function compileVariable(design) {
  const state = prepare(design)
  const { report, rows, schedule } = state
  if (!report.ok) throw new VariableError(report.findings)
  const dir = mkdtempSync(join(tmpdir(), 'runery-variable-'))
  try {
    const data = {
      axes: report.axes,
      instances: report.instances,
      samples: schedule,
      opentype: design.opentype ?? {},
      masters: rows.map(({ location, data }) => ({ location, data })),
    }
    writeFileSync(join(dir, 'input.json'), JSON.stringify(data))
    runCompiler('variable.py', [dir], 'variable', 300000)
    const read = (name) => JSON.parse(readFileSync(join(dir, name + '.json'), 'utf8'))
    for (const [i, sample] of schedule.entries()) probe(state, sample, read('sample-' + i))
    if (!report.ok) throw new VariableError(report.findings)
    return {
      bytes: readFileSync(join(dir, 'variable.otf')),
      verification: { ...report, ...read('summary'), maxPointChange: state.maxPointChange },
    }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

export function writeVariable(destination, design) {
  if (
    typeof destination !== 'string' ||
    !['.otf', '.woff', '.woff2'].includes(extname(destination).toLowerCase())
  )
    throw Error('Choose a .otf, .woff or .woff2 destination for a CFF2 variable font')
  return saveFont(destination, compileVariable(design))
}
