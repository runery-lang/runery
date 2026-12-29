import assert from 'node:assert/strict'
import { test } from 'node:test'
import { letters } from '../compose/letters.mjs'
import { foundation } from '../compose/foundation.mjs'
import { reviewGeometric } from '../compose/foundation-review.mjs'
import { inspectKeys } from '../scripts/letters.mjs'

const draw = (source, only) => letters(source, { only, unspaced: true })
const close = (a, b) => assert.ok(Math.abs(a - b) < 0.03, `${a} differs from ${b}`)
const point = (L, key, part, name) =>
  L.catalog()
    .drawings.find((x) => x.key === key)
    .parts.find((p) => p.name === part)
    .points.find((p) => p.name === name)

test('shelves on both rails of a fork are visible to the general inspector with and without serifs', () => {
  for (const src of [
    `thick 96 thin 87 slant 13
Y: left=0,700 239.4,317 s=flat e=flat; right=left fx +239.4,0; stem=239.4,0 239.4,335
K: stem=post(0,700); arm=path M0 336.12625L346.48397 700L472.41603 700L0 203.87375Z; leg=path M374.39516 0L484.40484 0L199.74066 422L89.73097 422Z`,
    `thick 98 thin 93
reach 42.4 lip 55 rise 29.4 cup 0 tension 0.72 profile bracketed
Y: left=post(0,700,201.6,317,reach=$(reach*.87),foot=none); right=left fx +209.538,0; stem=post(0,335,head=none) +201.6,0`,
  ]) {
    const L = draw(src)
    assert.deepEqual(L.errors, [])
    const findings = inspectKeys(L, L.keys).filter((f) => f.rule === 'fork_shelf')
    assert.deepEqual(
      findings.map((f) => f.key),
      ['Y'],
    )
    const result = reviewGeometric(L)
    assert.ok(result.findings.some((f) => f.key === 'Y' && f.rule === 'fork_step'))
    if (L.keys.includes('K')) {
      assert.ok(result.measurements.K.disparity > 18)
      assert.ok(result.findings.some((f) => f.key === 'K' && f.rule === 'arm_imbalance'))
    }
  }
})

test('fork and branch expose both strokes, independent live landmarks and a shared crossing', () => {
  const source = `thick 90 thin 78
let span=242 join=324
_f: fork($span,$join)
_k: branch(431,$cap,270,422,452,weight=84)
Y: left=_f.left; right=_f.right; stem=post(0,$(join+8))
K: stem=post(0,$cap); arm=_k.arm; leg=_k.leg
X: arm=_k.arm; leg=&arm[crossing] 500,0`
  const L = draw(source)
  assert.deepEqual(L.errors, [])
  close(point(L, 'Y', 'left', 'tip').x, -242)
  close(point(L, 'Y', 'right', 'tip').x, 242)
  close(point(L, 'Y', 'left', 'rail').x, -45)
  close(point(L, 'Y', 'right', 'rail').x, 45)
  for (const axis of ['x', 'y']) {
    close(point(L, 'Y', 'left', 'crotch')[axis], point(L, 'Y', 'right', 'crotch')[axis])
    close(point(L, 'K', 'arm', 'crossing')[axis], point(L, 'K', 'leg', 'joint')[axis])
  }
  const edited = letters(source, { values: { span: 275, join: 300 }, unspaced: true })
  close(point(edited, 'Y', 'right', 'tip').x, 275)
  close(point(edited, 'Y', 'right', 'base').y, 300)
  assert.equal(edited.raw.get('K').layers[0].d, L.raw.get('K').layers[0].d)
  assert.deepEqual([...L.affected(['_k'])].sort(), ['K', 'X'])
  assert.ok(draw('A: fork(4,410)').errors.length)
  assert.ok(draw('K: branch(431,$cap,422,270,452)').errors.length)
})

