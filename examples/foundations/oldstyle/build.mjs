// Generate an old style design as an editable folder, and optionally compile it.
//   node examples/foundations/oldstyle/build.mjs output/oldstyle/mine --preset venetian-page --set dotForm=round
//   node examples/foundations/oldstyle/build.mjs output/oldstyle/mine --preset book-text --latin
//   node examples/foundations/oldstyle/build.mjs --schema
// --preset takes a name from presets/ or a path to a recipe. --set overrides it.
// --font also writes a verified .otf of the drawn characters, --latin the western set.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { oldstyleParameters, oldstyleRecipe, oldstyleRegistry, renderOldstyle } from '../../../compose/oldstyle-foundation.mjs'
import { reviewOldstyle } from '../../../compose/oldstyle-review.mjs'
import { letters, latin } from '../../../compose/letters.mjs'
import { inspectKeys } from '../../../compose/inspect-keys.mjs'

const here = fileURLToPath(new URL('.', import.meta.url))
export function preset(name) {
  const own = join(here, 'presets', name + '.json')
  return oldstyleRecipe(JSON.parse(readFileSync(existsSync(own) ? own : name, 'utf8')))
}
export function patch(text) {
  return Object.fromEntries(
    text.split(',').map((pair) => {
      const [key, value, extra] = pair.split('=')
      if (!key || !value || extra !== undefined) throw Error('Use --set stem=92,aForm=single')
      return [key, oldstyleRegistry[key]?.choices ? value : Number(value)]
    }),
  )
}

/** Draw a recipe and run every single-letter check on it. */
export function drawOldstyle(input, options = {}) {
  const recipe = oldstyleRecipe(input),
    source = renderOldstyle(recipe),
    L = letters(source, { cache: false, ...options })
  if (L.errors.length) throw Error(L.errors.join('\n'))
  const findings = [
    ...reviewOldstyle(L, recipe.values).findings,
    ...inspectKeys(L, L.keys).filter((f) => f.severity !== 'note'),
  ]
  return { recipe, source, L, findings }
}

/** Compile and read back a drawing. An error stops it, warnings are returned. */
export async function compileOldstyle(path, L, full = false) {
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
    for (const [key, f] of Object.entries(oldstyleRegistry))
      console.log(key.padEnd(14) + (f.default + '').padEnd(11) + (f.choices ? f.choices.join(' | ') : f.min + ' to ' + f.max).padEnd(34) + f.description)
  } else {
    const saved = value('preset'),
      set = value('set'),
      font = flag('font'),
      full = flag('latin')
    const [folder, extra] = args
    if (!folder || extra) throw Error('Name one output folder')
    const base = saved ? preset(saved) : oldstyleRecipe()
    const { recipe, source, L, findings } = drawOldstyle(
      { ...base, values: oldstyleParameters({ ...base.values, ...(set && patch(set)) }) },
      { name: 'Runery Old Style' },
    )
    const dir = resolve(folder)
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, 'oldstyle.letters'), source)
    writeFileSync(join(dir, 'recipe.json'), JSON.stringify(recipe, null, 2) + '\n')
    console.log(join(folder, 'oldstyle.letters') + '  ' + L.keys.length + ' drawings')
    for (const f of findings)
      console.log([f.severity, f.key, f.rule, (f.at ?? []).map(Math.round), JSON.stringify(f.evidence)].join('  '))
    if (findings.length) process.exitCode = 1
    if (!findings.length && (font || full)) {
      const file = join(dir, 'RuneryOldStyle-' + basename(dir) + '.otf')
      const report = await compileOldstyle(file, L, full)
      console.log(file + '  ' + report.glyphs + ' glyphs, ' + report.pairs + ' pair adjustments')
      // Automatic characters are not covered by the drawing checks above.
      for (const text of new Set((report.warnings ?? []).filter((f) => !L.keys.includes(f.key)).map((f) => f.key + '  ' + f.rule)))
        console.log('warning  ' + text)
    }
  }
}
