import assert from 'node:assert/strict'
import test from 'node:test'
import { editorial } from '../compose/editorial-foundation.mjs'
import { namedParts, renderRecipe } from '../compose/foundation.mjs'
import { inspectKeys } from '../compose/inspect-keys.mjs'
import { letters } from '../compose/letters.mjs'

function read(source, only) {
  const face = letters(source, { only, cache: false, unspaced: true })
  assert.deepEqual(face.errors, [])
  assert.deepEqual(face.missing(only), [])
  return face
}
const ink = (face, k) => face.raw.get(k).layers[0]

test('an agent can pull the S crown, the E spur and the R leg without moving their joins', async () => {
  const controls = { S: 'crown', E: 'spur', R: 'leg' }
  const source = editorial({})
  const terms = namedParts(source)
  const only = 'SERF'
  const before = read(source, only)
  const parts = {}
  for (const [k, control] of Object.entries(controls)) {
    const name = '_capital' + k
    assert.ok(terms[name + '.ink'].includes('*' + control + ')'))
    parts[k + '.body'] = name + '(' + control + '=0.01)'
  }
  const after = read(await renderRecipe({ name: 'editorial', parts }), only)
  const points = (face, key) => ink(face, key).contours.map((c) => c.edges.map((e) => e[0]))
  for (const k of 'SER') {
    assert.notEqual(before.outline(k), after.outline(k))
    assert.deepEqual(points(before, k), points(after, k))
  }
  assert.equal(before.outline('F'), after.outline('F'))
  assert.equal(namedParts(editorial({ legForm: 'straight' }))['_capitalR.ink'], undefined)
})

// Editorial seed 230436, settings 3 and 20. Check the actual projected
// geometry independently of the continuity review.
test('the two arcs at the foot of an inclined swept R approach the same radius', () => {
  const face = read(
    editorial({
      width: 1.07,
      capHeight: 681,
      xHeight: 437,
      stem: 92,
      hair: 27,
      serifStyle: 'wedge',
      reach: 66,
      bracket: 29,
      lip: 26,
      cup: 3,
      tension: 0.56,
      slant: 14,
      roundness: 1.04,
      tailLength: 0.98,
      legForm: 'swept',
      spacing: 1.14,
    }),
    'R',
  )
  assert.deepEqual(inspectKeys(face, ['R']), [])
  const edges = ink(face, 'R').contours[0].edges
  const i = edges.findIndex((e) => e.length === 4 && e[0][1] === 18 && e[3][1] > 110)
  assert.ok(i >= 0)
  const radius = ([a, b, c]) => {
    assert.equal(a[1], b[1])
    return (1.5 * (b[0] - a[0]) ** 2) / Math.abs(c[1] - a[1])
  }
  const incoming = radius(
    edges
      .at(i - 1)
      .slice()
      .reverse(),
  )
  const outgoing = radius(edges[i])
  assert.ok(Math.abs(incoming / outgoing - 1) < 0.06)
})

test('the inside flare of a compressed Y keeps its travel along the arm when inclined', () => {
  const length = (slant) => {
    const values = {
      width: 0.88,
      capHeight: 746,
      xHeight: 467,
      stem: 116,
      hair: 17,
      serifStyle: 'flare',
      reach: 75,
      bracket: 44,
      lip: 14,
      cup: 5,
      tension: 0.88,
      slant,
      spacing: 1.24,
    }
    const face = read(editorial(values), 'Y')
    assert.deepEqual(inspectKeys(face, ['Y']), [])
    const shoulder = ink(face, 'Y').contours[0].edges.find(
      (e) => e.length === 4 && e[3][1] === values.capHeight - values.lip && e[1][0] < e[0][0],
    )
    assert.ok(shoulder)
    const [a, b] = shoulder
    return Math.hypot(b[0] - a[0], b[1] - a[1])
  }
  assert.ok(Math.abs(length(13) - length(0)) < 0.001)
})

