import test from 'node:test'
import assert from 'node:assert/strict'
import { family, rect } from 'runery-lang'
import { axis, inspectVariable, compileVariable } from 'runery-lang/variable'

const design = {
  axes: ['STEM', 'RISE', 'LEFT', 'DROP'].map((tag) => axis(tag, -1, 0, 1)),
  axisGroups: [['STEM', 'RISE'], ['LEFT'], ['DROP']],
  maxDrawError: 0.001,
  draw: ({ STEM, RISE, LEFT, DROP }) =>
    family('Grouped', {}).letter(
      'I',
      () => rect(0, -10 * DROP, 80 + 20 * STEM + 5 * STEM * RISE + 5 * LEFT, 700 + 10 * RISE),
      30,
    ),
  samples: [{ STEM: 0.7, RISE: 0.35, LEFT: -0.5, DROP: 0.1 }],
}
test('four axes compile in 13 masters with a local interaction and mixed locations', () => {
  assert.throws(() => inspectVariable({ ...design, axisGroups: undefined }), /64/)
  const { verification } = compileVariable(design)
  assert.equal(verification.masters.length, 13)
  assert.ok(verification.drawComparison.error < 0.001)
  assert.ok(verification.samples.length > 13)
})
test('reject unmodelled interactions and invalid partitions', () => {
  const r = inspectVariable({ ...design, axisGroups: design.axes.map((a) => [a.tag]) })
  assert.equal(r.ok, false)
  assert.ok(r.findings.some((f) => f.rule === 'draw_error'))
  assert.throws(() => inspectVariable({ ...design, axisGroups: [['STEM']] }), /Missing/)
  assert.throws(() => inspectVariable({ ...design, axisGroups: [['STEM', 'STEM']] }), /repeated/)
  assert.throws(() => inspectVariable({ ...design, maxDrawError: undefined }), /maxDrawError/)
})

test('group checks catch a pair adjustment that only appears when axes change together', () => {
  const d = {
    ...design,
    draw(loc) {
      const f = design.draw(loc)
      f.kern('I', 'I', 20 * loc.LEFT * loc.DROP)
      return f
    },
  }
  const r = inspectVariable(d)
  assert.equal(r.ok, false)
  assert.ok(r.findings.some((f) => f.rule === 'metric_error' && f.detail.includes('Kerning')))
})
