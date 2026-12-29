import assert from 'node:assert/strict'
import test from 'node:test'
import { area, section } from '../dist/index.js'
import { editorial } from '../compose/editorial-foundation.mjs'
import { namedParts, renderRecipe } from '../compose/foundation.mjs'
import { inspectKeys } from '../compose/inspect-keys.mjs'
import { letters, outline } from '../compose/letters.mjs'

function read(source, only) {
  const face = letters(source, { only, cache: false, unspaced: true })
  assert.deepEqual(face.errors, [])
  assert.deepEqual(face.missing(only), [])
  return face
}

const close = (a, b) => assert.ok(Math.abs(a - b) < 0.002, a + ' vs ' + b)

test('both cases of Editorial X use a single editable diagonal with independent arms', async () => {
  const source = editorial({})
  const parts = namedParts(source)
  assert.match(parts['_crossStroke.ink'], /^post\(.*pressure=\$stroke/)
  assert.match(parts['_capitalX.down'], /thick\*/)
  assert.match(parts['_lowerX.up'], /thin\*/)
  const keyset = 'XxV'
  const original = read(source, keyset)
  const edit = async (parts) => read(await renderRecipe({ name: 'editorial', parts }), keyset)
  const both = await edit({ '_crossStroke.ink': parts['_crossStroke.ink'].replace('lip=15', 'lip=19') })
  const single = await edit({ '_capitalX.up': parts['_capitalX.up'].replace('thin*', 'thin*1.1*') })
  for (const key of 'Xx') assert.notEqual(both.outline(key), original.outline(key))
  assert.equal(both.outline('V'), original.outline('V'))
  assert.equal(single.outline('x'), original.outline('x'))
  assert.equal(single.layers('X')[0].path, original.layers('X')[0].path)
  assert.notEqual(single.layers('X')[1].path, original.layers('X')[1].path)
  const prior = namedParts(editorial({}, true))
  assert.match(prior['X.body'], /^path /)
  assert.match(prior['x.body'], /^path /)
})

function pressure(path, height) {
  const shape = outline(path)
  const [[a, b]] = section(shape, [0, height * 0.5]).ink
  const [[next]] = section(shape, [0, height * 0.6]).ink
  return (b - a) / Math.hypot(1, (next - a) / (height * 0.1))
}

// Welding the slab can rotate its seam by one line. Start at the left
// end of the first baseline rim to compare the corresponding knots.
function signature(shape) {
  assert.equal(shape.contours.length, 1)
  const [contour] = shape.contours
  assert.ok(area(contour) > 0)
  const { edges } = contour
  const rims = edges.filter((e) => e.every(([, y]) => y === 0))
  assert.equal(rims.length, 2)
  const start = edges.indexOf(rims.sort((a, b) => a[0][0] - b[0][0])[0])
  return edges
    .slice(start)
    .concat(edges.slice(0, start))
    .map((e) => e.length)
}

test('diagonal pressure, winding and corresponding knots hold through slant and bracket extremes', () => {
  for (const serifStyle of ['bracketed', 'flare', 'wedge', 'slab']) {
    const reference = {}
    for (const p of [
      { stem: 112, hair: 16, width: 1 },
      {
        stem: 88,
        hair: 13,
        width: 0.85,
        capHeight: 660,
        xHeight: 435,
        slant: -10,
        lip: 13,
        bracket: 16,
        reach: 50,
        tension: 0.55,
      },
      {
        stem: 132,
        hair: 28,
        width: 1.12,
        capHeight: 750,
        xHeight: 515,
        slant: 14,
        lip: 27,
        bracket: 44,
        reach: 88,
        tension: 0.88,
        cup: 10,
      },
      { stem: 95, hair: 26, width: 1.08, capHeight: 711, slant: -5, bracket: 17, reach: 86 },
    ]) {
      const face = read(editorial({ ...p, serifStyle }), 'Xx')
      assert.deepEqual(inspectKeys(face, face.keys), [])
      for (const key of 'Xx') {
        const cap = key === 'X'
        const height = cap ? face.settings.cap : face.settings.x
        const [down, up] = face.layers(key)
        close(pressure(down.path, height), (p.width * p.stem * (cap ? 110 : 90)) / 112)
        close(pressure(up.path, height), (p.width * p.hair * (cap ? 20 : 17)) / 16)
        const shape = face.raw.get(key).layers[0]
        close(shape.bounds.bottom, 0)
        close(shape.bounds.top, height)
        const value = signature(shape)
        reference[key] ??= value
        assert.deepEqual(value, reference[key])
      }
    }
  }
})
