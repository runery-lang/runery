import { test } from 'node:test'
import assert from 'node:assert/strict'
import { area, section } from '../dist/index.js'
import { parameters, sourceForRecipe } from '../compose/foundation.mjs'
import { letters, outline } from '../compose/letters.mjs'
import { partCorrespondence } from '../compose/part-correspondence.mjs'
import { inspectKeys } from '../compose/inspect-keys.mjs'
import { reviewFoundation } from '../compose/base-review.mjs'

const drawing = (text, only) => letters(text, { only, unspaced: true, cache: false })
const compare = (name, only, settings) =>
  partCorrespondence(
    settings.map((at) => ({ at, source: sourceForRecipe({ name, values: at }) })),
    { only },
  )

test('a pen can retain both rails at authored knots as pressure and slant move extrema', () => {
  const open = 'thick 70 thin 48\nC: bowl=360,650@W 0,330@S 360,10@E segments=2'
  const loop = 'o: bowl=loop 420,250@N 210,460@W 0,250@S 210,40@E segments=2'
  for (const slant of [-9, 0, 13]) {
    const L = drawing('slant ' + slant + '\n' + open + '\n' + loop + '\nD: stem=C.bowl +45,0\n')
    assert.deepEqual(L.errors, [])
    assert.deepEqual(inspectKeys(L, L.keys), [])
    assert.match(L.write('C'), /segments=2/)
    for (const key of 'CD') {
      const [contour] = outline(L.layers(key)[0].path).contours
      assert.deepEqual(
        contour.edges.map((e) => e.length),
        [4, 4, 4, 4, 2, 4, 4, 4, 4, 2],
      )
    }
    const ring = outline(L.layers('o')[0].path).contours
    assert.deepEqual(
      ring.map((c) => [c.edges.length, Math.sign(area(c))]),
      [
        [8, 1],
        [8, -1],
      ],
    )
  }
})

test('fixed rail counts reject impossible requests instead of changing the fit or the count', () => {
  const source = sourceForRecipe({ name: 'geometric' })
  const row = source.split('\n').find((s) => s.startsWith('e:'))
  const e = 'thick 86 thin 79\n' + row
  assert.deepEqual(drawing(e).errors, [])
  assert.match(
    drawing(e.replace('segments=3', 'segments=1')).errors.join('\n'),
    /Cannot fit.*segments=1.*tolerance/,
  )
  assert.deepEqual(drawing(e.replace(' segments=3', '')).errors, [])
  for (const k of ['0', '-1', '1.5', '9'])
    assert.match(drawing('i: 0,0 0,200 segments=' + k).errors.join('\n'), /whole number from 1 to 8/)
  for (const source of [
    'post(0,100)',
    'fill 0,0 100,0 0,120',
    'loop 420,250@N 210,460@W 0,250@S 210,40@E oval=.55',
  ])
    assert.match(drawing('I: body=' + source + ' segments=3').errors.join('\n'), /Use segments on a pen stroke/)
})

test('the Geometric eye stays aligned in e, æ and œ through pressure and proportion changes', () => {
  for (const [key, v] of Object.entries({
    width: [0.78, 0.96, 1, 1.04, 1.15],
    weight: [66, 86, 104],
    slant: [-10, -5, 0, 4, 8, 14],
    contrast: [0, 0.12, 0.24],
    xHeight: [460, 500, 540],
    aperture: [-15, 0, 15],
  })) {
    const result = compare(
      'geometric',
      'eæœ',
      v.map((x) => ({ [key]: x })),
    )
    assert.deepEqual(result.findings, [], key)
    assert.equal(result.ok, true)
  }
})

