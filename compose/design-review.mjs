import { findingAdvice } from './findings.mjs'
import { reviewFoundation } from './base-review.mjs'

// Run the same checks after ordinary drawing edits as during generation.
// Whole replacement glyphs are custom work. Editing a part keeps the
// construction under review, including every letter that borrows it.
export function designFindings({ source, settings, font }, keys, previous) {
  const design = source?.foundation
  if (!design) return []
  const requested = new Set(keys)
  const managed = font.keys.filter((k) => design.managed.has(k))
  if (!managed.some((k) => requested.has(k))) return []
  // Include comparison letters without reporting unrelated issues.
  const required = new Set(requested)
  if (requested.has('G')) required.add('O')
  if (requested.has('N') || requested.has('M')) required.add('H')
  if (requested.has('O')) required.add('G')
  if (requested.has('H')) {
    required.add('M')
    required.add('N')
  }
  const selected = managed.filter((k) => required.has(k))
  const sample = { settings, keys: selected, font: { keys: selected, get: (k) => font.get(k), get pairs() { return font.pairs } } }
  const result = reviewFoundation(design.name, sample, { ...design.values, slant: settings.slant })
  const seen = new Set(previous.map((h) => h.key + ' ' + h.rule))
  return result.findings
    .filter((h) => {
      if (
        !requested.has(h.key) &&
        !(h.key === 'G' && requested.has('O') && h.rule === 'bowl_mismatch') &&
        !('MN'.includes(h.key) && requested.has('H') && ['diagonal_overhang', 'missing_rail'].includes(h.rule))
      )
        return false
      return !seen.has(h.key + ' ' + h.rule)
    })
    .map((h) => {
      if (h.at) return h
      // Some anatomy checks describe two or more points. Keep a location
      // for proof tools without blaming a particular stroke at the midpoint.
      const box = font.get(h.key).bounds
      const at = box ? [(box.left + box.right) / 2, h.evidence?.level ?? (box.bottom + box.top) / 2] : [0, 0]
      const detail =
        findingAdvice(h.rule) ??
        'Check the ' + design.name + ' drawing of ' + h.key + ' for ' + h.rule.replaceAll('_', ' ') + '.'
      return { ...h, scope: 'glyph', contour: 0, at, detail }
    })
}

export function designReview(report, source, settings, font) {
  if (!source?.foundation) return report
  const add = designFindings({ source, settings, font }, font.keys, report.findings)
  if (!add.length) return report
  const errors = add.filter((h) => h.severity === 'error').length
  const warnings = add.filter((h) => h.severity === 'warning').length
  return {
    ...report,
    ok: report.ok && !errors && !warnings,
    findings: [...report.findings, ...add],
    summary: {
      ...report.summary,
      errors: report.summary.errors + errors,
      warnings: report.summary.warnings + warnings,
    },
  }
}
