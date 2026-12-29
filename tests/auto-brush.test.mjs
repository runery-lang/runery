import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { letters, outline } from '../compose/letters.mjs'
import { brush, brushSpine } from '../compose/brush.mjs'
import { simplify, riskReport, profileAuto } from '../compose/auto-brush.mjs'
import { inspectKeys } from '../compose/inspect-keys.mjs'
import { split } from '../dist/index.js'
const rows = JSON.parse(readFileSync(new URL('./fixtures/auto-s.json', import.meta.url)))
test('pressure projection, edge check and strict replay on all twenty S sources', () => {
  for (const { paths, h, w, name } of rows)
    for (const src of paths) {
      const d = letters('S: brush ' + src + ' W auto ' + h + ' ' + w, { cache: false })
      assert.deepEqual(d.errors, [], name)
      const { brushReport: r } = d.layers('S')[0]
      assert.ok(r.peak <= 0.82500001 && r.motion <= 10 && r.left.variation > 0 && r.right.variation > 0)
      assert.deepEqual(
        [...inspectKeys(d, ['S']), ...d.review().findings].filter((f) => f.severity !== 'note'),
        [],
        name,
      )
    }
})
test('inside radius amplification distinguishes the two reported B defects from smoother joins', () => {
  for (const [i, half] of [
    [1, 58.78],
    [7, 72.436],
  ]) {
    const { paths, h, w } = rows[i]
    const es = brush(paths[1] + ' W 20', outline).brushEdges
    const line = brushSpine(es),
      p = profileAuto(es, line, h, w)
    const seam = p.seams[3]
    const radii = line.map(() => 0)
    radii[seam.j] = half
    const old = riskReport(line, { ...p, radii })
    assert.ok(old.warnings.some((w) => w.rule === 'stroke_amplification'))
    const fit = brush(paths[1] + ' W auto ' + h + ' ' + w, outline).brushReport
    assert.ok(fit.jump < old.jump && fit.peak <= 0.825001)
    assert.ok(brush(paths[0] + ' W auto ' + h + ' ' + w, outline).brushReport.jump < old.jump)
  }
})
test('lock, straight sections, invalid options and capped movement', () => {
  const src = rows[1].paths[1]
  const lock = brush(src + ' W auto 60 135 lock', outline)
  assert.deepEqual(lock.brushEdges, brush(src + ' W 30', outline).brushEdges)
  assert.ok(brush(src + ' W auto 60 135 fit=3', outline).brushReport.motion <= 3)
  assert.equal(brush('M0 500 V0 W auto 40 140 s=cut', outline).path.bounds.top, 500)
  for (const x of ['0 120', '100 60', '20 30 fit=-1', 'a b'])
    assert.throws(() => brush(src + ' W auto ' + x, outline))
})
test('inverse split joins redundant anchors without moving extrema', () => {
  const e = [
    [0, 0],
    [40, 10],
    [150, 80],
    [300, 100],
  ]
  const parts = structuredClone(split(e, 0.4))
  assert.equal(simplify(parts, 0.01).edges.length, 1)
  parts[1][2][1] += 20
  assert.equal(simplify(parts, 0.01).edges.length, 2)
  assert.equal(
    simplify(
      split(
        [
          [0, 0],
          [10, 100],
          [100, 100],
          [120, 0],
        ],
        0.5,
      ),
      1,
    ).edges.length,
    2,
  )
})
test('severe warnings follow part transforms and survive the disk cache and strict review', async () => {
  const { mkdtempSync, rmSync } = await import('node:fs')
  const { tmpdir } = await import('node:os')
  const dir = mkdtempSync(tmpdir() + '/auto-pen-')
  try {
    const src = '_sample: brush ' + rows[0].paths[0] + ' W auto 12 96 lock\nS: _sample +30,0'
    let previous
    for (let i = 0; i < 2; i++) {
      const d = letters(src, { cache: dir })
      assert.deepEqual(d.errors, [])
      const findings = inspectKeys(d, ['S'])
      assert.ok(findings.some((q) => q.rule === 'stroke_amplification' && q.severity === 'warning'))
      assert.ok(
        d.review().findings.some((q) => q.rule === 'stroke_amplification' && q.severity === 'warning'),
      )
      const path = d.layers('S')[0].path
      if (i) assert.equal(path, previous)
      previous = path
    }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
