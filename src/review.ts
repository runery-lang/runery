import { fields } from './validation.js'
import { type Family, type Schema } from './family.js'
import { type Operations } from './boolean.js'
import { auditor, type AuditSetup } from './lint.js'
import { pairConnection, type Connection } from './section.js'
import { collisions } from './spacing.js'
import { type Finding } from './metrics.js'
import { testBrief, type DesignRule } from './rules.js'

export type ConnectionRule = { left: Iterable<string>; right: Iterable<string>; geometry: Connection }
export type Policy = AuditSetup & {
  ops: Operations
  required?: Iterable<string>
  rules?: readonly DesignRule[]
  /** Opt in to full pair checks when separate glyphs must not collide. */
  separated?: boolean | ((a: string, b: string) => boolean)
  connections?: () => readonly ConnectionRule[]
  strict?: boolean
  block?: readonly string[]
  /** Under strict review, keep these stylistic warnings visible without vetoing the work. */
  advisory?: readonly string[]
  /** Quirks this design means to have. Each names one rule, the glyphs it covers and the reason.
   * Covered warnings become notes that stay in the report. Errors are never covered. */
  intended?: readonly Intent[]
}
export type Intent = {
  rule: string
  /** Glyph keys, or '*' for every glyph. */
  keys: Iterable<string> | '*'
  reason: string
  /** Most findings of this rule one glyph may have. More than that and all of them stay warnings. */
  max?: number
}
export type Issue = Finding & { key: string; intended?: string }
/** Turn declared quirks into visible notes, and report declarations that no longer match anything. */
export function applyIntents(findings: readonly Issue[], intents: readonly Intent[], known: readonly string[]) {
  if (!intents.length) return [...findings]
  const used = new Set<Intent>(),
    count = new Map<string, number>(),
    id = (h: Issue) => h.rule + ' ' + h.key
  const covers = intents.map((q) => ({ q, keys: q.keys === '*' ? undefined : new Set(q.keys) }))
  for (const h of findings) if (h.severity === 'warning') count.set(id(h), (count.get(id(h)) ?? 0) + 1)
  const result = findings.map((h): Issue => {
    if (h.severity !== 'warning') return h
    const match = covers.find(
      ({ q, keys }) =>
        q.rule === h.rule && (!keys || keys.has(h.key)) && (count.get(id(h)) ?? 0) <= (q.max ?? Infinity),
    )
    if (!match) return h
    used.add(match.q)
    return {
      ...h,
      severity: 'note',
      intended: match.q.reason,
      detail: h.detail + ' Intended: ' + match.q.reason,
    }
  })
  for (const { q, keys } of covers)
    if (!used.has(q))
      result.push({
        key: [...(keys ?? known)][0] ?? '',
        rule: 'unused_intent',
        severity: 'note',
        at: [0, 0],
        contour: 0,
        detail: 'Nothing matches the intended ' + q.rule + '. Remove the declaration.',
        evidence: {},
      } as Issue)
  return result
}
/** Complete family pass. More expensive pair scans are optional. No browser needed.
 * Provide a fresh iterable for connection sets when returning a generator. */
