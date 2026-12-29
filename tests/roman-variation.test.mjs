import assert from 'node:assert/strict'
import { test } from 'node:test'
import { path } from '../dist/index.js'
import { proportion } from '../compose/vertical-metrics.mjs'
import { namedParts, parameters, renderRecipe } from '../compose/foundation.mjs'
import { romanFoundation, romanRegistry } from '../compose/roman-foundation.mjs'
import { romanAxes, romanDefaults } from '../compose/roman-variation.mjs'
import { reviewRoman } from '../compose/roman-review.mjs'
import { characters, letters } from '../compose/letters.mjs'
import { inspectKeys } from '../scripts/letters.mjs'
import { ops } from '../scripts/runtime.mjs'

const outline = (L, key) => ops.outline(L.font.get(key))
const load = (patch) => {
  const values = parameters('roman', patch)
  const L = letters(romanFoundation(values), { unspaced: true })
  assert.deepEqual(L.errors, [])
  return { L, values }
}

test('each new Roman control moves visible ink and preserves clear turns at both limits', () => {
  const targets = {
    width: 'H',
    slant: 'H',
    capHeight: 'H',
    xHeight: 'n',
    ascender: 'h',
    descender: 'p',
    aperture: 'e',
    lip: 'I',
    serifStyle: 'H',
    aForm: 'a',
    gForm: 'g',
    tailLength: 'Q',
    legForm: 'R',
  }
  const standard = load({}).L
  for (const [axis, field] of Object.entries(romanAxes)) {
    const key = targets[axis]
    for (const value of field.choices?.slice(1) ?? [field.min, field.max]) {
      const { L, values } = load({ [axis]: value })
      const sample = axis + '=' + value
      assert.notEqual(outline(L, key).d, outline(standard, key).d, sample)
      assert.deepEqual(reviewRoman(L, values).findings, [], sample)
      assert.deepEqual(inspectKeys(L, L.keys), [], sample)
    }
  }
})
test('the single-storey bowl and rising cut remain live Runery parts', async () => {
  const values = { aForm: 'single', gForm: 'single', legForm: 'straight', tailLength: 1.3, aperture: 10 }
  const source = await renderRecipe({ name: 'roman', values })
  const drawing = (text) => characters(text, 'agqdpbþou', { unspaced: true })
  const L = drawing(source)
  assert.deepEqual(L.errors, [])
  assert.deepEqual(reviewRoman(L, values).findings, [])
  assert.deepEqual(inspectKeys(L, L.keys), [])
  for (const key of 'agq') {
    const { inputs } = L.links().rows.find((r) => r.key === key)
    for (const piece of ['_romanBowl', '_romanSpur']) assert.ok(inputs.includes(piece))
    assert.equal(outline(L, key).contours.length, 2)
  }
  const alternative = await renderRecipe({ name: 'roman', values: { ...values, roundness: 0.585 } })
  const path = alternative.match(/^_romanBowl: bowl=(.+)$/m)[1]
  const replacement = await renderRecipe({ name: 'roman', values, parts: { '_romanBowl.bowl': path } })
  const after = drawing(replacement)
  assert.deepEqual(after.errors, [])
  for (const key of 'agqdpbþ') assert.notEqual(outline(after, key).d, outline(L, key).d)
  for (const key of 'ou') assert.equal(outline(after, key).d, outline(L, key).d)
})
test('Roman proportions preserve the baseline, posts, open dot gap and independent overshoot', () => {
  const patch = {
    width: 0.93,
    slant: 4,
    xHeight: 480,
    capHeight: 715,
    ascender: 735,
    descender: 212,
    serifStyle: 'slab',
    aForm: 'single',
    gForm: 'single',
  }
  const { L, values } = load(patch)
  assert.deepEqual(inspectKeys(L, L.keys), [])
  assert.deepEqual(reviewRoman(L, values).findings, [])
  const align = (key, edge, want) =>
    assert.ok(Math.abs(outline(L, key).bounds[edge] - want) < 0.01, key + ' ' + edge)
  align('H', 'top', patch.capHeight)
  align('H', 'bottom', 0)
  align('O', 'top', patch.capHeight + 12)
  align('n', 'top', patch.xHeight + 9)
  align('l', 'top', patch.ascender)
  align('g', 'bottom', -patch.descender)
  assert.equal(outline(L, 'i').contours.length, 2)
})
test('historical renderers ignore new axes while retaining both original modes', () => {
  const base = parameters('roman', {
    stem: 123,
    hair: 17,
    reach: 73,
    bracket: 20,
    tension: 0.59,
    cup: 0,
    roundness: 0.517,
    shoulder: 0.68,
    crossbar: 300,
  })
  const newer = {
    ...base,
    aForm: 'single',
    gForm: 'single',
    width: 0.9,
    slant: 5,
    serifStyle: 'slab',
    lip: 1.25,
    aperture: 12,
    xHeight: 520,
  }
  for (const mode of [{ beforeShoulders: true }, { beforeRefinement: true }]) {
    assert.equal(romanFoundation(newer, mode), romanFoundation(base, mode))
  }
  const old = Object.fromEntries(Object.entries(base).filter(([k]) => !Object.hasOwn(romanDefaults, k)))
  assert.equal(romanFoundation(old), romanFoundation(base))
})

