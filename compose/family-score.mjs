import { importance, metrics, sampleFamily } from './family-metrics.mjs'
import { ranges } from './serif-v1.mjs'
export const version = 'upright-serif-1.0'
const round = (v) => +v.toFixed(2)
const average = (a) => a.reduce((n, v) => n + v, 0) / a.length
export function scoreMeasurements(measurements, profile = 'pooled') {
  const col = ['pooled', 'book', 'display', 'slab'].indexOf(profile)
  if (col < 0) throw Error('Use pooled, book, display or slab')
  if (measurements.length !== ranges.length) throw Error('Incomplete family review')
  const gates = []
  const checks = measurements.map(({ group, key, rule, value, min, max, critical }, i) => {
    const [k, r, ...profiles] = ranges[i],
      [low, high] = profiles[col]
    if (k !== key || r !== rule) throw Error('Wrong measurement order')
    // One-sided requirements where a larger difference is beneficial.
    const topology = ['components', 'enclosed', 'maxStrokes'].includes(rule) || rule.startsWith('strokes')
    if (rule.startsWith('arm')) min = 0.45
    if (rule === 'rail' && 'MN'.includes(key)) min = 0.15
    if (rule === 'normal0.75' && key === 'k') min = 0.12
    if (!topology && !critical) {
      if (!/Profile|Relief|Variation|Peak|Residual/.test(rule)) min = Math.max(min, low)
      if (!/Reach|Flare|shapeDistance/.test(rule)) max = Math.min(max, high)
    }
    if (max < min) throw Error('Conflicting limits ' + key + rule)
    const missing = !Number.isFinite(value)
    const miss = missing ? Infinity : Math.max(0, min - value, value - max)
    const penalty =
      miss === 0
        ? 0
        : missing ||
            critical ||
            topology ||
            (/Flare|Reach/.test(rule) && value < (/Flare/.test(rule) ? 1.07 : 0.15))
          ? 1
          : Math.min(1, miss / Math.max(0.035, Math.min((max - min) * 0.55, 0.35), Math.abs(min) * 0.2))
    if (critical && penalty) gates.push({ limit: 49, key, rule })
    if (group === 'identity' && value !== null && value < 0.012) gates.push({ limit: 59, key, rule })
    return { group, key, rule, value, min, max, missing, penalty: round(penalty) }
  })
  const categories = {}
  let raw = 0
  for (const [group, weight] of Object.entries(importance)) {
    const rows = checks.filter((q) => q.group === group),
      loss = rows.map((q) => q.penalty).sort((a, b) => b - a)
    const score =
      100 * (1 - 0.5 * average(loss) - 0.5 * average(loss.slice(0, Math.ceil(loss.length * 0.08))))
    categories[group] = {
      score: round(score),
      weight,
      total: rows.length,
      failed: loss.filter(Boolean).length,
    }
    raw += (score * weight) / 100
  }
  const ends = checks.filter((q) => /Reach|Flare/.test(q.rule))
  if (ends.filter((q) => q.penalty >= 0.8).length > ends.length * 0.25)
    gates.push({ limit: 69, rule: 'systemic_terminal_loss' })
  const coverage = checks.filter((q) => !q.missing).length
  const score = round(Math.min(raw, ...gates.map((q) => q.limit)))
  return {
    version,
    profile,
    score,
    raw: round(raw),
    coverage,
    total: checks.length,
    categories,
    gates,
    checks,
  }
}
export function familyScore(d, profile) {
  return scoreMeasurements(metrics(sampleFamily(d)), profile)
}
