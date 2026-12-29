import test from 'node:test'
import assert from 'node:assert/strict'
import { letters } from '../compose/letters.mjs'
import { inspectKeys } from '../compose/inspect-keys.mjs'
import { curvature } from '../dist/geometry.js'
import { joinError } from '../dist/joins.js'

const header =
  'thick 170 thin 96 x 490 asc 740 cap 700 desc -225 gap 42 minimum 14 ends round slant 14 soft 36'
const sketch = `${header}
n: ~ s=ink 0 80 -35 420;a=scoop 310 410 my=245 → b=flick 0 252 135 157 at=310
h: ~ s=ink 0 80 -37 659;n.a → n.b
m: ~ n.s;n.a pair=310 → n.b at=310;dab 310 80
j: ~ tail=ink 0 410 0 -63 → end=bow 0 -50 -129 -163 -293 -121 131;dab 14 665 182`
test('undeclared residuals fail both fast and strict geometry review', () => {
  const d = letters(sketch.replaceAll(' → ', ';'))
  assert.deepEqual(d.errors, [])
  for (const findings of [inspectKeys(d, d.keys), d.review().findings]) {
    for (const key of 'nhmj')
      assert.ok(
        findings.some((f) => f.key === key && f.rule === (key === 'j' ? 'exposed_pen_join' : 'exposed_cap')),
        key,
      )
  }
})
test('trims shelves and rounded caps while matching signed curvature on both sides', () => {
  const d = letters(sketch)
  assert.deepEqual(d.errors, [])
  assert.deepEqual(inspectKeys(d, d.keys), [])
  for (const key of 'nhmj') {
    const { sites } = d.flowReports[key][0]
    assert.equal(sites.length, 2)
    if (key !== 'j') assert.ok(sites.some((s) => Math.abs(s.trimmed - 45.033) < 0.01))
    else assert.ok(sites.every((s) => s.before.degrees > 38))
    for (const s of sites) for (const m of s.checks) assert.ok(m.degrees < 0.001 && m.jump < 1e-6)
    const edges = d.font.get(key).layers[0].contours[0].edges
    assert.ok(
      edges.filter(
        (e, i) =>
          joinError(edges.at(i - 1), e).degrees < 0.001 &&
          Math.abs(curvature(edges.at(i - 1), 1) - curvature(e, 0)) < 1e-6,
      ).length >= 8,
    )
  }
})
test('a high contrast exit must not retain a horizontal shelf', () => {
  const d =
    letters(`thick 88 thin 30 x 440 asc 770 cap 730 desc -255 gap 41 minimum 14 ends round slant 21 soft 30
n: ~ ink 0 38 -19 403;scoop 263 390 my=220 -> flick 0 230 119 141 at=263`)
  assert.deepEqual(d.errors, [])
  assert.deepEqual(inspectKeys(d, d.keys), [])
  assert.ok(d.flowReports.n[0].sites.some((s) => s.trimmed > 50))
  assert.ok(
    !d.font.get('n').layers[0].contours[0].edges.some((e) => e.length === 2 && e.every((p) => p[1] === 50)),
  )
})
test('explicit corners and crossings preserve geometry, a disconnected flow fails', () => {
  const raw = sketch.split('\n').at(-1)
  const draw = (s) => letters(header + '\n' + s)
  const path = (join) => draw(raw.replace(' → ', join)).font.get('j').layers[0].d
  for (const join of [';corner;', ';crossing;']) assert.equal(path(join), path(';'))
  assert.match(draw('a: ~ ink 0 0 0 200 → ink 400 0 400 200').errors.join(), /Flow requires/)
  assert.match(draw('a: ~ ink 0 0 0 200 →').errors.join(), /Missing stroke/)
})
