// Check connected ink after removing the writing angle. A matched pair
// should have the same width along its straight run even if one end is
// beside a curve, a flag or a flaring bracket.
import { section } from '../dist/index.js'
import { shear } from './latin.mjs'
import { ops } from '../scripts/runtime.mjs'

const row = (s, y) => section(s, [0, y]).ink
const col = (s, x) => section(s, [x, 0], [0, 1]).ink
const center = ([a, b]) => (a + b) / 2
const weight = ([a, b]) => b - a
const round = (n) => +n.toFixed(2)
const spread = (list) => Math.max(...list) - Math.min(...list)

export function reviewUprights(L, values, findings, measurements) {
  const { x, slant, thin } = L.settings
  for (const key of 'nhmu') {
    if (!L.font.keys.includes(key)) continue
    const ink = ops.outline(L.font.get(key))
    if (!ink) continue
    const shape = shear(ink, -Math.tan((slant * Math.PI) / 180))
    const fail = (rule, evidence) => findings.push({ key, rule, severity: 'error', evidence })
    const count = key === 'm' ? 3 : 2
    const returning = key === 'u'
    const read = (f) => row(shape, x * (returning ? 1 - f : f))
    // Allow a transition to extend into one of the samples. Compare the
    // median at the other two so a serif bracket cannot hide a thin stem.
    const slices = [0.29, 0.32, 0.35].map(read).filter((s) => s.length === count)
    if (slices.length < 2) {
      fail('missing_upright', { expected: count, found: read(0.32).length })
      continue
    }
    const widths = slices[0].map(
      (_, j) => slices.map((s) => weight(s[j])).sort((a, b) => a - b)[Math.floor((slices.length - 1) / 2)],
    )
    const spreadLimit = Math.max(2, Math.min(...widths) * 0.04)
    const actual = { widths: widths.map(round), maxDifference: round(spreadLimit) }
    ;(measurements.uprights ??= {})[key] = actual
    if (spread(widths) > spreadLimit) fail('uneven_uprights', actual)
    if (!returning) {
      if (values?.serif > 0) {
        const feet = [0.04, 0.06, 0.08].map(read).filter((s) => s.length === count)
        const discrepancy = Math.max(0, ...feet.map((s) => spread(s.map(weight))))
        if (discrepancy > Math.max(4, Math.min(...widths) * 0.075))
          fail('uneven_arch_feet', { widthDifference: round(discrepancy) })
      }
      continue
    }
    const centers = slices[1].map(center)
    // Compare corresponding points, including both sides of a cupped or
    // sloping head. A single cut at the center can miss a truncated tip.
    const levels = [-0.3, 0, 0.3].map((t) =>
      centers.map((c, i) => col(shape, c + t * widths[i]).at(-1)?.[1] ?? 0),
    )
    const difference = Math.max(...levels.map(spread))
    const profiles = [0.04, 0.06, 0.08].map(read).filter((s) => s.length === 2)
    const reaches = profiles.map((s) => spread(s.map(weight)))
    const reach = Math.max(0, ...reaches)
    const head = { heights: levels[1].map(round), offset: round(difference), widthDifference: round(reach) }
    actual.head = head
    if (difference > 2 || reach > Math.max(4, Math.min(...widths) * 0.075)) fail('uneven_u_heads', head)
    if (values?.uForm !== 'round') continue
    const floor = col(shape, (centers[0] + centers[1]) / 2)
    const base = {
      strokes: floor.length,
      thickness: round(floor.length ? weight(floor[0]) : 0),
      expected: thin,
      overshoot: round(floor.length ? -floor[0][0] : 0),
    }
    actual.floor = base
    if (
      base.strokes !== 1 ||
      Math.abs(base.thickness - thin) > thin * 0.12 ||
      Math.abs(base.overshoot - 10) > 3
    )
      fail('round_u_floor', base)
  }
}
