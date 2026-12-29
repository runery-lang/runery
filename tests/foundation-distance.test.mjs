import { test } from 'node:test'
import assert from 'node:assert/strict'
import { rect } from '../dist/index.js'
import { sample, distance, measure } from '../scripts/foundation-distance.mjs'
import { bases } from '../compose/latin.mjs'

test('the distance treats bearings as irrelevant and preserves vertical position and holes', () => {
  const square = rect(0, -50, 100, 100)
  const a = sample(square)
  const b = sample(square.translate(212, 0))
  const c = sample(rect(0, -50, 50, 100))
  const hollow = sample(square.compound(rect(25, -25, 50, 50).reverse()))
  assert.equal(distance(a, b), 0)
  assert.equal(distance(a, c), 0.5)
  assert.equal(distance(a, c), distance(c, a))
  assert.equal(distance(a, hollow), 0.25)
  assert.equal(distance(a, sample(square.translate(0, 100))), 1)
})

test('a construction switch affects only its own glyph and every occurrence counts', async () => {
  const settings = { family: 'geometric', axis: 'aForm' }
  const one = await measure({ ...settings, word: 'a' })
  const many = await measure({ ...settings, word: 'a Ra' })
  assert.equal(one.bases, bases)
  assert.equal(one.results[0].baseChanged, 'a')
  assert.ok(one.results[0].wordPct > 10)
  assert.equal(many.word, 'aRa')
  assert.equal(many.results[0].wordChanged, 'aa')
  assert.equal(one.results[0].basePct, many.results[0].basePct)
  assert.ok(Math.abs((one.results[0].wordPct * 2) / 3 - many.results[0].wordPct) <= 0.01)
})

test('measure compares dependent controls with serifs active and handles composed words', async () => {
  const report = await measure({ family: 'geometric', axis: 'serifWeight', word: 'E\u0301F' })
  assert.equal(report.word, 'ÉF')
  assert.ok(report.results[0].settings.serif > 0)
  assert.ok(report.results[0].wordPct > 0)
  await assert.rejects(measure({ word: '  ' }), /visible/)
  await assert.rejects(measure({ word: 'Ω' }), /Unsupported/)
  await assert.rejects(measure({ axis: 'weight', presets: true }), /Choose/)
  await assert.rejects(measure({ axis: 'oops' }), /Unknown axis/)
  await assert.rejects(measure({ family: 'oops' }), /Unknown family/)
})