test('the new fit keeps the original eye ink and its two linked bowls', () => {
  for (const width of [0.78, 0.96, 1, 1.04, 1.15]) {
    const values = parameters('geometric', { width }),
      source = sourceForRecipe({ name: 'geometric', values })
    const L = drawing(source, 'eæœ')
    assert.deepEqual(L.errors, [])
    assert.deepEqual(inspectKeys(L, L.keys), [])
    assert.deepEqual(reviewFoundation('geometric', L, values).findings, [])
    assert.deepEqual(L.affected(['e']), ['æ', 'œ'])
    const bowl = (page) => outline(page.layers('e')[0].path)
    const tuned = bowl(L),
      previous = bowl(drawing(source.replace(' segments=3', ''), 'e'))
    assert.equal(tuned.contours[0].edges.length, 26)
    assert.ok(Math.abs(area(tuned.contours[0]) / area(previous.contours[0]) - 1) < 0.001)
    for (let y = 0; y <= 500; y += 5) {
      const [a, b] = [tuned, previous].map((s) => section(s, [0, y]).ink.flat())
      assert.equal(a.length, b.length)
      a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < 1))
    }
  }
})

test('borrowed pen strokes stay aligned across foundation widths, including mixed pressures', () => {
  const cases = [
    [
      'mono',
      'sS§$2&ð?¿',
      { weight: 62, contrast: 0.06, xHeight: 490, capHeight: 690 },
      { weight: 114, contrast: 0.16, xHeight: 515, capHeight: 710 },
    ],
    ['humanist', '&', { weight: 66, contrast: 0.24, slant: -4 }, { weight: 112, contrast: 0.22, slant: 10 }],
    ['oldstyle', 'acefrtæœJQRSU235689&ßð', { stem: 76, hair: 29, slant: -2 }, { stem: 92, hair: 38, slant: 5 }],
  ]
  for (const [name, only, light, dark] of cases) {
    const masters = [{}, light, dark].flatMap((cut) =>
      [0.96, 1, 1.04].map((width) => {
        const at = { ...cut, width }
        const settings = parameters(name, at)
        const source = drawing(sourceForRecipe({ name, values: settings }), only)
        assert.deepEqual([...source.errors, ...source.missing(only)], [], name)
        assert.deepEqual(inspectKeys(source, source.keys), [], name)
        assert.deepEqual(reviewFoundation(name, source, settings).findings, [], name)
        return { at, source }
      }),
    )
    assert.deepEqual(partCorrespondence(masters, { only }).findings, [], name)
  }
})

test('a round end keeps its eased pair on either side of the automatic cap threshold', () => {
  const masters = [32, 57, 58, 59, 76].map((tip) => {
    const row = 'C: bowl=360,650,' + tip + '@W 0,330,76@S 360,10,' + tip + '@E s=round e=round segments=3'
    const source = drawing(row, 'C')
    assert.deepEqual(source.errors, [])
    assert.deepEqual(inspectKeys(source, source.keys), [])
    const [rim] = outline(source.layers('C')[0].path).contours
    assert.deepEqual(
      rim.edges.map((e) => e.length),
      Array(16).fill(4),
    )
    return { at: { tip }, source }
  })
  assert.deepEqual(partCorrespondence(masters, { only: 'C' }).findings, [])
})

test('Old Style keeps the sharp s open, both ampersand counters and short figures under pressure', () => {
  const cases = [
    {
      width: 0.87,
      stem: 108,
      hair: 45,
      capHeight: 645,
      xHeight: 454,
      ascender: 775,
      slant: -5,
      reach: 51,
      lip: 14,
      serifStyle: 'slab',
      terminalSize: 0.91,
      terminalForm: 'cut',
    },
    {
      width: 1.07,
      stem: 110,
      hair: 34,
      capHeight: 665,
      xHeight: 412,
      slant: -9,
      reach: 38,
      lip: 21,
      serifStyle: 'flare',
      terminalSize: 1.11,
    },
  ]
  for (const cut of cases) {
    const values = parameters('oldstyle', { ...cut, figureForm: 'oldstyle' })
    const L = drawing(sourceForRecipe({ name: 'oldstyle', values }), 'ß&2')
    assert.deepEqual(L.errors, [])
    assert.deepEqual(inspectKeys(L, L.keys), [])
    assert.deepEqual(reviewFoundation('oldstyle', L, values).findings, [])
    assert.equal(L.raw.get('ß').layers[0].contours.length, 1)
    assert.equal(L.raw.get('&').layers[0].contours.length, 3)
    assert.ok(L.raw.get('2').layers[0].bounds.top <= cut.xHeight + 24)
  }
})
