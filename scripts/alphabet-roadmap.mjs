import { structure } from '../compose/scout.mjs'
import { letters } from '../compose/letters.mjs'
import { inspectKeys } from '../compose/inspect-keys.mjs'
import { causes, causeLines } from './letters.mjs'

// The human-readable guide owns the batch order and the proof words.
export function stages(guide) {
  return guide
    .split('\n')
    .filter((line) => /^\| [a-z]+ \| [a-zA-Z]+ \|/.test(line))
    .map((line) => {
      const [, batch, add, words, task] = line.split('|').map((s) => s.trim())
      return { batch, add, words: words.split(' '), task }
    })
}

export function nextBatch(folder, stages) {
  const d = letters(folder)
  const keys = new Set(d.keys)
  const remaining = stages
    .map((s) => ({ ...s, add: [...s.add].filter((k) => !keys.has(k)).join('') }))
    .filter((s) => s.add)
  const count = 52 - remaining.reduce((sum, s) => sum + s.add.length, 0)
  const errors = d.errors
  const fast = errors.length ? [] : inspectKeys(d, d.keys)
  const findings =
    errors.length || fast.length || count < 15
      ? fast
      : d.review().findings.filter((f) => f.severity !== 'note')
  const extra = errors.length || !d.settings.reach ? [] : structure(d)
  const groups = errors.length ? [] : causes(d, [...findings, ...extra])
  const blocked = !!(errors.length || groups.length)
  const next = blocked ? null : (remaining[0] ?? null)
  const guide = [
    count + '/52 letters present',
    ...errors,
    ...causeLines(groups, Infinity),
    blocked
      ? 'Repair these findings before adding letters.'
      : next
        ? [
            'Optional proof group · ' + next.batch + ' · missing ' + next.add,
            next.task,
            'Proof ' + next.words.join(' '),
            'Run draw and resolve all findings before sheet and visual review.',
          ].join('\n')
        : 'Coverage complete. Run check --strict and sheet before final visual review.',
  ].join('\n')
  return { guide, count, blocked, errors, groups, next }
}
