import { test } from 'node:test'
import assert from 'node:assert/strict'
import { letters } from '../compose/letters.mjs'
import { inspectKeys } from '../compose/inspect-keys.mjs'
import { partCorrespondence } from '../compose/part-correspondence.mjs'

function check(settings, keys) {
  const source = 'foundation oldstyle ' + settings + '\n'
  const L = letters(source, { only: keys, unspaced: true, cache: false })
  assert.deepEqual(L.errors, [], settings)
  assert.deepEqual(inspectKeys(L, L.keys), [], settings)
  return L
}

// Inputs from independent mixed-control runs. Keep these independent of preset
// names and the randomizer. The fault can move from one side to the other as
// an arch turns upside down or the slant changes.
for (const [label, keys, settings] of [
  [
    'a sloping slab head',
    'nhmu',
    'width=1.11 xHeight=453 stem=97 hair=26 stress=22 roundness=.99 shoulderJoin=1 slant=-7 serifStyle=slab reach=54 bracket=56 lip=28 tension=.66 cup=3.5 asymmetry=.08 flag=33',
  ],
  [
    'a broad heel bracket',
    'u',
    'width=.96 xHeight=419 stem=91 hair=29 stress=30 roundness=1.03 shoulderJoin=12 slant=4 reach=54 bracket=46 lip=17 tension=.67 cup=5.5 asymmetry=.07 flag=24',
  ],
  [
    'an inverted round return',
    'u',
    'width=.93 xHeight=407 stem=98 hair=27 stress=25 roundness=1.05 shoulderJoin=-3 slant=-10 uForm=round serifStyle=wedge reach=51 bracket=32 lip=23 tension=.51 cup=5 asymmetry=.12 flag=45',
  ],
  [
    'a narrow rising shoulder',
    'nhm',
    'width=.86 xHeight=413 stem=79 hair=41 stress=13 roundness=1.01 shoulderJoin=8 slant=7',
  ],
  [
    'the return on a steep slant',
    'unhm',
    'xHeight=486 stem=100 hair=31 stress=12 roundness=.99 shoulderJoin=14 slant=12',
  ],
  [
    'the wide inner crest',
    'nhmu',
    'width=1.11 xHeight=423 stem=95 hair=39 stress=32 roundness=1.05 shoulderJoin=-13 slant=1',
  ],
  [
    'both heavy arches of m',
    'm',
    'width=1.06 xHeight=408 stem=109 hair=38 stress=11 roundness=1.05 shoulderJoin=-15 slant=4',
  ],
  [
    'the inner entry of a bowl',
    'bdpqþa',
    'width=.88 xHeight=449 stem=89 hair=35 stress=12 roundness=.98 shoulderJoin=21 slant=-9 aForm=single',
  ],
  [
    'the shared bowl crest',
    'bdpqþa',
    'width=1.12 xHeight=425 stem=81 hair=34 stress=14 roundness=1.03 shoulderJoin=-11 slant=8 aForm=single',
  ],
  [
    'the heel of b',
    'b',
    'width=.99 xHeight=430 stem=100 hair=45 stress=31 roundness=.95 shoulderJoin=-4 slant=12',
  ],
  [
    'the underside of the bowl',
    'dpqþ',
    'width=.94 xHeight=475 stem=99 hair=30 stress=28 roundness=1.05 shoulderJoin=17 slant=-7',
  ],
])
  test('Old Style keeps ' + label + ' smooth', () => {
    check(settings, keys)
  })

test('the two directions of each Old Style branch retain their named parts over the axes', () => {
  const only = 'nhmubdpqþa'
  for (const [axis, values] of Object.entries({
    width: [0.86, 1, 1.14],
    stem: [66, 84, 112],
    stress: [8, 24, 32],
    slant: [-10, 0, 12],
    shoulderJoin: [-18, 0, 22],
  })) {
    const samples = values.map((v) => ({
      at: { [axis]: v },
      source: check('aForm=single ' + axis + '=' + v, only),
    }))
    assert.deepEqual(partCorrespondence(samples, { only }).findings, [], axis)
  }
})
