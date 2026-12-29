import assert from 'node:assert/strict'
import test from 'node:test'
import { area, joinError, section } from '../dist/index.js'
import { editorial } from '../compose/editorial-foundation.mjs'
import { namedParts, renderRecipe } from '../compose/foundation.mjs'
import { letters } from '../compose/letters.mjs'
import { inspectKeys } from '../compose/inspect-keys.mjs'

const close = (value, expected) =>
  assert.ok(Math.abs(value - expected) < 0.002, [value, expected].join(' vs '))
const read = (source, only) => {
  const face = letters(source, { only, unspaced: true, cache: false })
  assert.deepEqual(face.errors, [])
  assert.deepEqual(face.missing(only), [])
  return face
}
const upright = (face, key) => {
  const shear = Math.tan((face.settings.slant * Math.PI) / 180)
  return face.raw.get(key).layers[0].transform([1, 0, -shear, 1, 0, 0])
}

test('one named post controls H, I and both sides of U, including the measured hairline', async () => {
  const values = { cup: 8 }
  const only = 'HIUDÐ'
  const source = editorial(values),
    parts = namedParts(source),
    original = read(source, only)
  assert.match(parts['_capitalPost.ink'], /^post\(/)
  assert.match(parts['_capitalU.right'], /&bowl\[east90%\]\.thickness/)
  assert.deepEqual(
    original
      .affected(['_capitalPost'])
      .filter((key) => key.length === 1)
      .sort(),
    Array.from('HIU'),
  )
  assert.deepEqual(
    original.layers('U').map((q) => q.from),
    ['_capitalU.bowl', '_capitalPost.ink', '_capitalPost.ink'],
  )
  const change = async (part) => read(await renderRecipe({ name: 'editorial', values, parts: part }), only)
  const moved = await change({ '_capitalPost.ink': parts['_capitalPost.ink'].replace('lip=15', 'lip=19') })
  for (let key of 'HIU') assert.notEqual(moved.outline(key), original.outline(key))
  for (let key of 'DÐ') assert.equal(moved.outline(key), original.outline(key))
  const scaled = await change({ '_capitalU.bowl': parts['_capitalU.bowl'] + ' sx=1.08' })
  for (const y of [290, 480]) {
    const [[l, r], [a, b]] = section(upright(scaled, 'U'), [0, y]).ink
    close(r - l, 112 * 1.08)
    close(b - a, 20 * 1.08)
    close(a - l, 468 * 1.08)
  }
})

test('the H and I contours match the original drawing after rotating the start point', () => {
  for (const cup of [0, 8]) {
    const previous = read(editorial({ cup }, true), 'HI')
    const next = read(editorial({ cup }), 'HI')
    for (const key of 'HI') {
      const before = upright(previous, key).contours[0]
      const after = upright(next, key).contours[0]
      const [x, y] = before.edges[0][0]
      const seam = after.edges.findIndex(([[u, v]]) => u === x && v === y)
      assert.ok(seam >= 0)
      assert.equal(Math.sign(area(before)), Math.sign(area(after)))
      assert.equal(before.edges.length, after.edges.length)
      before.edges.forEach((edge, i) => {
        const match = after.edges[(i + seam) % after.edges.length]
        assert.equal(match.length, edge.length)
        edge.forEach(([u, v], j) => {
          close(u, match[j][0])
          close(v, match[j][1])
        })
      })
    }
  }
})

test('capital posts keep the same ordered edges and winding across pressure, slant and cup', () => {
  for (const serifStyle of ['bracketed', 'wedge', 'flare', 'slab']) {
    const signatures = []
    for (const values of [
      { cup: 0 },
      { cup: 8 },
      {
        cup: 1,
        stem: 88,
        hair: 13,
        width: 0.85,
        slant: -10,
        capHeight: 660,
        lip: 13,
        bracket: 16,
        tension: 0.55,
      },
      {
        cup: 10,
        stem: 132,
        hair: 28,
        width: 1.12,
        slant: 14,
        capHeight: 750,
        lip: 27,
        bracket: 44,
        tension: 0.88,
      },
    ]) {
      const face = read(editorial({ serifStyle, ...values }), 'HIU')
      const signature = Array.from('HIU', (key) => {
        const shape = upright(face, key)
        assert.equal(shape.contours.length, 1)
        const contour = shape.contours[0]
        assert.ok(area(contour) > 0)
        return contour.edges.map((e) => {
          // The same rim endpoints have a straight edge at zero depth.
          const y = e[0][1]
          if ((y === 0 || y === face.settings.cap) && e.at(-1)[1] === y) {
            assert.equal(e.length, values.cup ? 4 : 2)
            return 'rim'
          }
          return e.length
        })
      })
      signatures.push(signature)
    }
    for (const shape of signatures.slice(1)) assert.deepEqual(shape, signatures[0], serifStyle)
  }
})

test('the cupped D and crossed D retain their full dish and horizontal return to the bowl', () => {
  const face = read(editorial({ cup: 8 }), 'DÐ')
  assert.deepEqual(inspectKeys(face, face.keys), [])
  for (const key of 'DÐ') {
    const es = upright(face, key).contours[0].edges
    for (const level of [0, 700]) {
      const depth = level ? 692 : 8
      const arcs = es.filter((e) => e.length === 4 && e.every((p) => Math.abs(p[1] - level) <= 8))
      assert.equal(arcs.length, 2)
      const [first, second] = arcs
      close(first[3][1], depth)
      close(second[0][1], depth)
      close(joinError(first, second).degrees, 0)
      close(Math.abs(second[3][0] - first[0][0]), 197.6)
    }
  }
})

test('the top cup on a tight Æ borrows plate length and keeps the requested depth', () => {
  const face = read(
    editorial({
      stem: 105,
      hair: 23,
      capHeight: 671,
      width: 0.89,
      slant: 2,
      lip: 27,
      bracket: 24,
      tension: 0.69,
      cup: 10,
      serifStyle: 'slab',
      reach: 50,
    }),
    'Æ',
  )
  assert.deepEqual(inspectKeys(face, face.keys), [])
  const arcs = upright(face, 'Æ').contours[0].edges.filter(
    (e) => e.length === 4 && e.every((p) => p[1] >= 661),
  )
  assert.equal(arcs.length, 2)
  close(arcs[0][3][1], 661)
  close(joinError(...arcs).degrees, 0)
  assert.ok(Math.abs(arcs[0][0][0] - arcs[1][3][0]) > 95)
})

test('a heavy R still has a level landing between its upper bracket and the inner bowl', () => {
  // The 58.32 unit bracket used to clip the first part of the bowl on
  // the 132 unit post. Raising the hairline then opened a tangent break.
  const face = read(
    editorial({
      stem: 132,
      hair: 28,
      capHeight: 707,
      width: 1.11,
      slant: 8,
      lip: 22,
      bracket: 22,
      tension: 0.88,
      cup: 1,
      legForm: 'straight',
      reach: 83,
    }),
    'RBPDÐ',
  )
  assert.deepEqual(inspectKeys(face, face.keys), [])
  for (const key of 'RBPDÐ') {
    const es = upright(face, key)
      .contours.slice(1)
      .flatMap((c) => c.edges)
    const rail = es.find((e) => e.length === 2 && e.every((p) => p[1] === 679))
    assert.ok(rail && Math.abs(rail[1][0] - rail[0][0]) > 6, key)
  }
})

test('the acute slab arm is tangent to the cap and the diagonal', () => {
  const face = read(
    editorial({
      stem: 88,
      hair: 21,
      capHeight: 667,
      width: 1.05,
      slant: -1,
      lip: 18,
      bracket: 28,
      tension: 0.74,
      cup: 9,
      serifStyle: 'slab',
      reach: 62,
    }),
    'K',
  )
  assert.deepEqual(inspectKeys(face, face.keys), [])
  const edges = upright(face, 'K').contours[0].edges
  const i = edges.findIndex((e) => e.length === 4 && e[0][0] > 400 && e[3][1] === 641)
  assert.ok(i > 0)
  close(joinError(edges[i - 1], edges[i]).degrees, 0)
  close(joinError(edges[i], edges[i + 1]).degrees, 0)
  assert.ok(edges[i][3][0] - edges[i][0][0] > 40)
})

test('tall flares and wedges retain the fine return and a smooth approach', () => {
  for (const [key, values] of [
    [
      'U',
      {
        stem: 101,
        hair: 14,
        capHeight: 678,
        width: 0.92,
        slant: -1,
        lip: 27,
        bracket: 36,
        tension: 0.78,
        cup: 10,
        serifStyle: 'wedge',
        reach: 86,
      },
    ],
    [
      'U',
      {
        stem: 121,
        hair: 22,
        capHeight: 684,
        width: 1.11,
        slant: -6,
        lip: 24,
        bracket: 20,
        tension: 0.7,
        cup: 9,
        serifStyle: 'flare',
        reach: 78,
      },
    ],
    [
      'T',
      {
        stem: 122,
        hair: 26,
        capHeight: 688,
        width: 1.11,
        slant: 9,
        lip: 25,
        bracket: 29,
        tension: 0.65,
        cup: 7,
        serifStyle: 'flare',
        reach: 76,
      },
    ],
    [
      'G',
      {
        stem: 95,
        hair: 28,
        capHeight: 750,
        width: 0.99,
        slant: 13,
        lip: 25,
        bracket: 44,
        tension: 0.8,
        cup: 7,
        serifStyle: 'wedge',
        reach: 80,
      },
    ],
  ]) {
    const face = read(editorial(values), key)
    assert.deepEqual(inspectKeys(face, face.keys), [], key)
    if (key === 'U') {
      const [[left, right], [a, b]] = section(upright(face, key), [0, 430]).ink
      close(right - left, values.stem * values.width)
      close(b - a, ((20 * values.hair) / 16) * values.width)
    }
  }
})
