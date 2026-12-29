import { Shape, area, section } from '../dist/index.js'
import { winding } from '../dist/boolean.js'

// Infer an enclosed cut only for a single, nested path. A list of overlapping
// components may legitimately lose entire contours during a union.
export function counterTargets(F, plans) {
  const targets = new Map(F.counters)
  for (const [key, plan] of plans) {
    if (targets.has(key) || plan.items.length !== 1) continue
    const contours = plan.items[0].path?.contours
    if (!contours || contours.length < 2) continue
    const holes = contours.filter(
      (c) => contours.filter((o) => o !== c && c.edges.every((e) => winding(o, e[0]) !== 0)).length % 2 === 1,
    )
    if (holes.length) targets.set(key, holes.length)
  }
  return targets
}

export function counterReport(glyph, expected, height) {
  const holes = [],
    findings = []
  for (const layer of glyph.layers) {
    const contours = layer.contours
    if (!contours.length) continue
    const outside = contours.reduce((a, b) => (Math.abs(area(a)) >= Math.abs(area(b)) ? a : b))
    for (const c of contours) {
      if (area(c) * area(outside) >= 0) continue
      const shape = Shape.from(c.edges, true)
      const { left, right, bottom, top } = shape.bounds
      const widths = Array.from({ length: 17 }, (_, i) => {
        const y = bottom + (top - bottom) * (0.2 + (0.6 * i) / 16)
        return Math.max(0, ...section(shape, [0, y]).ink.map(([a, b]) => b - a))
      })
      const size = Math.abs(area(c)),
        span = Math.min(right - left, top - bottom),
        neck = Math.min(...widths)
      const at = [(left + right) / 2, (bottom + top) / 2]
      holes.push({ at, area: size, span, neck })
      if (size < height ** 2 * 0.001 || span < height * 0.025)
        findings.push({ rule: 'counter_collapsed', at, detail: 'Enlarge the enclosed white space.' })
      else if (neck < Math.min(height * 0.025, Math.max(...widths) * 0.18))
        findings.push({
          rule: 'counter_obstructed',
          at,
          detail: 'Clear the narrow throat inside the counter.',
        })
    }
  }
  if (expected !== undefined && expected !== holes.length)
    findings.push({
      rule: holes.length < expected ? 'counter_missing' : 'counter_split',
      at: [glyph.advance / 2, height / 2],
      detail:
        'Expected ' +
        expected +
        ' enclosed spaces, found ' +
        holes.length +
        '. Check winding and overlaps or use cut path.',
    })
  return { expected, holes, findings }
}
