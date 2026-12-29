import test from 'node:test'
import assert from 'node:assert/strict'
import { letters, createLetterSession } from '../compose/letters.mjs'
import { wordReview } from '../compose/word-review.mjs'
import { reversals } from '../compose/wobble.mjs'
const src = `cap 700 x 456 asc 735 desc -215
thick 35 thin 19 upstroke 19
pen down
slant 18
ends round
soft 18
S: sweep=327,497@17 435,617@N 306,710@180 56,535@S 244,363 419,179@S 184,-9@180 -12,117@N 75,217@19
X: down=-47,589@65 41,701@E 167,538 343,149 461,0@E 571,116@58;crossing; up=-64,56@-42 12,6@E 206,261 443,636 541,705@E 594,676`
test('sheet localizes the reversing middle, leaving intentional S bowls alone', () => {
  const d = letters('wobble off\n' + src)
  assert.deepEqual(d.errors, [])
  const hits = wordReview(d, 'SXX').observations.filter((r) => r.rule === 'stroke_wobble')
  assert.equal(hits.length, 1)
  const [hit] = hits
  assert.equal(hit.from, 'X.down')
  assert.ok(Math.abs(hit.excess - 28.61) < 0.1)
  assert.ok(Math.abs(hit.width - 34.52) < 0.1)
  assert.ok(Math.abs(hit.excursion - 16.6) < 0.1)
  assert.deepEqual(d.penWobbles('S'), [])
  assert.deepEqual(letters(src.replace('167,538 343,149', '185,538 325,149')).penWobbles('X'), [])
})
test('unwrapped headings and exact zeros preserve the same two-lobe turn', () => {
  const radians = Math.PI / 180
  const line = [-1, 0, 1, 0, -1, 0, 1].map((k, i) => ({
    s: i,
    p: [i, 0],
    g: [166, 170, 179, -170, 179, 170, 166][i] * radians,
    k,
  }))
  const [hit] = reversals(line)
  assert.ok(Math.abs(hit.excess - 40) < 1e-6)
  assert.equal(reversals(line.slice(0, 4)).length, 0)
})

test('default correction reproduces trial 10, also on cache hits, without moving the S or X upstroke', () => {
  const build = createLetterSession()
  const raw = build('wobble off\n' + src)
  const expected = letters('wobble off\n' + src.replace('167,538 343,149', '185,538 325,149'))
  for (const d of [build(src), build(src)]) {
    assert.deepEqual(d.errors, [])
    assert.deepEqual(d.layers('S'), raw.layers('S'))
    assert.deepEqual(d.layers('X')[1], raw.layers('X')[1])
    assert.deepEqual(d.layers('X'), expected.layers('X'))
    assert.equal(d.font.get('X').layers[0].d, expected.font.get('X').layers[0].d)
    assert.deepEqual(d.penWobbles('X'), [])
    assert.equal(d.wobbleReports.X.reports[0].movement, 18)
    assert.ok(d.wobbleReports.X.reports[0].after.excess < 3)
    assert.ok(d.source.source.get('X').includes('167,538'))
  }
  assert.deepEqual(build('wobble off\n' + src).layers('X'), raw.layers('X'))
})

test('diagnosis follows a stroke on any key and preserves explicit headings', () => {
  const renamed = src.replace('X:', 'Z:')
  assert.equal(letters(renamed).wobbleReports.Z.reports[0].status, 'corrected')
  const pinned = renamed.replace('167,538', '167,538@-73')
  const d = letters(pinned)
  assert.deepEqual(d.errors, [])
  assert.deepEqual(d.layers('Z'), letters('wobble off\n' + pinned).layers('Z'))
  assert.ok(d.penWobbles('Z').length)
})

test('original serif alphabet retains all geometry, advances and pairs', () => {
  const file = new URL('./fixtures/serif-capitals.letters', import.meta.url)
  const text = readFileSync(file, 'utf8')
  assert.ok(equivalent(letters(text), letters('wobble off\n' + text)))
})
import { readFileSync } from 'node:fs'
import { equivalent } from '../compose/compact.mjs'
