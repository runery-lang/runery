// No images. Sweep geometry, all source contours, merged joins and apertures.
import { loadDesign } from '../tests/fixtures/geometry.mjs'
import { reviewer, joinError } from '../dist/index.js'
import { ops } from './runtime.mjs'
import { mkdirSync, writeFileSync } from 'node:fs'

const { font: f, policy } = loadDesign()
const defaults = f.values,
  controls = Object.entries(f.controls)
const audit = reviewer({ ...policy, ops, deep: false })
const deep = reviewer({ ...policy, ops })
const designs = [defaults, loadDesign('Display').font.values]
for (const [name, c] of controls) for (const v of [c.min, c.max]) designs.push({ ...defaults, [name]: v })
for (let bits = 0; bits < 32; bits++) {
  const row = { ...defaults }
  controls.slice(0, 5).forEach(([k, c], j) => {
    row[k] = bits & (1 << j) ? c.min : c.max
  })
  designs.push(row)
}
let state = 0x51e41
for (let i = 0; i < Number(process.argv[2] ?? 128); i++) {
  const row = {}
  for (const [k, { min, max, step }] of controls) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    const value = min + Math.round(((max - min) * state) / 4294967296 / step) * step
    row[k] = Math.max(min, Math.min(max, +value.toFixed(5)))
  }
  designs.push(row)
}
const focus = [...'KkAVWXYvwxyMN']
const issues = {},
  warnings = {},
  examples = {},
  entries = [],
  deepCases = Number(process.argv[3] ?? 8)
const cases = designs.length,
  begin = performance.now()
let failures = 0,
  checks = 0,
  pairs = 0,
  measurements = 0,
  classified = 0,
  largest = 0,
  angleErrors = 0
for (const [i, row] of designs.entries()) {
  const failed = new Set(),
    warned = new Set()
  try {
    f.edit(row)
    const doDeep = i < 2 || i >= cases - deepCases
    const report = (doDeep ? deep : audit)(f)
    checks += report.reports.length
    pairs += report.summary.pairs
    measurements += report.summary.measurements
    for (const h of report.findings) {
      const key = h.key + ' ' + h.rule
      if (h.severity === 'error') failed.add(key)
      if (h.severity === 'warning') warned.add(key)
    }
    for (const k of focus) {
      const shape = ops.outline(f.get(k))
      // Only long straight rails meeting cubics in the terminal region.
      const H = 'kvwxy'.includes(k) ? 489 : 700
      for (const { edges } of shape.contours)
        for (const [j, a] of edges.entries()) {
          const b = edges[(j + 1) % edges.length]
          if (a.length === b.length) continue
          const line = a.length === 2 ? a : b
          const dy = Math.abs(line[1][1] - line[0][1]),
            dx = Math.abs(line[1][0] - line[0][0])
          const [x, y] = b[0]
          if (
            dy < 0.15 * H ||
            dx < 0.15 * dy ||
            dx > 1.6 * dy ||
            y < 0 ||
            y > H ||
            Math.min(y, H - y) > 0.24 * H
          )
            continue
          const d = joinError(a, b).degrees
          classified++
          largest = Math.max(largest, d)
          if (d > 0.05) {
            angleErrors++
            failed.add(k + ' bracket_angle')
            if (!examples[k + ' bracket_angle']) examples[k + ' bracket_angle'] = { i, x, y, d, row }
          }
        }
    }
    entries.push({ i, deep: doDeep, failed: [...failed], warnings: [...warned] })
  } catch (e) {
    failed.add(e.message)
    entries.push({ i, failed: [...failed] })
  }
  for (const k of warned) warnings[k] = (warnings[k] ?? 0) + 1
  if (failed.size) failures++
  for (const key of failed) {
    issues[key] = (issues[key] ?? 0) + 1
    examples[key] ??= { i, row }
  }
}
const clean = entries.filter((v) => v.deep && !v.failed.length && !v.warnings.length).length
const summary = {
  cases,
  checks,
  clean,
  pairs,
  measurements,
  failures,
  issues,
  classified,
  angleErrors,
  largest,
  seconds: +((performance.now() - begin) / 1000).toFixed(2),
}
console.log(summary)
mkdirSync('output', { recursive: true })
writeFileSync('output/stress.json', JSON.stringify({ summary, warnings, examples, entries, designs }, null, 2))
if (failures) process.exitCode = 1
