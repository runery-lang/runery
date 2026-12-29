// Reusable briefs. Apply a rule to a class, then refine a single glyph.
// Geometry stays open. Measurements operate on the final exposed outline
// at source review and again after exporting the actual OpenType file.
import { fields, choices } from '../dist/validation.js'
import { section } from '../dist/index.js'
const intrinsic = ['bodies', 'counters', 'minCounterArea', 'height', 'hairline', 'minInk', 'maxInk', 'probes']
const metrics = [
  'top',
  'bottom',
  'advance',
  'width',
  'inkShare',
  'leftBearing',
  'rightBearing',
  'rows',
  'strokes',
]
const allowed = new Set([...intrinsic, ...metrics])
function pick(o, keys) {
  return Object.fromEntries(Object.entries(o).filter(([k]) => keys.includes(k)))
}

export function distinct(options = {}) {
  choices(options, ['only', 'allow', 'stations', 'tolerance'], 'distinct()')
  const { only = () => true, allow = () => false, stations = 39, tolerance = 0.0005 } = options
  if (
    !Number.isInteger(stations) ||
    stations < 4 ||
    stations > 512 ||
    !(tolerance >= 0 && Number.isFinite(tolerance))
  )
    throw Error('Choose 4 to 512 stations and a nonnegative tolerance')
  return ({ keys, get, check }) => {
    const seen = []
    for (const k of keys) {
      if (!only(k)) continue
      const { outline, bounds: b } = get(k)
      if (!b) continue
      const sections = Array.from({ length: stations }, (_, i) =>
        section(outline, [0, b.bottom + ((i + 0.371) * (b.top - b.bottom)) / stations]).ink.flatMap(
          ([l, r]) => [(l - b.left) / (b.right - b.left), (r - b.left) / (b.right - b.left)],
        ),
      )
      let match
      for (const [other, rows] of seen) {
        if (
          !allow(other, k) &&
          sections.every(
            (s, i) => s.length === rows[i].length && s.every((x, j) => Math.abs(x - rows[i][j]) <= tolerance),
          )
        ) {
          match = other
          break
        }
      }
      check(k, match ? 'outline matches ' + match : 'distinct outline', match ? 0 : 1, 1)
      seen.push([k, sections])
    }
  }
}

