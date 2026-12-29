import { type Glyph, type Family, type Schema } from './family.js'
import { finite } from './geometry.js'
import { coverage } from './coverage.js'
import { type Operations, area } from './boolean.js'
import { finding, round, metricRound, type Finding } from './metrics.js'

export type SpacingLimit = { minimum: number; gap: number; y: number; required: number }
export type SpacingPolicy = (a: Glyph, b: Glyph, left: string, right: string) => SpacingLimit | undefined
/** A conservative spacing floor, independent of the designer's kerning.
 * No adjustment is made when the authored pair already clears the floor. */
export function clearance(minimum = 16, step = 8, except?: (a: string, b: string) => boolean): SpacingPolicy {
  if (finite(minimum) < 0 || finite(step) < 1 || step > 1000)
    throw Error('Use nonnegative clearance and a band height in [1,1000]')
  const cache = new WeakMap<Glyph, ReturnType<typeof coverage>>()
  function rows(g: Glyph) {
    if (!cache.has(g)) cache.set(g, coverage(g.layers, step))
    return cache.get(g)!
  }
  return (a, b, left, right) => {
    if (!a.bounds || !b.bounds || except?.(left, right)) return
    const A = rows(a),
      B = rows(b)
    let extent = -Infinity,
      y = 0
    for (const [i, l] of A) {
      const r = B.get(i)
      if (r && l.r - r.l > extent) {
        extent = l.r - r.l
        y = (i + 0.5) * step
      }
    }
    if (!Number.isFinite(extent)) return
    const gap = a.advance - extent
    const required = Math.ceil(minimum + extent - Math.min(a.advance, metricRound(a.advance)) - 1e-6)
    return { minimum, gap, y, required }
  }
}
export type PairAudit = {
  checked: number
  candidates: number
  findings: (Finding & { left: string; right: string })[]
}
/** Independent exact filled intersection check, with bounding-box pruning. */
export function collisions<S extends Schema>(
  face: Family<S>,
  ops: Operations,
  except?: (a: string, b: string) => boolean,
): PairAudit {
  const result: PairAudit = { checked: 0, candidates: 0, findings: [] }
  const keys = face.keys
  for (const left of keys) {
    const a = face.get(left),
      A = a.bounds
    for (const right of keys) {
      if (except?.(left, right)) continue
      result.checked++
      const b = face.get(right),
        B = b.bounds
      if (!A || !B || A.top <= B.bottom || B.top <= A.bottom) continue
      const start = a.advance + face.pair(left, right)
      if (A.right <= start + B.left || A.left >= start + B.right) continue
      result.candidates++
      const l = ops.outline(a),
        r = ops.outline(b)
      if (!l || !r) continue
      const hit = ops.intersect(l, r.translate(start, 0))
      if (!hit) continue
      const shared = hit.contours.reduce((v, c) => v + area(c), 0)
      if (shared > 0.001)
        result.findings.push({
          left,
          right,
          ...finding(
            'pair_collision',
            hit.start,
            0,
            'Unexpected overlap after kerning.',
            { area: round(shared, 4), offset: round(start) },
            'error',
          ),
        })
    }
  }
  return result
}
