import { section } from '../dist/index.js'
import { alphabet } from './family-metrics.mjs'
import { familyScore } from './family-score.mjs'
import { letters } from './letters.mjs'
import { inspectKeys } from './inspect-keys.mjs'
import { structure } from './scout.mjs'

// Vary a local dimension, never the topology, settings, placements or declarations.
const axes = {
  ink: [0,2,4], bow: [2,3,6], flick: [2,3], loop: [0], scoop: [0], dip: [0],
  vee: [0],
  curl: [0, 2],
  arc: [0],
  beak: [0],
  bowl: [0],
  branch: [0, 2],
  beam: [2],
  arm: [0, 2],
  deck: [0, 2],
  bar: [0],
  bridge: [1],
  round: [0],
  hook: [2, 3, 4],
  turn: [2, 3, 4],
  lob: [0, 3],
  sweep: [2, 3, 4],
  fork: [0],
  cup: [1],
}
function* moves(line) {
  const slots = []
  for (const m of line.matchAll(/(?:^.:\s*~|;)\s*(?:\w+=)?(\w+)((?:\s+-?\d+(?:\.\d+)?)+)/g)) {
    const digit = m.index + m[0].length - m[2].length
    const numbers = [...m[2].matchAll(/-?\d+(?:\.\d+)?/g)]
    for (const index of axes[m[1]] ?? []) {
      const n = numbers[index]
      if (n && Math.abs(+n[0]) >= 10) slots.push({ at: digit + n.index, old: n[0] })
    }
  }
  for (const step of [2, 4, 8, 12, 16, 20])
    for (const { at, old } of slots)
      for (const s of [1, -1]) {
        if (step > Math.max(6, 0.12 * Math.abs(+old))) continue
        yield line.slice(0, at) + (+old + s * step) + line.slice(at + old.length)
      }
}
// Upright Latin scratch brief only. A rotated t has an extra low
// crossbar, and the crown lands on the wrong side of the ascender.
export function scratchStructure(d) {
  const issues = structure(d)
  if (!d.settings.slant && d.keys.includes('f')) {
    const g = d.font.get('f'),
      { x, thick } = d.settings
    const band = (y) => g.layers.flatMap((l) => section(l, [0, y]).ink)
    const mid = band(x / 2)
    if (mid.length === 1) {
      const center = (mid[0][0] + mid[0][1]) / 2
      const crown = band(g.bounds.top - d.settings.thin * 0.65)
      const inverted = crown.length && Math.max(...crown.map((p) => p[1])) < center
      const low = Array.from({ length: 11 }, (_, i) => band(x * (0.23 + 0.02 * i))).some((row) =>
        row.some((p) => p[1] - p[0] > 1.65 * thick),
      )
      if (inverted && low)
        issues.push({
          key: 'f',
          scope: 'glyph',
          rule: 'reversed_f',
          severity: 'error',
          detail: 'Upright serif check found a left-facing crown and a second low bar.',
        })
    }
  }
  return issues
}
const findings = (d) =>
  [...inspectKeys(d, d.keys), ...(d.settings.reach ? scratchStructure(d) : [])].filter(
    (f) => f.severity !== 'note',
  )
function improves(before, after) {
  const counts = new Map()
  const id = (f) => JSON.stringify([f.severity, f.rule, f.key])
  for (const q of before) counts.set(id(q), (counts.get(id(q)) ?? 0) + 1)
  return (
    after.length < before.length &&
    after.every((q) => {
      const k = id(q)
      if (!counts.get(k)) return false
      counts.set(k, counts.get(k) - 1)
      return true
    })
  )
}
export function fitParts(text, d, limit = 100) {
  let remaining = findings(d),
    tries = 0
  const changes = []
  for (const key of new Set(remaining.map((f) => f.key))) {
    if (!remaining.some((f) => f.key === key) || tries >= limit) continue
    const line = text.split('\n').find((l) => l.startsWith(key + ': ~'))
    if (!line) continue
    for (const row of moves(line)) {
      if (++tries > limit) break
      const trial = text.replace(line, () => row)
      try {
        const single = letters(trial, { only: [key], unspaced: true, cache: false })
        if (single.errors.length || findings(single).length) continue
        const full = letters(trial, { cache: false })
        if (full.errors.length || full.keys.join('') !== d.keys.join('')) continue
        const after = findings(full)
        if (!improves(remaining, after)) continue
        changes.push({ key, before: line, after: row })
        text = trial
        d = full
        remaining = after
        break
      } catch {
        /* outside the admissible range */
      }
    }
  }
  // At proof size two distinct rails can meet even when the vectors are
  // disjoint. Check the same sampled topology as the frozen audit.
  let gates = []
  if (
    !remaining.length &&
    !d.settings.slant &&
    d.settings.reach &&
    [...alphabet].every((k) => d.keys.includes(k))
  ) {
    let baseline = familyScore(d)
    let budget = 10
    for (const { key, rule } of baseline.gates) {
      if (rule !== 'enclosed' || !baseline.gates.some((g) => g.key === key && g.rule === rule)) continue
      const line = text.split('\n').find((l) => l.startsWith(key + ': ~'))
      if (!line) continue
      for (const row of moves(line)) {
        if (--budget < 0) break
        const trial = text.replace(line, () => row)
        const full = letters(trial, { cache: false })
        if (full.errors.length || full.keys.join('') !== d.keys.join('') || findings(full).length) continue
        const result = familyScore(full)
        if (
          result.gates.length >= baseline.gates.length ||
          result.coverage < baseline.coverage ||
          result.raw < baseline.raw ||
          result.gates.some((g) => !baseline.gates.some((b) => g.key === b.key && g.rule === b.rule))
        )
          continue
        text = trial
        d = full
        baseline = result
        changes.push({ key, before: line, after: row, reason: 'sampled topology' })
        break
      }
    }
    gates = baseline.gates.map((g) => ({
      ...g,
      scope: 'glyph',
      rule: 'family_' + g.rule,
      severity: 'error',
    }))
  }
  return { text, d, changes, gates }
}
