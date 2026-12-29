import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { letters } from '../compose/letters.mjs'
import { parse, settings } from '../compose/notation.mjs'

const page = readFileSync(new URL('../docs/start.md', import.meta.url), 'utf8')
const source = [...page.matchAll(/```letters\n([\s\S]*?)```/g)].map((m) => m[1]).join('\n')

test('the start page draws cleanly and gives away no letters', () => {
  const F = parse(source)
  assert.deepEqual(F.errors, [])
  for (const key of F.source.keys()) assert.match(key, /^_/)
  // Named x.something so that the pieces can be built without posing as a letter.
  const L = letters(source + '\nx.a: _twin\nx.b: _long\nx.c: _pair\nx.d: b=_post\n')
  assert.deepEqual(L.errors, [])
  assert.deepEqual(
    L.review().findings.filter((h) => h.severity !== 'note'),
    [],
  )
})

test('the current and legacy references name every setting', () => {
  for (const name of Object.keys(settings))
    if (!['attach'].includes(name)) assert.ok(new RegExp('`[^`]*\\b' + name + ' ').test(page + readFileSync('docs/brush.md', 'utf8')), name)
})