export function reviewer(options: Policy) {
  fields(
    options,
    [
      'ops',
      'expect',
      'deep',
      'notes',
      'required',
      'rules',
      'separated',
      'connections',
      'strict',
      'block',
      'advisory',
      'intended',
    ],
    'policy',
  )
  for (const k of ['strict', 'deep', 'notes'] as const)
    if (options[k] !== undefined && typeof options[k] !== 'boolean') throw Error('Expected a boolean for ' + k)
  if (options.separated !== undefined && !['boolean', 'function'].includes(typeof options.separated))
    throw Error('Expected a boolean or filter for separated')
  if (
    options.rules !== undefined &&
    (!Array.isArray(options.rules) || options.rules.some((rule) => typeof rule !== 'function'))
  )
    throw Error('Supply an array of design rules')
  if (options.required !== undefined && typeof options.required?.[Symbol.iterator] !== 'function')
    throw Error('Use a string or iterable for required glyphs')
  for (const k of ['block', 'advisory'] as const)
    if (
      options[k] !== undefined &&
      (!Array.isArray(options[k]) || options[k].some((s) => typeof s !== 'string' || !s))
    )
      throw Error('Use an array of rule names for ' + k)
  if (options.intended !== undefined && !Array.isArray(options.intended))
    throw Error('Use an array of { rule, keys, reason } for intended')
  const intents = (options.intended ?? []).map((q) => {
    fields(q, ['rule', 'keys', 'reason', 'max'], 'intended')
    if (typeof q.rule !== 'string' || !q.rule) throw Error('An intended quirk names one rule')
    if (typeof q.reason !== 'string' || q.reason.trim().length < 8)
      throw Error('Give the reason ' + q.rule + ' is intended, in a few words')
    if (q.keys !== '*' && typeof q.keys?.[Symbol.iterator] !== 'function')
      throw Error('Name the glyphs that intend ' + q.rule)
    if (q.max !== undefined && !(Number.isInteger(q.max) && q.max > 0))
      throw Error('Use a whole number for max')
    return { ...q, keys: q.keys === '*' ? ('*' as const) : [...q.keys] }
  })
  const check = auditor(options)
  const required = [...new Set(options.required)],
    rules = Array.from(options.rules ?? [])
  if (required.some((k) => typeof k !== 'string' || !k)) throw Error('A required glyph needs a nonempty key')
  if (options.connections !== undefined && typeof options.connections !== 'function')
    throw Error('Supply a function for connections')
  const block = new Set(options.block ?? []),
    advisory = new Set(options.advisory ?? [])
  const fails = (h: Issue) =>
    h.severity === 'error' ||
    block.has(h.rule) ||
    (options.strict === true && h.severity === 'warning' && !advisory.has(h.rule))
  function run<S extends Schema>(face: Family<S>) {
    const result = check(face)
    // An expectation on a misspelled or missing key must never silently pass.
    const expected = [...new Set([...required, ...result.expected])]
    const { issues, observations } = testBrief(face, options.ops, expected, rules)
    let findings: Issue[] = [...result.findings, ...issues]
    let pairs = 0,
      connected = 0,
      worstJoin = 0
    const separated = options.separated
    if (separated) {
      const pairsReport = collisions(
        face,
        options.ops,
        typeof separated === 'function' ? (a, b) => !separated(a, b) : undefined,
      )
      pairs = pairsReport.checked
      for (const h of pairsReport.findings) findings.push({ ...h, key: h.left + h.right })
    }
    for (const { left, right, geometry } of issues.some((h) => h.rule === 'missing_glyph')
      ? []
      : (options.connections?.() ?? [])) {
      const r = Array.from(right)
      for (const a of left)
        for (const b of r) {
          const { findings: hits, widths } = pairConnection(face, a, b, options.ops, geometry)
          connected++
          for (const width of widths) worstJoin = Math.max(worstJoin, Math.abs(width - geometry.width))
          findings.push(...hits.map((h) => ({ ...h, key: a + b })))
        }
    }
    findings = applyIntents(findings, intents, face.keys)
    const errors = findings.filter((h) => h.severity === 'error').length
    const warnings = findings.filter((h) => h.severity === 'warning').length
    return {
      ...result,
      findings,
      observations,
      ok: !findings.some(fails),
      summary: {
        measurements: observations.length,
        glyphs: result.reports.length,
        errors,
        warnings,
        pairs,
        connected,
        worstJoin,
      },
    }
  }
  /** Roll back controls on both thrown recipe errors and failed checks. */
  function edit<S extends Schema>(face: Family<S>, patch: import('./family.js').Patch<S>) {
    const saved = face.values
    let committed = false
    try {
      face.set(patch)
      const result = run(face)
      committed = result.ok
      return { ...result, committed }
    } finally {
      if (!committed) face.set(saved)
      face.prune()
    }
  }
  return Object.assign(run, { edit })
}

/** Bound reviewer. Roll back failed edits, including spacing and connection failures. */
export function guard<S extends Schema>(face: Family<S>, options: Policy) {
  const review = reviewer(options)
  return {
    check: () => review(face),
    edit: (patch: import('./family.js').Patch<S>) => review.edit(face, patch),
  }
}
