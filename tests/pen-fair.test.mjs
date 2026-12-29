import test from 'node:test'
import assert from 'node:assert/strict'
import { letters, createLetterSession } from '../compose/letters.mjs'
import { readFileSync } from 'node:fs'
function fixture(name) {
  return readFileSync(new URL('./fixtures/fairness/' + name + '.letters', import.meta.url), 'utf8').replace(
    /^.*\n/,
    '',
  )
}
for (const name of ['round', 'italic', 'roman'])
  test('penFair bounds and coverage in ' + name, () => {
    const raw = fixture(name),
      build = createLetterSession(),
      before = build(raw),
      after = build('penFair 6\n' + raw)
    assert.deepEqual(after.errors, [])
    assert.deepEqual(after.review().findings, [])
    for (const k of ['S', '&']) {
      const r = after.penReports[k]
      if (k === 'S' && name === 'roman') {
        assert.equal(before.outline(k), after.outline(k))
        assert.equal(r, undefined)
        continue
      }
      assert.ok(r.after.variation < r.before.variation && r.after.excess <= r.before.excess)
      assert.deepEqual(r.after.coverage, r.before.coverage)
      assert.ok(r.trials <= 2)
      const n = raw
        .split('\n')
        .find((x) => x.startsWith(k + ':'))
        .split(';')[0]
        .match(/\d+,\d+,\d+/g).length
      assert.ok(
        r.changes.every((c) => c.index > 0 && c.index < n - 1 && c.move <= 6 && Math.abs(c.width) <= 6.0001),
      )
      assert.ok(r.changes.some((c) => c.move > 0))
      assert.ok(r.changes.some((c) => c.width !== 0))
      if (name === 'italic' && k === 'S') {
        assert.equal(r.trials, 2)
        assert.equal(r.changes.length, 1)
        assert.equal(r.changes[0].index, 4)
      }
      assert.equal(after.measureFairness(k).after.variation[1], r.after.variation)
    }
    assert.equal(build(raw).outline('S'), before.outline('S'))
  })
test('explicit outlines and unrelated keys are unchanged', () => {
  const x = fixture('stress') + '\nZ: 50,650,68 400,650,68 50,50,68 400,50,68\n'
  const d = letters(x),
    p = letters('penFair 6\n' + x)
  assert.deepEqual(p.penReports, {})
  for (const k of ['&', 'S', 'Z']) assert.equal(p.outline(k), d.outline(k))
  assert.ok(letters('penFair 9\n' + fixture('round')).errors.length)
})
test('outline fitting starts at the accepted pen geometry', () => {
  const d = letters('penFair 6 fair 4\n' + fixture('italic'))
  assert.deepEqual(d.errors, [])
  assert.deepEqual(d.review().findings, [])
  for (const k of ['S', '&'])
    assert.equal(d.penReports[k].after.variation, d.fairReports[k].before.variation[1])
})
