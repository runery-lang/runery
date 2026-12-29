import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { ampFairness, letters, outline } from '../compose/letters.mjs'
import { glyph, inspect } from '../dist/index.js'
import { wordReview } from '../compose/word-review.mjs'
import { ops } from '../scripts/runtime.mjs'

const input = readFileSync(new URL('./fixtures/ampersand.letters', import.meta.url), 'utf8')
const raw = input.slice(input.indexOf('\n') + 1)
const source = (l) => outline(l.outline('&').split('path ')[1])
const analyze = (l) => inspect('&', glyph(1000, source(l)), { ops })

test('fair the exposed tail without any ideal outline input', () => {
  const l = letters(input)
  assert.deepEqual(l.errors, [])
  const { before, after, travel, weightBefore, weight } = l.ampReport
  const i = before.runs.findIndex((r) => r.start[0] > 760 && r.end[0] < 530)
  assert.ok(i >= 0)
  assert.ok(after.runs[i].variation[1] < 0.6 * before.runs[i].variation[1])
  assert.ok(after.cubics < before.cubics)
  assert.ok(after.variation.every((v, j) => v < before.variation[j]))
  assert.ok(travel > 0 && travel <= 5)
  assert.ok(weight.rows.length > 40 && weight.error < weightBefore)
  for (const [j, r] of after.runs.entries()) {
    assert.deepEqual(r.start, before.runs[j].start)
    assert.deepEqual(r.end, before.runs[j].end)
  }
  const check = analyze(l)
  assert.deepEqual([check.bodies, check.counters], [1, 2])
  assert.deepEqual(check.findings, [])
  assert.ok(Math.abs(ampFairness(source(l)).variation[1] - after.variation[1]) < 0.1)
  assert.equal(l.outline('&'), letters(input).outline('&'))
})

test('ampersand fairing is optional, local, and obeys width and segment locks', () => {
  const original = letters(raw)
  assert.equal(original.ampReport, undefined)
  const locked = letters('ampFair 6 ampLock segments ampWidth 1\n' + raw)
  assert.deepEqual(locked.errors, [])
  const r = locked.ampReport
  assert.ok(r.weight.rows.every((p) => Math.abs(p.width - p.original) <= 1.00001))
  assert.deepEqual(
    r.before.runs.map((x) => x.cubics),
    r.after.runs.map((x) => x.cubics),
  )
  const fixture = raw.replace('&:', '_fixture:') + '\n&: _fixture\n'
  assert.equal(letters('ampFair 5\n' + fixture).errors.length, 0)
  assert.ok(letters('ampFair 25\n' + raw).errors.some((x) => x.includes('ampFair')))
  assert.ok(letters('ampLock invalid\n' + raw).errors.length)
  assert.ok(letters('ampFair 3 ampWidth 0\n' + raw).errors.length)
})

test('straight cuts stay exact and a smooth closed contour has no arbitrary seam', () => {
  const text =
    '&: path M0,0H400V400H0Z; cut path M90,200C90,130 130,90 200,90C270,90 310,130 310,200C310,270 270,310 200,310C130,310 90,270 90,200Z'
  const l = letters('ampFair 4\n' + text)
  assert.deepEqual(l.errors, [])
  assert.equal(l.ampReport.travel, 0)
  assert.equal(l.ampReport.weight.rows.length, 0)
  assert.equal(l.outline('&'), letters(text).outline('&'))
})

test('sheet catches waves on both edges of a diagonal and the bulge below a bracket', () => {
  // Cropped from the first fit, which passed strict inspection.
  const old = `M523 166C544.94138 193.58345 569.46735 219.13741 586.48282 250.05643
    C603.49829 280.97546 613.00326 317.25955 634.11788 344.32222
    C655.2325 371.38488 687.95676 389.22611 723 393
    V418C645.726 414.184 568.252 413.767 491 418V393
    C540.1783 389.72175 564.78635 341.83891 560.93706 301.91127
    C557.08778 261.98364 524.78116 230.01121 496 190
    C462.07187 221.46981 439.54388 263.24008 409.08732 298.02135
    C378.63075 332.80262 340.24563 360.59489 313 398L224 347
    C253.392 301.823 293.56 264.91699 327.44 222.98801
    C361.32001 181.05901 388.91299 134.108 428 97Z`
  const review = (path) => {
    const d = letters('&: path ' + path.replaceAll('\n', ' '))
    assert.deepEqual(d.errors, [])
    return wordReview(d, '&').rawObservations
  }
  const hits = review(old)
  assert.equal(hits.filter((h) => h.rule === 'reverse_wave').length, 2)
  assert.equal(hits.filter((h) => h.rule === 'reverse_tip').length, 2)
  const pinch = hits.find((h) => h.rule === 'serif_pinch')
  assert.ok(Math.abs(pinch.drop - 0.076) < 0.002)
  // A single intentional reversal approaching the bracket is fine.
  const clean = `M523 166C570.39338 225.58026 622.07546 382.1312 723 393
    V418C645.726 414.184 568.252 413.767 491 418V393
    C533.15283 390.19007 594.67827 327.18129 496 190
    C462.07187 221.46981 430.00046 254.73488 399.5439 289.51615
    C369.08734 324.29742 340.24563 360.59489 313 398L224 347
    C253.36039 301.87158 284.96126 257.78232 318.85983 215.83154
    C352.7584 173.88075 388.95467 134.06844 428 97Z`
  assert.deepEqual(review(clean), [])
})
