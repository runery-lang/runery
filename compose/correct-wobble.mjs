// A bounded edit to an isolated, nearly straight sweep. All positions used
// for detection and acceptance are in the slanted writing plane.
import { section, glyph, inspect } from '../dist/index.js'
import { ops } from '../scripts/runtime.mjs'
import { spine } from './pen.mjs'
import { penWobbles, reversals } from './wobble.mjs'
import { ampFairness } from './amp-fair.mjs'
import { pinches, strays } from './weld.mjs'

export function applyMoves(items, moves) {
  return items.map((q, i) => {
    const edits = moves.filter((m) => m.part === i)
    if (!edits.length) return q
    const k = q.k.slice()
    for (const { index, dx, dy } of edits) {
      const [x, y, ...rest] = k[index]
      k[index] = [x + dx, y + dy, ...rest]
    }
    return { ...q, k, pressureAngles: edits[0].pressureAngles }
  })
}

function rate(line) {
  let total = 0
  for (let i = 1; i < line.length; i++)
    total += (line[i].k - line[i - 1].k) ** 2 / (line[i].s - line[i - 1].s)
  return total
}
function widths(line, shape) {
  const values = []
  for (let i = 1; i <= 24; i++) {
    const a = line[Math.round((i * (line.length - 1)) / 25)]
    const interval = section(shape, a.p, [-Math.sin(a.g), Math.cos(a.g)]).ink.find(
      ([l, r]) => l <= 0 && r >= 0,
    )
    if (!interval) return
    values.push(interval[1] - interval[0])
  }
  return values
}
function accept(key, before, after) {
  if (
    !after.clean ||
    after.specks > before.specks ||
    (after.residuals?.length ?? 0) > (before.residuals?.length ?? 0)
  )
    return false
  const a = before.shape,
    b = after.shape,
    g = glyph(1000, b)
  if (a.contours.length !== b.contours.length || strays(g).length || pinches(g).length) return false
  const old = inspect(key, glyph(1000, a), { ops }),
    next = inspect(key, g, { ops })
  if (
    old.bodies !== next.bodies ||
    old.counters !== next.counters ||
    next.findings.some((f) => f.severity !== 'note')
  )
    return false
  // Compare the ink that remains after crossings are welded.
  const x = ampFairness(a),
    y = ampFairness(b)
  const dip = (m) =>
    Math.max(
      0,
      ...m.runs.flatMap((r) =>
        r.extrema.filter((e) => e.kind === 'valley' && e.support >= 2 && e.drop >= 0.25).map((e) => e.drop),
      ),
    )
  return (
    dip(y) <= dip(x) + 0.02 &&
    x.variation.every((v, i) => y.coverage[i] >= x.coverage[i] && y.variation[i] <= v + 0.01)
  )
}

