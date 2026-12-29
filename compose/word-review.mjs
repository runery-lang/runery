import { layout, section } from '../dist/index.js'
import { stemRails } from './repetition.mjs'
import { scriptWordReview } from './script-join.mjs'
import { outlineReview } from './outline-review.mjs'
import { unevenBend } from './fairness.mjs'
import { ampFairness } from './amp-fair.mjs'

// Independent readback from placed ink. Only compare pairs with measured
// stems, so open diagonals and spaces don't define the reference rhythm.
export function wordReview(d, word) {
  const { x, thick } = d.settings,
    observations = [],
    curves = {},
    widths = {},
    gaps = []
  const rows = new Map()
  const items = layout(d.font, word).items
  observations.push(...scriptWordReview(d, items))
  for (const { key, glyph } of items) {
    if (rows.has(key)) continue
    const rails = stemRails(glyph, x, thick)
    if (rails.length) {
      widths[key] = rails.filter((_, i) => i % 2).map((r, i) => r - rails[2 * i])
      for (const width of new Set(widths[key]))
        if (Math.abs(width - thick) > 0.1 * thick)
          observations.push({ rule: 'stem_weight', key, width, target: thick })
    }
    const samples = []
    if (rails.length)
      for (let i = 0; i < 64; i++) {
        const ink = glyph.layers.flatMap((s) => section(s, [0, ((i + 0.5) * x) / 64]).ink)
        samples.push(
          ink.length ? [Math.min(...ink.map((p) => p[0])), Math.max(...ink.map((p) => p[1]))] : null,
        )
      }
    rows.set(key, samples)
    for (const hit of d.penWobbles?.(key) ?? [])
      observations.push({rule:'stroke_wobble',key,...hit})
    const jumps = d.joinJumps(key) ?? []
    // Leave more style-sensitive kink and curvature thresholds to the
    // opt-in outline audit. Sheet reports locations, never repair paths.
    for (const shape of glyph.layers) {
      for (const { rule, at, peak, gap, offset } of outlineReview(shape)) {
        if (['broken_stroke', 'rail_step', 'bent_rail', 'displaced_knot', 'clipped_join'].includes(rule))
          observations.push({ key, rule, at, excess: peak ?? gap ?? offset ?? 0 })
      }
    }
    const reports = glyph.layers.map((s) => ampFairness(s, { review: true }))
    const runs = reports.flatMap(r => r.runs)
    for (const hit of reports.flatMap(r => r.brackets)) observations.push({ key, ...hit })
    curves[key] = { jumps, runs }
    // Dimensionless jump relative to stroke width. Suppress corners in
    // joinJumps, and report only the largest discontinuity for each glyph.
    const worst = jumps.reduce((a, b) => (a.delta > b.delta ? a : b), { delta: 0 })
    if ((worst.delta * thick) / 1000 > 0.25) observations.push({ rule: 'curvature_jump', key, ...worst })
    for (const r of runs) {
      for (const hit of r.reversals) observations.push({ key, ...hit })
      const dips = r.extrema.filter(unevenBend)
      if (dips.length)
        observations.push({
          rule: 'uneven_bend',
          key,
          at: r.start,
          dips: dips.length,
          drop: Math.max(...dips.map((t) => t.drop)),
          scales: Math.max(...dips.map((t) => t.support)),
        })
    }
  }
  for (let i = 1; i < items.length; i++) {
    const a = items[i - 1],
      b = items[i],
      left = rows.get(a.key),
      right = rows.get(b.key)
    if (!left.length || !right.length) continue
    const widths = left.flatMap((q, j) => (q && right[j] ? [b.x - a.x + right[j][0] - q[1]] : []))
    if (widths.length < 48) continue
    const mean = widths.reduce((s, v) => s + v, 0) / widths.length
    const deviation = Math.sqrt(widths.reduce((s, v) => s + (v - mean) ** 2, 0) / widths.length)
    gaps.push({ pair: a.key + b.key, mean, deviation })
  }
  if (gaps.length >= 3) {
    const sorted = gaps.map((g) => g.mean).sort((a, b) => a - b)
    const median = (sorted[Math.floor((sorted.length - 1) / 2)] + sorted[Math.floor(sorted.length / 2)]) / 2
    for (const g of gaps)
      if (Math.abs(g.mean - median) > 0.03 * x) observations.push({ rule: 'white_space', ...g, median })
  }
  // Group by likely editable source, retaining every individual measurement.
  const counters = Object.fromEntries([...rows.keys()].map((k) => [k, d.counters(k)]))
  const groups = new Map()
  for (const observation of observations) {
    const { rule, key, at } = observation
    const from = observation.from ?? (key && at && d.origin(key, at, rule === 'curvature_jump')?.from)
    const id = JSON.stringify([rule, from ?? key ?? observation.pair])
    const group = groups.get(id) ?? { rule, from, keys: new Set(), samples: [] }
    if (key) group.keys.add(key)
    group.samples.push(observation)
    groups.set(id, group)
  }
  const review = [...groups.values()].map(({ rule, from, keys, samples }) => {
    const score = (o) => o.excess ?? o.delta ?? o.drop ?? Math.abs((o.width ?? o.mean) - (o.target ?? o.median))
    const peak = samples.reduce((a, b) => (score(a) >= score(b) ? a : b))
    return {
      ...peak,
      from,
      keys: [...keys],
      count: samples.length,
      scope: keys.size > 1 ? 'shared' : 'local',
    }
  })
  return {
    observations: review,
    rawObservations: observations,
    counters,
    curves,
    widths,
    gaps,
    rhythm: d.stemRhythm(word),
  }
}
