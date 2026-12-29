import { foundationId } from './foundation-names.mjs'
// Expand an optional starting design before local drawings. No module paths,
// font files or code are accepted here. All choices pass the public schema.
import { compactMeasures } from './measure-text.mjs'
import { parameters, registry, sourceForRecipe } from './foundation.mjs'
import { measurements, substitute } from './piece-values.mjs'
const start = /^\s*foundation(?:\s|$)/
const clean = (line) => line.replace(/\s+#.*$/, '').trim()

export function resolveDesign(text, overrides, errors) {
  if (!/^[ \t]*foundation(?:\s|$)/m.test(text)) return { text }
  const rows = text.split('\n')
  const declarations = rows.filter((row) => start.test(row))
  const local = rows.filter((row) => !start.test(row)).join('\n')
  try {
    if (declarations.length !== 1) throw Error('Choose one foundation per design')
    const [, requested, ...fields] = compactMeasures(clean(declarations[0])).split(/\s+/)
    const name = foundationId(requested)
    if (!Object.hasOwn(registry, name)) throw Error('Choose ' + Object.keys(registry).join(', '))
    const schema = registry[name]
    const patch = Object.create(null)
    // Only independent measurements can select a design. A value which
    // needs the resulting x-height or pen remains local to the drawings.
    const lets = rows.filter((row) => /^\s*let\s/.test(row)).map(clean).map(compactMeasures)
    const names = new Set(
      lets.flatMap((row) =>
        row
          .split(/\s+/)
          .slice(1)
          .map((field) => field.split('=')[0]),
      ),
    )
    const selected = Object.fromEntries(Object.entries(overrides ?? {}).filter(([k]) => names.has(k)))
    const { values } = measurements(lets, {}, selected)
    for (const field of fields) {
      const [key, arg, ...extra] = field.split('=')
      if (!key || !arg || extra.length) throw Error('Use foundation ' + name + ' width=.9')
      if (!Object.hasOwn(schema, key)) throw Error('Unknown ' + name + ' control ' + key)
      if (Object.hasOwn(patch, key)) throw Error('Duplicate foundation control ' + key)
      if (schema[key].choices) patch[key] = arg
      else {
        const n = substitute(arg, values)
        if (!/^-?(?:\d+\.?\d*|\.\d+)$/.test(n)) throw Error('Give ' + key + ' a number')
        patch[key] = Number(n)
      }
    }
    const design = { name, values: parameters(name, patch) }
    const generated = sourceForRecipe(design)
    // A local let may retune a common measurement such as pBar. Do not
    // shadow its other definitions or turn an override into a duplicate.
    const defaults = generated.split('\n').map((line) => {
      if (!line.startsWith('let ') || !names.size) return line
      const fields = line
        .split(/\s+/)
        .slice(1)
        .filter((f) => !names.has(f.split('=')[0]))
      return fields.length ? 'let ' + fields.join(' ') : ''
    })
    return { text: defaults.join('\n') + '\n' + local, generated: defaults.length, design }
  } catch (e) {
    errors.push('Foundation — ' + e.message)
    return { text: local }
  }
}

// A managed folder also carries the design choices. Only the rows still
// owned by the generator follow its anatomy conventions. Moving a drawing
// to a custom file leaves it with the general checks.
export function storedDesign(text) {
  const mark = '# Runery foundation v1 '
  if (!text?.startsWith(mark)) return
  try {
    const { name, values } = JSON.parse(text.split('\n', 1)[0].slice(mark.length))
    if (!Object.hasOwn(registry, name)) return
    const managed = new Set([...text.matchAll(/^(\S): /gmu)].map((m) => m[1]))
    return { name, values: parameters(name, values), managed }
  } catch {
    // A comment alone must not prevent reading ordinary .letters source.
    return
  }
}
