// Capture the actual accepted drawings, with no program, file paths or callbacks.
// Repeated outlines share a path. In a typical set of optical corrections only
// a small fraction of the alphabet needs new ink.
import { checkpoint } from '../dist/index.js'
import { escaped } from '../apps/proof-page/capture.js'
import { viewer } from './specimen-page.mjs'

const template = viewer('sheet.html', 'sheet.css', 'sheet.js')
function reason(trial, controls, starting, locked) {
  if (trial.duplicate) return 'Same values as proposal ' + (trial.duplicateOf + 1)
  const findings = trial.findings.filter((h) => h.severity !== 'note')
  if (findings.length) return findings.map((h) => [h.key, h.rule].filter(Boolean).join(' · ')).join(', ')
  // A recipe exception can contain a local path. Keep that detail in the
  // local report. Describe only values of known controls here.
  for (const [key, value] of Object.entries(trial.proposal ?? {})) {
    if (!Object.hasOwn(controls, key)) return 'Unknown control. See the local report.'
    const { min, max } = controls[key]
    if (!Number.isFinite(value)) return key + ' must be a number'
    if (value < min || value > max) return key + ' must be in [' + min + ', ' + max + '], got ' + value
    if (locked.includes(key) && value !== starting[key]) return 'Proposal changes locked control ' + key
  }
  return 'Could not evaluate this proposal. See the local report.'
}

export function createSheet(font, word) {
  const keys = font.keys
  if (!keys.length) throw Error('Draw a letter before making a comparison sheet')
  if (word !== undefined && typeof word?.[Symbol.iterator] !== 'function')
    throw Error('Supply text or an iterable of glyph keys')
  const sample = word === undefined ? keys.filter((k) => font.get(k).layers.length).slice(0, 6) : [...word]
  if (word !== undefined && !sample.length)
    throw Error('Supply a nonempty sample or omit it to choose a default')
  const known = new Set(keys)
  const missing = [...new Set(sample.filter((k) => !known.has(k)))]
  if (missing.length)
    throw Error(
      'Missing comparison keys ' + JSON.stringify(missing) + '. Choose a sample present in the design.',
    )
  if (!sample.length) sample.push(keys[0])
  const paths = new Map()
  function pathIndex(shape) {
    if (!paths.has(shape.d)) paths.set(shape.d, paths.size)
    return paths.get(shape.d)
  }
  function drawing(preset) {
    const drawings = keys.map((key) => {
      const { advance, bounds, layers } = font.get(key)
      return { advance, bounds, layers: layers.map(pathIndex) }
    })
    return { preset, drawings, pairs: font.pairs }
  }
  const original = checkpoint(font)
  const base = drawing(font.preset())
  const choices = []
  return {
    record(trial, preset) {
      const edits = original.compare(font)
      choices.push({
        ...drawing(preset),
        index: trial.index,
        changed: trial.changed,
        glyphs: edits.glyphs.map((g) => g.key),
        pairCount: edits.pairs.length,
        warnings: trial.findings.filter((h) => h.severity === 'warning').map((h) => [h.key, h.rule]),
      })
    },
    finish(result, strict) {
      const rejected = result.trials
        .filter((t) => !t.ok)
        .map((t) => ({ index: t.index, reason: reason(t, font.controls, base.preset.values, result.locked) }))
      const data = {
        format: 'runery-sheet/1',
        name: font.name,
        strict,
        sample,
        keys,
        locked: result.locked,
        paths: [...paths.keys()],
        base,
        choices,
        rejected,
      }
      return template.replace('%%DATA%%', () => escaped(JSON.stringify(data)))
    },
  }
}
