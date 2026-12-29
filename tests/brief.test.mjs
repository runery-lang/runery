import test from 'node:test'
import assert from 'node:assert/strict'
import { family, glyph, rect, range, fairing, restore, reviewer, guard } from '../dist/index.js'
import { ops } from '../scripts/runtime.mjs'
import { loadDesign } from './fixtures/geometry.mjs'

function demo() {
  const f = family('Brief', { cap: range(700, 650, 770), width: 70 })
    .glyph('I', (p) => glyph(200, rect(65, 0, p.width, p.cap)))
    .glyph(' ', () => glyph(200))
  const policy = {
    ops,
    required: 'I ',
    rules: [
      ({ get, check }) => {
        const I = get('I')
        check('I', 'cap', I.bounds?.top, 700, { tolerance: 0.05 })
        check('I', 'stem_ink', I.ink, [48000, 50000])
        check('I', 'balanced', I.leftBearing - I.rightBearing, 0)
        check(' ', 'space', get(' ').advance, I.advance)
      },
    ],
  }
  return { f, policy }
}

test('a clean outline that violates a family decision is blocked, with a measured reason', () => {
  const { f, policy } = demo(),
    review = guard(f, policy)
  const first = review.check()
  assert.equal(first.summary.measurements, 4)
  assert.ok(first.observations.every((r) => r.pass))
  const report = review.edit({ cap: 701 })
  assert.equal(report.committed, false)
  assert.equal(report.findings.length, 1)
  assert.equal(report.findings[0].rule, 'cap')
  assert.equal(report.findings[0].evidence.actual, 701)
  assert.equal(f.values.cap, 700)
  assert.ok(!review.edit({ width: 80 }).ok)
})
test('coverage, missing observations and invalid rules cannot silently disappear', () => {
  const { f } = demo()
  const coverage = reviewer({ ops, required: 'IX', rules: [() => assert.fail()] })
  assert.equal(coverage(f).findings[0].rule, 'missing_glyph')
  assert.equal(reviewer({ ops })(family('Empty', {})).findings[0].rule, 'empty_family')
  const review = (rule) => reviewer({ ops, rules: [rule] })(f)
  for (const x of [NaN, Infinity, undefined]) {
    const result = review(({ check }) => check('I', 'width', x, 70))
    assert.equal(result.ok, false)
    assert.equal(result.observations[0].actual, null)
  }
  assert.throws(() => review(({ check }) => check('I', 'width', 70, [100, 60])), /ordered/)
  assert.throws(() => review(async () => {}), /synchronously/)
})
test('a preset records the bounded pass and reproduces the actual drawing', () => {
  const a = loadDesign(),
    b = loadDesign()
  const fix = fairing(ops, { limit: 8, budget: 140 })
  a.font.set({ tension: 0.22 }).finish(fix)
  const save = JSON.parse(JSON.stringify(a.font.preset()))
  assert.deepEqual(save.finish, { kind: 'fair', limit: 8, budget: 140 })
  const before = b.font.preset()
  assert.throws(() => b.font.load(save), /saved handle/)
  assert.throws(() => restore(b.font, { ...save, finish: { ...save.finish, budget: 999999 } }, ops), /budget/)
  assert.throws(() => restore(b.font, { ...save, finish: null }, ops), /Invalid/)
  assert.deepEqual(b.font.preset(), before)
  const pass = restore(b.font, save, ops)
  const aG = a.font.get('G'),
    bG = b.font.get('G')
  assert.ok(pass.describe(bG).changes.length)
  assert.deepEqual(pass.describe(bG), fix.describe(aG))
  assert.equal(ops.outline(aG).d, ops.outline(bG).d)
  restore(b.font, before, ops)
  assert.deepEqual(b.font.preset(), before)
})
test('the handle pass preserves congruent mirrored brackets across both ends of I', () => {
  const { font } = loadDesign()
  font.set({ stem: 94, hair: 29, reach: 54, bracket: 47, tension: 0.38 })
  const pass = fairing(ops, { limit: 8, budget: 140 })
  font.finish(pass)
  const report = pass.describe(font.get('I'))
  assert.ok(report.changes.length >= 4)
  assert.ok(report.bound <= 8)
  const deltas = new Set(report.changes.map((c) => c.delta))
  assert.equal(deltas.size, 1)
})
