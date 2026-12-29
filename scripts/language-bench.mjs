// Compare an author's first draft with an equivalent, known-good compact drawing.
// Run from the project root. No font or source files are written.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { positional, readCall } from '../compose/part-options.mjs'
import { letters } from '../compose/letters.mjs'

const cases = []
function probe(group, reference, ...drafts) {
  for (const draft of drafts) cases.push({ group, reference, draft })
}
probe(
  'spacing',
  'I: post(0,700)',
  'I: post(0, 700)',
  'I: post( 0 , 700 )',
  'I: post(\n 0,\n 700\n)',
  'let height = 700\nI: post(0, $height)',
)
probe('arguments', 'I: post(0,700)', 'I: post(y0=0,y1=700)', 'I: post(0, y1=700)', 'I: post(y1=700, y0=0)')
probe(
  'arguments',
  'n: s=post(0,$x); a=arch(380)',
  'n: s=post(0,$x); a=arch(span=380)',
  'n: s=post(0,$x); a=arch(span=350)\nreplace n.a: with(span=380)',
)
probe(
  'expressions',
  'I: post(0,350)',
  'let height=cap/2\nI: post(0,$height)',
  'let height = cap / 2\nI: post(0,height)',
  'I: post(0,cap / 2)',
  'I: post(0,min(cap, 350))',
)
probe(
  'blocks',
  '_stick: params high=$cap; stem=post(0,$high)\nI: _stick',
  'piece stick(high=cap) {\n stem = post(0, high)\n}\nI {\n stick()\n}',
  '_stick: params high=$cap; stem=post(0,$high)\nI { _stick }',
)
probe('settings', 'join 130@35,30\nI: post(0,700)', 'let entry=130\njoin $entry@35,30\nI: post(0,700)')
probe('settings', 'sides n=42,40\nn: bay(338)', 'let side=42\nsides n=$side,$(side-2)\nn: bay(338)')
probe(
  'settings',
  'style Bold thick=100 thin=80\nI: post(0,700)',
  'let heavy=100\nstyle Bold thick=$heavy thin=$(heavy-20)\nI: post(0,700)',
)
probe(
  'controls',
  '# @control height {"min":500,"max":800}\nlet height=700\nI: post(0,$height)',
  'control height = 700 range(500,800)\nI: post(0,height)',
)

// A separate sweep crosses formatting, calling conventions and measurements
// at several sizes. Do not score mere parse success as a match.
for (const high of [510, 608, 691, 734, 812])
  for (const weight of [52, 83, 115]) {
    const ref = 'I: post(0,' + high + ',weight=' + weight + ')'
    const vars = 'let height = ' + high + ' width = ' + weight + '\n'
    // Cap height participates in automatic spacing even when ink is identical.
    probe('metrics', 'cap ' + high + '\n' + ref, vars + 'cap height\nI: post(0, cap, weight=width)')
    probe(
      'sweep',
      ref,
      vars + 'I: post (0, height, weight = width)',
      vars + 'I: post(y1=height, weight=width, y0=0)',
      vars + 'I: post(0, height, weight = width / 2 + width / 2)',
      vars + 'I: post(\n  0, height,\n  weight = width,\n)',
      vars + 'piece stick(w=80) { post(0, height, weight=w) }\nI { stick(w=width) }',

      vars + 'I: post(0, max(height, 200), weight=min(width, 200))',
      vars + 'I: post(0u, ' + high + 'u, weight=' + weight + 'u)',
    )
  }
probe('sweep', 'sides n=42,40\nn: bay(338)', 'let side = 42\nsides n=side, side - 2\nn: bay(338)')
probe('sweep', 'join 130@35,30\nI: post(0,700)', 'let entry=130\njoin entry @ 35deg, 30u\nI: post(0,cap)')

// Held-out shapes from the published construction cards. Convert positional
// dimensions to named ones and reverse their order, without changing options.
for (const page of ['drawing-parts', 'brush']) {
  const docs = readFileSync(new URL('../docs/' + page + '.md', import.meta.url), 'utf8')
  for (const [, kind, example] of docs.matchAll(/^\| `(\w+)\(.*?\)` \| .+? `([^`]+)` \|$/gm)) {
    const { name, args, opts, suffix } = readCall(example)
    assert.equal(name, kind)
    const names = positional(name, args.length)
    const named = args.map((v, i) => names[i] + ' = ' + v).reverse()
    const options = Array.from(opts, ([k, v]) => k + ' = ' + v)
    const body = [...named, ...options].join(',\n    ')
    probe('guide', 'X: ink=' + example, 'X {\n  ink = ' + name + '(\n    ' + body + '\n  )' + suffix + '\n}')
  }
}

function snapshot(source) {
  const d = letters(source, { cache: false })
  assert.deepEqual(d.errors, [], source)
  const { sides, join, styles, controls } = d.source
  const drawings = d.keys.map((k) => [k, d.outline(k), d.font.get(k).advance])
  assert.ok(drawings.length)
  return { drawings, settings: d.settings, pairs: d.font.pairs, sides, join, styles, controls }
}
let passed = 0
for (const { group, reference, draft } of cases) {
  const expected = snapshot(reference)
  try {
    assert.deepEqual(snapshot(draft), expected)
    passed++
  } catch (e) {
    console.log(group, JSON.stringify(draft), e.message.slice(0, 120))
  }
}
console.log(passed + '/' + cases.length + ' matched the reference')
if (passed !== cases.length) process.exitCode = 1
