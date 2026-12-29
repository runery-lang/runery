import test from 'node:test'
import assert from 'node:assert/strict'
import {letters} from '../compose/letters.mjs'
import {feedback, suggestions, terminalReview} from '../scripts/reuse.mjs'
import {equivalent} from '../compose/compact.mjs'
import {inspectKeys} from '../compose/inspect-keys.mjs'

test('compact suffix and explicit upstroke override',()=>{
  const s='thin 40\nA: 0,0 0,350; ~ slash 350 350 up'
  const d=letters(s)
  assert.deepEqual(d.errors,[])
  assert.ok(equivalent(d,letters('upstroke 40\n'+s)))
  assert.ok(!equivalent(d,letters('upstroke 56\n'+s)))
})
test('receipts expose pieces and replay cheaper rows, including all dependents',()=>{
  const s='_a: 0,0 0,500\nA: _a\nB: 0,0 0,500'
  assert.match(feedback(letters(s),s).join(' '),/_a/)
  const t='A: 0,0 0,500\nB: 0,0 0,500'
  assert.ok(feedback(letters(t),t).includes('Same ink, shorter · B: A'))
  const u=t.replace('B: 0','B: foo=0')+'\nC: B.foo'
  assert.deepEqual(suggestions(letters(u),u,letters(u).discoverReuse()),["C: A"])
})
test('flag independent additions without requiring a particular glyph name',()=>{
  const base='serif book\nthick 119 thin 43\nreach 50\nlet deep=201\nF: yard(410,700,$deep)\n'
  const old=letters(base+'X: spine(440,700); fill -42,24 -42,209 102,71; fill 480,676 480,491 338,629')
  assert.match(terminalReview(old).join(' '),/X.part2.*F.*26/)
  const src=base+'X: spine(440,700,drop=$deep,pull=.78)'
  const d=letters(src)
  assert.deepEqual(d.errors,[])
  assert.deepEqual(terminalReview(d),[])
  assert.deepEqual(inspectKeys(d,['X']),[])
  const changed=letters(src.replace('201','195'))
  for(const k of 'FX') assert.notEqual(d.outline(k),changed.outline(k))
  assert.ok(letters(src.replace('201','25')).errors.length)
})
