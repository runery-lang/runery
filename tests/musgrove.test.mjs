import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { compile, shape } from 'runery-lang/export'
import { letters, characters } from '../compose/letters.mjs'
import { script } from '../compose/musgrove.mjs'
import { ops } from '../scripts/runtime.mjs'

const master = letters('foundation Musgrove', { unspaced: true })

test('Musgrove keeps the approved minimum contours', () => {
  const paths = [...'minu'].map((k) => ops.outline(master.raw.get(k)).d)
  assert.equal(
    createHash('sha256').update(paths.join('|')).digest('hex'),
    'de0eb3860df0c7c2f863b72ea51187bc5e98be3d2b91c948e2e732a23e1090c7',
  )
})

test('Musgrove picks both sides of a join in preview and exported subsets', () => {
  for (const [line, expected] of [
    ['minimum', [...'minimum']],
    [
      'fox vo góx bóó vóı z',
      'f.next o.raised x.high / v.next o.high / g.next ó.raised x.high / b.next ó.raised ó.high / v.next ó.raised ı.high / z'
        .split(' ')
        .map((k) => (k === '/' ? ' ' : k)),
    ],
  ]) {
    const d = characters(master, line)
    assert.deepEqual(d.errors, [])
    assert.deepEqual(d.shape(line), expected)
    const built = compile(d.font, { opentype: d.opentype, policy: d.policy, strict: true })
    assert.deepEqual(shape(built, line).glyphs, expected)
  }
})

test('long exits track the stem spacing at both ends of the range', () => {
  for (const pitch of [204, 220]) {
    const design = letters('foundation Musgrove pitch=' + pitch, { unspaced: true })
    const sample = characters(design, 'lithad')
    assert.deepEqual(sample.errors, [])
    const { summary, findings } = sample.review()
    assert.ok(summary.connected > 0)
    assert.deepEqual(findings, [])
  }
})

test('r keeps the loop close after low and raised joins', () => {
  for (const pitch of [204, 212, 220]) {
    const design = letters('foundation Musgrove pitch=' + pitch, { unspaced: true })
    const sample = characters(design, 'ar er gr or rr')
    assert.deepEqual(sample.errors, [])
    assert.deepEqual(sample.shape('ar gr'), ['a', 'r', ' ', 'g.with_r'])
    assert.equal(sample.font.get('r').advance, pitch + 110)
    assert.equal(sample.font.get('r.high').advance, pitch + 80)
    assert.deepEqual(sample.review().findings, [])
  }
})

test('dedicated bridges survive subsetting, high entries and adjacent pairs', () => {
  const text = 'or gr br vr wr jr qu qi qn oor oqu mirror quorum'
  const d = characters(master, text)
  const expected = [
    'o.with_r',
    'g.with_r',
    'b.with_r',
    'v.with_r',
    'w.with_r',
    'j.with_r',
    'q.with_u',
    'q.with_i',
    'q.with_n',
    'o.next o.with_r_high',
    'o.next q.with_u_high',
    'm i r r o.with_r',
    'q.with_u o.with_r u m',
  ]
    .join(' / ')
    .split(' ')
    .map((k) => (k === '/' ? ' ' : k))
  assert.deepEqual(d.errors, [])
  assert.deepEqual(d.shape(text), expected)
  const built = compile(d.font, { opentype: d.opentype, policy: d.policy, strict: true })
  assert.deepEqual(shape(built, text).glyphs, expected)
  assert.equal(characters(master, 'minimum').opentype.features.rlig, undefined)
})

test('capital swashes tuck over lowercase runs without touching a later ascender', async () => {
  const { diskClearance } = await import('../compose/clearance.mjs')
  const d = letters('foundation Musgrove')
  const { font } = d
  const safe = diskClearance(16)
  for (const word of ['Alice', 'Darcy', 'Flora', 'Mary', 'Nora', 'Peter', 'Queen', 'Tilly', 'Violet', 'William', 'Bryn', 'Avery']) {
    const [capital, first] = d.shape(word)
    assert.ok(font.adjustment(capital, first).amount < 0, word)
  }
  const lower = 'abcdefghijklmnopqrstuvwxyz'
  for (const cap of lower.toUpperCase()) {
    for (const first of lower) {
      for (const next of lower) {
        const [b, c] = d.shape(first + next)
        const offset = font.adjustment(cap, b).amount
        assert.ok(offset >= safe(font.get(cap), font.get(b)).required, cap + first)
        if (!c) continue
        const third = offset + font.get(b).advance + font.adjustment(b, c).amount
        assert.ok(third >= safe(font.get(cap), font.get(c)).required, cap + first + next)
      }
    }
  }
})

