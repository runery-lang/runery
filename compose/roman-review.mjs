import { figureFit } from './octavo.mjs'
// Measurements are specific to the upright Roman foundation at its native
// x-height of 490. Inspect the union of the final ink. A clipped serif, for
// example, can look correct when inspected as an isolated component.
import { section } from '../dist/index.js'
import { ops } from '../scripts/runtime.mjs'
import { romanDefaults, romanLip } from './roman-variation.mjs'
import { proportion } from './vertical-metrics.mjs'

const row = (shape, y) => section(shape, [0, y]).ink
const column = (shape, x) => section(shape, [x, 0], [0, 1]).ink
const width = (interval) => (interval ? interval[1] - interval[0] : 0)
const round = (n) => Math.round(n * 100) / 100

// A bevel runs from a short flat at the outer rail directly into a
// bowl curve. The two notch tips can be on opposite sides of the counter
// wall. Measure the diagonal and the opposite shoulder at their actual
// vertices, since no single vertical line passes through both openings.
function bevelMetrics(spur) {
  const edges = spur.contours.find(c => c.edges.some(e => e[0][1] < 0))?.edges
  if (!edges) return
  for (let i = 0; i < edges.length; i++) {
    const [a,b] = edges[i]
    if (edges[i].length !== 2 || Math.max(a[1],b[1]) > 15) continue
    for (const dir of [-1,1]) {
      const edge = n => edges[(i + dir*n + edges.length) % edges.length]
      if (edge(-1).length !== 2 || edge(1).length !== 2 || edge(2).length !== 4) continue
      const [outer, end] = dir === 1 ? [a,b] : [b,a]
      const tip = edge(1).at(dir === 1 ? -1 : 0)
      if (end[0] <= outer[0] || tip[0] <= end[0] || tip[1] <= end[1]) continue
      const rail = edges.find(e => e.length === 2 && e.some(([x,y]) =>
        x > outer[0] && y > 245 && y < 465) && e.some(([,y]) => y > 600))
      if (!rail) continue
      const shoulder = Math.min(...rail.map(p => p[1]))
      const depth = Math.hypot(tip[0] - outer[0], tip[1] - Math.min(...edges.map(e => e[0][1])))
      const crest = Math.max(...edges.map(e => e[0][1]).filter(y => y < 550))
      return { notch: Math.min(depth, crest - shoulder), rise: (tip[1] - end[1]) * .22 }
    }
  }
}

