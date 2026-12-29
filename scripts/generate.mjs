// One path for ordered model proposals and seeded exploration. No candidate
// inherits settings from a previous one, including after a failed recipe.
import { reviewer } from '../dist/index.js'
import { brief } from '../dist/validation.js'
import { ops } from './runtime.mjs'
import { writeFont } from './export.mjs'
import { origins } from './diagnostics.mjs'

export const maximumProposals = 10000
export function checkLocks(base, locked) {
  if (!Array.isArray(locked)) throw Error('Supply an array of locked control names')
  for (const key of locked)
    if (typeof key !== 'string' || !Object.hasOwn(base, key)) throw Error('Unknown locked control ' + key)
}

export function trialsFor(
  font,
  policy,
  proposals,
  { locked = [], describe, opentype, dest, strict = true, onAccepted } = {},
) {
  if (!Array.isArray(proposals) || !proposals.length || proposals.length > maximumProposals)
    throw Error('Supply an ordered JSON array of 1 to 10000 control patches')
  const base = font.values
  checkLocks(base, locked)
  const options = { ...brief(policy), ops, strict }
  if (typeof options.required?.[Symbol.iterator] === 'function') options.required = [...options.required]
  const review = reviewer(options)
  const trials = [],
    accepted = [],
    seen = new Map()
  try {
    for (const [index, proposal] of proposals.entries()) {
      const record = { index, proposal, ok: false, findings: [] }
      trials.push(record)
      let capturing = false
      try {
        font.set(base)
        font.set(proposal)
        const values = font.values
        const changed = locked.find((k) => values[k] !== base[k])
        if (changed !== undefined) throw Error('Proposal changes locked control ' + changed)
        const tag = JSON.stringify(values)
        if (seen.has(tag)) {
          record.duplicate = true
          record.duplicateOf = seen.get(tag)
          continue
        }
        seen.set(tag, index)
        record.changed = Object.keys(values).filter((k) => base[k] !== values[k])
        const result = review(font)
        record.summary = result.summary
        record.findings = result.findings
        if (result.findings.length) record.sources = origins(font, result.findings)
        if (describe) record.edits = describe()
        if (!result.ok) continue
        const preset = font.preset()
        if (dest === undefined) {
          // Capture this exact evaluation before pruning the graph. A viewer
          // failure belongs to the output, never to the designer's proposal.
          if (onAccepted) {
            capturing = true
            onAccepted(record, preset)
            capturing = false
          }
          record.ok = true
          record.preset = preset
          accepted.push(preset)
          continue
        }
        const verification = writeFont(dest, font, { policy: options, strict: true, opentype })
        record.ok = true
        return { ...preset, ok: true, selected: index, changed: record.changed, locked, trials, verification }
      } catch (e) {
        // Missing build tools, permissions and disk errors affect all candidates.
        if (
          capturing ||
          e.code ||
          /ModuleNotFoundError|ImportError|compiler failed.*ENOENT|Web font verification failed/s.test(
            e.message,
          )
        )
          throw e
        record.error = e.message ?? String(e)
        if (e.stage) record.stage = e.stage
        if (e.findings?.length) record.findings = e.findings
        if (e.origins) record.sources = e.origins
      } finally {
        font.prune()
      }
    }
    if (dest === undefined) return { ok: accepted.length > 0, family: font.name, locked, trials, accepted }
    return { ok: false, family: font.name, locked, trials }
  } finally {
    font.set(base)
    font.prune()
  }
}

export function selectFont(font, policy, proposals, dest, options = {}) {
  if (typeof dest !== 'string' || !/\.(?:otf|woff2?)$/i.test(dest))
    throw Error('Choose a font destination ending in .otf, .woff2 or .woff')
  return trialsFor(font, policy, proposals, { ...options, dest, strict: true })
}
