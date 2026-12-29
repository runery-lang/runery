import assert from 'node:assert/strict'
import { test } from 'node:test'
import { reviewFoundation } from '../compose/base-review.mjs'
import { sourceForRecipe } from '../compose/foundation.mjs'
import { inspectKeys } from '../compose/inspect-keys.mjs'
import { letters } from '../compose/letters.mjs'
import { partCorrespondence } from '../compose/part-correspondence.mjs'

// Preserve the relevant measurements from mixed cuts independently of
// registry order. Seed 6631 exposed these issues across the family.
const panel = [
  ['a&', 'width=.85 xHeight=435 capHeight=660 stem=88 hair=13 slant=-10 roundness=.93'],
  ['k', 'width=1.07 xHeight=444 stem=119 hair=21 slant=6 serifStyle=slab reach=81 lip=20 bracket=29 tension=.79 cup=1'],
  ['fkrß', 'width=.96 xHeight=495 ascender=783 stem=95 hair=25 slant=12 serifStyle=flare reach=81 lip=20 bracket=26 tension=.8 cup=3'],
  ['&', 'width=1.05 capHeight=697 stem=125 hair=27 slant=-8'],
  ['f', 'width=1.02 xHeight=494 ascender=690 stem=99 hair=24 slant=1'],
  ['S', 'width=1.1 capHeight=662 stem=112 hair=26 roundness=1.05'],
  ['a', 'width=.86 xHeight=489 stem=105 hair=27 slant=12 roundness=.98'],
  ['hnmu', 'width=1.02 xHeight=445 stem=110 hair=24 slant=13 shoulder=1.11 reach=59 lip=20 bracket=31 tension=.58 cup=4'],
  ['ß', 'width=.87 xHeight=453 ascender=763 stem=124 hair=28 roundness=1.04'],
  ['bdpqþ', 'width=1.11 xHeight=445 descender=248 stem=115 hair=28 slant=5 serifStyle=flare reach=72 lip=17 bracket=28 tension=.57 cup=5 roundness=.99'],
  ['y', 'width=1.1 xHeight=512 descender=262 stem=129 hair=19 slant=1 tailLength=.84 roundness=1.02 serifStyle=flare reach=53 lip=17 bracket=32 tension=.67 cup=5'],
  ['2', 'width=1.02 slant=-7 capHeight=722 stem=117 hair=15 roundness=.99'],
  ['358', 'width=.86 slant=-10 capHeight=742 stem=128 hair=13'],
  ['5', 'width=1.11 slant=3 capHeight=685 stem=117 hair=21 roundness=1.06'],
  ['8', 'width=1.01 slant=-10 capHeight=735 stem=130 hair=13 roundness=1.01'],
  ['8', 'width=.94 slant=-5 capHeight=664 stem=121 hair=13'],
  ['ß', 'width=.88 xHeight=443 ascender=723 stem=88 hair=14 slant=4 roundness=.93'],
  ['&', 'width=1.11 capHeight=683 stem=91 hair=24 slant=11'],
  ['aY', 'width=.97 xHeight=488 capHeight=665 stem=102 hair=20 slant=14 serifStyle=wedge reach=82 lip=17 bracket=21 tension=.78 roundness=.98'],
  ['bdpqþgtð', 'width=1.03 xHeight=436 ascender=731 stem=91 hair=23 slant=10 roundness=1.04 gForm=single'],
  ['J', 'width=1.11 capHeight=701 stem=118 hair=18 slant=-10 serifStyle=wedge reach=65 lip=23 bracket=40 tension=.55 cup=10 roundness=.98'],
  ['a', 'width=.85 xHeight=501 stem=92 hair=22 slant=14 roundness=.96'],
]

function read(only, values) {
  const source = 'foundation editorial ' + values + '\n'
  const L = letters(source, { only, unspaced: true, cache: false })
  assert.deepEqual(L.errors, [], source)
  assert.deepEqual(L.missing(only), [], source)
  return L
}

test('Editorial mixed pressure preserves the joined turns, arms and bowls', () => {
  const issues = []
  for (const [only, values] of panel) {
    const L = read(only, values)
    for (const issue of [...inspectKeys(L, L.keys), ...reviewFoundation('editorial', L, L.source.foundation.values).findings]) {
      issues.push([issue.key, issue.rule, values])
    }
  }
  assert.deepEqual(issues, [])
})

test('the editable turns keep their contours and knot order as weight, lean and proportions change', () => {
  const only = 'aæßftyð2&bdpqþkrg58JShnmuY'
  for (const construction of ['', 'serifStyle=flare aForm=single gForm=single cup=6']) {
    const settings = [
      '',
      'width=.85 slant=14 stem=132 hair=28 xHeight=515',
      'width=1.12 slant=-10 stem=88 hair=13 xHeight=435',
      'width=.97 slant=8 stem=103 hair=18 xHeight=491',
    ]
    const samples = settings.map((cut, at) => {
      const L = read(only, construction + ' ' + cut)
      assert.deepEqual(inspectKeys(L, L.keys), [], cut)
      assert.deepEqual(reviewFoundation('editorial', L, L.source.foundation.values).findings, [], cut)
      return { source: L, at }
    })
    assert.deepEqual(partCorrespondence(samples, { only }).findings, [])
  }
})

test('named shoulder edits are local and the authored bowl propagates to all its borrowers', () => {
  const direct = 'aßfðy2t&'
  const linked = 'bdpqþ'
  const only = direct + linked
  const start = read(only, '')
  const edits = Array.from(direct, (k) => {
    const control = k === '&' ? 'lower' : 'yt'.includes(k) ? 'floor' : 'arch'
    assert.equal(start.fields(k + '.body').fields[control].value, 1)
    return 'replace ' + k + '.body: with(' + control + '=.99)'
  })
  const changed = read(only, '\n' + edits.join('\n'))
  const source = sourceForRecipe({ name: 'editorial' })
  const shared = source.replace('_lowerBowl: params inside=1', '_lowerBowl: params inside=.99')
  const bowl = letters(shared, { only, cache: false, unspaced: true })
  assert.deepEqual(bowl.errors, [])
  const earlier = sourceForRecipe({ name: 'editorial' }, { beforeRefinement: true })
  const shape = (L, key) => L.raw.get(key).layers[0].d
  for (const L of [changed, bowl]) assert.deepEqual(inspectKeys(L, L.keys), [])
  for (const key of only) {
    assert.equal(shape(start, key) !== shape(changed, key), direct.includes(key), key)
    assert.equal(shape(start, key) !== shape(bowl, key), linked.includes(key), key)
    assert.ok(earlier.includes('\n' + key + ': body=path '), key)
  }
})
