// Generate a humanist design as an editable folder, and optionally compile it.
//   node examples/foundations/humanist/build.mjs output/humanist/book --preset book --set weight=92
//   node examples/foundations/humanist/build.mjs output/humanist/book --preset book --font
//   node examples/foundations/humanist/build.mjs --schema
// --preset takes a name from presets/ or a path to a recipe. --set overrides it.
// --font also writes a verified .otf of the drawn characters, --latin the 271 character set.
import { mkdirSync, writeFileSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { humanistParameters, humanistRecipe, humanistRegistry, renderHumanist } from '../../../compose/humanist-foundation.mjs'
import { reviewHumanist } from '../../../compose/humanist-review.mjs'
import { letters, latin } from '../../../compose/letters.mjs'
import { inspectKeys } from '../../../compose/inspect-keys.mjs'
import { patch, preset, say } from './proof.mjs'

/** Draw a recipe and run every single-letter check on it. */
export function drawHumanist(input, options = {}) {
  const recipe = humanistRecipe(input), source = renderHumanist(recipe)
  const L = letters(source, { cache: false, ...options })
  if (L.errors.length) throw Error(L.errors.join('\n'))
  const findings = [
    ...reviewHumanist(L, recipe.values).findings,
    ...inspectKeys(L, L.keys).filter((f) => f.severity !== 'note'),
  ]
  return { recipe, source, L, findings }
}

/** Compile and read back a drawing. An error stops it, warnings are returned. */
export async function compileHumanist(path, L, full = false) {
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
    for (const [key, f] of Object.entries(humanistRegistry))
      console.log(key.padEnd(14) + (f.default + '').padEnd(10) + (f.choices ? f.choices.join(' | ') : f.min + ' to ' + f.max).padEnd(30) + f.description)
  } else {
    const saved = value('preset'), set = value('set'), font = flag('font'), full = flag('latin')
    const [folder, extra] = args
    if (!folder || extra) throw Error('Name one output folder')
    const base = saved ? preset(saved) : humanistRecipe()
    const { recipe, source, L, findings } = drawHumanist(
      { ...base, values: humanistParameters({ ...base.values, ...(set && patch(set)) }) },
      { name: 'Runery Humanist Sans' },
    )
    const dir = resolve(folder)
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, 'humanist.letters'), source)
    writeFileSync(join(dir, 'recipe.json'), JSON.stringify(recipe, null, 2) + '\n')
    console.log(join(folder, 'humanist.letters') + '  ' + L.keys.length + ' drawings')
    for (const f of findings) console.log(say(f))
    if (findings.length) process.exitCode = 1
    if (!findings.length && (font || full)) {
      const file = join(dir, 'RuneryHumanistSans-' + basename(dir) + '.otf')
      const report = await compileHumanist(file, L, full)
      console.log(file + '  ' + report.glyphs + ' glyphs, ' + report.pairs + ' pair adjustments')
      // Automatic characters are not covered by the drawing checks above.
      for (const text of new Set((report.warnings ?? []).filter((f) => !L.keys.includes(f.key)).map((f) => f.key + '  ' + f.rule)))
        console.log('warning  ' + text)
    }
  }
}
