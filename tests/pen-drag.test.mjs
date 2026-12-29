import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { letters, createLetterSession } from '../compose/letters.mjs'
const input = (x) =>
  readFileSync(new URL('./fixtures/fairness/italic.letters', import.meta.url), 'utf8')
    .replace(/^.*\n/, 'penFair 6\n')
    .replace('404,171', x + ',171')
test('small pen edits settle on canonical output and never leak into another session', () => {
  const run = createLetterSession({ penStep: 0.75 })
  const origin = run(input(404))
  const src = input(406)
  const target = letters(src)
  const frames = []
  for (let i = 0; i < 22; i++) {
    const d = run(src)
    assert.deepEqual(d.errors, [])
    assert.deepEqual(d.review().findings, [])
    assert.equal(d.outline('&'), origin.outline('&'))
    const report = d.penReports.S
    assert.notEqual(report.transition, 'fallback')
    frames.push(d.outline('S'))
    if (!report.transition) break
    assert.notEqual(d.outline('S'), target.outline('S'))
    assert.equal(createLetterSession()(src).outline('S'), target.outline('S'))
  }
  assert.ok(frames.length > 3)
  assert.equal(new Set(frames).size, frames.length)
  assert.equal(frames.at(-1), target.outline('S'))
  assert.equal(run(src).outline('S'), target.outline('S'))
})
test('continuous session handles reversals, then release at the same position', () => {
  const run = createLetterSession({ penStep: 0.75 })
  for (const x of [396, 397, 398, 398.25, 398, 397.75, 397.5, 398, 399, 399.5, 400, 404]) {
    const d = run(input(x))
    assert.deepEqual(d.errors, [])
    assert.deepEqual(d.review().findings, [])
    assert.notEqual(d.penReports.S.transition, 'fallback')
  }
  let end
  for (let j = 0; j < 30; j++) {
    end = run(input(404))
    if (end.penReports.S.transition !== 'moving') break
  }
  assert.equal(end.outline('S'), letters(input(404)).outline('S'))
})
test('invalid step, incompatible configuration and disabled previews', () => {
  for (const penStep of [NaN, Infinity, 0, -1]) assert.throws(() => createLetterSession({ penStep }), /penStep/)
  const run = createLetterSession({ penStep: 0.75 })
  run(input(404))
  const src = input(406).replace('penFair 6', 'penFair 4')
  assert.equal(run(src).outline('S'), letters(src).outline('S'))
  const plain = input(404).replace('penFair 6', '')
  assert.deepEqual(run(plain).penReports, {})
})
