import assert from 'node:assert/strict'
import { test } from 'node:test'
import { area, section } from '../dist/index.js'
import { reviewFoundation } from '../compose/base-review.mjs'
import { parameters, renderRecipe, namedParts } from '../compose/foundation.mjs'
import { geometric } from '../compose/geometric.mjs'
import { applyAlternates, geometricAlternates } from '../compose/geometric-alternates.mjs'
import { shear } from '../compose/latin.mjs'
import { letters, characters, outline } from '../compose/letters.mjs'
import { stress } from './fixtures/foundation-cases.mjs'
import { inspectKeys } from '../scripts/letters.mjs'
import { ops } from '../scripts/runtime.mjs'

const name = 'geometric'
const compact = {
  legForm: 'curved',
  tailForm: 'outward',
  tailLength: 0.8,
  gSpur: 'spurred',
  iBars: 'barred',
  mVertex: 240,
  oneFlag: 'short',
  fourForm: 'open',
  sevenBar: 'crossed',
  zeroForm: 'slashed',
}
const swept = {
  ...compact,
  legForm: 'swept',
  tailForm: 'swept',
  tailLength: 1.4,
  mVertex: 0,
  oneFlag: 'beaked',
  zeroForm: 'dotted',
}
const backslant = { width: 1.15, capHeight: 710, weight: 72, contrast: 0.18, slant: -9 }
const dense = {
  width: 0.78,
  weight: 104,
  capHeight: 660,
  contrast: 0,
  serif: 60,
  cup: 15,
  serifWeight: 0.64,
  serifBracket: 0.65,
  slant: 14,
}
const wide = { width: 1.15, weight: 66, capHeight: 750, contrast: 0.24, slant: -10 }
const cuts = [
  {},
  ...Object.values(stress),
  backslant,
  dense,
  wide,
  { width: 0.78, capHeight: 750, weight: 104, slant: 14 },
]

function proof(cut, keys, source) {
  const p = parameters(name, cut)
  const L = letters(source ?? geometric(p), { only: keys, unspaced: true })
  assert.deepEqual(L.errors, [])
  assert.deepEqual(inspectKeys(L, [...keys]), [])
  assert.deepEqual(reviewFoundation(name, L, p).findings, [])
  const shape = (k) => shear(ops.outline(L.font.get(k)), -Math.tan((p.slant * Math.PI) / 180))
  return { L, p, shape, h: Math.round(p.weight * (1 - p.contrast)) }
}

test('defaults preserve source verbatim and each alternate edits only the requested glyph', () => {
  const p = parameters(name)
  const src = geometric(p)
  const expected = {
    legForm: 'R',
    tailForm: 'Q',
    tailLength: 'Q',
    iBars: 'I',
    gSpur: 'G',
    mVertex: 'M',
    oneFlag: '1',
    fourForm: '4',
    sevenBar: '7',
    zeroForm: '0',
  }
  assert.equal(applyAlternates(src, p), src)
  const baseline = src.split('\n')
  for (const [k, f] of Object.entries(geometricAlternates)) {
    assert.equal(p[k], f.default)
    for (const v of f.choices?.slice(1) ?? [f.min, f.max]) {
      const next = geometric({ ...p, [k]: v }).split('\n')
      assert.deepEqual(
        next.filter((line, i) => line !== baseline[i]).map((row) => row[0]),
        [expected[k]],
      )
    }
  }
  for (const patch of [compact, swept])
    assert.equal(
      geometric({ ...p, ...patch }, { beforeRefinement: true }),
      geometric(p, { beforeRefinement: true }),
    )
})

test('the P and R bridge survives a narrow overlap and legacy manual bowls with only a waist knot', async () => {
  for (const legForm of ['straight', 'curved', 'swept']) {
    const values = { ...backslant, legForm }
    const current = proof(values, 'PRÞ')
    for (const k of 'PRÞ') assert.equal(current.shape(k).contours.length, 2)
    const prior = await renderRecipe({ name, values }, { beforeRefinement: true })
    const bowl = namedParts(prior)['P.bowl']
    assert.match(bowl, /:waist/)
    assert.doesNotMatch(bowl, /:shoulder/)
    const source = await renderRecipe({ name, values, parts: { 'P.bowl': bowl } })
    const { shape } = proof(values, 'PRÞ', source)
    for (const k of 'PRÞ') assert.equal(shape(k).contours.length, 2)
  }
})

