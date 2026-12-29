import { test } from 'node:test'
import assert from 'node:assert/strict'
import { letters, createLetterSession } from '../compose/letters.mjs'
import { program, namedParts, sourceForRecipe } from '../compose/foundation.mjs'
import { inspectKeys } from '../compose/inspect-keys.mjs'
import { reviewFoundation } from '../compose/base-review.mjs'
import { ops } from '../scripts/runtime.mjs'
import { section } from '../dist/index.js'

const draw = (text, only) => letters(text, { unspaced: true, only })
const path = (L, key) => ops.outline(L.raw.get(key))
const clean = (name, values, only) => {
  const L = draw(program({ name, values }), only)
  assert.deepEqual(L.errors, [])
  assert.deepEqual(reviewFoundation(name, L, values).findings, [])
  assert.deepEqual(inspectKeys(L, L.keys), [])
  return L
}

test('the editorial turn and both arch widths share a reusable upright from ordinary Runery', () => {
  const src = 'foundation editorial'
  const L = draw(src, 'inlmhu')
  const portion = L.extract('nmhu')
  assert.match(portion, /profile=fine/)
  assert.match(portion, /rightReach=\$right/)
  assert.doesNotMatch(portion, /path M/)
  const independent = draw(portion, 'nmhu')
  assert.deepEqual(independent.errors, [])
  for (const k of 'nmhu') assert.equal(path(L, k).d, path(independent, k).d)
  const edit = createLetterSession()
  const options = { unspaced: true, only: 'inlmhu' }
  const a = edit(src, options),
    b = edit(src + '\nlet crownWeight=29', options)
  assert.deepEqual(b.errors, [])
  assert.equal(b.report.reused, 2)
  for (const k of 'nmhu') assert.notEqual(path(a, k).d, path(b, k).d)
  for (const k of 'il') assert.equal(path(a, k).d, path(b, k).d)
})

test('asymmetric serif projections and separate handle lengths follow a post at both ends', () => {
  const L = draw(
    'thick 90 thin 33\nI: stem=post(0,700,reach=32,rightReach=52,rise=33,lip=26,lipPull=.75,stemPull=.79,cup=4)\n',
  )
  assert.deepEqual(L.errors, [])
  const ink = path(L, 'I')
  for (const y of [10, 690]) {
    const [[a, b]] = section(ink, [0, y]).ink
    const [[c, d]] = section(ink, [0, 350]).ink
    assert.equal(c - a, 32)
    assert.equal(b - d, 52)
  }
  for (const opt of ['rightReach=-2', 'stemPull=1', 'lipPull=-.1', 'profile=slab,lipPull=.81'])
    assert.ok(draw('I: post(0,700,reach=35,' + opt + ')\n').errors.length)
})

test('a post can carry a straight cross stroke before its bracket on either side',()=>{
  const source='G: stem=post(0,204,weight=80,reach=130,rightReach=64,rise=24,lip=24,lipPull=.6,stemPull=.65,leftFlat=98,rightFlat=24,foot=none,cup=4)'
  const L=draw(source)
  assert.deepEqual(L.errors,[])
  const {fields}=L.fields('G.stem')
  assert.equal(fields.leftFlat.value,98)
  assert.equal(fields.rightFlat.value,24)
  const edges=path(L,'G').contours[0].edges
  const flats=edges.filter(e=>e.length===2&&e.every(p=>p[1]===180))
  assert.deepEqual(flats.map(([a,b])=>Math.abs(a[0]-b[0])).sort((a,b)=>a-b),[24,98])
  const [[l,r]]=section(path(L,'G'),[0,186]).ink
  assert.equal(r-l,274)
  const [[a,b]]=section(path(L,'G'),[0,110]).ink
  assert.equal(b-a,80)
  for(const invalid of ['leftFlat=130','leftFlat=-1','rightFlat=66'])
    assert.match(draw(source+'\nreplace G.stem: with('+invalid+')').errors.join(),/positive bracket/)
})

