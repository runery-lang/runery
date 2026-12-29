import { Glyph, type Family, type Schema, type Preset, type FairSettings } from './family.js'
import { type Point, type Edge, Shape, at, curvature, finite, distance } from './geometry.js'
import { type Operations } from './boolean.js'
import { inspect, type Report, type Expectations, type Finding } from './lint.js'
import { round, roots } from './metrics.js'

export interface FairOptions {
  /** Maximum displacement at a fixed parameter t in 1000-unit coordinates. */
  limit?: number
  /** Maximum number of full glyph inspections, after the initial reading. */
  budget?: number
  expect?: Expectations
}
export type Change = { layer: number; contour: number; edge: number; handle: 1 | 2; delta: number }
export interface FairResult {
  glyph: Glyph
  changes: Change[]
  bound: number
  tested: number
  /** Milliseconds spent on this glyph. */
  ms: number
  /** Why warnings remain. Absent when nothing was wrong or everything was fixed. */
  stopped?: 'not repairable' | 'out of reach' | 'too many' | 'no better move' | 'budget'
  before: Report
  after: Report
}
type Handle = Change & { length: number; rank: number; tag: string }
const optical = new Set(['curve_reversal', 'curve_step', 'curve_flat_spot', 'curve_sweep'])
const identity = (c: Change) => [c.layer, c.contour, c.edge, c.handle].join('/')
function handles(g: Glyph, h: Finding): Handle[] {
  const result: Handle[] = []
  g.layers.forEach((s, layer) =>
    s.contours.forEach((c, contour) =>
      c.edges.forEach((e, edge) => {
        if (e.length !== 4) return
        if (
          e.every((p) => Math.abs(p[0] - h.at[0]) > 160) &&
          e.every((p) => p[0] > h.at[0] === e[0][0] > h.at[0])
        )
          return
        let near = Infinity,
          t = 0
        for (let j = 0; j <= 24; j++) {
          const d = distance(h.at, at(e, j / 24))
          if (d < near) {
            t = j / 24
            near = d
          }
        }
        if (near > 132) return
        for (const handle of [1, 2] as const) {
          const length = distance(e[handle], e[handle === 1 ? 0 : 3])
          if (length < 3) continue
          const change = { layer, contour, edge, handle, delta: 0 }
          const rank = near + Math.abs(t - (handle === 1 ? 0.33 : 0.67)) * 25
          result.push({ ...change, length, rank, tag: identity(change) })
        }
      }),
    ),
  )
  return result.sort((a, b) => a.rank - b.rank).slice(0, 8)
}
// Group congruent cubics within a drawing. The six distances are unchanged by
// translation, rotation or reflection. Order from the handle's nearest end,
// so reversed copies of the same edge also move together.
function repeats(g: Glyph) {
  const bySignature = new Map<string, Change[]>(),
    byHandle = new Map<string, Change[]>()
  g.layers.forEach((s, layer) =>
    s.contours.forEach((c, contour) =>
      c.edges.forEach((e, edge) => {
        if (e.length !== 4) return
        for (const handle of [1, 2] as const) {
          const pts = handle === 1 ? e : [...e].reverse()
          const signature = pts
            .flatMap((p, i) => pts.slice(i + 1).map((q) => distance(p, q).toFixed(7)))
            .join('/')
          const group = bySignature.get(signature) ?? []
          const change = { layer, contour, edge, handle, delta: 0 }
          group.push(change)
          bySignature.set(signature, group)
          byHandle.set(identity(change), group)
        }
      }),
    ),
  )
  return byHandle
}
function move(p: Point, q: Point, delta: number): Point {
  if (!delta) return q
  const d = distance(p, q)
  return [q[0] + ((q[0] - p[0]) * delta) / d, q[1] + ((q[1] - p[1]) * delta) / d]
}
function replace(s: Shape, ci: number, ei: number, k: 1 | 2, p: Point) {
  const c = s.contours[ci],
    e = c.edges[ei]
  if (e.length !== 4) throw Error('Expected cubic')
  const edge: Edge = [e[0], k === 1 ? p : e[1], k === 2 ? p : e[2], e[3]]
  const es = [...c.edges]
  es[ei] = edge
  const shapes = s.contours.map((part, i) => Shape.from(i === ci ? es : part.edges, true))
  let result = shapes.length === 1 ? shapes[0] : shapes[0].compound(...shapes.slice(1))
  for (const [name, anchor] of Object.entries(s.anchors)) result = result.anchor(name, ...anchor)
  return result
}
function revise(g: Glyph, original: Glyph, h: Change, amount: number) {
  const { layer, contour, edge, handle } = h,
    e = original.layers[layer].contours[contour].edges[edge]
  if (e.length !== 4) throw Error('Expected a cubic handle')
  const p = move(e[handle === 1 ? 0 : 3], e[handle], amount)
  const layers = [...g.layers]
  layers[layer] = replace(layers[layer], contour, edge, handle, p)
  return new Glyph(g.advance, layers, g.anchors)
}
/** Maximum of the nonnegative cubic envelope with controls [0,a,b,0].
 * Bounds the distance between old and new points for the entire parameter interval. */
