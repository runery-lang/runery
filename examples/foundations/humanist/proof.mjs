// Render text in a humanist design and print the findings for the letters shown.
//   node examples/foundations/humanist/proof.mjs out.png "text" ["text" ...]
//     [--size 90] [--preset wayfinding] [--set weight=92,aForm=single] [--latin]
// Without text it shows the drawn set, or the whole Latin set with --latin.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { latin, letters } from '../../../compose/letters.mjs'
import { humanistParameters, humanistRecipe, humanistRegistry, renderHumanist } from '../../../compose/humanist-foundation.mjs'
import { reviewHumanist } from '../../../compose/humanist-review.mjs'
import { inspectKeys } from '../../../compose/inspect-keys.mjs'
import { render } from '../../../scripts/look.mjs'

const here = fileURLToPath(new URL('.', import.meta.url))
export function preset(name) {
  const own = join(here, 'presets', name + '.json')
  return humanistRecipe(JSON.parse(readFileSync(existsSync(own) ? own : name, 'utf8')))
}
export function patch(text) {
  return Object.fromEntries(
    text.split(',').map((pair) => {
      const [key, value, extra] = pair.split('=')
      if (!key || !value || extra !== undefined) throw Error('Use --set weight=92,aForm=single')
      return [key, humanistRegistry[key]?.choices ? value : Number(value)]
    }),
  )
}
export const say = (f) => [f.severity, f.key, f.rule, (f.at ?? []).map(Math.round).join(','), JSON.stringify(f.evidence)].join(' ')

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2)
  const value = (name) => {
    const i = args.indexOf('--' + name)
    return i < 0 ? undefined : args.splice(i, 2)[1]
  }
  const size = value('size'), saved = value('preset'), set = value('set'), full = args.indexOf('--latin')
  if (full >= 0) args.splice(full, 1)
  const [out, ...lines] = args
  if (!out) throw Error('Name an output .png')
  const base = saved ? preset(saved) : humanistRecipe()
  const values = humanistParameters({ ...base.values, ...(set && patch(set)) })
  const source = renderHumanist({ ...base, values })
  const L = (full >= 0 ? latin : letters)(source, { cache: false })
  if (L.errors.length) throw Error(L.errors.join('\n'))
  const all = L.font.keys.filter((k) => k.trim())
  const shown = lines.length ? lines : Array.from({ length: Math.ceil(all.length / 24) }, (_, i) => all.slice(i * 24, i * 24 + 24).join(''))
  const want = new Set(shown.join(''))
  for (const k of want) if (k.trim() && !all.includes(k)) throw Error('No drawing for ' + k)
  const issues = [
    ...inspectKeys(L, all.filter(k => want.has(k))),
    ...reviewHumanist(L, values).findings.filter(f => want.has(f.key)),
  ].filter(f => f.severity !== 'note')
  for (const f of issues) {
    console.log(f.severity, f.key, f.rule, (f.at ?? []).map(Math.round).join(','), JSON.stringify(f.evidence), f.detail ?? '')
  }
  if (issues.length) throw Error('Resolve the findings above before generating a new proof.')
  mkdirSync(dirname(out), { recursive: true })
  writeFileSync(out, render(L.font, shown, undefined, size).png)
  console.log(out + '  ' + all.length + ' characters')
}