export function contracts({
  defaults = {},
  classes = [],
  unique = false,
  separated = false,
  rules = [],
  ...other
} = {}) {
  fields(other, ['strict', 'connections', 'block', 'advisory', 'notes', 'deep'], 'contracts')
  if (typeof unique !== 'boolean') fields(unique, ['only', 'allow', 'stations', 'tolerance'], 'unique')
  for (const spec of [defaults, ...classes.map(([, v]) => v)]) {
    for (const k of Object.keys(spec)) if (!allowed.has(k)) throw Error('Unknown measurement ' + k)
    if (spec.rows !== undefined && !Array.isArray(spec.rows)) throw Error('Expected an array of rows')
    for (const row of spec.rows ?? []) {
      fields(row, ['name', 'y', 'ink', 'gaps', 'count', 'tolerance'], 'row')
      if (!Number.isFinite(row.y)) throw Error('Missing row height')
      if (row.ink === undefined && row.gaps === undefined && row.count === undefined)
        throw Error('A row needs ink, gaps or count')
      if (row.tolerance !== undefined && (!Number.isFinite(row.tolerance) || row.tolerance < 0))
        throw Error('Use a finite nonnegative row tolerance')
      for (const field of ['ink', 'gaps'])
        if (row[field] !== undefined && !Array.isArray(row[field]))
          throw Error('Expected an array of row ' + field)
    }
    if (spec.strokes !== undefined && !Array.isArray(spec.strokes)) throw Error('Expected an array of strokes')
    for (const stroke of spec.strokes ?? []) {
      fields(stroke, ['from', 'to', 'name', 'count', 'index', 'step', 'target'], 'stroke')
      if (!stroke.name || stroke.target === undefined) throw Error('Each stroke needs a name and target')
    }
  }
  const entries = classes.map(([keys, o]) => [new Set(keys), o])
  return (selected) => {
    const required = [...selected],
      specs = new Map(required.map((k) => [k, { ...defaults }]))
    for (const [keys, o] of entries) for (const k of keys) if (specs.has(k)) Object.assign(specs.get(k), o)
    const expect = Object.fromEntries(required.map((k) => [k, pick(specs.get(k), intrinsic)]))
    const measure = ({ keys, get, check, stroke }) => {
      for (const k of keys) {
        const s = specs.get(k)
        if (!s) continue
        const g = get(k),
          b = g.bounds
        const width = b ? b.right - b.left : 0
        const values = {
          top: b?.top,
          bottom: b?.bottom,
          width,
          advance: g.advance,
          inkShare: b ? g.ink / (width * (b.top - b.bottom)) : undefined,
          leftBearing: g.leftBearing,
          rightBearing: g.rightBearing,
        }
        for (const [prop, value] of Object.entries(values))
          if (s[prop] !== undefined) check(k, prop, value, s[prop])
        for (const { y, ink, gaps, count, tolerance = 0, name = 'row ' + y } of s.rows ?? []) {
          if (!Number.isFinite(y)) throw Error('Missing row height')
          const row = g.outline ? section(g.outline, [0, y]).ink : []
          const options = { at: [(b?.left ?? 0) + width / 2, y] }
          if (count !== undefined) check(k, name + ' count', row.length, count, options)
          if (ink) {
            check(k, name + ' strokes', row.length, ink.length, options)
            for (const [i, target] of ink.entries()) {
              const interval = row[i]
              check(
                k,
                name + ' stroke ' + (i + 1),
                interval ? interval[1] - interval[0] : undefined,
                target,
                interval ? { at: [(interval[0] + interval[1]) / 2, y], tolerance } : options,
              )
            }
          }
          if (gaps) {
            check(k, name + ' openings', Math.max(0, row.length - 1), gaps.length, options)
            for (const [i, target] of gaps.entries()) {
              const l = row[i],
                r = row[i + 1]
              check(
                k,
                name + ' gap ' + (i + 1),
                l && r ? r[0] - l[1] : undefined,
                target,
                l && r ? { at: [(l[1] + r[0]) / 2, y], tolerance } : options,
              )
            }
          }
        }
        for (const { name, target, ...guide } of s.strokes ?? []) stroke(k, name, guide, target)
      }
    }
    return {
      ...other,
      required,
      expect,
      separated,
      rules: [measure, ...(unique ? [distinct(unique === true ? {} : unique)] : []), ...rules],
    }
  }
}

// An interpolation sweep makes failures explicit without accepting, editing
// or exporting a candidate. The caller decides which samples block release.
export function evaluate(rig, modules, patches, { stopOnFailure = false, verify } = {}) {
  const rows = []
  for (const patch of patches) {
    const start = performance.now()
    const row = { patch: { ...patch }, ok: false }
    try {
      const out = rig.render(modules, patch)
      const report = out.review()
      Object.assign(row, {
        summary: report.summary,
        drawn: out.drawn,
        reused: out.reused,
        brief: report.brief,
        repaired: out.repairs.map((r) => r.key),
        measurements: report.observations.length,
      })
      if (report.ok && verify) {
        const result = verify(out)
        if (result?.then) throw Error('Supply a synchronous verifier')
        if (result === false) throw Error('Verification failed')
      }
      row.ok = report.ok
    } catch (e) {
      row.error = String(e.message ?? e)
    }
    row.ms = performance.now() - start
    rows.push(row)
    if (!row.ok && stopOnFailure) break
  }
  if (!rows.length) throw Error('Supply at least one sample')
  return { ok: rows.every((r) => r.ok), samples: rows.length, passed: rows.filter((r) => r.ok).length, rows }
}
