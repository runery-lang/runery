import { test } from 'node:test'
import assert from 'node:assert/strict'
import { letters, outline } from '../compose/letters.mjs'
import { expand, parse } from '../compose/notation.mjs'
const src = 'M0 100X110 0 .55 .55Y0 -100 .55 .55X-110 0 .55 .55Y0 100 .55 .55Z'
const wide =
  'M0 100C72.6 100 132 55 132 0C132 -55 72.6 -100 0 -100C-72.6 -100 -132 -55 -132 0C-132 55 -72.6 100 0 100Z'
test('a horizontal or vertical turn holds its two tangents through width and height edits', () => {
  const input = 'let wd=1.2\nO: ink=path ' + src + ' scale=$wd,1'
  const L = letters(input, { unspaced: true })
  assert.deepEqual(L.errors, [])
  assert.equal(L.layers('O')[0].path, wide)
  assert.equal(L.outline('O'), letters('O: path ' + wide + '\n', { unspaced: true }).outline('O'))
  const a = outline('M10 80X110 0 .35 .61L0 0Z')
  assert.deepEqual(a.contours[0].edges[0], [
    [10, 80],
    [45, 80],
    [110, 48.8],
    [110, 0],
  ])
  const b = outline('M10 80Y110 0 .35 .61L0 0Z')
  assert.deepEqual(b.contours[0].edges[0], [
    [10, 80],
    [10, 52],
    [49, 0],
    [110, 0],
  ])
  for (const code of ['M0 0X0 10 .4 .3Z', 'M0 0Y10 12 1 1Z', 'M0 0X10 2 .7Z'])
    assert.throws(() => outline(code))
})
test('independent ring handles retain the actual diagonal pins and editable defaults', () => {
  const src = [
    'O: bowl=ring(200,300,160,220,k=.5,ky=.64,inner=.57,innerY=.49,weight=60,thin=32,dx=-4,dy=2)',
    'o: disk=ellipse(200,300,160,220,k=.5,ky=.64)',
  ].join('\n')
  const F = parse(src)
  const at = (key) => expand(key, F).items[0].landmarks
  const h = (k) => 0.5 + 0.375 * k
  const dx = (160 * h(0.5) + 100 * h(0.57)) / 2
  const dy = (220 * h(0.64) + 188 * h(0.49)) / 2
  assert.deepEqual(at('O').ne, [198 + dx, 301 + dy])
  assert.deepEqual(at('O').sw, [198 - dx, 301 - dy])
  assert.deepEqual(at('o').nw, [200 - 160 * h(0.5), 300 + 220 * h(0.64)])
  const L = letters(src, { unspaced: true })
  assert.deepEqual(L.errors, [])
  assert.match(L.layers('O')[0].path, /C360 440.8 280 520 200 520/)
  assert.match(L.layers('O')[0].path, /C296 209.88 253 114 196 114/)
  assert.equal(L.fields('O.bowl').fields.ky.value, 0.64)
  assert.equal(L.fields('O.bowl').fields.innerY.value, 0.49)
  const base = 'O: bowl=ring(200,300,160,220,k=.53,inner=.61'
  const d = (tail) => letters(base + tail + ')\n', { unspaced: true }).outline('O')
  assert.equal(d(''), d(',ky=.53,innerY=.61'))
  for (const bad of ['ky=0', 'innerY=1.1'])
    assert.match(letters(base + ',' + bad + ')').errors.join(), /vertical handle/)
})

test('compact contours preserve the original lines, tangent and quadratic shape', () => {
  assert.equal(outline('M8 0H68V120H8Z').d, outline('M8 0L68 0L68 120L8 120Z').d)
  assert.equal(
    outline('M0 0C10 30 20 50 50 50S100 40 100 0Z').d,
    outline('M0 0C10 30 20 50 50 50C80 50 100 40 100 0Z').d,
  )
  assert.equal(outline('M0 0Q30 60 60 0Z').d, outline('M0 0C20 40 40 40 60 0Z').d)
})
test('scale works relative to the origin, including pins, turned pieces and borrowed contours', () => {
  const text = 'R: ink=ring(200,240,150,220) scale=1.5,.8\nQ: body=R.ink scale=-1,1'
  const c = (k) => expand(k, parse(text)).items[0].landmarks.center
  assert.deepEqual(c('R'), [300, 192])
  assert.deepEqual(c('Q'), [-300, 192])
  assert.match(letters('i: dot(64) scale=0\n').errors.join(' '), /nonzero/)
})
