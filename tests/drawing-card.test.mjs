import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { letters } from '../compose/letters.mjs'
import { registry } from '../compose/foundation.mjs'

function cli(...args) {
  const r = spawnSync(process.execPath, ['runery.mjs', ...args], { encoding: 'utf8' })
  assert.equal(r.status, 0, r.stderr + r.stdout)
  return r.stdout.trim()
}

test('the short guide contains runnable custom and foundation drawings and links to the complete guide', () => {
  const card = cli('agent')
  const all = cli('agent', 'full')
  assert.ok(card.length < all.length / 5)
  for (const guide of [card, all]) {
    assert.match(guide, /No screenshots.*until checks pass/)
    assert.match(guide, /further edit restarts the checks/)
    assert.doesNotMatch(guide, /Open its PNG|Read the picture and the findings together/i)
  }
  const examples = [...card.matchAll(/```text\n([\s\S]*?)```/g)]
  assert.equal(examples.length, 2)
  const keys = [72, 3]
  for (const [, src] of examples) {
    const L = letters(src, { unspaced: true })
    assert.deepEqual(L.errors, [])
    assert.equal(L.keys.length, keys.shift())
  }
  assert.ok(all.includes('replace R.leg:'))
})

test('every construction in the index has a valid example and the model can request just one', () => {
  const table = cli('agent', 'parts')
  const rows = [...table.matchAll(/^\| `(\w+)\(.*?\)` \| .+? `([^`]+)` \|$/gm)]
  assert.ok(rows.length >= 21)
  for (const [, name, ex] of rows) {
    assert.ok(ex.startsWith(name + '('))
    const L = letters('X: piece=' + ex + '\n', { unspaced: true })
    assert.deepEqual(L.errors, [], name)
    assert.ok(L.raw.get('X'), name)
  }
  const brief = JSON.parse(cli('agent', 'arch', '--json')).guide
  assert.ok(brief.includes('arch(378,'))
  assert.ok(brief.length < 280)
})

test('a family control card covers its schema with a compact JSON option', () => {
  for (const [name, group] of Object.entries(registry)) {
    const text = cli('foundation', name, '--schema')
    for (const [key, spec] of Object.entries(group))
      assert.ok(text.includes(key + '=' + spec.default + ' ('), name + ' ' + key)
    assert.deepEqual(
      JSON.parse(cli('foundation', name, '--schema', '--json')),
      JSON.parse(JSON.stringify(group)),
    )
  }
  assert.deepEqual(JSON.parse(cli('foundation', '--schema', '--json')), JSON.parse(JSON.stringify(registry)))
})