test('Roman publishes shared components with real pressure, position and turn edits', async () => {
  const src = await renderRecipe({ name: 'roman' })
  const original = letters(src, { unspaced: true })
  const links = original.links()
  assert.equal(links.letters, 72)
  assert.ok(links.using >= 40)
  const parts = namedParts(src)
  const alternate = namedParts(
    await renderRecipe({ name: 'roman', values: { reach: 53, shoulder: 0.65, stem: 92 } }),
  )
  const changes = {
    '_romanHead.ink': [parts['_romanHead.ink'].replace('lip=$lip', 'lip=$(lip*.9)'), 'bdhijklmnpruþ'],
    '_romanFoot.ink': [parts['_romanFoot.ink'].replace('reach=$left', 'reach=$(left*.945)'), 'ilpqrþ4'],
    '_romanShoulder.ink': [
      parts['_romanShoulder.ink'].replace('approach=$approach', 'approach=$(approach*.95)'),
      'hmnu',
    ],
    '_romanTittle.ink': [parts['_romanTittle.ink'].replace('$rx,$ry', '$(rx*1.04),$(ry*1.04)'), 'ij'],
    '_romanRound.ink': [parts['_romanRound.ink'].replace('thick*side', 'thick*side*.95'), 'Oo0œð'],
    '_romanCrossbar.bar': [
      parts['_romanCrossbar.bar'].replaceAll('thin*pressure', 'thin*pressure*.94'),
      'AEFGHTZfÆŒÐ',
    ],
    '_romanArmTip.ink': [parts['_romanArmTip.ink'].replace('$reach $lip', '$(reach*.92) $lip'), 'EFLTZÆŒ'],
    '_romanFigure.curve': [alternate['_romanFigure.curve'], '69'],
  }
  for (const [id, [replacement, expected]] of Object.entries(changes)) {
    const source = await renderRecipe({ name: 'roman', parts: { [id]: replacement } })
    const edited = letters(source, { unspaced: true })
    assert.deepEqual(edited.errors, [], id)
    const changed = edited.keys.filter((key) => outline(original, key).d !== outline(edited, key).d)
    assert.deepEqual(changed.sort(), [...expected].sort(), id)
  }
})

test('a complete body override still detaches one letter from its shared pieces', async () => {
  const before = letters(await renderRecipe({ name: 'roman' }), { unspaced: true })
  const custom = 'path ' + outline(before, 'O').d
  const text = await renderRecipe({ name: 'roman', parts: { 'n.body': custom } })
  const after = letters(text, { unspaced: true })
  assert.deepEqual(after.errors, [])
  assert.deepEqual(after.links().rows.find((row) => row.key === 'n').inputs, [])
  assert.notEqual(outline(after, 'n').d, outline(before, 'n').d)
  for (const key of 'hmij') assert.equal(outline(after, key).d, outline(before, key).d)
})

test('a passing u counter width still needs ink on the thin return', async () => {
  const values = {
    stem: 123,
    hair: 17,
    reach: 73,
    bracket: 20,
    tension: 0.59,
    cup: 0,
    roundness: 0.517,
    shoulder: 0.68,
    crossbar: 300,
  }
  const source = await renderRecipe({ name: 'roman', values })
  const profile = namedParts(source)['_romanShoulder.ink']
  const pinched = await renderRecipe({
    name: 'roman',
    values,
    parts: { '_romanShoulder.ink': profile.replace('approach=$approach', 'approach=.295') },
  })
  const review = (text) => reviewRoman(characters(text, 'u', { unspaced: true }), values)
  assert.deepEqual(review(source).findings, [])
  assert.deepEqual(
    review(pinched).findings.map((f) => f.rule),
    ['thin_counter_return'],
  )
})

