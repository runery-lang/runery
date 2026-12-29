import assert from 'node:assert/strict'
import { test } from 'node:test'
import { inspectKeys } from '../compose/inspect-keys.mjs'
import { letters, outline } from '../compose/letters.mjs'
import { partCorrespondence } from '../compose/part-correspondence.mjs'
import { reviewRoman } from '../compose/roman-review.mjs'

const keys = '023456789'
const curves = { 3: '_romanThree.curve', 5: '_romanFive.curve', 6: '_romanFigure.curve', 9: '_romanFigure.curve' }

function figures(settings, replacement = '') {
  // Exercise the reusable turned-figure construction explicitly. The installed
  // Ferrars six and nine now have independent hand-drawn outlines.
  const turned = '6: body=_romanFigure(reach=0,lift=0)\n9: body=_romanFigure(reach=0,lift=0) rot pin 0,0 at -1,0'
  const L = letters('foundation roman ' + settings + '\n' + turned + '\n' + replacement, {
    only: keys,
    cache: false,
    unspaced: true,
  })
  assert.deepEqual(L.errors, [], settings)
  assert.deepEqual(L.missing(keys), [])
  assert.deepEqual(inspectKeys(L, L.keys), [], settings)
  assert.deepEqual(reviewRoman(L, L.source.foundation.values).findings, [], settings)
  assert.equal(L.layers('0')[0].from, '_romanRound.ink')
  assert.equal(L.layers('4')[1].from, '_romanFoot.ink')
  for (const [key, curve] of Object.entries(curves)) {
    assert.deepEqual(L.layers(key).map((l) => l.from), ['_romanBall.ink', curve], key + ' ' + settings)
  }
  return L
}

test('Roman figures retain their curves and named parts across the native width and mixed extremes', () => {
  const samples = [
    '',
    'width=.99',
    'width=1.01',
    'width=1.04 capHeight=701',
    'width=.77 slant=-10 capHeight=766 stem=107 hair=19',
    'width=.82 slant=9 capHeight=684 stem=106 hair=18',
    'width=.75 slant=1 capHeight=740 stem=122 hair=21',
    'width=.76 slant=-5 capHeight=769 stem=92 hair=22',
    'width=1.24 slant=14 capHeight=770 stem=124 hair=40',
  ].map((settings) => {
    const source = figures(settings)
    assert.equal(outline(source.layers('8')[0].path).contours.length, 3)
    return { at: settings || 'native', source }
  })
  assert.deepEqual(partCorrespondence(samples, { only: keys }).findings, [])
})

test('a local terminal edit keeps the curve fixed, including the half-turned nine', () => {
  const settings = 'width=1.04'
  const initial = figures(settings)
  for (const key of Object.keys(curves)) {
    const target = key + '.body'
    assert.deepEqual(Object.keys(initial.fields(target).fields), ['reach', 'lift'])
    const revised = figures(settings, 'replace ' + target + ': with(lift=4,reach=2)')
    const [ball, curve] = initial.layers(key)
    const [edited, same] = revised.layers(key)
    assert.notEqual(edited.path, ball.path)
    assert.equal(same.path, curve.path)
    const changed = [...keys].filter((k) => initial.raw.get(k).layers[0].d !== revised.raw.get(k).layers[0].d)
    assert.deepEqual(changed, [key])
  }
})

test('lifting or lowering a bulb carries both tangents with it on broad heavy figures', () => {
  const settings = 'width=1.24 slant=14 capHeight=770 stem=124 hair=40'
  const original = figures(settings)
  const tangentRatio = (before, after) => {
    assert.deepEqual(before[3], after[0])
    return (before[3][1] - before[2][1]) / (after[1][1] - after[0][1])
  }
  for (const lift of [-4, 4]) {
    const edits = [...'3569'].map((k) => 'replace ' + k + '.body: with(lift=' + lift + ',reach=2)')
    const L = figures(settings, edits.join('\n'))
    for (const key of '3569') {
      const [a, b, c] = outline(L.layers(key)[0].path).contours[0].edges
      const [x, y, z] = outline(original.layers(key)[0].path).contours[0].edges
      assert.notEqual(a[3][1], x[3][1])
      assert.ok(Math.abs(tangentRatio(a, b) - tangentRatio(x, y)) < 0.00001)
      assert.ok(Math.abs(tangentRatio(b, c) - tangentRatio(y, z)) < 0.00001)
    }
  }
})

test('flared fours keep a live foot under both slant directions', () => {
  for (const setting of [
    'width=1.14 slant=8 capHeight=746 lip=.82 stem=121 hair=27 reach=75 bracket=47 cup=6.5',
    'width=1.21 slant=-6 capHeight=709 lip=1.22 stem=83 hair=19 reach=70 bracket=50 cup=8',
  ]) {
    const L = figures('serifStyle=flare ' + setting)
    assert.equal(L.layers('4')[0].from, '_romanFour.frame')
  }
})
