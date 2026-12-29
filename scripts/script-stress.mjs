import { connectors, joinOptions } from '../tests/fixtures/geometry.mjs'
import { pairConnection, auditor } from '../dist/index.js'
import { ops } from './runtime.mjs'
import { mkdirSync, writeFileSync } from 'node:fs'
const f = connectors().font,
  controls = Object.entries(f.controls),
  defaults = f.values
const errors = {},
  warnings = {},
  examples = {}
let largest = 0,
  pairs = 0,
  n = 0,
  failures = 0
const audit = auditor({ ops })
const sweep = [defaults]
for (let i = 0; i < 2 ** controls.length; i++)
  sweep.push(Object.fromEntries(controls.map(([k, c], j) => [k, (i >> j) & 1 ? c.max : c.min])))
let seed = 183
for (let i = 0; i < Number(process.argv[2] ?? 32); i++) {
  sweep.push(
    Object.fromEntries(
      controls.map(([k, c]) => {
        seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
        return [k, c.min + Math.floor((((c.max - c.min) / c.step) * seed) / 4294967296) * c.step]
      }),
    ),
  )
}
for (const row of sweep) {
  n++
  let bad = false
  function note(k, hit) {
    const code = k + ' ' + hit.rule
    if (hit.severity === 'error') {
      errors[code] = (errors[code] ?? 0) + 1
      examples[code] ??= { row, hit }
      bad = true
    } else warnings[code] = (warnings[code] ?? 0) + 1
  }
  try {
    f.edit(row)
    for (const h of audit(f).findings) note(h.key, h)
    for (const a of 'Limnul')
      for (const b of 'imnul') {
        const { findings, widths } = pairConnection(f, a, b, ops, joinOptions(row))
        pairs++
        for (const d of widths) largest = Math.max(largest, Math.abs(d - row.hair))
        for (const h of findings) note(a + b, h)
      }
  } catch (e) {
    note('runtime', { rule: e.message, severity: 'error' })
  }
  if (bad) failures++
}
const summary = { cases: n, pairs, failures, largest }
console.log({ summary, errors, warnings })
mkdirSync('output', { recursive: true })
writeFileSync(
  'output/loop-stress.json',
  JSON.stringify({ summary, errors, warnings, examples, sweep }, null, 2),
)
if (failures) process.exitCode = 1