test('Y K k preserve actual pressure after shear and finish without shoulders on either rail', async () => {
  for (const values of [
    {
      width: 0.78,
      weight: 104,
      slant: 14,
      capHeight: 660,
      xHeight: 460,
      serif: 60,
      serifWeight: 0.64,
      serifBracket: 0.65,
      cup: 12,
      forkHeight: 383,
      forkWeight: 1.02,
      forkSpread: 0.83,
    },
    {
      width: 1.15,
      weight: 66,
      slant: -10,
      capHeight: 750,
      xHeight: 540,
      serif: 42,
      serifStyle: 'wedge',
      forkHeight: 260,
      forkWeight: 0.84,
      forkSpread: 1.16,
    },
    { weight: 87, slant: 14, serif: 7, serifStyle: 'slab', forkWeight: 0.95 },
    { weight: 96, slant: 13, serif: 0, width: 0.95, forkWeight: 0.93 },
  ]) {
    const source = await foundation('geometric', values)
    const L = draw(source, 'YKkIT')
    assert.deepEqual(L.errors, [])
    assert.deepEqual(inspectKeys(L, L.keys), [])
    const { findings, measurements: m } = reviewGeometric(L, values)
    assert.deepEqual(findings, [])
    assert.ok(m.Y.step < 0.2)
    for (const key of 'YKk') assert.ok(m[key].disparity < 0.1)
    close(m.Y.left, values.weight * values.forkWeight)
    close(m.K.arm, values.weight * 0.95)
    close(m.k.arm, values.weight * 0.913)
  }
})

test('a brace can cross two posts or turn through a shared live vertex', async () => {
  for (const patch of [
    {
      weight: 104,
      width: 0.78,
      slant: 14,
      capHeight: 660,
      serif: 60,
      cup: 14,
      mWidth: 0.87,
      nWidth: 0.85,
      mVertex: 240,
      braceWeight: 1.04,
    },
    {
      weight: 66,
      width: 1.15,
      slant: -10,
      capHeight: 750,
      serif: 0,
      mWidth: 1.18,
      nWidth: 1.18,
      mVertex: 0,
      braceWeight: 0.82,
    },
    {
      weight: 76,
      width: 0.85,
      slant: 8,
      capHeight: 714,
      serif: 11,
      serifStyle: 'wedge',
      serifBracket: 0.5,
      serifWeight: 0.53,
      cup: 11,
      mVertex: 160,
      braceWeight: 0.96,
    },
  ]) {
    const s = await foundation('geometric', patch)
    assert.match(s, /slash=brace\(/)
    const L = draw(s, 'MNH')
    assert.deepEqual(L.errors, [])
    assert.deepEqual(inspectKeys(L, L.keys), [])
    assert.deepEqual(reviewGeometric(L, patch).findings, [])
    for (const side of ['down', 'up']) {
      const spot = point(L, 'M', side, 'vertex')
      close(spot.x, 320 * patch.width * (patch.mWidth ?? 1))
      close(spot.y, (patch.mVertex * patch.capHeight) / 700)
    }
    assert.equal(L.links().rows.find((r) => r.key === 'M').linked, patch.serif ? 3 : 4)
    assert.deepEqual(draw(L.extract('MN')).errors, [])
  }
})

test('a turned leg shares its waist and baseline through changes to the live bowl', async () => {
  for (const legForm of ['curved', 'swept']) {
    const s = await foundation('geometric', {
      slant: 14,
      legForm,
      width: 1.05,
      weight: 82,
      serif: 56,
      cup: 3,
      serifStyle: 'flare',
    })
    assert.match(s, /leg=bend\(/)
    for (const pBar of [285, 320, 360]) {
      const L = letters(s, { only: 'PR', values: { pBar }, unspaced: true })
      assert.deepEqual(L.errors, [])
      const start = point(L, 'R', 'leg', 'start')
      const waist = point(L, 'P', 'bowl', 'waist')
      close(start.x, waist.x)
      close(start.y, pBar)
      close(point(L, 'R', 'leg', 'end').y, 0)
      close(L.layers('R').find((d) => d.name === 'leg').bounds.bottom, 0)
    }
  }
})
