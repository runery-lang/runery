// Count the visible cupped ends in the finished design. A bracket wholly
// buried under two arms (Œ) should not carve a notch into their common rail.
// The free part of a shared stem (Æ) still carries a dish.
import { at, section, visible } from '../dist/index.js'
import { ops } from '../scripts/runtime.mjs'
import { bases } from './latin.mjs'
const top = 'BDEFHHIJKLPRUUÆÐÞ'
const bottom = 'BDEFHHIKLPRTfhhiklmmmnnpqr14ÆßÐÞþ'
const low = 'pqþ'
function depths(s, level, sign) {
  const result = []
  for (const { edges } of s.contours)
    for (let i = 0; i < edges.length; i++) {
      const e = edges[i],
        n = edges[(i + 1) % edges.length]
      if (e.length !== 4 || Math.abs(e[0][1] - level) > 0.02) continue
      if (Math.abs(e[3][1] - level) < 0.02) {
        // Ordinary two-sided dish.
        if (Math.abs(e[0][0] - e[3][0]) > 80) result.push(sign * (at(e, 0.5)[1] - level))
      } else if (
        n.length === 4 &&
        Math.abs(n[3][1] - level) < 0.02 &&
        Math.abs(e[2][1] - e[3][1]) < 0.02 &&
        Math.abs(n[1][1] - e[3][1]) < 0.02 &&
        Math.abs(e[0][0] - n[3][0]) > 32
      ) {
        // One free lip and a tangent landing into a bar or bowl.
        result.push(sign * (e[3][1] - level))
      }
    }
  return result.filter((x) => x > 0 && x < 15)
}
export function reviewEditorial(L, { cup = 0, capHeight = 700, descender = 220, legForm, oneFoot, width = 1, gForm } = {}) {
  const findings = [],
    measurements = {}
  for (const key of L.font.keys) {
    if (!bases.includes(key)) continue
    const ink = ops.outline(L.font.get(key))
    const report = visible(key, ink, {}, false)
    for (const f of report.findings)
      if (f.severity === 'error' || f.rule === 'bar_step') findings.push({ ...f, key })
    if (ink && key === 'g' && gForm !== 'single') {
      // At this height the ear is free of the upper bowl. Comparing two
      // edges of the same row removes the slant before measuring the gap.
      const row = section(ink, [0, L.settings.x * 0.89]).ink
      const gap = row.length === 3 ? (row[2][0] - row[1][1]) / width : 0
      const evidence = { actual: +gap.toFixed(2), min: 50 }
      ;(measurements.g ??= {}).crowded_ear = evidence
      if (gap < evidence.min) findings.push({ key, severity: 'error', rule: 'crowded_ear', evidence })
    }
    if (!ink || !cup) continue
    for (const [keys, level, sign] of [
      [top, capHeight, -1],
      [legForm === 'straight' ? bottom + 'R' : bottom, low.includes(key) ? 10 - descender : 0, 1],
    ]) {
      const bare = key === '1' && sign === 1 && oneFoot === 'bare'
      const count = bare ? 0 : keys.split(key).length - 1
      if (!count && !bare) continue
      const actual = depths(ink, level, sign).map((d) => +d.toFixed(2))
      ;(measurements[key] ??= {})[level] = actual
      if (
        !findings.some((f) => f.key === key && f.rule === 'serif_step') &&
        (actual.length !== count || actual.some((d) => Math.abs(d - cup) > 0.08))
      ) {
        findings.push({
          key,
          severity: 'error',
          rule: 'serif_depth',
          evidence: { level, count, cup, actual },
        })
      }
    }
  }
  return { findings, measurements, ok: findings.length === 0 }
}