export function correctWobble(key, made, merged, shear, render) {
  const moves = [],
    reports = []
  let current = merged
  for (const [part, { q, shape }] of made.entries()) {
    if (q.fill || q.path || q.cut || q.loop || q.oval !== undefined || q.k.length < 4 || q.k.length > 32)
      continue
    const line = spine(q.k),
      hits = penWobbles(line, shape)
    if (!hits.length) continue
    const report = { part: q.name, before: hits[0], status: 'preserved', reason: 'multiple reversals' }
    reports.push(report)
    if (hits.length !== 1) continue
    const hit = hits[0],
      end = hit.start + hit.span
    report.reason = 'needs exactly two free interior knots'
    const knots = line.filter((a) => Number.isInteger(a.u) && a.s > hit.start && a.s < end)
    // Only an unambiguous pair of free interior knots. Explicit directions
    // and operator-specified landmarks are constraints.
    if (
      knots.length !== 2 ||
      knots.some(({ u }) => !u || u === q.k.length - 1 || Object.keys(q.k[u][3] ?? {}).length)
    )
      continue
    const [a, b] = knots
    const pair = reversals(line).find((p) => p.start === hit.start)
    const normal = [-Math.sin(pair.heading), Math.cos(pair.heading)]
    const axis = Math.abs(normal[0]) >= Math.abs(normal[1]) ? 0 : 1
    const sign = Math.sign(normal[axis] * pair.turns[0])
    const oldWidths = widths(line, shape)
    if (!oldWidths) continue
    report.reason = 'movement budget'
    const limit = Math.min(30, Math.ceil(0.8 * hit.width), Math.floor(0.07 * hit.span))
    const initialRate = rate(line)
    const candidates = []
    const middle = (hit.start + end) / 2
    // Try balanced displacements first. If the turns are asymmetric,
    // let the two knots share the correction unequally.
    const angles = Array.from(
      { length: q.k.length * 2 - 1 },
      (_, i) => line.reduce((a, b) => (Math.abs(a.u - i / 2) <= Math.abs(b.u - i / 2) ? a : b)).g,
    )
    for (const [ratio, tilt] of [
      [1, 0],
      [0.65, 0],
      [1.55, 0],
      [1, 0.4],
      [1, -0.4],
      [1, 0.75],
      [1, -0.75],
    ]) {
      for (let n = 1; n <= limit; n++) {
        const delta = (n * sign) / Math.hypot(1, tilt),
          dx = axis === 0 ? delta : tilt * delta,
          dy = axis === 1 ? delta : tilt * delta
        const edits = [
          { part, index: a.u, dx: dx / Math.max(1, ratio), dy: dy / Math.max(1, ratio) },
          { part, index: b.u, dx: -dx * Math.min(1, ratio), dy: -dy * Math.min(1, ratio) },
        ]
        const deltaInSource = edits.map((m) => ({ ...m, dx: m.dx - shear * m.dy }))
        try {
          const next = spine(
            applyMoves(
              [q],
              edits.map((m) => ({ ...m, part: 0 })),
            )[0].k,
          )
          const remaining = reversals(next).find(
            (p) => p.start < middle && p.end > middle && p.turns.every((t) => Math.abs(t) <= 45),
          )
          // Retain the sign pattern. Losing coverage isn't evidence of a fix.
          if (
            !remaining ||
            remaining.excess > Math.min(10, hit.excess * 0.48) ||
            remaining.excursion > hit.excursion * 0.55 ||
            remaining.turns[0] * pair.turns[0] <= 0 ||
            rate(next) > initialRate
          )
            continue
          const complete = remaining.excess <= 3 && remaining.excursion <= 0.1 * hit.width
          candidates.push({
            remaining,
            n,
            deltaInSource,
            score:
              (complete ? n : 50 + remaining.excess + (remaining.excursion / hit.width) * 10) +
              (ratio === 1 ? 0 : 3) +
              Math.abs(tilt) * 10,
            mode: ratio + ':' + tilt,
          })
        } catch {
          continue
        }
      }
    }
    const ordered = candidates.sort((a, b) => a.score - b.score)
    const distinct = [...new Set(ordered.map((c) => c.mode))].map((m) => ordered.find((c) => c.mode === m))
    for (const { remaining, n, deltaInSource } of distinct) {
      for (const pin of [false, true]) {
        try {
          report.reason = 'geometry or weight guard'
          const change = pin
            ? deltaInSource.map((m, i) => (i ? m : { ...m, pressureAngles: angles }))
            : deltaInSource
          const trial = render([...moves, ...change])
          const candidate = trial.made[part]
          const actual = spine(candidate.q.k)
          if (penWobbles(actual, candidate.shape).length) continue
          const ws = widths(actual, candidate.shape)
          if (!ws || ws.some((w, i) => Math.abs(w - oldWidths[i]) > Math.max(1, oldWidths[i] * 0.06)))
            continue
          report.reason = 'outline guard'
          if (!accept(key, current, trial.merged)) continue
          delete report.reason
          moves.push(...change)
          current = trial.merged
          Object.assign(report, {
            status: 'corrected',
            pinnedPressure: pin,
            movement: n,
            after: { excess: remaining.excess, excursion: remaining.excursion },
          })
          break
        } catch {
          // Discard infeasible trial geometry. The original has already rendered.
        }
      }
      if (report.status === 'corrected') break
    }
  }
  if (reports.length) current.wobble = { moves, reports }
  return current
}
