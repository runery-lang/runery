import {supplement} from "./scratch-review.mjs"
import { letters } from './letters.mjs'
import { reviewer } from '../dist/index.js'
import { ops } from '../scripts/runtime.mjs'
import { pitchPolicy } from '../scripts/export.mjs'
import { inspectKeys } from './inspect-keys.mjs'
import { alphabet, probes } from './family-metrics.mjs'
import { familyScore } from './family-score.mjs'
import { wordReview } from './word-review.mjs'

export function checked(source) {
  const d = typeof source === 'string' ? letters(source, { cache: false }) : source
  if (d.errors.length) throw Error(d.errors.join('\n'))
  const fast = inspectKeys(d, d.keys)
  const strict = reviewer(pitchPolicy({ ...d.policy, ops, deep: true, strict: true }, d.opentype, d.font))(
    d.font,
  )
  const sheet = d.review()
  const issues = [
    ...new Map(
      [...fast, ...strict.findings, ...sheet.findings]
        .filter((f) => f.severity !== 'note')
        .map((f) => [JSON.stringify([f.key, f.left, f.right, f.at, f.rule]), f]),
    ).values(),
  ]
  if (!strict.ok || !sheet.ok || issues.length)
    throw Error(
      'Technical checks blocked the proof\n' +
        issues.map((q) => [q.key ?? q.left + q.right, q.rule, q.detail].join(' ')).join('\n'),
    )
  return {
    d,
    technical: { ...strict.summary, fastFindings: fast.length, sheetFindings: sheet.findings.length },
  }
}

export function reason(q) {
  switch (q.group) {
    case 'terminals':
      return /Relief/.test(q.rule)
        ? 'Compare A and H end profiles. Reuse _foot with the diagonal lean.'
        : 'Check projection, bracket and motif at the named end before changing reach globally.'
    case 'weight':
      return 'Reconstruct with the intended perpendicular weight. Avoid scaling an inked layer.'
    case 'identity':
      return 'Give the confusing pair distinct anatomy, then test them at reading size.'
    case 'spacing':
      return 'Compare stem rhythm and edge gaps in this probe before changing the fitted space.'
    case 'curves':
      return 'Inspect tangent turns and curvature variation. Refit handles while preserving landmarks.'
    case 'anatomy':
      return 'Check contour topology, attachments and the named feature against the intended form.'
    case 'proportions':
      return 'Adjust the skeleton span or counter. Keep the weight fixed.'
    case 'color':
      return 'Check junctions and counters for a local clump or hole before changing contrast.'
  }
}
export function audit(input, profile = 'pooled') {
  const { d, technical } = checked(input)
  if (d.settings.slant) throw Error('The frozen serif profile requires upright lettering.')
  const result = familyScore(d, profile)
  const groups = new Map()
  for (const q of result.checks.filter((q) => q.penalty > 0).sort((a, b) => b.penalty - a.penalty)) {
    const id = q.group + ' ' + q.key
    if (!groups.has(id)) groups.set(id, { ...q, tip: reason(q), count: 0 })
    groups.get(id).count++
  }
  const curves = {},
    origins = {}
  for (const k of alphabet) {
    const f = d.measureFairness(k)
    curves[k] = {
      variation: f.after.variation,
      coverage: f.after.coverage,
      diagnostics: f.diagnostics,
      jumps: d.joinJumps(k),
    }
    origins[k] = [...new Set(d.layers(k).map((q) => q.from ?? k + '.' + q.name))]
  }
  const links = d.links().rows.filter((q) => alphabet.includes(q.key))
  const reuse = links.reduce((a, q) => ({ linked: a.linked + q.linked, parts: a.parts + q.parts }), {
    linked: 0,
    parts: 0,
  })
  const words = probes.map((word) => {
    const q = wordReview(d, word)
    return { word, gaps: q.gaps, rhythm: q.rhythm, observations: q.observations }
  })
  const target =
    result.coverage === result.total &&
    !result.gates.length &&
    result.score >= 90 &&
    Object.values(result.categories).every((c) => c.score >= 80)
  return { ...result, supplement:supplement(d,result), technical, reuse, target, issues: [...groups.values()], curves, origins, words }
}
