import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { section } from '../dist/index.js'
import { letters, characters } from '../compose/letters.mjs'
import { partCorrespondence } from '../compose/part-correspondence.mjs'
import { inspectKeys } from '../compose/inspect-keys.mjs'
import { reviewOldstyle } from '../compose/oldstyle-review.mjs'
import { ops } from '../scripts/runtime.mjs'

const fixture = readFileSync(new URL('./fixtures/oldstyle-04.letters', import.meta.url), 'utf8')
const recipe = JSON.parse(fixture.split('\n')[0].slice('# Runery foundation v1 '.length))
const program =
  'foundation oldstyle ' +
  Object.entries(recipe.values)
    .map((p) => p.join('='))
    .join(' ') +
  '\n'
const draw = (source) => letters(source, { only: 'CG', unspaced: true, cache: false })
const before = draw(fixture)
const live = draw(program)
const upright = (L, k) =>
  ops.outline(L.font.get(k)).transform([1, 0, -Math.tan((L.settings.slant * Math.PI) / 180), 1, 0, 0])
const cuts = (shape, y) => section(shape, [0, y]).ink

test('Old Style 04 flags the broken upper join of both open capitals and the shelf and short bar of G', () => {
  assert.deepEqual(before.errors, [])
  const expected = ['C:beak_notch', 'G:beak_notch', 'G:gate_shelf', 'G:short_cross_stroke']
  const names = (issues) => issues.map((i) => i.key + ':' + i.rule).sort()
  const checks = reviewOldstyle(before, recipe.values)
  assert.deepEqual(names(checks.findings), expected)
  assert.deepEqual(names(inspectKeys(before, before.keys)), expected)
  assert.deepEqual(
    names(before.review().findings.filter((i) => expected.includes(i.key + ':' + i.rule))),
    expected,
  )
})

// Independent geometry witnesses on the original 686-unit cap. These assertions
// do not depend on the names of parts, curve count, winding or inspector.
for (const k of 'CG')
  test('Old Style 04 ' + k + ' has an uninterrupted inside curve into the top terminal', () => {
    function retreat(L) {
      const ink = upright(L, k)
      let peak = -Infinity,
        back = 0
      for (let y = 614; y > 514; y -= 0.25) {
        const line = cuts(ink, y)
        assert.equal(line.length, 2)
        const edge = line[1][0]
        peak = Math.max(peak, edge)
        back = Math.max(back, peak - edge)
      }
      return back
    }
    assert.ok(retreat(before) > 5.5)
    const actual = retreat(live)
    assert.ok(actual < 0.5, k + ' inner edge doubles back ' + actual.toFixed(2) + ' units')
  })

test('Old Style 04 G descends continuously from the upright into the bowl', () => {
  function jump(L) {
    const ink = upright(L, 'G')
    let worst = 0
    for (let y = 48; y < 127; y += 0.25)
      worst = Math.max(worst, cuts(ink, y + 0.25).at(-1)[1] - cuts(ink, y).at(-1)[1])
    return worst
  }
  assert.ok(jump(before) > 59)
  const actual = jump(live)
  assert.ok(actual < 2, 'Shelf below the post is ' + actual.toFixed(2) + ' units')
})

test('Old Style 04 G has a distinct inward bar, longer inside than the outside serif', () => {
  function reach(L) {
    const ink = upright(L, 'G')
    const [left, right] = cuts(ink, 170).at(-1)
    const [start, end] = cuts(ink, 265).at(-1)
    return { inside: left - start, outside: end - right }
  }
  const prior = reach(before)
  assert.ok(prior.inside < prior.outside)
  const { inside, outside } = reach(live)
  assert.ok(
    inside > outside * 1.5 && inside > 80,
    'Inward reach ' + inside.toFixed(2) + ', outward ' + outside.toFixed(2),
  )
})

test('the gate checks stay active for part edits and identify the two faults separately', () => {
  for (const [edit, expected] of [
    ['y0=46', ['gate_shelf']],
    ['reach=48,leftFlat=12', ['short_cross_stroke']],
    ['reach=110,leftFlat=78', []],
  ]) {
    const L = draw('foundation oldstyle\nreplace G.stem: with(' + edit + ')\n')
    assert.deepEqual(L.errors, [])
    assert.deepEqual(
      reviewOldstyle(L).findings.map((f) => f.rule),
      expected,
    )
    for (const rule of expected)
      assert.ok(inspectKeys(L, ['G']).some((f) => f.rule === rule && f.severity === 'error'))
  }
})

test('Old Style C and G use the same arc and keep all their parts at the limits', () => {
  assert.deepEqual(live.affected(['_capOpen']), ['C', 'G'])
  for (const [axis, steps] of Object.entries({
    width: [0.86, 0.96, 1, 1.04, 1.14],
    stem: [66, 84, 112],
    capHeight: [640, 686, 730],
    stress: [8, 24, 32],
    cup: [0, 4, 8],
    slant: [-10, 0, 12],
  })) {
    const samples = steps.map((v) => ({
      at: { [axis]: v },
      source: 'foundation oldstyle ' + axis + '=' + v + '\n',
    }))
    for (const s of samples) {
      const L = draw(s.source)
      assert.deepEqual(L.errors, [])
      assert.deepEqual(inspectKeys(L, L.keys), [], s.source)
    }
    const report = partCorrespondence(samples, { only: 'CG' })
    assert.deepEqual(report.findings, [], axis)
    // The flat limit still authors a cubic. PathKit shortens that exact
    // horizontal curve to a line in the static union at zero cup.
    const transitions = report.notes.map((n) => [n.key, n.stage, n.rule, n.before, n.after])
    assert.deepEqual(transitions, axis === 'cup' ? [['G', 'ink', 'edge_kind', 'line', 'cubic']] : [], axis)
  }
  for (const settings of [
    'width=.86 stem=66 hair=46 stress=8 roundness=.95 slant=-10 capHeight=730 aperture=-14',
    'width=.86 stem=112 hair=24 stress=32 roundness=1.05 slant=12 capHeight=730 aperture=22',
    'width=1.14 stem=66 hair=24 stress=8 serifStyle=wedge bracket=56 reach=58 tension=.75 cup=8 slant=-10',
    'width=.86 stem=112 hair=46 stress=32 serifStyle=slab bracket=24 reach=30 tension=.45 slant=12',
  ]) {
    const L = draw('foundation oldstyle ' + settings + '\n')
    assert.deepEqual(L.errors, [])
    assert.deepEqual(inspectKeys(L, L.keys), [], settings)
  }
})

test('Old Style 04 is clean after repair', () => {
  assert.deepEqual(live.errors, [])
  assert.deepEqual(inspectKeys(live, live.keys), [])
  assert.deepEqual(reviewOldstyle(live, recipe.values).findings, [])
  const dependents = characters(program, 'CGÇĞČĆ', { unspaced: true, cache: false })
  assert.deepEqual(dependents.errors, [])
  assert.deepEqual(inspectKeys(dependents, dependents.keys), [])
})
