// Contracts for the upright geometric drawings. Measure the merged, finished ink
// (including clipped or overlaid parts) in its unslanted frame. These tolerances
// describe this design and are intentionally not universal requirements for an e.
import { glyph, inspect, measure, section } from '../dist/index.js'
import { ops } from '../scripts/runtime.mjs'
import { reviewRails, reviewFork, reviewBranches } from './rail-review.mjs'
import { shear } from './latin.mjs'

const round = (n) => Math.round(n * 100) / 100

export function reviewGeometric(L, { serif = 0, cup = 0, aForm, gForm, forkHeight, uForm } = {}) {
  const { x, slant } = L.settings
  const slope = Math.tan((slant * Math.PI) / 180)
  const findings = []
  const measurements = {}
  function fail(key, rule, evidence) {
    findings.push({ key, rule, severity: 'error', evidence })
  }
  function drawing(key, upright = true) {
    if (!L.font.keys.includes(key)) return
    const shape = ops.outline(L.font.get(key))
    if (!shape) {
      fail(key, 'missing_ink', {})
      return
    }
    return upright ? shear(shape, -slope) : shape
  }

  reviewRails({ drawing, cap: L.settings.cap, measurements, fail })
  reviewBranches({ drawing, settings: L.settings, measurements, fail, forkHeight })

  // O carries the same bowl as Q without the crossing tail. Measure the
  // exterior in the writing frame so sidebearings and slant cancel out.
  if (['G', 'O'].every((key) => L.font.keys.includes(key))) {
    const g = drawing('G'),
      o = drawing('O')
    if (g && o) {
      let drift = 0
      for (const t of [0.05, 0.12, 0.2, 0.28]) {
        const edges = (shape) => {
          const { ink } = section(shape, [0, L.settings.cap * t])
          return ink.length ? [ink[0][0] - shape.bounds.left, ink.at(-1)[1] - shape.bounds.left] : []
        }
        const actual = edges(g),
          reference = edges(o)
        if (!actual.length || !reference.length) {
          fail('G', 'missing_bowl', { height: t })
          break
        }
        drift = Math.max(drift, ...actual.map((x, i) => Math.abs(x - reference[i])))
      }
      measurements.G = { maxDrift: round(drift) }
      if (drift > 4) fail('G', 'bowl_mismatch', { actual: round(drift), limit: 4 })
    }
  }
  const e = drawing('e')
  if (e) {
    const report = inspect('e', glyph(0, e), { ops, expect: { height: x, bodies: 1, counters: 1 } })
    for (const f of report.findings)
      if (['bar_step', 'counter_count', 'body_count'].includes(f.rule)) fail('e', f.rule, f.evidence)

    const mid = (e.bounds.left + e.bounds.right) / 2
    const through = section(e, [mid, 0], [0, 1]).ink
    const eye = through.length === 3 ? through[2][0] - through[1][1] : 0
    // From the center below the bar, how tall a horizontal strip can
    // escape to the right? Scan in unit steps, avoiding the bar edge.
    let mouth = 0
    if (through.length === 3) {
      const underside = through[1][0]
      for (let y = underside - 0.5; y > through[0][1]; y--) {
        if (section(e, [mid, y]).ink.some(([, right]) => right > 0)) break
        mouth++
      }
    }
    measurements.e = { eye: round(eye), mouth, counters: report.counters }
    if (eye < 0.12 * x) fail('e', 'small_eye', { actual: round(eye), min: round(0.12 * x) })
    if (mouth < 0.06 * x) fail('e', 'closed_mouth', { actual: mouth, min: round(0.06 * x) })
  }

  // Measure the final angled strokes. Removing shear hides a real weight
  // difference between the rising and falling diagonals.
  const y = drawing('y', false)
  if (y) {
    // Estimate each tangent away from both the fork and the brackets.
    // Horizontal ink spans alone would penalize the steeper diagonal.
    const mid = ([a, b]) => (a + b) / 2
    const height = x * 0.68
    const rows = [-10, 0, 10].map((dy) => section(y, [0, height + dy]).ink)
    const disparity = (a, b) => round((100 * Math.abs(a - b)) / Math.max(a, b))
    if (rows.some((row) => row.length !== 2)) {
      fail('y', 'arm_count', {
        counts: rows.map((row) => row.length),
        expected: 2,
      })
    } else {
      const [left, right] = rows[1].map((span, i) => {
        const slope = (mid(rows[2][i]) - mid(rows[0][i])) / 20
        return round(measure(y, { at: [mid(span), height], direction: [1, -slope] }).width)
      })
      const arms = { left, right, disparity: disparity(left, right) }
      measurements.y = arms
      reviewFork(y, arms, fail)
      if (arms.disparity > 8) fail('y', 'arm_imbalance', { ...arms, limit: 8 })

      if (serif > 0) {
        // Below the deepest point of the cup, both tips of each serif
        // must connect. Measure each entire head independently of its arm.
        const heads = section(y, [0, x - cup - 1]).ink
        if (heads.length !== 2) fail('y', 'serif_count', { actual: heads.length, expected: 2 })
        else {
          const [leftSerif, rightSerif] = heads.map(([a, b]) => round(b - a))
          const ends = {
            leftSerif,
            rightSerif,
            serifDisparity: disparity(leftSerif, rightSerif),
          }
          Object.assign(arms, ends)
          if (ends.serifDisparity > 8) fail('y', 'serif_imbalance', { ...ends, limit: 8 })
        }
      }
    }
  }

  const r = drawing('r')
  if (r) {
    // Isolate the crown from the stem cap, foot and any terminal flare.
    const post = section(r, [0, x * 0.35]).ink
    const [a, b] = post[0] ?? [0, 0]
    const underside = (t) => section(r, [b + t * (r.bounds.right - b), 0], [0, 1]).ink.at(-1)
    // The two horizontal extrema of an oblique arch need not lie over
    // one another. Follow the underside until its first crest. A round
    // terminal can reach its lowest point well before the outer fifth.
    const shoulderCuts = Array.from({length:39},(_,i)=>underside(.23+.02*i)).filter(Boolean)
    if (post.length !== 1 || !shoulderCuts.length) fail('r', 'missing_shoulder', {})
    else {
      const top = Math.max(...shoulderCuts.map(([,high])=>high))
      const outer = shoulderCuts.findIndex(([,high])=>high===top)
      const inner = shoulderCuts.findIndex(([low],i)=>i>0 && i<shoulderCuts.length-1 &&
        shoulderCuts[i-1][0] <= low && shoulderCuts[i+1][0] <= low)
      const peak = inner < 0 ? outer : inner
      const bottom = shoulderCuts[peak][0]
      const shoulder = round(top - bottom)
      const overshoot = round(top - x)
      measurements.r = { stem: round(b - a), shoulder, overshoot }
      // Only count the portion beyond the counter. This excludes the
      // curve leading up from the stem, even on a short narrow shoulder.
      if (serif > 0) {
        const tips = shoulderCuts.slice(peak+1)
        const drop = round(Math.max(0, ...tips.map(([low]) => bottom - low)))
        measurements.r.terminalDrop = drop
        if (drop < 0.2 * serif)
          fail('r', 'r_terminal_flare', {
            actual: drop,
            min: round(0.2 * serif),
          })
      }
      if (Math.abs(overshoot - 10) > 5)
        fail('r', 'r_shoulder_height', {
          actual: overshoot,
          expected: 10,
          tolerance: 5,
        })
      if (Math.abs(shoulder / L.settings.thin - 1) > 0.12)
        fail('r', 'r_shoulder_weight', {
          actual: shoulder,
          expected: L.settings.thin,
          tolerancePercent: 12,
        })
    }
  }

  // Each stem must lead to one connected foot. Below the cup's center we
  // expect just the two tips, with no central stub from an overlapping post.
  if (serif > 0) {
    for (const [key, stems] of Object.entries({ I: 1, H: 2, n: 2, m: 3 })) {
      const shape = drawing(key)
      if (!shape) continue
      if (Math.abs(shape.bounds.bottom) > 0.5)
        fail(key, 'serif_baseline', { actual: round(shape.bounds.bottom), expected: 0 })
      const feet = section(shape, [0, cup + 0.5]).ink
      const tips = section(shape, [0, cup > 0 ? cup * 0.5 : 0.25]).ink
      measurements[key] = { feet: feet.length, tips: tips.length }
      const expected = cup > 0 ? 2 : 1
      if (
        feet.length !== stems ||
        tips.length !== expected * stems ||
        feet.some(([a, b]) => tips.filter(([l, r]) => l >= a - 0.5 && r <= b + 0.5).length !== expected)
      )
        fail(key, 'serif_underside', { ...measurements[key], stems, expectedTips: expected * stems })
    }
  }
  // At the shoulder, the flag and the returning curve must still read
  // as separate strokes. A valid single contour can hide this defect.
  for (const key of (uForm === 'round' ? 'nhm' : 'nhmu')) {
    const shape = drawing(key)
    if (!shape) continue
    const ink = section(shape, [0, x * (key === 'u' ? 0.05 : 0.95)]).ink
    const opening =
      ink.length === (key === 'm' ? 3 : 2)
        ? Math.min(...ink.slice(1).map(([start], i) => start - ink[i][1]))
        : 0
    const limit = 0.035 * x
    const evidence = { opening: round(opening), min: round(limit) }
    ;(measurements.joins ??= {})[key] = evidence
    if (opening < limit) fail(key, 'pinched_join', evidence)
  }
  // The bowl and stem can overlap excessively while the counter and winding
  // are both valid. At the top and bottom keep a visible wedge of white.
  for (const key of 'bdpqþ' + (gForm==='double'?'':'g') + (aForm === 'single' ? 'a' : '')) {
    const shape = drawing(key)
    if (!shape) continue
    const gaps = [0.09, 0.91].map((t) => {
      const ink = section(shape, [0, t * x]).ink
      if (ink.length < 2) return 0
      const i = 'dqag'.includes(key) ? ink.length - 2 : 0
      return round(ink[i + 1][0] - ink[i][1])
    })
    const evidence = { bottom: gaps[0], top: gaps[1], min: round(0.025 * x) }
    ;(measurements.bowls ??= {})[key] = evidence
    if (Math.min(...gaps) < evidence.min) fail(key, 'crowded_bowl_join', evidence)
  }
  if (aForm === 'double') {
    const shape = drawing('a')
    if (shape) {
      const { left, right } = shape.bounds
      const vertical = section(shape, [(left + right) / 2, 0], [0, 1]).ink
      const foot = section(shape, [0, 0.055 * x]).ink
      const notch = foot.length === 2 ? round(foot[1][0] - foot[0][1]) : 0
      const counter = vertical.length === 3 ? round(vertical[1][0] - vertical[0][1]) : 0
      const aperture = vertical.length === 3 ? round(vertical[2][0] - vertical[1][1]) : 0
      measurements.a = { notch, counter, aperture }
      if (notch < 0.04 * x) fail('a', 'buried_foot', { notch, min: round(0.04 * x) })
      if (counter < 0.18 * x) fail('a', 'squeezed_counter', { counter, min: round(0.18 * x) })
      if (aperture < 0.14 * x) fail('a', 'closed_arch', { aperture, min: round(0.14 * x) })
    }
  }
  return { ok: findings.length === 0, findings, measurements }
}
