// Render text in an old style design and print the findings for the letters shown.
//   node examples/foundations/oldstyle/proof.mjs out.png "text" ["text" ...]
//     [--size 90] [--preset book-text] [--set stem=92,aForm=single]
// Text is drawn from the completed western set. Without text it shows that whole set.
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { latin } from '../../../compose/letters.mjs'
import { oldstyleParameters, renderOldstyle } from '../../../compose/oldstyle-foundation.mjs'
import { reviewOldstyle } from '../../../compose/oldstyle-review.mjs'
import { inspectKeys } from '../../../compose/inspect-keys.mjs'
import { render } from '../../../scripts/look.mjs'
import { patch, preset } from './build.mjs'

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2)
  const value = (name) => {
    const i = args.indexOf('--' + name)
    return i < 0 ? undefined : args.splice(i, 2)[1]
  }
  const size = Number(value('size') ?? 90),
    saved = value('preset'),
    set = value('set')
  const [out, ...lines] = args
  if (!out) throw Error('Name an output .png')
  const base = saved ? preset(saved) : { name: 'oldstyle', values: {} }
  const values = oldstyleParameters({ ...base.values, ...(set && patch(set)) })
  const source = renderOldstyle({ ...base, version: 2, values })
  const L = latin(source, { cache: false })
  if (L.errors.length) throw Error(L.errors.join('\n'))
  const all = L.font.keys.filter((k) => k.trim())
  const shown = lines.length ? lines : Array.from({ length: Math.ceil(all.length / 24) }, (_, i) => all.slice(i * 24, i * 24 + 24).join(''))
  const want = new Set(shown.join(''))
  for (const k of want) if (k.trim() && !all.includes(k)) throw Error('No drawing for ' + k)
  const issues = [
    ...inspectKeys(L, all.filter(k => want.has(k))),
    ...reviewOldstyle(L, values).findings.filter(f => want.has(f.key)),
  ].filter(f => f.severity !== 'note')
  for (const f of issues) {
    console.log(f.severity, f.key, f.rule, (f.at ?? []).map(Math.round).join(','), JSON.stringify(f.evidence), f.detail ?? '')
  }
  if (issues.length) throw Error('Resolve the findings above before generating a new proof.')
  mkdirSync(dirname(out), { recursive: true })
  writeFileSync(out, render(L.font, shown, undefined, size).png)
  console.log(out + '  ' + all.length + ' characters')
}
