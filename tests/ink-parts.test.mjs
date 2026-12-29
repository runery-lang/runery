import { test } from 'node:test'
import assert from 'node:assert/strict'
import { section } from '../dist/index.js'
import { letters, createLetterSession, outline } from '../compose/letters.mjs'
import { foundation, renderRecipe, parameters } from '../compose/foundation.mjs'
import { reviewFoundation } from '../compose/base-review.mjs'
import { inspectKeys } from '../scripts/letters.mjs'
import { ops } from '../scripts/runtime.mjs'
const draft = (s, only) => letters(s, { only, unspaced: true })
const shape = (L, k) => ops.outline(L.raw.get(k))
const close = (a, b) => assert.ok(Math.abs(a - b) < 0.01, `${a} differs from ${b}`)
const get = (L, k, name) =>
  L.catalog()
    .drawings.find((d) => d.key === k)
    .parts.find((p) => p.name === name)

test('ink probes find one actual stroke or an explicit side of a counter', () => {
  const s = `thick 85 thin 31
O: body=ring(200,300,200,300,dx=8,dy=3,k=.54,inner=.62)
X: line=&O.body[west50%] &O.body[east50%]
Y: bar=&O.body[south50%] &O.body[north50%]
Q: O; slash=&body[sw] &body[ne] t=23
I: stem=fill 0,0 100,0 210,500 110,500
T: I; arm=-100,0 100,0 t=28 pin 0,0 at &stem[row60%]
`
  const L = draft(s)
  assert.deepEqual(L.errors, [])
  for (const [k, part, direction, index] of [
    ['X', 'line', [1, 0], 0],
    ['Y', 'bar', [0, 1], 1],
  ]) {
    const { ink } = section(outline(L.layers('O')[0].path), [200, 300], direction)
    const points = get(L, k, part).points
    for (let i = 0; i < 2; i++)
      close(points[i][index ? 'y' : 'x'], [200, 300][index] + (ink[i][0] + ink[i][1]) / 2)
  }
  const [left, right] = get(L, 'T', 'arm').points
  close((left.x + right.x) / 2, 116)
  close(left.y, 300)
  assert.equal(shape(L, 'Q').contours.length, 3)
  assert.match(draft(s + 'B: b=&O.body[row50%] 0,0').errors.join(), /one stroke/)
  assert.match(draft(s + 'B: b=&T.arm[row90%] 0,0').errors.join(), /filled/)
  assert.match(draft(s + 'B: b=&O.body[east104%] 0,0').errors.join(), /0% and 100%/)
})

test('crop and reuse a live outline, including retained pins and more than one clip', () => {
  const s = `thick 80 thin 60
reach 32 lip 24 rise 38 cup 5
I: stem=post(0,700)
i: body=I below=420; dot=dot(88,aspect=.91,form=diamond) pin center at 0,570
j: post=i.body above=120
B: body=fill 20,50 240,50 240,150:far 20,150:near
C: stroke=B leftOf=110; leg=&stroke[near] 150,250
D: stroke=B rightOf=110
`
  const draw = createLetterSession()
  const L = draw(s, { unspaced: true })
  assert.deepEqual(L.errors, [])
  assert.equal(shape(L, 'I').bounds.top, 700)
  assert.equal(shape(L, 'i').bounds.top, 614)
  assert.equal(shape(L, 'j').bounds.bottom, 120)
  assert.equal(shape(L, 'j').bounds.top, 420)
  assert.equal(L.layers('D')[0].bounds.left, 110)
  assert.ok(L.affected(['I']).includes('j'))
  const next = draw(s.replace('420', '380'), { unspaced: true })
  assert.equal(shape(next, 'j').bounds.top, 380)
  assert.equal(shape(next, 'I').d, shape(L, 'I').d)
  assert.ok(draft(s + 'E: stroke=B leftOf=6').errors.some((e) => e.includes('No ink left')))
  assert.ok(draft(s + 'E: corner=&C.stroke[far] 120,0').errors.length)
})

test('shared tittle and figure options are portable and keep the open four linked to I', async () => {
  for (const name of ['roman', 'editorial']) {
    for (const [zeroForm, dotForm] of [
      ['slashed', 'diamond'],
      ['dotted', 'square'],
    ]) {
      const p = parameters(name, {
        zeroForm,
        fourForm: 'open',
        sevenBar: 'crossed',
        dotForm,
        dotScale: 1.12,
        dotLift: 14,
      })
      const source = await foundation(name, p)
      assert.equal(await renderRecipe({ name, values: p }), source)
      const L = draft(source, 'ij047I')
      assert.deepEqual(L.errors, [])
      assert.deepEqual(inspectKeys(L, L.keys), [])
      assert.deepEqual(reviewFoundation(name, L, p).findings, [])
      assert.ok(L.affected(['I']).includes('4'))
      assert.match(source, /4: stem=I below=/)
      assert.match(source, /pin 0,0 at &body\[row47%\]/)
      const minimal = draft(L.extract('47ij0'))
      for (const key of '47ij0') assert.equal(shape(L, key).d, shape(minimal, key).d)
      const base = draft(await foundation(name), 'ij')
      for (const key of 'ij') assert.ok(shape(L, key).bounds.top > shape(base, key).bounds.top + 12)
    }
  }
})

test('word spacing and letter spacing are independent and leave the source shapes untouched', async () => {
  for (const name of ['geometric', 'roman', 'editorial']) {
    const draw = async (values) => letters(await foundation(name, values), { only: 'HOnoure' })
    const regular = await draw({})
    const wide = await draw({ spacing: 1.41 })
    const words = await draw({ wordSpace: 1.42 })
    assert.deepEqual([...regular.errors, ...words.errors, ...wide.errors], [])
    assert.ok(wide.settings.gap > regular.settings.gap * 1.4)
    assert.ok(words.settings.space > regular.settings.space * 1.4)
    assert.equal(words.settings.gap, regular.settings.gap)
    assert.equal(wide.settings.space, regular.settings.space)
    for (const key of 'HOnoure') {
      assert.deepEqual(wide.layers(key), regular.layers(key))
      assert.equal(words.font.get(key).advance, regular.font.get(key).advance)
    }
    const advance = (L) => [...'HOnoure'].reduce((sum, k) => sum + L.font.get(k).advance, 0)
    assert.ok(advance(wide) > advance(regular), name)
  }
})