test('Roman review catches a shared underweight flag on shoulders and free posts', async () => {
  const recipe = { name: 'roman' }
  const source = await renderRecipe(recipe)
  const flag = namedParts(source)['_romanHead.ink']
  const light = flag.replace('lip=$lip', 'lip=$(lip*.5)')
  const damaged = await renderRecipe({ ...recipe, parts: { '_romanHead.ink': light } })
  const keys = 'hilmnp'
  const review = (text) => reviewRoman(characters(text, keys, { unspaced: true }))
  assert.deepEqual(review(source).findings, [])
  const weak = review(damaged)
  for (const key of keys)
    assert.ok(
      weak.findings.some((f) => f.key === key && f.rule === 'flag_weight_ratio'),
      key,
    )
})

test('inclined Roman bowls and returns retain the intended pressure in the final ink', () => {
  // Each case exercises a particular interaction. Keep the rest of the
  // alphabet under the independent, full-range foundation sweep.
  for (const [keys, patch] of [
    ['aæB8', { width: 0.98, slant: 8, capHeight: 755, xHeight: 471, stem: 87, hair: 31, serifStyle: 'slab' }],
    ['g', { width: 1.23, slant: 12, xHeight: 544, stem: 72, hair: 20, descender: 240 }],
    ['g', { width: 1.21, slant: 7, xHeight: 509, stem: 124, hair: 22, descender: 202, serifStyle: 'hairline' }],
    [
      'agq',
      {
        width: 0.86,
        slant: 8,
        stem: 119,
        hair: 19,
        descender: 187,
        xHeight: 488,
        gForm: 'single',
        aForm: 'single',
      },
    ],
    ['ÆE', { width: 0.77, slant: 1, capHeight: 769, stem: 100, hair: 27, bracket: 49, reach: 49 }],
    [
      'ß&',
      {
        width: 1.16,
        slant: -5,
        stem: 111,
        hair: 28,
        serifStyle: 'flare',
        xHeight: 502,
        reach: 68,
        aperture: 7,
      },
    ],
    [
      'ß&',
      {
        width: 0.94,
        slant: 12,
        stem: 87,
        hair: 21,
        serifStyle: 'hairline',
        aForm: 'single',
        xHeight: 464,
        cup: 0,
      },
    ],
  ]) {
    const values = parameters('roman', patch)
    const L = characters(romanFoundation(values), keys, { unspaced: true })
    const label = keys + ' ' + JSON.stringify(patch)
    assert.deepEqual(L.errors, [], label)
    assert.deepEqual(L.missing(keys), [], label)
    assert.deepEqual(inspectKeys(L, L.keys), [], label)
    assert.deepEqual(reviewRoman(L, values).findings, [], label)
  }
})

test('metric projection keeps a diagonal seam straight without moving its serif height or flattening a corner', () => {
  const base = path(10, 0).line(30, 20).line(260, 250).line(510, 500).line(580, 700).open()
  const moved = proportion('M', base, romanDefaults, { capHeight: 770 })
  const [first, second, third, last] = moved.contours[0].edges
  assert.equal(first[1][1], 20)
  for (const [, [x, y]] of [first, second]) {
    const [right, top] = third[1]
    assert.ok(Math.abs((x - 10) * top - y * (right - 10)) < 1e-6)
  }
  assert.equal(last[0][0], 510)
  assert.deepEqual(last[1], [580, 770])
  assert.equal(proportion('M', base, romanDefaults, romanDefaults), base)
})

test('the two opposite Roman corners keep a clean alphabet and the single-storey heel follows d', () => {
  for (const maximum of [false, true]) {
    const patch = Object.fromEntries(
      Object.entries(romanRegistry).map(([key, field]) => [
        key,
        field.choices?.at(maximum ? -1 : 0) ?? (maximum ? field.max : field.min),
      ]),
    )
    const { L, values } = load(patch)
    assert.deepEqual(inspectKeys(L, L.keys), [])
    assert.deepEqual(reviewRoman(L, values).findings, [])
    if (values.aForm === 'single') {
      for (const key of 'ad')
        assert.ok(
          L.links()
            .rows.find((r) => r.key === key)
            .inputs.includes('_romanHeel'),
        )
    }
  }
})

