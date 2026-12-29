import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { save, inspectKeys } from '../scripts/letters.mjs'
import { letters, createLetterSession } from '../compose/letters.mjs'
import { renderRecipe } from '../compose/foundation.mjs'
import { ops } from '../scripts/runtime.mjs'

const study = readFileSync('examples/foundations/pressure.letters', 'utf8')
const draft = (src, values) => letters(src, { values, unspaced: true })
const d = (L, key) => ops.outline(L.raw.get(key)).d
const bounds = (L, key, name) => L.layers(key).find((p) => p.name === name).bounds
const point = (L, key, name, id) =>
  L.catalog()
    .drawings.find((p) => p.key === key)
    .parts.find((p) => p.name === name)
    .points.find((p) => p.name === id)

test('named dimensions drive a blank drawing, grouped shoulders and the cache', () => {
  const draw = createLetterSession()
  const a = draw(study, { unspaced: true })
  for (const values of [
    { span: 214, entry: 0.23 },
    { span: 331, headDrop: 26 },
  ]) {
    const b = draw(study, { values, unspaced: true })
    assert.deepEqual(b.errors, [])
    assert.deepEqual(inspectKeys(b, b.keys), [])
    assert.equal(b.values.dense, +(values.span * 0.84).toFixed(7))
    for (const key of 'nhmuo') assert.notEqual(d(b, key), d(a, key))
    if (values.entry) {
      assert.equal(b.report.reused, 2)
      for (const key of 'li') assert.equal(d(b, key), d(a, key))
    }
    const minimal = b.extract('m')
    assert.match(minimal, /^_arch: params/m)
    assert.equal(d(draft(minimal), 'm'), d(b, 'm'))
    assert.ok(!minimal.includes('\no:'))
    assert.equal(point(b, 'n', 'bend', 'foot').x, values.span + 92)
  }
})

test('a named arm travels with a changed waist even with a flared foot on R', async () => {
  const src = await renderRecipe({ name: 'geometric', values: { serif: 56, serifStyle: 'flare' } })
  const a = draft(src)
  const b = draft(src, { pBar: 351 })
  assert.deepEqual(b.errors, [])
  assert.equal(point(b, 'P', 'bowl', 'waist').y, 351)
  assert.equal(point(b, 'R', 'leg', 'start').y, 351)
  assert.equal(bounds(b, 'R', 'leg').bottom, 0)
  assert.equal(d(a, 'H'), d(b, 'H'))
  for (const key of 'PRÞ') {
    assert.notEqual(d(a, key), d(b, key))
    assert.equal(ops.outline(b.raw.get(key)).contours.length, 2)
  }
  const moved = draft(src.replace('turn(206,', 'turn(220,'))
  assert.ok(Math.abs(bounds(moved, 'R', 'leg').right - bounds(a, 'R', 'leg').right - 14) < 0.001)
})

test('the reader resolves nested arithmetic across files, including a saved replacement for one dimension', async (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'runery-measures-'))
  t.after(() => rmSync(folder, { recursive: true, force: true }))
  await save(folder, 'arches', 'let half=$(span/((1+3)/2))\nn: left=post(0,$x); body=arch($span)\n')
  await save(folder, 'design', 'let span=345 weightRatio=.8\n')
  const a = letters(folder, { unspaced: true })
  assert.equal(a.values.half, 172.5)
  await save(folder, 'design', 'let span=429')
  const b = letters(folder, { unspaced: true })
  assert.deepEqual(b.errors, [])
  assert.equal(b.values.half, 214.5)
  assert.equal(b.values.weightRatio, 0.8)
  assert.notEqual(d(a, 'n'), d(b, 'n'))
  assert.equal(d(draft(b.extract('n')), 'n'), d(b, 'n'))
})

test('head, arch, link and beak are reusable by name from ordinary source', () => {
  const a = draft(
    'thick 94 thin 16\nreach 58 lip 17 rise 32\n' +
      'H: head=flag(94,61) pin crown at 200,700\n' +
      'B: tip=beak() pin corner at 400,700\n' +
      'P: shoulder=shoulder(238,494)\n' +
      'J: bevel=H.head rot pin tip at &P.shoulder[crest]\n' +
      'g: looped=oval(211,-73,211,119,thin=54); curl=link(153,160,53,thin=54) pin end at &looped[top]\n' +
      'O: rim=ellipse(300,350,300,360); void=cut ellipse(300,350,202,330)',
  )
  assert.deepEqual(a.errors, [])
  assert.equal(point(a, 'H', 'head', 'crown').x, 200)
  assert.equal(point(a, 'B', 'tip', 'corner').y, 700)
  assert.equal(point(a, 'J', 'bevel', 'tip').y, 494)
  assert.equal(point(a, 'g', 'curl', 'end').y, 46)
  assert.equal(ops.outline(a.raw.get('O')).contours.length, 2)
})