export function reviewRoman(L, values = {}) {
  const axes = { ...romanDefaults, ...values }
  const slope = Math.tan((axes.slant * Math.PI) / 180)
  const inverse = [1 / axes.width, 0, -slope / axes.width, 1, 0, 0]
  const findings = []
  const measurements = {}
  const thin = L.settings.thin
  function check(key, rule, value, min, max = Infinity) {
    const evidence = { actual: Number.isFinite(value) ? round(value) : null, min: round(min) }
    if (Number.isFinite(max)) evidence.max = round(max)
    ;(measurements[key] ??= {})[rule] = evidence
    if (!Number.isFinite(value) || value < min || value > max)
      findings.push({ key, rule, severity: 'error', evidence })
  }

  for (const key of 'abdghilmnpqrsuþCGSU369') {
    if (!L.font.keys.includes(key)) continue
    const final = ops.outline(L.font.get(key))
    if (!final) {
      findings.push({ key, rule: 'missing_ink', severity: 'error', evidence: {} })
      continue
    }
    // Take the measurements in native coordinates after union and fit,
    // so a condensed face has the same clearance requirements.
    let upright = axes.width === 1 && !slope ? final : final.transform(inverse)
    if (axes.figureForm && /[0-9]/.test(key)) {
      const { x, y, drop } = figureFit(key, axes)
      upright = upright.translate(0,drop).scale(1/x,1/y)
    }
    const raw = proportion(key, upright, axes, romanDefaults)
    const single = (key === 'a' && axes.aForm === 'single') || (key === 'g' && axes.gForm === 'single')
    if (single || 'bdpqþ'.includes(key)) {
      const bowl = single || 'dq'.includes(key) ? raw.scale(-1, 1) : raw
      const edge = row(bowl, 244)[0]?.[1]
      if (edge === undefined) {
        check(key, 'missing_bowl_stem', 0, 1)
        continue
      }
      const ink = (offset) => column(bowl, edge + offset).filter(([lo, hi]) => hi > -12 && lo < 500)
      const join = ink(2)
      const spur = single || key === 'q' ? bowl.scale(1, -1).translate(0, 490) : bowl
      const bevel = 'bq'.includes(key) ? bevelMetrics(spur) : undefined
      check(key, 'shallow_bowl_notch', bevel?.notch ?? Math.min(join[0]?.[0], 490 - join[1]?.[1]), 80)
      let thinnest = Infinity
      for (let i = 35; i <= 145; i += 10) {
        const spans = ink(i)
        thinnest = Math.min(thinnest, spans.length === 2 ? Math.min(...spans.map(width)) : 0)
      }
      check(key, 'thin_bowl_entry', thinnest, thin * 0.7)
      if (single || 'bq'.includes(key)) {
        // Rotate the q cut to the baseline. The surface must rise through
        // the last third of the post rather than bottom out on a rectangle.
        const stem = row(spur, 244)[0]
        const cut = (at) => column(spur, edge - at * width(stem))[0]?.[0]
        check(key, 'stepped_spur', bevel?.rise ?? cut(0.1) - cut(0.32), 7)
      }
    }
    if ('hilmnpr'.includes(key)) {
      const head = row(raw, 'hl'.includes(key) ? 709 : 478)[0]?.[0]
      const lip = romanLip(key === 'r' ? Math.round(thin * 1.26) : thin, values.cup ?? 0, axes)
      const foot = row(raw, (key === 'p' ? -213 : 0) + Math.min(10, lip * 0.6))[0]?.[0]
      const upper = head === undefined ? 0 : width(column(raw, head + 1).at(-1))
      const lower = foot === undefined ? 0 : width(column(raw, foot + 1)[0])
      check(key, 'flag_weight_ratio', lower ? upper / lower : 0, 0.7, 1.05)
      // A post beside a shoulder has less room for its inside foot.
      if (!'hmn'.includes(key)) {
        const stem = row(raw, 180)[0]?.[0]
        check(key, 'free_foot_reach', (stem - foot) / (stem - head), 1)
      }
    }
    if (key === 'r') {
      const x = row(raw, 180)[0]?.[1]
      const inside = x === undefined ? 0 : column(raw, x + 2).at(-1)?.[0]
      check(key, 'arm_join_height', inside, 210, 305)
    }
    if (key === 'a' && !single) {
      check(key, 'short_foot_return', column(raw, raw.bounds.right - 4)[0]?.[1], 66)
    }
    if (key === 'u' && axes.uForm !== 'round') {
      // Both raised flags and the reversed heel use the same part.
      // Measure their exposed edges independently after merging the post.
      const flags = row(raw, 478)
      const heel = row(raw, 12).at(-1)?.[1]
      const heights = flags.map(([x]) => width(column(raw, x + 1).at(-1)))
      if (heel !== undefined) heights.push(width(column(raw, heel - 1)[0]))
      const lip = romanLip(thin, values.cup ?? 0, axes)
      check(key, 'return_flag_weight', heights.length === 3 ? Math.min(...heights) / lip : 0, 0.75, 1.1)
      const opening = (y) => {
        const runs = row(raw, y)
        return runs.length < 2 ? 0 : runs[1][0] - runs[0][1]
      }
      const span = opening(340)
      check(key, 'counter_turn_ratio', span ? opening(80) / span : 0, 0.61)
      // A tangent can be perfect while the thin stroke beside it nearly
      // disappears. Sample the separated return before it joins the stem.
      const returns = []
      for (let y = 65; y <= 145; y += 5) {
        const runs = row(raw, y)
        if (runs.length === 3) returns.push(width(runs[1]))
      }
      check(key, 'thin_counter_return', returns.length ? Math.min(...returns) : 0, thin * 0.5)
    }
    if (key === 'g' && single) {
      const hook = column(raw, (raw.bounds.left + raw.bounds.right) / 2)[0]
      check(key, 'single_storey_turn', hook && hook[0] < -200 ? width(hook) : 0, thin * 0.75, thin * 1.4)
    }
    if (key === 'g' && !single) {
      const ear = row(raw, 432)
      check(key, 'crowded_ear', ear.length === 3 ? ear[2][0] - ear[1][1] : 0, 50)
    }
    if ('sSCG'.includes(key)) {
      const edge = (y) => row(raw, y).at(-1)?.[1]
      const low = key === 's' ? 355 : 515
      const high = key === 's' ? 445 : 660
      check(key, 'end_face_drift', Math.abs(edge(low) - edge(high)), 0, 1)
    }
    if (key === 'U') {
      // The right stem is intentionally thin. Compare only the floor with
      // the hairline setting, so a display cut can keep its high contrast.
      const stems = row(raw, 400)
      const mid = stems.length === 2 ? (stems[0][1] + stems[1][0]) / 2 : null
      check(key, 'turn_weight', mid === null ? 0 : width(column(raw, mid)[0]), thin * 0.9, thin * 1.5)
    }
    if (key === '3') {
      const { left, right } = raw.bounds
      let waist = right
      for (let y = 357; y <= 397; y += 2) waist = Math.min(waist, row(raw, y).at(-1)?.[1] ?? left)
      check(key, 'waist_reach', (waist - left) / (right - left), 0.57)
      // The vertical just past the notch intersects both inner strokes
      // and both outer arcs. Do not compare the heavier outer arcs.
      const strokes = column(raw, waist + 3)
      check(key, 'waist_balance', strokes.length === 4 ? width(strokes[1]) / width(strokes[2]) : 0, 0.75, 1.25)
    }
    if ('69'.includes(key)) {
      const six = key === '9' ? raw.scale(-1, -1).translate(0, 700) : raw
      const runs = column(six, six.bounds.right - 30)
      const end = runs.at(-1)
      check(key, 'missing_turned_terminal', end && end[0] > 500 ? width(end) : 0, 45)
    }
  }
  return { ok: findings.length === 0, findings, measurements }
}
