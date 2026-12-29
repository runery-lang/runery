import assert from 'node:assert/strict'
import test from 'node:test'
import { area } from '../dist/index.js'
import { reviewFoundation } from '../compose/base-review.mjs'
import { namedParts, parameters, program, registry, renderRecipe } from '../compose/foundation.mjs'
import { inspectKeys } from '../compose/inspect-keys.mjs'
import { letters, outline } from '../compose/letters.mjs'
import { applySerifTail } from '../compose/serif-tail.mjs'

const families = ['roman', 'editorial']
const forms = ['crossing', 'outward', 'swept']
const read = (source, only = 'OQ') => {
  const face = letters(source, { only, unspaced: true, cache: false })
  assert.deepEqual(face.errors, [])
  assert.deepEqual(face.missing(only), [])
  return face
}
const ink = (face, key = 'Q') => face.raw.get(key).layers[0]
const tail = (face) => outline(face.layers('Q')[1].path)
const structure = (s) => s.contours.map((c) => [Math.sign(area(c)), ...c.edges.map((e) => e.length)])

test('serif Q retains each native drawing and its established replacement addresses', async () => {
  for (const name of families) {
    const source = await renderRecipe({ name })
    const explicit = { name, values: { tailForm: 'native', tailDrop: 1.2, tailWeight: 0.85 } }
    assert.equal(await renderRecipe(explicit), source)
    const parts = namedParts(source)
    assert.match(parts['Q.body'], name === 'roman' ? /^path / : /^_tailedRing$/)
    if (name === 'editorial') assert.ok(parts['_tailedRing.tail'])
  }
})

test('the three alternate tails follow live O ink and keep one open counter', async () => {
  for (const name of families) {
    for (const tailForm of forms) {
      const recipe = { name, values: { tailForm } }
      const source = await renderRecipe(recipe)
      const face = read(source)
      assert.equal(face.layers('Q')[0].path, face.layers('O')[0].path)
      assert.ok(face.affected(['O']).includes('Q'))
      assert.equal(ink(read(face.extract('Q'), 'Q')).d, ink(face).d)
      assert.equal(ink(read(program(recipe))).d, ink(face).d)
      const openings = (key) =>
        ink(face, key)
          .contours.map(area)
          .filter((v) => v < 0)
      const inside = openings('Q')
      assert.equal(inside.length, 1)
      const change = inside[0] - openings('O')[0]
      if (tailForm === 'outward') assert.ok(Math.abs(change) < 0.01)
      else assert.ok(change > 1000)

      const moved = { 'O.body': namedParts(source)['O.body'] + ' pin 0,0 at 53,0' }
      const shifted = read(await renderRecipe({ ...recipe, parts: moved }))
      assert.ok(Math.abs(tail(shifted).bounds.left - tail(face).bounds.left - 53) < 0.001)
    }
  }
})

test('tail dimensions are editable independently of O and the live attachment', async () => {
  for (const tailForm of forms) {
    const recipe = { name: 'editorial', values: { tailForm } }
    const face = read(await renderRecipe(recipe))
    const edit = async (field) => {
      const parts = { '_tailedRing.tail': 'with(' + field + '=1.2)' }
      const changed = read(await renderRecipe({ ...recipe, parts }))
      assert.equal(ink(changed, 'O').d, ink(face, 'O').d)
      assert.equal(changed.layers('Q')[0].path, face.layers('Q')[0].path)
      return tail(changed)
    }
    const original = tail(face)
    assert.ok((await edit('length')).bounds.right > original.bounds.right + 20)
    assert.ok((await edit('drop')).bounds.bottom < original.bounds.bottom - 10)
    assert.ok(Math.abs(area((await edit('pressure')).contours[0])) > Math.abs(area(original.contours[0])))
  }
})

test('each Q construction keeps its winding and ordered curves through pressure and slant', async () => {
  const bowlAxes = ['width', 'stem', 'hair', 'roundness', 'capHeight', 'slant']
  const tailAxes = ['tailLength', 'tailWeight', 'tailDrop']
  for (const name of families) {
    const topology = new Map()
    for (const signs of ['------', '++++++', '+-++--', '-+-+-+']) {
      const patch = Object.fromEntries(
        bowlAxes.map((k, i) => [k, registry[name][k][signs[i] === '+' ? 'max' : 'min']]),
      )
      // Reuse each real O at all eight extremes of the tail controls.
      const source = read(await renderRecipe({ name, values: patch })).extract('OQ')
      for (let mask = 0; mask < 8; mask++) {
        const dims = Object.fromEntries(
          tailAxes.map((k, i) => [k, registry[name][k][mask & (1 << i) ? 'max' : 'min']]),
        )
        for (const tailForm of forms) {
          const values = parameters(name, { ...patch, ...dims, tailForm })
          const face = read(applySerifTail(source, values), 'Q')
          assert.deepEqual(inspectKeys(face, face.keys), [])
          assert.deepEqual(reviewFoundation(name, face, values).findings, [])
          const signatures = [structure(tail(face)), structure(ink(face))]
          if (!topology.has(tailForm)) topology.set(tailForm, signatures)
          assert.deepEqual(signatures, topology.get(tailForm))
        }
      }
    }
  }
})