export function handleBound(a: number, b: number) {
  a = Math.abs(finite(a))
  b = Math.abs(finite(b))
  const ts = roots(3 * (a - b), 2 * b - 4 * a, a).filter((t) => t > 0 && t < 1)
  if (!ts.length) return 0.75 * Math.max(a, b)
  return Math.max(...ts.map((t) => 3 * (1 - t) * t * ((1 - t) * a + t * b)))
}
function cost(hits: Finding[]) {
  let score = hits.length * 1000
  for (const h of hits) {
    if (h.severity === 'error' || !optical.has(h.rule)) return Infinity
    const e = h.evidence
    if (h.rule === 'curve_sweep') score += Number(e.ratio) + 0.4 * Number(e.excess ?? 0)
    if (h.rule === 'curve_step')
      score += Number(e.contrast) + Math.min(15, Math.abs(Number(e.left) - Number(e.right)) * 40)
    if (h.rule === 'curve_flat_spot') score += Number(e.drop)
    if (h.rule === 'curve_reversal') score += Number(e.departure) / 4
  }
  return score
}
/** Opt-in local fairing inspired by Runery. Only change handle lengths on
 * named optical failures. No knot, tangent, line, anchor or advance moves.
 * Commit only when every original warning is resolved without a regression. */
export function fair(key: string, g: Glyph, ops: Operations, options: FairOptions = {}): FairResult {
  const limit = finite(options.limit ?? 5),
    budget = options.budget ?? 100
  if (limit <= 0 || limit > 16 || !Number.isInteger(budget) || budget < 1 || budget > 2048)
    throw Error('Use a displacement limit in (0,16] and a budget of 1–2048')
  const began = performance.now()
  const evaluate = (v: Glyph) => inspect(key, v, { ops, expect: options.expect })
  const before = evaluate(g)
  const result: FairResult = { glyph: g, before, after: before, changes: [], bound: 0, tested: 0, ms: 0 }
  const stop = (stopped?: FairResult['stopped']) => {
    result.ms = performance.now() - began
    if (stopped) result.stopped = stopped
    return result
  }
  if (!before.findings.length) return stop()
  if (!Number.isFinite(cost(before.findings))) return stop('not repairable')
  // A repair is kept only if it clears every warning, so one with no handle near it settles the matter.
  if (before.findings.some((h) => !handles(g, h).length)) return stop('out of reach')
  let best = { g, r: before, score: cost(before.findings) }
  const changes = new Map<string, Change>(),
    groups = repeats(g)
  // A single handle has maximum Bernstein weight 4/9. When two move
  // on the same segment, also bound their combined effect on the whole curve.
  const maxDelta = (limit * 9) / 4
  const scales = [...new Set([0.5, 1, 2, 3.5, 5.5, 8, 12, 16, 22, 28, maxDelta].filter((v) => v <= maxDelta))]
  // Each round clears one or two warnings at most. With three or more left and nothing
  // better found in a third of the budget, the rest of it would not clear them all.
  const hopeless = (winner?: typeof best) =>
    best.r.findings.length > 2 &&
    result.tested >= budget / 3 &&
    (winner?.score ?? best.score) > best.score * 0.9
  while (best.score > 0 && result.tested < budget) {
    let winner: typeof best | undefined, edit: Change[] | undefined
    const seen = new Set<string>()
    const controls = best.r.findings
      .flatMap((h) => handles(g, h))
      .sort((a, b) => a.rank - b.rank)
      .filter((h) => {
        if (seen.has(h.tag)) return false
        for (const c of groups.get(h.tag)!) seen.add(identity(c))
        return true
      })
    const nextStage = () =>
      Boolean(
        winner &&
        (winner.r.findings.length < best.r.findings.length ||
          best.r.findings.some(
            (h) => h.rule === 'curve_sweep' && winner!.r.findings.every((k) => distance(h.at, k.at) > 152),
          )),
      )
    for (const step of scales) {
      for (const h of controls) {
        const old = changes.get(h.tag)?.delta ?? 0
        for (const sign of [-1, 1]) {
          const delta = old + sign * step
          if (Math.abs(delta) > maxDelta + 1e-9 || Math.abs(delta) > h.length * 0.3) continue
          // A reported join cannot escape the curvature check by crossing the
          // minimum handle-length threshold in that check.
          if (h.length >= 16 && h.length + delta < 16) continue
          const group = groups.get(h.tag)!
          if (
            group.some((c) => {
              const key = identity({ ...c, handle: c.handle === 1 ? 2 : 1 })
              const other = groups.get(key) === group ? delta : (changes.get(key)?.delta ?? 0)
              return handleBound(delta, other) > limit + 1e-9
            })
          )
            continue
          if (hopeless(winner)) return stop('too many')
          if (result.tested >= budget) break
          result.tested++
          const v = group.reduce((draw, c) => revise(draw, g, c, delta), best.g)
          // A longer handle must not push the far end of a bracket into a
          // reverse bend. A near-hidden flip can become a tiny line at export.
          if (
            group.some(({ layer, contour, edge, handle }) => {
              const t = handle === 1 ? 1 : 0
              return (
                curvature(g.layers[layer].contours[contour].edges[edge], t) *
                  curvature(v.layers[layer].contours[contour].edges[edge], t) <
                0
              )
            })
          )
            continue
          const r = evaluate(v)
          if (
            r.bodies !== before.bodies ||
            r.counters !== before.counters ||
            Math.abs(r.ink! - before.ink!) > Math.max(1, before.ink! * 0.015)
          )
            continue
          const score = cost(r.findings)
          if (score >= (winner?.score ?? best.score) - 0.001) continue
          winner = { g: v, r, score }
          edit = group.map((c) => ({ ...c, delta }))
          if (!score) break
        }
        if (winner?.score === 0 || result.tested >= budget) break
      }
      if (nextStage() || result.tested >= budget) break
    }
    if (!winner || !edit) break
    for (const c of edit) changes.set(identity(c), c)
    best = winner
  }
  if (best.score === 0) {
    result.glyph = best.g
    result.after = best.r
    result.changes = [...changes.values()].filter((c) => Math.abs(c.delta) > 1e-6)
    result.bound = Math.max(
      0,
      ...result.changes.map((c) =>
        handleBound(c.delta, changes.get(identity({ ...c, handle: c.handle === 1 ? 2 : 1 }))?.delta ?? 0),
      ),
    )
    return stop()
  }
  return stop(result.tested >= budget ? 'budget' : 'no better move')
}
/** Attach with font.finish(pass). Calling font.finish() removes the pass. */
export function fairing(ops: Operations, options: Omit<FairOptions, 'expect'> = {}) {
  const settings: FairSettings = Object.freeze({
    kind: 'fair',
    limit: options.limit ?? 5,
    budget: options.budget ?? 100,
  })
  if (
    finite(settings.limit) <= 0 ||
    settings.limit > 16 ||
    !Number.isInteger(settings.budget) ||
    settings.budget < 1 ||
    settings.budget > 2048
  )
    throw Error('Use a displacement limit in (0,16] and a budget of 1–2048')
  const records = new WeakMap<Glyph, FairResult>()
  const apply = (key: string, g: Glyph) => {
    const result = fair(key, g, ops, settings)
    records.set(result.glyph, result)
    return result.glyph
  }
  function describe(g: Glyph) {
    const r = records.get(g)
    return (
      r && {
        bound: round(r.bound, 6),
        tested: r.tested,
        ...(r.stopped && { stopped: r.stopped }),
        changes: r.changes,
        original: r.before.findings.map((h) => h.rule),
      }
    )
  }
  return Object.assign(apply, { describe, settings })
}

/** Restore parameters and the optional built-in finishing recipe from a file.
 * Use with a fresh family or a family configured only by this function. */
export function restore<S extends Schema>(face: Family<S>, preset: Preset<S>, ops: Operations) {
  const saved = preset?.finish
  if (
    saved !== undefined &&
    (saved?.kind !== 'fair' || typeof saved.limit !== 'number' || typeof saved.budget !== 'number')
  )
    throw Error('Invalid handle pass in preset')
  const pass = saved ? fairing(ops, saved) : undefined
  // Validate parameters before changing the current finishing function.
  face.load({ ...preset, finish: undefined })
  face.finish(pass)
  return pass
}