test('the pin on each curved R follows an independently moved P waist', async () => {
  for (const legForm of ['curved', 'swept']) {
    const values = { legForm }
    const src = await renderRecipe({ name, values })
    const parts = namedParts(src)
    assert.match(parts['R.leg'], /pin 0,0 at &bowl\[waist\]/)
    const patch = parts['P.bowl'].replace('turn(206,', 'turn(219,')
    assert.notEqual(patch, parts['P.bowl'])
    const changed = await renderRecipe({ name, values, parts: { 'P.bowl': patch } })
    function leg(source) {
      const L = letters(source, { only: 'R', unspaced: true })
      assert.deepEqual(L.errors, [])
      return L.layers('R').find((part) => part.name === 'leg').bounds
    }
    assert.ok(Math.abs(leg(changed).right - leg(src).right - 13) < 0.001)
  }
})

test('capital alternates keep the G and O quadrants, the M vertex and the I and H baselines', () => {
  for (const cut of cuts)
    for (const patch of [compact, swept]) {
      const { p, shape } = proof({ ...cut, ...patch }, 'GOMIHRQP')
      const m = shape('M')
      const x = (m.bounds.left + m.bounds.right) / 2
      const vertex = section(m, [x, 0], [0, 1]).ink[0][0]
      assert.ok(Math.abs(vertex - (p.mVertex * p.capHeight) / 700) < 0.03)
      for (const k of 'IH') assert.ok(Math.abs(shape(k).bounds.bottom) < 0.05)
      assert.ok(shape('I').bounds.right - shape('I').bounds.left > 2 * p.weight)
      assert.ok(shape('Q').bounds.bottom < shape('O').bounds.bottom)
    }
})

test('continuous M height and Q length keep the same edge types and winding for each construction', () => {
  const edges = (layer) =>
    outline(layer.path).contours.map((c) => [Math.sign(area(c)), ...c.edges.map((e) => e.length)])
  for (const tailForm of ['crossing', 'outward', 'swept']) {
    let first
    let bottom = Infinity
    for (const [tailLength, mVertex] of [
      [0.8, 0],
      [1, 64],
      [1.1, 138],
      [1.4, 240],
    ]) {
      const { L, shape } = proof({ tailForm, tailLength, mVertex }, 'QM')
      const signature = ['M', 'Q'].map((k) => L.layers(k).map(edges))
      first ??= signature
      assert.deepEqual(signature, first)
      assert.ok(shape('Q').bounds.bottom < bottom)
      bottom = shape('Q').bounds.bottom
    }
  }
})

test('the open four has breathing room and the crossed seven projects evenly beyond the slash', () => {
  for (const cut of cuts)
    for (const patch of [compact, swept]) {
      const { p, h, shape } = proof({ ...cut, ...patch }, '147')
      const y = (p.capHeight * 466) / 700
      const [rise, post] = section(shape('4'), [0, y - 1]).ink
      assert.ok(post[0] - rise[1] > 0.6 * p.weight)
      const row = (offset) => section(shape('7'), [0, (p.capHeight - h) / 2 + offset]).ink[0]
      const [a, b] = row(0)
      const low = row(-0.4 * h),
        high = row(0.4 * h)
      const left = (low[0] + high[0]) / 2 - a,
        right = b - (low[1] + high[1]) / 2
      assert.ok(Math.abs(left - right) < 0.06)
      assert.ok(left > 0.85 * p.weight)
    }
})

test('zero keeps a centered dot with clear sides or two balanced open counters', () => {
  for (const cut of cuts) {
    const { p, shape } = proof({ ...cut, zeroForm: 'dotted' }, '0')
    const [left, dot, right] = section(shape('0'), [0, p.capHeight / 2]).ink
    const gap = dot[0] - left[1]
    assert.ok(gap > p.weight * 0.35)
    assert.ok(Math.abs(gap - (right[0] - dot[1])) < 0.1)
    const slash = proof({ ...cut, zeroForm: 'slashed' }, '0').shape('0')
    const counters = slash.contours.map(area).filter((a) => a < 0)
    assert.equal(counters.length, 2)
    assert.ok(Math.abs(1 - counters[0] / counters[1]) < 0.001)
  }
})

test('accents, superscripts and fractions survive both alternate figure sets', () => {
  const keys = 'ŘÌÍÎÏİĪ¹¼½¾'
  for (const cut of [
    { ...dense, ...swept },
    { ...backslant, ...compact },
  ]) {
    const L = characters(geometric(parameters(name, cut)), keys, { unspaced: true })
    assert.deepEqual(L.errors, [])
    assert.deepEqual(inspectKeys(L, [...keys]), [])
  }
})
