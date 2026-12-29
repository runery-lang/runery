import assert from 'node:assert/strict'
import { test } from 'node:test'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { foundation, parameters } from '../compose/foundation.mjs'
import { letters } from '../compose/letters.mjs'
import { bases } from '../compose/latin.mjs'
import { section } from '../dist/index.js'
import { inspectKeys } from '../scripts/letters.mjs'

test('catch the visible step left by a bar inside an e, in both contour directions', () => {
  const bad = 'thick 86 thin 79\ne: bowl=432,249@N 220,470.5@W 0,250@S 220,29.5@E 404,119@55; bar=0,251 432,251'
  const a = letters(bad)
  const issue = inspectKeys(a, ['e']).find((f) => f.rule === 'bar_step')
  assert.deepEqual(issue.evidence, { width: 43, height: 37.5 })
  const reverse = letters('e: path ' + a.raw.get('e').layers[0].reverse().d)
  assert.ok(inspectKeys(reverse, ['e']).some((f) => f.rule === 'bar_step'))
  const fixed = letters(bad.replace('432,249', '432,211.5'))
  assert.deepEqual(inspectKeys(fixed, ['e']), [])
})

test('both routes produce a complete base set with clean individual outlines', async () => {
  for (const [name, settings] of [
    ['geometric', {}],
    ['geometric', { width: 0.8 }],
    ['geometric', { width: 0.8, serif: 48, cup: 10 }],
    ['geometric', { serif: 48 }],
    ['editorial', { cup: 8 }],
  ]) {
    const source = await foundation(name, settings)
    const L = letters(source, { unspaced: true })
    assert.deepEqual(L.errors, [])
    assert.deepEqual(L.missing(bases), [])
    assert.deepEqual(inspectKeys(L, L.keys), [])
    const i = L.raw.get('I').layers[0]
    if (name === 'geometric')
      assert.equal(
        section(i, [-50, 350]).ink[0].reduce((a, b) => b - a),
        86,
      )
    // A stem pushed through the middle of the cup leaves a third interval.
    if (settings.cup) assert.equal(section(i, [-50, settings.cup / 2]).ink.length, 2)
  }
})

test('regeneration keeps manual work and settings, refuses unrelated drawings', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'runery-base-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const run = (args, expected = 0, input = '') => {
    const r = spawnSync(process.execPath, ['runery.mjs', args[0], dir, ...args.slice(1), '--json'], {
      input,
      encoding: 'utf8',
    })
    assert.equal(r.status, expected, r.stdout + r.stderr)
    return JSON.parse(r.stdout || r.stderr)
  }
  const generated = run(['foundation', 'geometric', '--set', 'width=.8'])
  assert.equal(generated.drawn, 72)
  assert.ok(readFileSync(generated.picture).length > 100)
  run(['draw', 'hand'], 0, 'I: custom=10,0 10,710\n')
  const changed = run(['foundation', '--set', 'serif=48,cup=10'])
  assert.deepEqual(changed.pinned, ['I'])
  assert.equal(changed.values.width, 0.8)
  const old = readFileSync(generated.source, 'utf8')
  assert.match(letters(dir).write('I'), /custom=/)
  run(['foundation', '--set', 'widht=.8'], 2)
  assert.equal(readFileSync(generated.source, 'utf8'), old)
  writeFileSync(generated.source, 'Q: stroke=0,0 0,500\n')
  run(['foundation', 'geometric'], 2)
  assert.equal(readFileSync(generated.source, 'utf8'), 'Q: stroke=0,0 0,500\n')
  assert.throws(() => parameters('geometric', { width: 0 }), /width/)
})
