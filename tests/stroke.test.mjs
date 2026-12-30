import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Shape, glyph, inspect, path, rect, ribbon } from '../dist/index.js'
import { ops, weld } from '../compose/index.mjs'
import { letters } from '../compose/letters.mjs'
import { lean, tidy } from '../compose/weld.mjs'

const J = JSON.parse(readFileSync(new URL('./cursive-j.json', import.meta.url), 'utf8'))
const ink = (edges) => ribbon(Shape.from(edges, false), 58)
const pen = ['stroke_reversal', 'hollow_loop', 'handle_overshoot', 'handle_balance', 'pinched_turn']
const found = (shape, options) =>
  inspect('J', glyph(500, shape), { ops, ...options }).findings.filter((f) => pen.includes(f.rule))
const rules = (shape, options) => [...new Set(found(shape, options).map((f) => f.rule))].sort()

test('a wobbly J is reported and its corrected drawing is clean', () => {
  const findings = found(ink(J.wobbly))
  assert.deepEqual(findings.map((f) => f.rule), ['stroke_reversal', 'stroke_reversal', 'hollow_loop', 'hollow_loop'])
  assert.ok(findings.every((f) => f.severity === 'warning' && f.layer === 0))
  assert.ok(findings[0].evidence.reverseDegrees > 11 && findings[0].evidence.length > 200)
  // The top and bottom loops share a crossing. They must not read as one dented loop.
  assert.deepEqual(found(ink(J.smooth)), [])
})

test('a stroke stays attached through moves, merges and tidying', () => {
  const stroke = ink(J.wobbly),
    expected = ['hollow_loop', 'stroke_reversal'],
    bar = rect(0, 0, 40, 40)
  const drawings = {
    moved: stroke.translate(30, 0).anchor('exit', 0, 0),
    slanted: lean(0.1, stroke),
    reversed: stroke.reverse(),
    welded: weld(bar, stroke),
    compound: bar.compound(stroke),
    tidied: tidy(weld(stroke, bar)).shape,
  }
  for (const [name, shape] of Object.entries(drawings)) assert.deepEqual(rules(shape), expected, name)
  assert.equal(found(weld(stroke, bar).translate(100, 0))[0].at[0], found(weld(stroke, bar))[0].at[0] + 100)
})

test('handle measurements are optional notes, and outlines are left alone', () => {
  const notes = found(ink(J.wobbly), { notes: true }).filter((f) => f.severity === 'note')
  assert.ok(notes.some((f) => f.rule === 'handle_overshoot' && f.evidence.arriving > 4))
  assert.deepEqual(rules(ink(J.wobbly), { deep: false }), [])
  const outline = Shape.from(ink(J.wobbly).contours[0].edges, true)
  assert.deepEqual(rules(outline, { notes: true }), [])
  for (const name of ['Musgrove', 'Ferrars']) {
    const L = letters('foundation ' + name, { only: 'Jbsx', unspaced: true })
    for (const key of 'Jbsx') assert.deepEqual(rules(L.raw.get(key).layers[0], { notes: true }), [], name + ' ' + key)
  }
})

test('a plain arch, a full bowl and a short flick are not wobbles', () => {
  const arch = path(0, 0).cubic(0, 300, 40, 480, 160, 480).cubic(280, 480, 320, 300, 320, 0).open()
  const flick = path(0, 0).cubic(60, 0, 120, 40, 160, 120).open()
  for (const spine of [arch, flick]) assert.deepEqual(found(ribbon(spine, 50)), [])
})
