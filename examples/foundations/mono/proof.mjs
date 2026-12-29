// Render text in a mono design and print the findings for the letters shown.
//   node examples/foundations/mono/proof.mjs out.png "text" ["text" ...]
//     [--size 90] [--preset bold] [--set weight=92,aForm=single] [--latin]
// Without text it shows the drawn set, or the whole Latin set with --latin.
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { latin, letters } from '../../../compose/letters.mjs'
import { monoParameters, renderMono } from '../../../compose/mono-foundation.mjs'
import { inspectKeys } from '../../../compose/inspect-keys.mjs'
import { render } from '../../../scripts/look.mjs'
import { patch, preset } from './build.mjs'

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2)
  const value = (name) => {
    const i = args.indexOf('--' + name)
    return i < 0 ? undefined : args.splice(i, 2)[1]
  }
  const size = value('size'),
    saved = value('preset'),
    set = value('set'),
    full = args.indexOf('--latin')
  if (full >= 0) args.splice(full, 1)
  const [out, ...lines] = args
  if (!out) throw Error('Name an output .png')
  const base = saved ? preset(saved) : { name: 'mono', values: {} }
  const source = renderMono({ ...base, version: 2, values: monoParameters({ ...base.values, ...(set && patch(set)) }) })
  const L = full >= 0 ? latin(source, { cache: false }) : letters(source, { cache: false })
  if (L.errors.length) throw Error(L.errors.join('\n'))
  const all = L.font.keys.filter((k) => k.trim())
  const shown = lines.length ? lines : Array.from({ length: Math.ceil(all.length / 24) }, (_, i) => all.slice(i * 24, i * 24 + 24).join(''))
  const want = new Set(shown.join(''))
  for (const k of want) if (k.trim() && !all.includes(k)) throw Error('No drawing for ' + k)
  for (const f of inspectKeys(L, all.filter((k) => want.has(k))))
    if (f.severity !== 'note') console.log(f.severity, f.key, f.rule, (f.at ?? []).map(Math.round).join(','), JSON.stringify(f.evidence))
  mkdirSync(dirname(out), { recursive: true })
  writeFileSync(out, render(L.font, shown, undefined, size).png)
  console.log(out + '  ' + all.length + ' characters')
}