test('a J hook matching the upper serif lip by height stays independent of that lip', () => {
  const hook = (lip) => {
    const params = {
      width: 0.99,
      stem: 123,
      hair: 28,
      capHeight: 661,
      slant: 10,
      bracket: 16,
      serifStyle: 'wedge',
      lip,
    }
    const face = read(editorial(params), 'J')
    assert.deepEqual(inspectKeys(face, ['J']), [])
    const arcs = ink(face, 'J').contours[0].edges.filter((e) => e.length === 4 && e.every(([, y]) => y < 175))
    const i = arcs.findIndex((e) => e[0][1] === 17)
    assert.ok(i >= 0)
    return arcs.slice(i).concat(arcs.slice(0, i))
  }
  assert.deepEqual(hook(17), hook(18))
})

test('the J hook gives a rising hairline room in reverse italics', () => {
  for (const [width, stem, hair, slant, capHeight] of [
    [0.86, 121, 19, -10, 673],
    [0.94, 128, 17, -9, 740],
    [0.94, 117, 28, -8, 662],
    [0.96, 96, 26, -7, 715],
    [0.97, 121, 28, -7, 724],
  ]) {
    const face = read(editorial({ width, stem, hair, slant, capHeight }), 'J')
    assert.deepEqual(inspectKeys(face, ['J']), [])
    const hook = ink(face, 'J')
    const floor = hook.contours[0].edges.find((e) => e.length === 4 && e[0][1] === hair - 11)
    assert.ok(floor)
    assert.equal(floor[0][1] - hook.bounds.bottom, hair + 1)
  }
})

test('the shared shoulder, lobe and diagonal rules cover mixed pressures and both directions of lean', () => {
  const cases = [
    [
      'PBÞR',
      {
        capHeight: 750,
        stem: 117,
        hair: 23,
        slant: -6,
        width: 0.85,
        roundness: 1.06,
        serifStyle: 'slab',
        bracket: 34,
      },
    ],
    [
      'JG',
      {
        capHeight: 700,
        stem: 128,
        hair: 24,
        slant: -10,
        width: 1.11,
        lip: 19,
        bracket: 35,
        serifStyle: 'slab',
      },
    ],
    ['SGC', { capHeight: 718, stem: 109, hair: 28, slant: 13, width: 0.87, bracket: 41 }],
    ['CG', { capHeight: 662, stem: 121, hair: 15, slant: 14, width: 0.99, aperture: -17 }],
    [
      'BDEFPÐÆŒR',
      {
        capHeight: 717,
        stem: 130,
        hair: 14,
        slant: 13,
        width: 1.09,
        serifStyle: 'flare',
        lip: 22,
        reach: 66,
        bracket: 44,
        cup: 6,
        tension: 0.61,
        legForm: 'straight',
        roundness: 1.04,
      },
    ],
    [
      'TEFÆŒ',
      {
        capHeight: 660,
        stem: 88,
        hair: 13,
        slant: -10,
        width: 0.85,
        lip: 13,
        bracket: 16,
        tension: 0.55,
        reach: 50,
      },
    ],
    [
      'AKV',
      {
        capHeight: 748,
        stem: 90,
        hair: 21,
        slant: -9,
        width: 0.85,
        lip: 16,
        bracket: 44,
        tension: 0.71,
        reach: 81,
      },
    ],
    [
      'KY',
      {
        capHeight: 691,
        stem: 106,
        hair: 26,
        slant: 14,
        width: 1.1,
        lip: 21,
        bracket: 23,
        reach: 54,
        serifStyle: 'slab',
      },
    ],
    [
      'HUI',
      {
        capHeight: 750,
        stem: 95,
        hair: 28,
        slant: 13,
        width: 0.99,
        lip: 25,
        bracket: 44,
        tension: 0.8,
        reach: 80,
        serifStyle: 'wedge',
      },
    ],
  ]
  for (const [only, values] of cases) {
    const face = read(editorial(values), only)
    assert.deepEqual(inspectKeys(face, face.keys), [], only)
  }
})
