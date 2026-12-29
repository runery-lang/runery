/** Deterministic, bounded search near an artist's proposal. No pixel comparisons. */
import type { Family, Schema, Patch, Preset } from './family.js'
import { auditor } from './lint.js'
import { reviewer, type Issue, type Policy } from './review.js'

type State = { choice: number[]; cost: number; order: number }
class Frontier {
  q: State[] = []
  before(a: State, b: State) {
    return a.cost < b.cost || (a.cost === b.cost && a.order < b.order)
  }
  add(s: State) {
    let i = this.q.length
    this.q.push(s)
    while (i) {
      const p = (i - 1) >> 1
      if (!this.before(s, this.q[p])) break
      this.q[i] = this.q[p]
      i = p
    }
    this.q[i] = s
  }
  next() {
    const item = this.q[0],
      end = this.q.pop()!
    if (this.q.length) {
      let i = 0
      while (i * 2 + 1 < this.q.length) {
        let j = i * 2 + 1
        if (j + 1 < this.q.length && this.before(this.q[j + 1], this.q[j])) j++
        if (!this.before(this.q[j], end)) break
        this.q[i] = this.q[j]
        i = j
      }
      this.q[i] = end
    }
    return item
  }
}

export interface SearchOptions {
  /** Levels along the line from the requested value back to the known design. */
  steps?: number
  /** Maximum number of candidate states, including the requested setting. */
  budget?: number
  /** Exact values in the request that may never move. */
  locked?: readonly string[]
}
export type Suggestion<S extends Schema> = {
  preset?: Preset<S>
  tested: number
  glyphChecks: number
  completeChecks: number
  cause?: Issue | string
  changes: { control: string; requested: number; suggested: number }[]
}
/** Search the controls used by failing glyphs. Return an explicit proposal,
 * never a silent edit. Every accepted candidate passes the full policy again.
 * Branch changes, external contracts and the budget can limit completeness.
 */
export function suggest<S extends Schema>(
  face: Family<S>,
  target: Patch<S>,
  options: Policy,
  settings: SearchOptions = {},
): Suggestion<S> {
  const base = face.values
  const directions = Object.keys(target).filter((k) => target[k] !== base[k]).length
  const { steps = directions <= 1 ? 14 : directions === 2 ? 6 : 3, budget = 150, locked = [] } = settings
  if (
    !Number.isInteger(steps) ||
    steps < 1 ||
    steps > 64 ||
    !Number.isInteger(budget) ||
    budget < 1 ||
    budget > 100000
  )
    throw Error('Use 1–64 steps and a search budget of 1–100000 candidates')
  const movable = Object.keys(target)
    .sort()
    .filter((k) => target[k] !== base[k] && !locked.includes(k))
  for (const k of locked) if (!Object.hasOwn(face.controls, k)) throw Error('Unknown locked control ' + k)
  const full = reviewer(options),
    audit = auditor(options)
  const result: Suggestion<S> = { tested: 0, glyphChecks: 0, completeChecks: 0, changes: [] }
  const block = new Set(options.block),
    advisory = new Set(options.advisory)
  const blocking = (h: Issue) =>
    h.severity === 'error' ||
    block.has(h.rule) ||
    (!!options.strict && h.severity === 'warning' && !advisory.has(h.rule))
  const failed = new Set<string>()
  const keys = new Set(face.keys)
  const queue = new Frontier(),
    seen = new Set<string>()
  let order = 0
  try {
    face.set(target)
    const requested = face.values
    const levels = movable.map((k) => {
      const a = requested[k],
        b = base[k],
        step = face.controls[k].step
      const list = new Set([a])
      for (let j = 1; j < steps; j++) {
        const v = a + Math.round(((b - a) * j) / steps / step) * step
        if (v < Math.max(a, b) && v > Math.min(a, b)) list.add(+v.toFixed(10))
      }
      list.add(b)
      return [...list]
    })
    const costs = movable.map((k, i) => {
      const c = face.controls[k]
      const range = Number.isFinite(c.max - c.min)
        ? c.max - c.min
        : Math.max(Math.abs(requested[k] - base[k]), 1)
      return levels[i].map((x) => ((x - requested[k]) / range) ** 2)
    })
    function enqueue(choice: number[]) {
      const key = choice.join(',')
      if (seen.has(key)) return
      seen.add(key)
      const cost = choice.reduce((n, c, j) => n + costs[j][c], 0)
      queue.add({ choice, cost, order: order++ })
    }
    enqueue(movable.map(() => 0))
    while (queue.q.length && result.tested < budget) {
      const { choice } = queue.next()
      result.tested++
      const remaining = movable.map((_, i) => i).filter((i) => choice[i] + 1 < levels[i].length)
      const patch = Object.fromEntries(movable.map((k, i) => [k, levels[i][choice[i]]])) as Patch<S>
      face.set(patch)
      const supports = new Map<string, number[]>()
      let issues: Issue[] = []
      try {
        // Reject familiar failures cheaply. An untested setting must pass every
        // glyph and pair check, even when a previously blocking glyph now passes.
        if (failed.size) {
          const partial = audit(face, failed)
          result.glyphChecks += partial.checked
          issues = partial.findings.filter(blocking)
        }
        if (!issues.length) {
          const report = full(face)
          result.completeChecks++
          result.glyphChecks += report.checked
          if (report.ok) {
            result.preset = face.preset()
            result.changes = movable
              .filter((k) => face.values[k] !== requested[k])
              .map((k) => ({
                control: k,
                requested: requested[k],
                suggested: face.values[k],
              }))
            return result
          }
          issues = report.findings.filter(blocking)
        }
      } catch (e) {
        result.cause ??= e instanceof Error ? e.message : String(e)
      }
      for (const h of issues) {
        result.cause ??= h
        if (!keys.has(h.key) || supports.has(h.key)) continue
        failed.add(h.key)
        const controls = face.explain(h.key).controls
        const available = remaining.filter((i) => controls.includes(movable[i]))
        if (available.length) supports.set(h.key, available)
      }
      // Choose the smallest conflict set. Try one step back in each of its
      // controls. If the problem is global, use all unlocked directions.
      const directions = [...supports.values()].sort((a, b) => a.length - b.length)[0] ?? remaining
      for (const i of directions) {
        const child = choice.slice()
        child[i]++
        enqueue(child)
      }
      face.prune()
    }
    return result
  } finally {
    face.set(base)
    face.prune()
  }
}
