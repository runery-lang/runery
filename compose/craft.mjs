import { letters } from './letters.mjs'
import { inspectKeys } from './inspect-keys.mjs'
import { structure } from './scout.mjs'
import { familyScore } from './family-score.mjs'
import { checked } from './family-review.mjs'
import { tokens, compact, equivalent } from './compact.mjs'

// Modify only explicitly written numeric settings. Formulas and local overrides stay live.
const knobs = {
  upstroke: 4,
  cleft: 3,
  reach: 4,
  stemGap: 10,
  lip: 3,
  rise: 6,
  cup: 2,
  gap: 5,
  thin: 3,
  thick: 4,
  tension: 0.07,
  motifDepth: 3,
}
export function* candidates(text, locks = [], amount = 1) {
  for (const key of Object.keys(knobs)) {
    if (locks.includes(key)) continue
    for (const line of text.split('\n')) {
      if (line.includes(':') || line.startsWith('#')) continue
      const args = line.trim().split(/\s+/)
      const i = args.indexOf(key)
      if (i < 0 || i % 2 || !Number.isFinite(+args[i + 1])) continue
      for (const sign of [1, -1]) {
        const value = +(Number(args[i + 1]) + sign * knobs[key] * amount).toFixed(3)
        const parts = args.slice()
        parts[i + 1] = value
        yield { key, value, line, replacement: parts.join(' ') }
      }
    }
  }
}
// Explicit group dimensions beginning with span, width, join or waist are
// independently tunable. A shared formula remains a constraint.
function groupSteps(text) {
  return Object.fromEntries(
    text
      .split('\n')
      .filter((x) => x.startsWith('let '))
      .flatMap((x) =>
        x
          .split(/\s+/)
          .slice(1)
          .map((y) => y.split('='))
          .filter(([k, n]) => /^(span|width|join|waist)[A-Z]/.test(k) && Number.isFinite(+n))
          .map(([k, n]) => [k, Math.max(1, Math.round(Math.abs(+n) * 0.035))]),
      ),
  )
}
function* localChanges(text, key, step) {
  for (const line of text.split('\n')) {
    if (!line.startsWith('let ')) continue
    const i = line.split(/\s+/).findIndex((t) => t.startsWith(key + '='))
    if (i < 1) continue
    for (const direction of [1, -1]) {
      const row = line.split(/\s+/),
        value = +row[i].split('=')[1] + direction * step
      row[i] = key + '=' + value
      yield { line, key, value, replacement: row.join(' ') }
    }
  }
}
export function improvement(a, b) {
  return (
    b.coverage >= a.coverage &&
    b.score > a.score &&
    b.raw > a.raw &&
    b.gates.every((g) => a.gates.some((k) => JSON.stringify(k) === JSON.stringify(g))) &&
    Object.keys(a.categories).every((k) => b.categories[k].score >= a.categories[k].score) &&
    b.checks.every((q, i) => !q.missing || a.checks[i].missing)
  )
}
export function optimize(text, count = 0, profile = 'pooled', locks = []) {
  if (!Number.isInteger(count) || count < 0 || count > 128) throw Error('Use a count from 0 to 128')
  const group = groupSteps(text)
  if (!Array.isArray(locks) || locks.some((k) => !Object.hasOwn({ ...group, ...knobs }, k)))
    throw Error('Unknown lock')
  const start = performance.now()
  let d = letters(text, { cache: false })
  if (d.source.foundation || /^\s*foundation\b/m.test(text))
    throw Error('Use a from-scratch drawing for craft')
  checked(d)
  const defects = structure(d)
  if (defects.length) throw Error(defects.map((h) => h.key + ' ' + h.rule + ' ' + h.detail).join('\n'))
  let q = familyScore(d, profile)
  const initial = q.score,
    trace = [],
    seen = new Set([text])
  for (const amount of [1, 0.5, 0.25]) {
    for (const key of Object.keys({ ...group, ...knobs })) {
      if (locks.includes(key) || trace.length >= count) continue
      for (const opt of group[key]
        ? localChanges(text, key, Math.max(1, Math.round(group[key] * amount)))
        : candidates(text, locks, amount)) {
        if (opt.key !== key || trace.length >= count) continue
        const source = text
          .split('\n')
          .map((l) => (l === opt.line ? opt.replacement : l))
          .join('\n')
        if (seen.has(source)) continue
        seen.add(source)
        const record = (status, score) =>
          trace.push({ key, value: opt.value, status, score, ms: Math.round(performance.now() - start) })
        const trial = letters(source, { cache: false })
        if (
          trial.errors.length ||
          structure(trial).length ||
          inspectKeys(trial, trial.keys).some((x) => x.severity !== 'note')
        ) {
          record('fast check blocked')
          continue
        }
        const proposed = familyScore(trial, profile)
        if (!improvement(q, proposed)) {
          record('no safe gain', proposed.score)
          continue
        }
        try {
          checked(trial)
        } catch (e) {
          record(e.message.split('\n')[0], proposed.score)
          continue
        }
        text = source
        d = trial
        q = proposed
        record('accepted', q.score)
        break
      }
    }
  }
  const packed = compact(text, d)
  if (!equivalent(d, checked(packed.source).d)) throw Error('Packed replay changed drawing')
  return {
    source: packed.source,
    initial,
    score: q.score,
    profile,
    locks,
    tokens: packed.tokens,
    unpackedTokens: tokens(text),
    trace,
  }
}