test('broad, low shoulders retain the shared construction and respond to the pressure control', () => {
  const profiles = [
    { width: 1.23, slant: 14, xHeight: 434, stem: 101, hair: 30, serifStyle: 'slab', bracket: 21 },
    { width: 1.21, slant: 11, xHeight: 417, stem: 124, hair: 18, serifStyle: 'slab', bracket: 31 },
    { width: 1.18, slant: -7, xHeight: 456, stem: 90, hair: 17, serifStyle: 'wedge', bracket: 24, reach: 70 },
    { width: 1.11, slant: -4, xHeight: 450, stem: 90, hair: 36, serifStyle: 'flare', bracket: 49, reach: 72 },
    { width: 1.19, slant: 12, xHeight: 531, stem: 100, hair: 32, serifStyle: 'flare', bracket: 35, reach: 70 },
  ]
  for (const patch of profiles) {
    let previous
    for (const shoulder of [0.51, 0.63, 0.72]) {
      const values = parameters('roman', { ...patch, shoulder })
      const L = characters(romanFoundation(values), 'hmnu', { unspaced: true })
      assert.deepEqual(L.errors, [])
      assert.deepEqual(inspectKeys(L, L.keys), [])
      assert.deepEqual(reviewRoman(L, values).findings, [])
      for (const key of 'hmnu') {
        const { inputs } = L.links().rows.find((row) => row.key === key)
        assert.ok(inputs.includes('_romanShoulder'), key)
        if (previous) assert.notEqual(outline(previous, key).d, outline(L, key).d, key)
      }
      previous = L
    }
  }
})

test('the Roman family receives only its own ink parameters from an expanded recipe', () => {
  const values = parameters('roman', { stem: 107, hair: 21 })
  const extra = { ...values, dotScale: 1.14, figureWidth: 1.08, tracking: 12 }
  assert.equal(romanFoundation(extra), romanFoundation(values))
  assert.equal(
    romanFoundation(extra, { beforeRefinement: true }),
    romanFoundation(values, { beforeRefinement: true }),
  )
})

test('the four turned numerals are welded only after projection and 9 still points at 6', () => {
  for (const patch of [
    { width: 0.75, slant: -10, capHeight: 640, stem: 72, hair: 17 },
    { width: 0.75, slant: 10, capHeight: 673, stem: 119, hair: 28 },
    { width: 1.04, slant: 14, capHeight: 648, stem: 104, hair: 34 },
    { width: 0.79, slant: -3, capHeight: 724, stem: 73, hair: 21 },
    { width: 0.89, slant: -2, capHeight: 711, stem: 119, hair: 32 },
    { width: 0.91, slant: -9, capHeight: 768, stem: 78, hair: 17 },
    { width: 0.76, slant: -8, capHeight: 719, stem: 77, hair: 36 },
    { width: 1, slant: -10, capHeight: 640, stem: 104, hair: 37 },
    { width: 0.75, slant: -8, capHeight: 770, stem: 72, hair: 40 },
    { width: 1.16, slant: -10, capHeight: 652, stem: 102, hair: 19 },
  ]) {
    const values = parameters('roman', patch)
    const L = characters(romanFoundation(values), '3569', { unspaced: true })
    assert.deepEqual(L.errors, [])
    assert.deepEqual(inspectKeys(L, L.keys), [])
    assert.deepEqual(reviewRoman(L, values).findings, [])
    for (const key of '69') {
      assert.equal(outline(L, key).contours.length, 2)
      assert.ok(
        L.links()
          .rows.find((row) => row.key === key)
          .inputs.includes('_romanFigure'),
      )
    }
    for (const key of '35') assert.equal(outline(L, key).contours.length, 1)
  }
})

test('a wide flared I stays clear when borrowed as the foot of an open four', async () => {
  for (const patch of [
    { width: 1.18, slant: -8, capHeight: 751, stem: 112, hair: 19, bracket: 49, lip: 1.16 },
    { width: 1.19, slant: 12, capHeight: 744, stem: 116, hair: 25, bracket: 42, lip: 0.76 },
  ]) {
    const values = parameters('roman', { ...patch, serifStyle: 'flare', fourForm: 'open' })
    const L = characters(await renderRecipe({ name: 'roman', values }), 'I4', { unspaced: true })
    assert.deepEqual(L.errors, [])
    assert.deepEqual(inspectKeys(L, L.keys), [])
    assert.ok(
      L.links()
        .rows.find((r) => r.key === '4')
        .inputs.includes('I'),
    )
  }
})

