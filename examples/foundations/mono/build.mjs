// Generate a mono design as an editable folder, and optionally compile it.
//   node examples/foundations/mono/build.mjs output/mono/term --preset terminal --set weight=92
//   node examples/foundations/mono/build.mjs output/mono/term --preset terminal --font
//   node examples/foundations/mono/build.mjs --schema
// --preset takes a name from presets/ or a path to a recipe. --set overrides it.
// --font also writes a verified .otf of the drawn characters, --latin the 271 character set.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { monoParameters, monoRecipe, monoRegistry, renderMono } from '../../../compose/mono-foundation.mjs'
import { reviewMono } from '../../../compose/mono-review.mjs'
import { letters, latin } from '../../../compose/letters.mjs'
import { inspectKeys } from '../../../compose/inspect-keys.mjs'

const here = fileURLToPath(new URL('.', import.meta.url))
export function preset(name) {
  const own = join(here, 'presets', name + '.json')
  return monoRecipe(JSON.parse(readFileSync(existsSync(own) ? own : name, 'utf8')))
}
export function patch(text) {
  return Object.fromEntries(
    text.split(',').map((pair) => {
      const [key, value, extra] = pair.split('=')
      if (!key || !value || extra !== undefined) throw Error('Use --set weight=92,aForm=single')
      return [key, monoRegistry[key]?.choices ? value : Number(value)]
    }),
  )
}

/** Draw a recipe and run every single-letter check on it. */
export function drawMono(input, options = {}) {
  const recipe = monoRecipe(input),
    source = renderMono(recipe),
    L = letters(source, { cache: false, ...options })
  if (L.errors.length) throw Error(L.errors.join('\n'))
  const findings = [
    ...reviewMono(L, recipe.values).findings,
    ...inspectKeys(L, L.keys).filter((f) => f.severity !== 'note'),
  ]
  return { recipe, source, L, findings }
}

/** Compile and read back a drawing. An error stops it, warnings are returned. */
export async function compileMono(path, L, full = false) {
  const { writeFont } = await import('../../../scripts/export.mjs')
  const set = full ? latin(L) : L
  if (set.errors.length) throw Error(set.errors.join('\n'))
  return writeFont(path, set.font, { policy: set.policy, opentype: set.opentype, strict: true })
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2)
  const flag = (name) => {
    const i = args.indexOf('--' + name)
    return i >= 0 && !!args.splice(i, 1)
  }
  const value = (name) => {
    const i = args.indexOf('--' + name)
    return i < 0 ? undefined : args.splice(i, 2)[1]
  }
  if (flag('schema')) {
    for (const [key, f] of Object.entries(monoRegistry))
      console.log(key.padEnd(14) + (f.default + '').padEnd(10) + (f.choices ? f.choices.join(' | ') : f.min + ' to ' + f.max).padEnd(24) + f.description)
  } else {
    const saved = value('preset'),
      set = value('set'),
      font = flag('font'),
      full = flag('latin')
    const [folder, extra] = args
    if (!folder || extra) throw Error('Name one output folder')
    const base = saved ? preset(saved) : monoRecipe()
    const { recipe, source, L, findings } = drawMono(
      { ...base, values: monoParameters({ ...base.values, ...(set && patch(set)) }) },
      { name: 'Runery Mono' },
    )
    const dir = resolve(folder)
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, 'mono.letters'), source)
    writeFileSync(join(dir, 'recipe.json'), JSON.stringify(recipe, null, 2) + '\n')
    console.log(join(folder, 'mono.letters') + '  ' + L.keys.length + ' drawings, cell ' + L.settings.mono)
    for (const f of findings)
      console.log([f.severity, f.key, f.rule, (f.at ?? []).map(Math.round), JSON.stringify(f.evidence)].join('  '))
    if (findings.length) process.exitCode = 1
    if (font || full) {
      const file = join(dir, 'RuneryMono-' + basename(dir) + '.otf')
      const report = await compileMono(file, L, full)
      console.log(file + '  ' + report.glyphs + ' glyphs, ' + report.pairs + ' pair adjustments')
      // Automatic characters are not covered by the drawing checks above.
      for (const text of new Set((report.warnings ?? []).filter((f) => !L.keys.includes(f.key)).map((f) => f.key + '  ' + f.rule)))
        console.log('warning  ' + text)
    }
  }
}
