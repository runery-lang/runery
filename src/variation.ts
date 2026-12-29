import type { Family, Patch, Preset, Schema } from './family.js'
import { reviewer, type Policy, type Issue } from './review.js'
import { finite } from './geometry.js'

/** Small reproducible sampler. Supply any list of human or model patches to
 * screen() instead. A seed is an edit record, never a rating of beauty. */
export function variations<S extends Schema>(
  face: Family<S>,
  options: {
    count?: number
    seed?: number
    amount?: number
    only?: readonly (keyof S & string)[]
  } = {},
): Patch<S>[] {
  const { count = 12, seed = 1, amount = 0.45 } = options
  if (!Number.isSafeInteger(count) || count < 1 || count > 10000) throw Error('Use a count from 1 to 10000')
  if (!Number.isSafeInteger(seed)) throw Error('Supply an integer seed')
  if (finite(amount) < 0 || amount > 1) throw Error('Amount must be between 0 and 1')
  const base = face.values
  const keys = options.only ?? Object.keys(face.controls)
  let state = seed >>> 0
  return Array.from({ length: count }, () => {
    const patch: Record<string, number> = {}
    for (const key of keys) {
      if (!Object.hasOwn(face.controls, key)) throw Error('Unknown control ' + key)
      const { min, max, step } = face.controls[key]
      if (!Number.isFinite(max - min)) continue
      state = (Math.imul(1664525, state) + 1013904223) >>> 0
      const target = min + ((max - min) * state) / 4294967296
      const delta = Math.round((amount * (target - base[key])) / step) * step
      patch[key] = Math.max(min, Math.min(max, +(base[key] + delta).toFixed(9)))
    }
    return patch as Patch<S>
  })
}
export type Trial<S extends Schema> = {
  index: number
  patch: Patch<S>
  ok: boolean
  findings: Issue[]
  error?: string
  preset?: Preset<S>
}
/** Try proposals independently. No setting leaks from one candidate into
 * another, even when drawing throws. Return accepted presets in input order. */
export function screen<S extends Schema>(
  face: Family<S>,
  options: Policy,
  patches: Iterable<Patch<S>>,
  take = Infinity,
) {
  if (!(take === Infinity || (Number.isSafeInteger(take) && take > 0)))
    throw Error('Use a positive number of passing candidates')
  const report = reviewer(options)
  const before = face.values
  const trials: Trial<S>[] = [],
    accepted: Preset<S>[] = []
  try {
    for (const patch of patches) {
      const trial: Trial<S> = { index: trials.length, patch, ok: false, findings: [] }
      try {
        face.set(before)
        face.set(patch)
        const result = report(face)
        trial.findings = result.findings
        if (result.ok) {
          trial.ok = true
          trial.preset = face.preset()
          accepted.push(trial.preset)
        }
      } catch (e) {
        trial.error = e instanceof Error ? e.message : String(e)
      } finally {
        face.prune()
      }
      trials.push(trial)
      if (accepted.length >= take) break
    }
  } finally {
    face.set(before)
    face.prune()
  }
  return { trials, accepted }
}
/** Search a finite set of intermediate edits from a target back toward a
 * known-good design. No monotonicity assumption about the lint rules. */
export function approach<S extends Schema>(face: Family<S>, target: Patch<S>, options: Policy, steps = 8) {
  if (!Number.isInteger(steps) || steps < 1 || steps > 1000) throw Error('Use between 1 and 1000 steps')
  const base = face.values
  try {
    face.set(target)
  } finally {
    face.set(base)
  }
  const candidates: Patch<S>[] = [target]
  const seen = new Set([JSON.stringify(target)])
  for (let i = steps - 1; i >= 0; i--) {
    const patch: Record<string, number> = {}
    for (const [key, value] of Object.entries(target)) {
      const { step, min, max } = face.controls[key]
      const raw = base[key] + Math.round((((value as number) - base[key]) * i) / steps / step) * step
      patch[key] = i === 0 ? base[key] : Math.max(min, Math.min(max, +raw.toFixed(9)))
    }
    const tag = JSON.stringify(patch)
    if (!seen.has(tag)) {
      candidates.push(patch as Patch<S>)
      seen.add(tag)
    }
  }
  const { trials, accepted } = screen(face, options, candidates, 1)
  return { trials, setting: accepted[0] as Preset<S> | undefined }
}