test('a projected j keeps a rounded turn and an independently editable dot', async () => {
  for (const patch of [
    { width: 1.01, slant: -9, descender: 221, stem: 101, hair: 25, serifStyle: 'flare' },
    { width: 0.9, slant: -6, descender: 274, stem: 123, hair: 17, serifStyle: 'wedge' },
    { width: 0.94, slant: -7, descender: 272, stem: 77, hair: 24, serifStyle: 'slab' },
    { width: 0.79, slant: -7, descender: 281, stem: 117, hair: 17, serifStyle: 'hairline' },
    { width: 1.13, slant: -10, descender: 159, stem: 101, hair: 23 },
    { width: 1.17, slant: 2, descender: 238, stem: 124, hair: 17, serifStyle: 'wedge' },
  ]) {
    const draw = async (dotForm) =>
      characters(await renderRecipe({ name: 'roman', values: { ...patch, dotForm } }), 'ij', { unspaced: true })
    const plain = await draw('round'),
      changed = await draw('diamond')
    for (const L of [plain, changed]) {
      assert.deepEqual(L.errors, [])
      assert.deepEqual(inspectKeys(L, L.keys), [])
      for (const key of 'ij') {
        assert.ok(
          L.links()
            .rows.find((r) => r.key === key)
            .inputs.includes('_romanTittle'),
        )
        assert.equal(outline(L, key).contours.length, 2)
      }
    }
    for (const key of 'ij') assert.notEqual(outline(plain, key).d, outline(changed, key).d)
  }
})

test('narrow bar spurs begin their turn early enough under positive and negative slants', () => {
  for (const patch of [
    {
      width: 0.76,
      slant: 9,
      capHeight: 730,
      xHeight: 540,
      serifStyle: 'hairline',
      stem: 106,
      hair: 23,
      reach: 76,
      bracket: 44,
    },
    {
      width: 0.83,
      slant: -3,
      capHeight: 729,
      xHeight: 468,
      serifStyle: 'flare',
      stem: 93,
      hair: 17,
      reach: 66,
      bracket: 39,
    },
    {
      width: 0.75,
      slant: 10,
      capHeight: 673,
      xHeight: 475,
      serifStyle: 'slab',
      stem: 119,
      hair: 28,
      reach: 43,
      bracket: 53,
    },
    {
      width: 0.84,
      slant: 4,
      capHeight: 717,
      xHeight: 528,
      serifStyle: 'flare',
      stem: 102,
      hair: 36,
      reach: 76,
      bracket: 20,
    },
  ]) {
    const values = parameters('roman', patch)
    const L = characters(romanFoundation(values), 'ETFLZzÆŒ7', { unspaced: true })
    assert.deepEqual(L.errors, [])
    assert.deepEqual(inspectKeys(L, L.keys), [])
    for (const key of 'EFLTZÆŒ')
      assert.ok(
        L.links()
          .rows.find((r) => r.key === key)
          .inputs.includes('_romanArmTip'),
        key,
      )
  }
})

test('the seven leaves a definite corner on the most inclined condensed cuts', async () => {
  for (const patch of [
    { width: 0.77, slant: 14, capHeight: 764, stem: 91, hair: 17, sevenBar: 'plain' },
    { width: 0.75, slant: 14, capHeight: 770, stem: 124, hair: 40, sevenBar: 'crossed' },
  ]) {
    const source = await renderRecipe({ name: 'roman', values: patch })
    const L = characters(source, '7', { unspaced: true })
    assert.deepEqual(L.errors, [])
    assert.deepEqual(inspectKeys(L, L.keys), [])
    const edges = outline(L, '7').contours[0].edges
    const corner = edges.find(
      (edge) => edge.length === 4 && Math.abs(edge[3][1] - patch.capHeight + 29) < 0.001,
    )
    assert.ok(corner)
    const [, , [x, y], [right, top]] = corner
    const angle = (Math.atan2(right - x, top - y) * 180) / Math.PI - patch.slant
    assert.ok(angle > 39.99 && angle < 40.01)
  }
})
