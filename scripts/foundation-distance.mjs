// Offline shape comparisons for foundation controls and preset gallery.
// node scripts/foundation-distance.mjs --word Runery [--family geometric] [--presets]
import { readFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { pathToFileURL } from 'node:url'
import { registry, renderRecipe } from '../compose/foundation.mjs'
import { bases, western } from '../compose/latin.mjs'
import { characters, letters } from '../compose/letters.mjs'
import { section } from '../dist/index.js'
import { foundationPresets } from '../tests/fixtures/foundation-cases.mjs'
import { ops } from './runtime.mjs'

// Center the horizontal ink bounds so a bearing edit cannot masquerade as a
// new shape. Keep the baseline fixed. Avoid integer and half-unit tangencies.
const step = 5
const phase = 1.67
const threshold = 0.02
export function sample(shape) {
  const { left, right, bottom, top } = shape.bounds
  const center = (left + right) / 2
  const start = Math.floor(bottom / step)
  const rows = []
  let ink = 0
  for (let i = start; i * step + phase < top; i++) {
    const row = section(shape, [0, i * step + phase]).ink
    rows.push(
      row.map(([a, b]) => {
        ink += b - a
        return [a - center, b - center]
      }),
    )
  }
  return { rows, start, ink }
}

// Symmetric difference divided by union. The common scanline spacing cancels.
export function distance(a, b) {
  let common = 0
  const end = Math.min(a.start + a.rows.length, b.start + b.rows.length)
  for (let i = Math.max(a.start, b.start); i < end; i++)
    for (const [l, r] of a.rows[i - a.start])
      for (const [u, v] of b.rows[i - b.start]) common += Math.max(0, Math.min(r, v) - Math.max(l, u))
  const union = a.ink + b.ink - common
  return union > 0 ? Math.max(0, 1 - common / union) : 0
}

async function draw(design, keys) {
  const source = await renderRecipe(design)
  const options = { unspaced: true, cache: false }
  const drawing = keys === bases ? letters(source, options) : characters(source, keys, options)
  if (drawing.errors.length) throw Error(JSON.stringify(drawing.errors))
  const shapes = {}
  for (const k of keys) {
    if (!drawing.font.keys.includes(k)) throw Error('Missing drawing for ' + k)
    shapes[k] = sample(ops.outline(drawing.font.get(k)))
  }
  return shapes
}

function compare(a, b, word) {
  const d = Object.fromEntries(Object.keys(a).map((k) => [k, distance(a[k], b[k])]))
  const mean = (text) => +((100 * [...text].reduce((sum, k) => sum + d[k], 0)) / text.length).toFixed(2)
  const changed = (text) => [...text].filter((k) => d[k] > threshold).join('')
  return { basePct: mean(bases), wordPct: mean(word), baseChanged: changed(bases), wordChanged: changed(word) }
}

function* pairs(values) {
  for (const [i, a] of values.entries()) for (const b of values.slice(i + 1)) yield [a, b]
}

export async function measure({ family, axis, word = 'Runery', presets = false } = {}) {
  if (family !== undefined && !Object.hasOwn(registry, family)) throw Error('Unknown family ' + family)
  if (axis !== undefined && presets) throw Error('Choose --axis or --presets')
  const names = family === undefined ? Object.keys(registry) : [family]
  const text = word.normalize('NFC').replace(/\s/gu, '')
  if (!text) throw Error('Include a visible character in --word')
  const keys = [...new Set(bases + text)].join('')
  for (const k of keys) if (!western.includes(k)) throw Error('Unsupported character ' + k)
  const results = []
  if (presets) {
    const leg = JSON.parse(readFileSync(new URL('../examples/foundations/custom-leg.json', import.meta.url)))
    const cuts = foundationPresets(leg)
    const rendered = []
    for (const name of names)
      for (const [label, values, parts] of cuts[name])
        rendered.push({ name, label, shapes: await draw({ name, values, parts }, keys) })
    for (const [a, b] of pairs(rendered))
      results.push({ from: [a.name, a.label], to: [b.name, b.label], ...compare(a.shapes, b.shapes, text) })
    results.sort((a, b) => a.wordPct - b.wordPct || a.basePct - b.basePct)
  } else {
    for (const name of names) {
      for (const [key, field] of Object.entries(registry[name])) {
        if (axis !== undefined && key !== axis) continue
        // Compare the part that this field actually draws. A double g has
        // an ear, while only a single-storey drawing has a tail.
        const branch = Array.isArray(field.when) ? field.when[0] : field.when
        const settings = field.dependsOn === 'serif' ? { serif: 50 } :
          field.dependsOn && branch !== undefined ? { [field.dependsOn]: branch } : {}
        const values = field.choices ?? [field.min, field.max]
        const rendered = []
        for (const value of values)
          rendered.push({ value, shapes: await draw({ name, values: { ...settings, [key]: value } }, keys) })
        for (const [a, b] of pairs(rendered))
          results.push({
            family: name,
            axis: key,
            settings,
            from: a.value,
            to: b.value,
            ...compare(a.shapes, b.shapes, text),
          })
      }
    }
    if (!results.length) throw Error('Unknown axis ' + axis + ' in ' + names.join(', '))
  }
  return {
    mode: presets ? 'presets' : 'axes',
    word: text,
    bases,
    step,
    phase,
    changedAbovePct: threshold * 100,
    results,
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { values } = parseArgs({
    options: {
      family: { type: 'string' },
      axis: { type: 'string' },
      word: { type: 'string' },
      presets: { type: 'boolean' },
    },
  })
  console.log(JSON.stringify(await measure(values), null, 2))
}
