// Run from a built checkout with node scripts/foundation-review.mjs.
// Wall times include generation and review but exclude module startup and export.
import { cpus, platform, arch } from 'node:os'
import { readFileSync } from 'node:fs'
import { renderRecipe, parameters } from '../compose/foundation.mjs'
import { reviewFoundation } from '../compose/base-review.mjs'
import { bases, blanks, western } from '../compose/latin.mjs'
import { letters, latin } from '../compose/letters.mjs'

import { foundationPresets, reviewPresets, stress } from '../tests/fixtures/foundation-cases.mjs'

const cases = {
  regular: {},
  condensed: { width: 0.78, weight: 104, xHeight: 460, capHeight: 660, contrast: 0, aperture: -15 },
  expanded: {
    width: 1.15,
    weight: 66,
    xHeight: 540,
    capHeight: 750,
    roundness: 1.1,
    contrast: 0.24,
    aperture: 15,
  },
  alternate: { aForm: 'double', slant: -10, roundness: 0.9 },
  cupped: { width: 0.85, serif: 56, cup: 10, slant: 12 },
}
Object.assign(cases, stress)
const requested = process.argv.slice(2)
const presets = requested[0] === '--presets'
if (presets) requested.shift()
const designs = presets
  ? reviewPresets(foundationPresets(JSON.parse(readFileSync(new URL('../examples/foundations/custom-leg.json', import.meta.url)))), requested)
  : Object.fromEntries(Object.entries(cases).map(([key,values])=>[key,{name:'geometric',values}]))
if (!presets && requested.some((key) => !Object.hasOwn(designs, key)))
  throw Error('Choose cases from ' + Object.keys(designs).join(', '))

async function run(key) {
  const design = designs[key]
  const settings = parameters(design.name, design.values)
  const start = performance.now()
  const source = await renderRecipe(design)
  const base = letters(source, { unspaced: true, cache: false })
  const drawn = performance.now()
  const errors = [...base.errors]
  const missingBase = base.missing(bases)
  if (missingBase.length) errors.push('Missing base glyphs ' + missingBase.join(' '))
  if (errors.length) return { key, settings, errors, ok: false }
  const finished = latin(base)
  const fitted = performance.now()
  if (finished.errors.length) return { key, settings, errors: finished.errors, ok: false }
  const anatomy = reviewFoundation(design.name,finished,settings)
  const { font } = finished
  const missing = [...western].filter((k) => {
    if (!font.keys.includes(k)) return true
    const g = font.get(k)
    return !(g.advance > 0) || (!blanks.includes(k) && !g.layers.length)
  })
  const audit = finished.review()
  const end = performance.now()
  const groups = new Map()
  for (const { severity, rule, key, at, evidence } of audit.findings) {
    const id = severity + ':' + rule
    if (!groups.has(id)) groups.set(id, { severity, rule, keys: [], example: { key, at, evidence } })
    const group = groups.get(id)
    if (!group.keys.includes(key)) group.keys.push(key)
  }
  const ms = (a, b) => Math.round(b - a)
  return {
    key,
    family: design.name,
    settings,
    ok: !missing.length && audit.ok && (anatomy?.ok ?? true),
    coverage: { expected: western.length, actual: western.length - missing.length, missing },
    anatomy,
    review: { ok: audit.ok, summary: audit.summary, groups: [...groups.values()] },
    ms: {
      draw: ms(start, drawn),
      westernAndFit: ms(drawn, fitted),
      review: ms(fitted, end),
      total: ms(start, end),
    },
  }
}

const results = []
for (const key of !presets && requested.length ? requested : Object.keys(designs)) {
  try {
    results.push(await run(key))
  } catch (error) {
    results.push({ key, ok: false, errors: [error.message] })
  }
}
const host = { platform: platform(), arch: arch(), cpu: cpus()[0]?.model, node: process.version }
const ok = results.every((result) => result.ok)
console.log(JSON.stringify({ ok, host, results }, null, 2))
if (!ok) process.exitCode = 1
