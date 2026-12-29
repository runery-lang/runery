import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { createLetterSession, letters } from '../compose/letters.mjs'
import { mono, monoParameters, monoRecipe, monoRegistry, renderMono } from '../compose/mono-foundation.mjs'
import { reviewMono } from '../compose/mono-review.mjs'
import { bases, plain } from '../compose/latin.mjs'
import { ops } from '../scripts/runtime.mjs'

const folder = 'examples/foundations/mono/'
const draw = createLetterSession()
const design = (values) => {
  const L = draw(mono(values), { cache: false })
  assert.deepEqual(L.errors, [])
  return L
}
const ink = (L, key) => ops.outline(L.font.get(key))?.d ?? ''
const regular = design()
const changed = (values) => {
  const L = design(values)
  return L.keys.filter((k) => ink(L, k) !== ink(regular, k))
}

test('every base letter, figure and ASCII sign has its own drawing in one cell', () => {
  assert.equal([...bases].length, 72)
  for (const key of new Set(bases + plain.trim())) {
    assert.ok(regular.keys.includes(key), key)
    assert.ok(ink(regular, key), key)
  }
  for (const key of regular.keys) assert.equal(regular.font.get(key).advance, 600, key)
  assert.deepEqual(reviewMono(regular).findings, [])
  assert.deepEqual(regular.font.pairs, [])
})

test('wide and narrow letters are drawn for the cell instead of being scaled into it', () => {
  const box = (key) => ops.outline(regular.font.get(key)).bounds
  const width = (key) => box(key).right - box(key).left
  // Slabs carry the narrow letters across the cell.
  for (const key of 'iIl1j') assert.ok(width(key) > 330, key + ' ' + width(key))
  for (const key of 'mwMW') assert.ok(width(key) < 590, key + ' ' + width(key))
  // m thins its three posts. A squeezed m would keep the weight of n.
  const post = (key, y) => {
    const hits = ops.outline(regular.font.get(key)).contours[0].edges
      .filter(([a, b]) => a[0] === b[0] && Math.min(a[1], b[1]) <= y && Math.max(a[1], b[1]) >= y)
      .map(([a]) => a[0])
      .sort((a, b) => a - b)
    return hits[1] - hits[0]
  }
  assert.ok(post('m', 100) < post('n', 100) - 5)
  assert.ok(post('m', 100) > post('n', 100) * 0.8)
})

test('letters that are easily confused stay distinct in every choice', () => {
  const variants = [{}, ...['lForm', 'iForm', 'oneForm', 'zeroForm'].flatMap((key) => monoRegistry[key].choices.map((v) => ({ [key]: v })))]
  for (const values of variants) {
    const L = design(values)
    for (const group of ['Il1|', '0Oo', "'`,.", '-_~', 'B8', 'S5', 'Z2'])
      assert.equal(new Set([...group].map((k) => ink(L, k))).size, group.length, group + JSON.stringify(values))
  }
})

test('each choice redraws only its own letter', () => {
  const owner = { aForm: 'a', gForm: 'g', iForm: 'i', lForm: 'l', rForm: 'r', yForm: 'y', zeroForm: '0', oneForm: '1', threeForm: '3', fourForm: '4', sevenBar: '7', tailForm: 'Q', starForm: '*' }
  const choices = Object.keys(monoRegistry).filter((k) => monoRegistry[k].choices && k !== 'dotForm')
  assert.deepEqual(choices.sort(), Object.keys(owner).sort())
  for (const key of choices)
    for (const v of monoRegistry[key].choices)
      if (v !== monoRegistry[key].default) assert.deepEqual(changed({ [key]: v }), [owner[key]], key + ' ' + v)
  for (const v of ['square', 'diamond']) {
    const list = changed({ dotForm: v })
    for (const key of 'ij!?:;.') assert.ok(list.includes(key), v + key)
    for (const key of 'noH8') assert.ok(!list.includes(key), v + key)
  }
})

test('each measurement moves the letters it names', () => {
  const reach = {
    width: 'nHm8', capHeight: 'HO8', xHeight: 'nox', ascender: 'bdl', descender: 'gpy', weight: 'nO8{', contrast: 'nOe', signWeight: '{+=',
    squareness: 'no8', aperture: 'aceCG', shoulderJoin: 'nhb', crossbar: 'EHB', mVertex: 'M', wVertex: 'W', footLength: 'ijlr1', tailLength: 'lt',
    axis: '+-=<>~', dotScale: 'ij.', dotLift: 'ij',
  }
  const continuous = Object.keys(monoRegistry).filter((k) => !monoRegistry[k].choices)
  assert.deepEqual(continuous.sort(), Object.keys(reach).sort())
  for (const key of continuous) {
    const list = changed({ [key]: monoRegistry[key].max })
    for (const letter of reach[key]) assert.ok(list.includes(letter), key + ' should change ' + letter)
  }
  assert.ok(!changed({ mVertex: 0 }).includes('n'))
  assert.ok(!changed({ dotLift: 20 }).includes('.'))
})

test('named parts can be replaced through a recipe', () => {
  const saved = { version: 2, name: 'mono', values: { weight: 90 }, parts: { 'E.arm': '_bar(l=$cL,r=$(mono-edge-90),y=$waist)' } }
  const source = renderMono(saved)
  const L = letters(source, { cache: false }),
    before = design({ weight: 90 })
  assert.deepEqual(L.errors, [])
  assert.deepEqual(L.keys.filter((k) => ink(L, k) !== ink(before, k)), ['E'])
  assert.deepEqual(monoRecipe(JSON.parse(JSON.stringify(monoRecipe(saved)))), monoRecipe(saved))
  assert.throws(() => renderMono({ ...saved, parts: { 'E.arm': 'x; y' } }), /one drawing expression/)
})

test('controls are validated and presets are complete recipes', () => {
  assert.throws(() => mono({ slant: 2 }), /Unknown mono control slant/)
  assert.throws(() => mono({ weight: 200 }), /between 48 and 124/)
  assert.throws(() => mono({ weight: '84' }), /between/)
  assert.throws(() => mono({ aForm: 'triple' }), /double or single|single or double/)
  assert.throws(() => mono([]), /control object/)
  for (const [key, f] of Object.entries(monoRegistry)) {
    assert.ok(f.label && f.group && f.description, key)
    if (f.choices) assert.ok(f.choices.includes(f.default), key)
    else assert.ok(f.min < f.default && f.default < f.max && f.step > 0, key)
    assert.equal(monoParameters()[key], f.default)
  }
  const presets = readdirSync(folder + 'presets')
  assert.ok(presets.length >= 6)
  for (const file of presets) monoRecipe(JSON.parse(readFileSync(folder + 'presets/' + file, 'utf8')))
})