test('Mu takes one continuous outline and passes its exit to the following letter', () => {
  const line = 'Mu Musgrove Music M u'
  const sample = characters(master, line)
  assert.deepEqual(sample.errors, [])
  assert.deepEqual(sample.shape('Musgrove'), ['M.with_u', 's.next', 'g.with_r_high', 'o.next', 'v.raised', 'e.high'])
  assert.deepEqual(sample.shape('Mu M u'), ['M.with_u', ' ', 'M', ' ', 'u'])
  assert.deepEqual(sample.joins.get('M.with_u'), { in: false, out: 'low' })
  const built = compile(sample.font, { opentype: sample.opentype, policy: sample.policy, strict: true })
  assert.deepEqual(shape(built, line).glyphs, sample.shape(line))
  for (const text of ['usic', 'M']) {
    const subset = characters(master, text)
    assert.ok(!subset.font.keys.includes('M.with_u'))
  }
})

test('Musgrove preserves the complete approved drawing and advances at defaults', () => {
  const original = letters('foundation Musgrove\ncurveFit off', { unspaced: true })
  const snapshot = d => d.raw.keys.map(k => [k, d.raw.get(k).advance, ops.outline(d.raw.get(k))?.d])
  const rows = snapshot(original)
  const eased = snapshot(master)
  assert.deepEqual(eased.map(([k, w]) => [k, w]), rows.map(([k, w]) => [k, w]))
  assert.equal(
    createHash('sha256').update(JSON.stringify(eased)).digest('hex'),
    'd8f9c873fdb1ce0d6471033c758f49f81baf3424dd38196e8533cb0536f6e170',
  )
  assert.equal(rows.length, 147)
  assert.equal(
    createHash('sha256').update(JSON.stringify(rows)).digest('hex'),
    'c916bc44e7dde5b3a4fa33ccfd4ccd069efa9b79485a03fa031f16273bdca572',
  )
})

test('Musgrove moves the loop extrema, dot and stems independently of the join pitch', () => {
  const d = letters('foundation Musgrove ascender=935 descender=484 dotScale=1.13 weight=58', { unspaced: true })
  assert.deepEqual(d.errors, [])
  const bounds = k => ops.outline(d.raw.get(k)).bounds
  assert.ok(Math.abs(bounds('l').top - 935) < .01)
  assert.ok(Math.abs(bounds('g').bottom + 484) < .01)
  assert.ok(Math.abs(bounds('i').top - (530 + 32 * 1.13)) < .51)
  for (const k of ['i', 'm', 'u', 'M.with_u']) {
    assert.equal(d.raw.get(k).advance, master.raw.get(k).advance)
    assert.notEqual(ops.outline(d.raw.get(k)).d, ops.outline(master.raw.get(k)).d)
  }
})

test('capital spacing survives sweep parsing and leaves connected letters alone', () => {
  const tight = letters('foundation Musgrove capGap=-12')
  const loose = letters('foundation Musgrove capGap=24')
  for (const d of [tight, loose]) assert.deepEqual(d.errors, [])
  const expanded = letters(script({ capGap: 24 }))
  assert.deepEqual(expanded.errors, [])
  const distance = d => d.font.adjustment('A', 'l').amount
  assert.equal(distance(expanded), distance(loose))
  assert.ok(distance(tight) < distance(loose))
  for (const d of [tight, loose]) {
    assert.equal(d.shape('Musgrove')[0], 'M.with_u')
    assert.equal(d.font.adjustment('m', 'i').amount, 0)
  }
})

test('Musgrove mixed control extremes retain topology and smooth strokes', async () => {
  const { scriptRegistry } = await import('../compose/musgrove.mjs')
  const { inspectKeys } = await import('../compose/inspect-keys.mjs')
  for (const ends of [['min'], ['max'], ['min', 'max'], ['max', 'min']]) {
    const args = Object.entries(scriptRegistry).map(([k, field], i) => k + '=' + field[ends[i % ends.length]])
    const d = letters('foundation Musgrove ' + args.join(' '), { unspaced: true })
    assert.deepEqual(d.errors, [])
    assert.deepEqual(inspectKeys(d, d.keys), [])
    assert.deepEqual(d.shape('Musgrove minimum fox'), master.shape('Musgrove minimum fox'))
  }
})