test('measurement and attachment errors are specific and never run arbitrary text', () => {
  for (const [src, pattern] of [
    ['let a=$b b=$a', /circle/],
    ['let a=$(3*(4+5)', /Unclosed/],
    ['let span=2 span=3', /Duplicate/],
    ['let thick=18', /existing setting/],
    ['let foo=$(this.constructor)', /measurement/],
    ['let foo=$(1/0)', /measurement/],
    ['x: post(0,420) t=18', /fixed outline/],
    ['x: flag(90,62,depth=3)', /depth/],
    ['x: shoulder(200,500,inside=240)', /shoulder/],
    ['x: turn(200,160,380,620)', /turn/],
    ['x: link(14,80,6)', /link/],
    ['x: arch(380) pin miss at 100,0', /pin/],
    ['x: body=post(0,500) +0,0 +300,0; leg=&body[start] 80,270', /more than one/],
  ])
    assert.match(draft(src + '\n').errors.join(' '), pattern)
  assert.throws(() => draft(study, { spn: 350 }), /Unknown measurement/)
  assert.throws(() => draft(study, { span: NaN }), /finite/)
  assert.throws(() => draft(study, { span: '12; leg=bad' }), /finite/)
})

test('a guarded measurement can blend two clearances and scale with the pen', () => {
  const src = [
    'thick 90 thin 30',
    'let span=$(hypot(300,400)) half=$(max(thick,min(127,span/2)))',
    'let minGap=$(clamp(abs(-25),30,60)) d=$(sqrt(minGap*minGap))',
    'let outside=$(smoothMax(40,d,10)) center=$(smoothMax(d,30,12))',
    '_dot: params pos=$outside; ink=dot($(max(thick,thin*4))) pin center at $half,$(pos+center)',
    'i: _dot',
  ].join('\n')
  const result = draft(src)
  assert.deepEqual(result.errors, [])
  assert.deepEqual(result.values, { span: 500, half: 127, minGap: 30, d: 30, outside: 40, center: 33 })
  assert.equal(bounds(result, 'i', 'ink').top, 133)
  for (const v of [
    'sqrt(-2)',
    'min(1)',
    'abs(1,2)',
    'hypot(0,1/0)',
    'clamp(0,4,3)',
    'smoothMax(2,5,0)',
    'toString()',
    'constructor(1)',
    'sin.call(4)',
    'abs('.repeat(18) + '1' + ')'.repeat(18),
  ]) {
    assert.ok(draft('let invalid=$(' + v + ')\n').errors.length, v)
  }
})

test('a short excerpt keeps dependent design values and spacing but omits unrelated measures', () => {
  const a = draft(
    'thick 74 thin 64\ngap 90 minimum 50 space 244\nlet width=292 spare=123\nlet half=$(width/2) offset=15\nlet height=$(smoothMax(2*half,offset,6))\nI: stem=post(0,$height)\nL: post(0,$spare)\n',
  )
  assert.deepEqual(a.errors, [])
  const source = a.extract('I')
  assert.match(source, /gap 90 minimum 50 space 244/)
  assert.match(source, /let width=292/)
  assert.match(source, /let half=\$\(width\/2\) offset=15/)
  assert.doesNotMatch(source, /spare|^L:/m)
  assert.equal(a.outline('I'), draft(source).outline('I'))
})
test('each base drawing reproduces its ink from its own Runery source', () => {
  for (const name of ['geometric', 'roman', 'editorial']) {
    const a = draft('foundation ' + name)
    assert.equal(a.keys.length, 72)
    for (const key of a.keys) {
      const excerpt = a.extract(key)
      const b = draft(excerpt)
      assert.deepEqual(b.errors, [], name + ' ' + key)
      assert.equal(a.outline(key), b.outline(key), name + ' ' + key)
    }
  }
})