test('the editorial feet, returning fine arc and roman middle shoulder stay smooth through mixed controls', () => {
  for (const v of [
    {
      width: 1.03,
      slant: 13,
      xHeight: 512,
      stem: 91,
      hair: 20,
      serifStyle: 'flare',
      reach: 71,
      bracket: 23,
      lip: 23,
      tension: 0.84,
      shoulder: 0.96,
    },
    {
      width: 0.91,
      slant: 14,
      xHeight: 495,
      stem: 93,
      hair: 19,
      serifStyle: 'wedge',
      reach: 87,
      bracket: 36,
      lip: 24,
      tension: 0.76,
      shoulder: 0.92,
    },
    {
      width: 1.12,
      slant: 14,
      xHeight: 435,
      stem: 115,
      hair: 21,
      shoulder: 1.06,
      serifStyle: 'flare',
      bracket: 25,
      reach: 61,
      lip: 16,
      tension: 0.69,
      cup: 2,
    },
  ])
    clean('editorial', v, 'numhil')
  for (const v of [
    { width: 1.14, slant: 6, xHeight: 478, stem: 115, hair: 24, shoulder: 0.66 },
    {
      width: 1.13,
      slant: 11,
      xHeight: 525,
      stem: 123,
      hair: 17,
      serifStyle: 'hairline',
      lip: 0.78,
      reach: 49,
      bracket: 43,
      tension: 0.8,
      cup: 6.5,
    },
    {
      width: 1.04,
      slant: 4,
      xHeight: 519,
      stem: 97,
      hair: 29,
      serifStyle: 'hairline',
      lip: 0.9,
      reach: 64,
      bracket: 39,
      shoulder: 0.52,
    },
  ])
    clean('roman', v, 'nhmu')
})

test('a free arch and open bowl keep a counter in a compact double storey drawing', () => {
  const name = 'geometric'
  const values = { aForm: 'double' }
  const parts = namedParts(sourceForRecipe({ name, values }))
  assert.equal(parts['_aBowl.stroke'], 'bowl($aSpan,join=open)')
  assert.equal(parts['_aArch.stroke'], 'arch($aSpan,start=free)')
  const a = clean(name, values, 'a')
  const copy = draw(a.extract('a'))
  assert.equal(path(copy, 'a').d, path(a, 'a').d)
  const edit = draw(
    'foundation geometric aForm=double\nreplace _aArch.stroke: arch($aSpan,start=free,tip=426)\n',
    'a',
  )
  assert.deepEqual(edit.errors, [])
  assert.notEqual(path(edit, 'a').d, path(a, 'a').d)
  assert.equal(path(edit, 'a').contours.length, 2)
  for (const [weight, width, slant, roundness, xHeight, aperture, serif, contrast] of [
    [67, 0.79, -2, 0.9, 529, -9, 3, 0.19],
    [92, 0.92, -10, 0.91, 524, -2, 19, 0.11],
    [69, 0.8, -9, 0.9, 470, -14, 30, 0.17],
    [101, 0.78, 3, 1.1, 520, 15, 10, 0],
  ])
    clean(name, { ...values, weight, width, slant, roundness, xHeight, aperture, serif, contrast }, 'a')
  for (const ex of [
    'arch(50,start=free)',
    'bowl(80,join=open)',
    'arch(399,start=free,tip=900)',
    'bowl(400,join=open,overlap=-3)',
  ])
    assert.ok(draw('a: ' + ex + '\n').errors.length)
})

test('heavy short links and high tension brackets retain a smooth transition in related letters', () => {
  clean(
    'geometric',
    {
      width: 0.96,
      xHeight: 513,
      weight: 74,
      contrast: 0.16,
      roundness: 1.02,
      notch: -0.011,
      serif: 58,
      serifBracket: 0.59,
      serifTension: 0.83,
      slant: -5,
      cup: 12,
      uForm: 'round',
      shoulderWidth: 0.96,
    },
    'ubdpq',
  )
  for (const v of [
    { width: 0.8, weight: 104, contrast: 0, xHeight: 540, descender: 258, roundness: 0.98, slant: 2 },
    { width: 0.8, weight: 98, contrast: 0.18, xHeight: 539, descender: 273, roundness: 0.91 },
  ])
    clean('geometric', { ...v, gForm: 'double' }, 'g')
})
