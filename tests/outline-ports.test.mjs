import test from 'node:test'
import assert from 'node:assert/strict'
import { letters } from '../compose/letters.mjs'
const header = 'join 110@0,44\n'
const path = 'path M-3 88 H453 V132 H-3 Z'
const row = 'a: adv=450; ports both; '
test('outline ports preserve both the original contour and advance without drawing a stroke', () => {
  const d = letters(header + '_part: ' + path + '\n' + row + '_part')
  assert.deepEqual(d.errors, [])
  assert.equal(d.font.get('a').advance, 450)
  assert.equal(d.layers('a').length, 1)
  assert.equal(d.layers('a')[0].path, letters('a: ' + path).layers('a')[0].path)
  assert.equal(d.layers('a')[0].brushEdges, undefined)
  assert.deepEqual(d.review().findings, [])
  assert.equal(d.review().summary.connected, 1)
  const replay = letters(header + d.write('a'))
  assert.deepEqual(replay.errors, [])
  assert.equal(replay.review().summary.connected, 1)
})
test('declaring outline ports never fills gaps or bypasses width checks', () => {
  for (const [ink, rule] of [
    ['path M10 88 H435 V132 H10 Z', 'missing_section'],
    ['path M-3 88 H453 V148 H-3 Z', 'section_width'],
  ]) {
    const d = letters(header + row + ink)
    assert.ok(d.review().findings.some((f) => f.rule === rule && f.key === 'aa'))
  }
  for (const src of [
    row + path,
    header + row + 'brush M0 110 H450 W 44',
    header + 'a: ports in; ' + path,
    header + row + 'in 50,110 out',
  ]) {
    assert.ok(letters(src).errors.length)
  }
})
test('one-sided outline ports connect only sender to receiver', () => {
  const d = letters(header + 'a: adv=450; ports out; ' + path + '\nb: adv=450; ports in; ' + path)
  assert.deepEqual(d.errors, [])
  assert.equal(d.review().summary.connected, 1)
  assert.deepEqual(d.review().findings, [])
})
test('trajectory inspection includes positioned connectors, brush geometry and standalone outlines', () => {
  const d = letters(
    'slant 17\njoin 130@24,44\ni: adv=345; in 153,185,46@10; brush M150 402 C147 165 112 45 217 45 C255 45 283 65 302 85 W auto 46 154; 291,74,45@42 out; ~ dab 147 595 155',
  )
  assert.deepEqual(d.errors, [])
  const [entry, body, exit, dot] = d.trajectories('i')
  assert.deepEqual([entry.kind, body.kind, exit.kind, dot.kind], ['landmark', 'auto', 'landmark', 'outline'])
  assert.ok(entry.points.length > 2 && exit.points.length > 2)
  assert.ok(body.edges.length >= 2)
  assert.equal(dot.path, d.layers('i')[3].path)
  assert.ok(Math.abs(body.edges[0][0][0] - (150 + Math.tan((17 * Math.PI) / 180) * 402)) < 0.001)
})
