import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Shape, section } from '../dist/index.js'
import { foundation, namedParts, parameters, renderRecipe } from '../compose/foundation.mjs'
import { editorial, editorialRegistry } from '../compose/editorial-foundation.mjs'
import { bases, shear } from '../compose/latin.mjs'
import { letters } from '../compose/letters.mjs'
import { reviewFoundation } from '../compose/base-review.mjs'
import { inspectKeys } from '../compose/inspect-keys.mjs'
import { ops } from '../scripts/runtime.mjs'

const parse = (source) => {
  const face = letters(source, { only: bases, unspaced: true })
  assert.deepEqual(face.errors, [])
  return face
}
const drawing = (face, key) => ops.outline(face.font.get(key))
const close = (v, target) => assert.ok(Math.abs(v - target) < 0.02, JSON.stringify({ v, target }))
const extent = ([a, b]) => b - a

test('Editorial source keeps reusable pieces live through named overrides', async () => {
  const source = await foundation('editorial')
  const face = parse(source)
  for (const [name, expected] of [
    ['_figureLoop', '69'],
    ['_shoulder', 'hn'],
    ['_middleShoulder', 'm'],
    ['_shortStaff', 'imn'],
    ['_entryFlag', 'bdhijklmnpruþ'],
    ['_tallStaff', 'hl'],
    ['_tittle', 'ij'],
    ['_lowerBowl', 'bdpqþ'],
    ['_capitalRing', 'OQ'],
    ['_roundBody', '0OQo'],
    ['_capitalLobe', 'DÐÞ'],
    ['_capitalD', 'DÐ'],
  ]) {
    const used = face
      .affected([name])
      .filter((k) => bases.includes(k))
      .sort()
      .join('')
    assert.equal(used, expected, name)
  }
  const alternate = await foundation('editorial', { aForm: 'single', gForm: 'single' })
  const affected = parse(alternate)
    .affected(['_lowerBowl'])
    .filter((key) => bases.includes(key))
  assert.equal(affected.sort().join(''), 'abdgpqþ')
  for (const key of ['A', 'G'])
    assert.match(namedParts(alternate)['_singleStorey' + key + '.bowl'], /^_lowerBowl fx/)
  const parts = namedParts(source)
  assert.equal(parts['9.body'], '_figureLoop rot')
  assert.match(parts['_turnedLowBowl.bowl'], /_lowerBowl fx/)
  assert.equal(parts['_doubleArch.right'], '_middleShoulder(shift=282)')
  assert.match(parts['_entryFlag.ink'], /^flag\(/)
  assert.match(parts['_returnedArch.heel'], /_entryFlag.* rot /)
  assert.match(parts['_tittle.ink'], /^dot\(\$size\)/)
  assert.match(parts['_capitalLobe.ink'], /^lobe\(\$flat/)
  assert.match(parts['_capitalD.bowl'], /^_capitalLobe\(/)
  assert.match(parts['_capitalThorn.bowl'], /^_capitalLobe\(/)
  const changed = parse(
    await renderRecipe({
      name: 'editorial',
      parts: { '_tittle.ink': 'dot(64,form=square) pin 0,0 at $cx,$cy' },
    }),
  )
  for (const key of bases) {
    const a = drawing(face, key),
      b = drawing(changed, key)
    if ('ij'.includes(key)) {
      assert.notEqual(a.d, b.d)
      close(a.bounds.top - b.bounds.top, 23)
    } else assert.equal(a.d, b.d, key)
  }
  const single = await renderRecipe({
    name: 'editorial',
    parts: { 'h.body': 'path M0 0L100 0L100 700L0 700Z' },
  })
  assert.equal(namedParts(single)['h.body'], 'path M0 0L100 0L100 700L0 700Z')
  assert.equal(namedParts(single)['n.body'], parts['n.body'])
  const previous = await renderRecipe({ name: 'editorial' }, { beforeRefinement: true })
  assert.doesNotMatch(previous, /^_/m)
  for (const k of bases) assert.match(namedParts(previous)[k + '.body'], /^path /)
})

test('stems, hairlines, bowls and feet track the same settings across their families', async () => {
  for (const patch of [
    { stem: 88, hair: 26, reach: 62, lip: 21, cup: 6 },
    { stem: 132, hair: 14, reach: 81, lip: 14, cup: 8 },
  ]) {
    const p = parameters('editorial', patch)
    const L = parse(await foundation('editorial', patch))
    const H = drawing(L, 'H'),
      I = drawing(L, 'I')
    for (const interval of section(H, [0, 165]).ink) close(extent(interval), p.stem)
    for (const interval of section(drawing(L, 'n'), [0, 165]).ink)
      close(extent(interval), (p.stem * 94) / 112)
    for (const interval of section(drawing(L, 'o'), [0, 235]).ink)
      close(extent(interval), (p.stem * 101) / 112)
    for (const [key, mid, weight] of [
      ['D', 350, 123],
      ['Ð', 350, 123],
      ['Þ', 353.5, 118],
    ]) {
      close(extent(section(drawing(L, key), [0, mid]).ink.at(-1)), (p.stem * weight) / 112)
    }
    const ring = drawing(L, 'O')
    for (const interval of section(ring, [(ring.bounds.left + ring.bounds.right) / 2, 0], [0, 1]).ink)
      close(extent(interval), (p.hair * 17) / 16)
    close(extent(section(H, [(H.bounds.left + H.bounds.right) / 2, 0], [0, 1]).ink[0]), (p.hair * 17) / 16)
    close(I.bounds.right - I.bounds.left, p.stem + (2 * p.reach * 79) / 74)
    const lip = section(I, [I.bounds.left + 0.01, 0], [0, 1]).ink[0]
    close(extent(lip), p.lip)
    assert.deepEqual(reviewFoundation('editorial', L, p).findings, [])
  }
})

test('independent height controls retain both cup levels and the two feet of a straight R', async () => {
  const p = parameters('editorial', {
    capHeight: 735,
    xHeight: 506,
    ascender: 778,
    descender: 255,
    legForm: 'straight',
    cup: 9,
    width: 0.9,
    slant: -8,
  })
  const L = parse(await foundation('editorial', p))
  const upright = (k) => shear(drawing(L, k), -Math.tan((p.slant * Math.PI) / 180))
  close(upright('H').bounds.top, p.capHeight)
  close(upright('o').bounds.top, p.xHeight + 11)
  close(upright('l').bounds.top, p.ascender - 4)
  close(upright('p').bounds.bottom, 10 - p.descender)
  const { findings, measurements } = reviewFoundation('editorial', L, p)
  assert.deepEqual(findings, [])
  assert.deepEqual(measurements.R[0], [9, 9])
  assert.deepEqual(measurements.p[-245], [9])
  assert.deepEqual(measurements.H[735], [9, 9])
})

test('the full Editorial base keeps its counters at combined limits and in alternate constructions', async () => {
  for (const extreme of ['min', 'max']) {
    const p = Object.fromEntries(
      Object.entries(editorialRegistry).map(([name, v]) => [name, v.choices ? v.choices.at(-1) : v[extreme]]),
    )
    const L = parse(await foundation('editorial', p))
    assert.deepEqual(reviewFoundation('editorial', L, p).findings, [])
    assert.equal(drawing(L, 'a').contours.length, 2)
    assert.equal(drawing(L, 'g').contours.length, 2)
    assert.equal(drawing(L, 'Q').contours.length, 2)
  }
})

test('native reuse follows actual ink changes and leaves transformed cuts deterministic', async () => {
  const values = { stem: 107, hair: 20, bracket: 26, reach: 67, shoulder: 1.04, cup: 5, crossbar: 310 }
  const original = await editorial(values)
  const parts = namedParts(original)
  const moved = namedParts(await editorial({ ...values, crossbar: 332 }))
  assert.notEqual(moved['H.body'], parts['H.body'])
  assert.equal(moved['_shoulder.ink'], parts['_shoulder.ink'])
  const narrowed = namedParts(await editorial({ ...values, shoulder: 0.91 }))
  assert.notEqual(narrowed['_shoulder.ink'], parts['_shoulder.ink'])
  assert.equal(narrowed['H.body'], parts['H.body'])
  const wide = namedParts(await editorial({ ...values, width: 1.11 }))
  assert.notEqual(wide['H.body'], parts['H.body'])
  assert.equal(await editorial(values), original)
})

test('upper and turned flags follow the serif lip independently of bowl and hairline weight', async () => {
  for (const patch of [
    { lip: 13, hair: 28 },
    { lip: 25, hair: 13 },
    { serifStyle: 'slab', lip: 17, hair: 22 },
  ]) {
    const lip = patch.lip + (patch.serifStyle === 'slab' ? 8 : 0)
    const face = parse(await editorial({ ...patch, aForm: 'single' }))
    for (const key of 'inrp') {
      const shape = drawing(face, key)
      const head = section(shape, [shape.bounds.left + 0.125, 0], [0, 1]).ink.at(-1)
      close(extent(head), lip)
    }
    for (const key of 'adu') {
      const shape = drawing(face, key)
      const heel = section(shape, [shape.bounds.right - 0.125, 0], [0, 1]).ink[0]
      close(extent(heel), lip)
    }
  }
})

test('weight changes preserve the ampersand crossing and both pressures of the looped g', async () => {
  for (const [stem, hair] of [
    [88, 13],
    [132, 28],
  ]) {
    const face = parse(await editorial({ stem, hair }))
    const amp = drawing(face, '&')
    const counter = amp.contours.find((c) => c.edges.some((e) => e[0][1] === 73))
    assert.ok(counter)
    const cusp = counter.edges.find((e) => e[0][1] === 73)[0]
    close(cusp[0] - amp.bounds.left, 383)
    const g = drawing(face, 'g')
    const loops = g.contours.slice(1).map((c) => Shape.from(c.edges, true).bounds)
    const lower = loops.find((b) => b.bottom < 0)
    close(lower.bottom - g.bounds.bottom, hair)
    close(lower.right - lower.left, 352 - 111 * (stem / 112 - 1))
    assert.deepEqual(inspectKeys(face, [...'aæbqgty8&']), [])
  }
})

test('short and tall inclined forms retain their entrance turns and extended y curl', async () => {
  for (const patch of [
    { stem: 120, hair: 26, width: 1.12, xHeight: 435 },
    { stem: 99, hair: 28, width: 1.07, xHeight: 515, aForm: 'single', gForm: 'single' },
  ]) {
    const face = parse(await editorial({ ...patch, slant: 14, tailLength: 0.85, descender: 270 }))
    assert.deepEqual(inspectKeys(face, [...'aæbqgty8&']), [])
    close(drawing(face, 'y').bounds.bottom, -269)
  }
})

test('a one-unit bracket edit moves diagonal tangents continuously and leaves the y curl alone', async () => {
  const steps = []
  for (const bracket of [24, 25, 26]) steps.push(parse(await editorial({ bracket })))
  for (const key of 'AKUVWXYxy') {
    const points = steps.map((face) => drawing(face, key).contours.flatMap((c) => c.edges.flat(2)))
    const [before, drawingAtDefault, after] = points
    assert.equal(before.length, drawingAtDefault.length)
    assert.equal(after.length, drawingAtDefault.length)
    for (let i = 0; i < before.length; i++) {
      const change = before[i] + after[i] - 2 * drawingAtDefault[i]
      assert.ok(Math.abs(change) < 2, JSON.stringify({ key, i, change }))
    }
  }
  const curl = (face) => drawing(face, 'y').contours[0].edges.filter((e) => e.every(([, y]) => y < 0))
  for (const face of [steps[0], steps[2]]) assert.deepEqual(curl(face), curl(steps[1]))
})

test('the upper arm and fine upright of 5 respond to their own strokes', async () => {
  const fine = []
  for (const [stem, hair] of [
    [88, 13],
    [132, 28],
  ]) {
    const face = parse(await editorial({ stem, hair }))
    const five = drawing(face, '5')
    close(extent(section(five, [250, 0], [0, 1]).ink.at(-1)), (97 * stem) / 112)
    fine.push(extent(section(five, [0, 500]).ink[0]))
  }
  close(fine[1] - fine[0], 28 - 13)
})
