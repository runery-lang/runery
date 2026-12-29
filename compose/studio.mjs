import { proofInputs, addProofSigns } from './proof-signs.mjs'
import { logicalRows } from './language.mjs'
import { compactMeasures } from './measure-text.mjs'
import { projectModel } from './studio-model.mjs'
// The browser specimen and the live editor use the same drawing and validation path.
import { ops } from '../scripts/runtime.mjs'
import { createLetterSession, latin } from './letters.mjs'
import { parse } from './notation.mjs'
import { registry, program, sourceForRecipe } from './foundation.mjs'

const entries = Object.entries
const mark = '# Runery foundation v1 '

function notation(text) {
  const header = text.split('\n').find((line) => line.startsWith(mark))
  if (header) {
    const original = JSON.parse(header.slice(mark.length))
    if (original.generator !== 6) throw Error('Retune this older project with the foundation command first.')
    const rows = new Set(sourceForRecipe(original).split('\n'))
    text =
      program(original) +
      text
        .split('\n')
        .filter((row) => row !== header && !rows.has(row))
        .join('\n')
  }
  text = logicalRows(text)
    .map((r) => r.text)
    .join('\n')
  const parsed = parse(text)
  if (parsed.errors.length) throw Error(parsed.errors.join('\n'))
  const schema = Object.create(null)
  const base = parsed.foundation
  const direct = new Set()
  if (base) {
    const line = compactMeasures(text.match(/^[ \t]*foundation[ \t]+.+$/m)[0].replace(/\s+#.*$/, ''))
    const formulas = new Set(
      line
        .split(/\s+/)
        .filter((t) => t.includes('=$'))
        .map((t) => t.split('=')[0]),
    )
    for (const [key, field] of entries(registry[base.name])) {
      // Leave formula-driven values under the control of the original expression.
      if (formulas.has(key)) continue
      direct.add(key)
      schema[key] = { ...field, default: base.values[key] }
      if (formulas.has(field.dependsOn)) delete schema[key].dependsOn
    }
  }
  for (const [key, spec] of entries(parsed.controls ?? {})) {
    if (Object.hasOwn(schema, key)) throw Error('Duplicate control ' + key)
    schema[key] = spec
  }
  function source(values) {
    let result = text
    if (base)
      result = result.replace(/^[ \t]*foundation[ \t]+(\S+)(.*)$/m, (_, name, rest) => {
        const kept = compactMeasures(rest)
          .trim()
          .split(/\s+/)
          .filter((arg) => !direct.has(arg.split('=')[0]))
        const patch = entries(values)
          .filter(([k]) => direct.has(k))
          .map(([k, v]) => k + '=' + v)
        return ['foundation', name, ...patch, ...kept].join(' ')
      })
    return result.replace(/^[ \t]*let[ \t]+.*$/gm, (line) =>
      line.replace(/(\w+)=([^\s]+)/g, (term, key) =>
        Object.hasOwn(values, key) && !direct.has(key) ? key + '=' + values[key] : term,
      ),
    )
  }
  // Only standalone foundations can omit unused rows. Custom drawings may
  // reference any other letter, including through a formula or replacement.
  const standalone = base && /^foundation \S+$/.test(text.trim())
  return { schema, source, standalone: standalone && base.name }
}

export function studioModel(input) {
  const kit = input.font || input.axes || input.text !== undefined ? input : { font: input }
  if (kit.text === undefined) return projectModel(kit, ops)
  const drawing = notation(kit.text)
  const session = createLetterSession()
  const quick = createLetterSession()
  // Match the shipped foundation fonts, including generated punctuation.
  const western = !!drawing.standalone
  return projectModel(kit, ops, drawing, (values, only) => {
    const inputs = western && only ? proofInputs(only) : only
    const text =
      only && drawing.standalone
        ? sourceForRecipe({ name: drawing.standalone, values }, { draftKeys: inputs })
        : drawing.source(values)
    const base = (only ? quick : session)(text + '\n', {
      cache: false,
      name: kit.name,
      only: inputs,
      unspaced: !!only,
    })
    const result = western && !only ? latin(base) : base
    if (result.errors.length) throw Error(result.errors.join('\n'))
    if (western && only) addProofSigns(base, only)
    return result
  })
}
