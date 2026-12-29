import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { createHash } from 'node:crypto'
import { family, glyph, oval, path, rect, Shape } from 'runery-lang'
import {
  axis,
  compileVariable,
  inspectVariable,
  interpolate,
  VariableError,
  writeVariable,
} from 'runery-lang/variable'
import { compile, proofSVG, shape } from 'runery-lang/export'
import signal from '../examples/variable.mjs'
import { crossbar } from '../examples/foundations/crossbar.mjs'

const axes = [axis('wght', 100, 100, 900)]
const design = (letter) => ({
  axes,
  draw: ({ wght }) => family('Probe', { wght }).letter('I', (p) => letter(p.wght)),
})
const column = (n) => rect(0, 0, n / 5, 700)

test('variable axes use user units, reject collapsed stops and distinguish masters from labels', () => {
  assert.throws(() => axis('weight', 1, 2, 3), /four-character/)
  assert.throws(() => axis('wght', 0, 400, 900), /1000/)
  assert.throws(() => axis('ital', 0, 0, 2), /0–1/)
  assert.throws(() => axis('wdth', 100, 100, 100), /min/)
  assert.throws(() => axis('GRAD', -100, 0, 100, { stops: [0.00001] }), /precision/)
  assert.throws(() => axis('SREF', -20, 0, 20, { stops: [21] }), /outside/)
  const d = design(column)
  assert.throws(() => inspectVariable({ ...d, policy: { strict: null } }), /boolean/)
  assert.throws(() => inspectVariable({ ...d, strict: null }), /boolean/)
  assert.throws(() => inspectVariable({ ...d, axis: [] }), /Unknown variable design/)
  assert.throws(() => inspectVariable({ ...d, axes: [...axes, ...axes] }), /Duplicate axis/)
  assert.throws(() => inspectVariable({ ...d, samples: [{ weight: 400 }] }), /Unknown axis/)
  assert.throws(() => inspectVariable({ ...d, samples: [{ wght: 1200 }] }), /wght must/)
  assert.throws(() => inspectVariable({ ...d, maxDrawError: NaN }), /maxDrawError/)
  assert.throws(() => inspectVariable({ ...d, opentype: { glyphs: { I: { unicode: NaN } } } }), /finite/)
  const calls = []
  const r = inspectVariable({
    axes: [axis('wght', 100, 400, 900, { stops: [650] })],
    draw: (loc) => {
      calls.push(loc.wght)
      assert.ok(Object.isFrozen(loc))
      return d.draw(loc)
    },
    instances: [{ name: 'Medium', location: { wght: 500 } }],
    samples: [{ wght: 200 }, { wght: 500 }],
  })
  assert.equal(r.ok, true)
  assert.deepEqual(calls, [400, 100, 650, 900])
  assert.deepEqual(
    r.samples.map((x) => x.wght).sort((a, b) => a - b),
    [100, 200, 250, 400, 500, 525, 650, 775, 900],
  )
})

test('a changed union, segment kind or repertoire identifies the actual glyph and source declaration', () => {
  const d = {
    axes,
    draw({ wght }) {
      const f = family('Trace', { wght })
      const foot = f.part('foot', (p) => rect(0, 0, p.wght / 5, 700))
      f.group('straight', 'IL', (letter) => {
        letter('I', (p) => (p.wght === 100 ? foot() : [foot(), rect(300, 0, 30, 50)]))
        letter('L', (p) => (p.wght === 100 ? foot() : oval(50, 350, 30, 350)))
      })
      if (wght === 900) f.letter('X', () => foot())
      return f
    },
  }
  const r = inspectVariable(d)
  assert.equal(r.ok, false)
  const issue = r.findings.find((f) => f.rule === 'contour_count')
  assert.deepEqual(issue.location, { wght: 900 })
  assert.equal(issue.key, 'I')
  assert.equal(issue.owner, 'straight')
  assert.match(issue.source.file, /variable.test.mjs$/)
  assert.ok(issue.parts.foot.line < issue.source.line)
  assert.deepEqual(issue.controls, ['wght'])
  assert.ok(r.findings.some((f) => f.rule === 'glyph_set' && f.key === 'X'))
  assert.ok(r.findings.some((f) => f.rule === 'edge_kind' && f.edge === 0 && f.key === 'L'))
  assert.throws(
    () => compileVariable(d),
    (e) => e instanceof VariableError && e.findings.length === r.findings.length && /wght=900/.test(e.message),
  )
  const altered = design((w) => (w === 100 ? column(w) : path(0, 0).line(100, 0).line(50, 700).close()))
  assert.ok(inspectVariable(altered).findings.some((f) => f.rule === 'edge_count'))
})

test('matching can rotate a seam without moving any knot, and strict correspondence refuses it', () => {
  const d = design((w) => {
    const edges = [...column(w).contours[0].edges]
    if (w === 900) edges.push(edges.shift())
    return Shape.from(edges, true)
  })
  const r = inspectVariable(d)
  assert.equal(r.ok, true)
  assert.equal(r.alignments[0].key, 'I')
  assert.ok(r.alignments[0].shift > 0)
  assert.ok(
    inspectVariable({ ...d, correspondence: 'strict' }).findings.some((f) => f.rule === 'contour_order'),
  )
  assert.equal(compileVariable(d).verification.maxPointChange, 0)
})

test('even valid masters can collide in between, and custom policy runs on the actual interpolation', () => {
  const swap = design((w) =>
    w === 100 ? [rect(0, 0, 80, 150), oval(300, 70, 63, 75)] : [rect(250, 0, 80, 150), oval(40, 70, 63, 75)],
  )
  const r = inspectVariable(swap)
  assert.equal(r.ok, false)
  assert.ok(r.findings.every((f) => f.stage === 'interpolation' && f.location.wght === 500))
  assert.ok(r.findings.some((f) => f.rule === 'interpolation_overlap'))
  const m = inspectVariable({
    ...design(column),
    policy: ({ wght }) => ({
      rules: [
        ({ get, check }) => check('I', 'width', get('I').bounds.right, wght === 500 ? 500 : wght / 5 + 24),
      ],
    }),
  })
  assert.equal(m.findings[0].rule, 'width')
  assert.equal(m.findings[0].stage, 'interpolation')
  assert.equal(m.findings[0].evidence.actual, 124)
})

test('nonlinear drift and topology at new samples are visible before export', () => {
  const d = design((w) => rect(0, 0, 50 + ((w - 100) / 100) ** 2, 700))
  const bad = inspectVariable({ ...d, maxDrawError: 5 })
  assert.equal(bad.ok, false)
  assert.equal(bad.findings[0].rule, 'draw_error')
  assert.equal(bad.drawComparison.error, 16)
  assert.deepEqual(bad.drawComparison.location, { wght: 500 })
  const refined = inspectVariable({
    ...d,
    axes: [axis('wght', 100, 100, 900, { stops: [500] })],
    maxDrawError: 5,
  })
  assert.equal(refined.ok, true)
  assert.equal(refined.drawComparison.error, 4)
  const fresh = design((w) => (w === 500 ? [column(w), rect(300, 10, 40, 80)] : column(w)))
  const r = inspectVariable({ ...fresh, maxDrawError: 10 })
  assert.ok(r.findings.some((f) => f.stage === 'comparison' && f.rule === 'contour_count'))
})

test('CFF2 keeps real interpolated kerning, mark placement, alternate names, GSUB and user styles', () => {
  const d = {
    axes: [axis('wght', 100, 400, 900, { stops: [650] })],
    draw: ({ wght }) => {
      const f = family('Variable marks', {})
      const width = interpolate(wght, { 100: 200, 400: 240, 650: 280, 900: 360 })
      f.letter('I', () => glyph(width, rect(24, 0, width - 48, 700)).anchor('top', width / 2, 730))
      f.letter('I.alt', () => glyph(width + 10, rect(26, 0, width - 42, 690)))
      f.letter('acutecomb', () => glyph(0, rect(-30, 0, 60, 50)).anchor('_top', 0, 0))
      if (wght !== 400) f.kern('I', 'I', (wght - 400) * 0.08)
      return f
    },
    samples: [{ wght: 700 }],
    instances: [{ name: 'Book', location: { wght: 550 } }],
    opentype: {
      glyphs: { acutecomb: { unicode: 0x301 } },
      marks: ['top'],
      features: { ss01: [{ from: 'I', to: 'I.alt' }] },
      proofs: [{ text: 'II' }, { text: 'I\u0301', glyphs: ['I', 'acutecomb'] }],
    },
  }
  const c = compileVariable(d)
  const v = c.verification
  assert.equal(c.bytes.subarray(0, 4).toString(), 'OTTO')
  assert.equal(v.format, 'CFF2')
  assert.equal(v.masters.length, 4)
  assert.equal(v.readback.length, 9)
  assert.equal(v.opentype.names['I.alt'], 'I.alt')
  assert.equal(v.pairs, 1)
  assert.equal(v.sha256, createHash('sha256').update(c.bytes).digest('hex'))
  assert.ok(v.readback.every((r) => r.markChecks === 1 && r.substitutions === 1))
  const row = (w) => v.readback.find((r) => r.location.wght === w)
  assert.equal(row(100).proofs[0].advance, 376)
  assert.equal(row(400).proofs[0].advance, 480)
  assert.equal(row(700).proofs[0].advance, 616)
  assert.deepEqual(row(700).proofs[1].offsets[1], [-148, 730])
  assert.equal(shape(c, 'I', { variations: { wght: 700 }, features: { ss01: true } }).advance, 306)
  assert.match(proofSVG(c, 'I', { variations: { wght: 900 } }), /<path/)
  // Extra checks should never change the actual font's identity or contents.
  const { proofs, ...geometry } = d.opentype
  const again = compileVariable({ ...d, opentype: geometry, samples: [] })
  assert.deepEqual(again.bytes, c.bytes)
})

test('production names, mapped scalars and metadata agree with the static exporter', () => {
  const keys = ['A', 'É', '🚢', 'constructor', 'toString', '__proto__', 'A.alt']
  const draw = ({ wght, wdth }) => {
    const f = family('Maître Café', { wght })
    for (const key of keys) f.letter(key, (p) => rect(0, 0, (p.wght * wdth) / 400, 700))
    return f
  }
  const opentype = { metadata: { weight: 450, width: 5 }, glyphs: { A: { name: 'A.cap' } } }
  const v = compileVariable({
    axes: [axis('wght', 350, 575, 850), axis('wdth', 70, 75, 120)],
    draw,
    opentype,
    instances: [{ name: 'Étroit', location: {} }],
  }).verification.opentype
  const s = compile(draw({ wght: 575, wdth: 75 }), { opentype }).verification.opentype
  assert.deepEqual(v.names, s.names)
  assert.equal(v.names.constructor, 'constructor')
  assert.deepEqual(v.unicode, s.unicode)
  assert.deepEqual(v.metadata, { ...s.metadata, weight: 575, width: 3 })
})

test('rejected authoring or compiled metrics never replace an existing variable font', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'runery-vf-check-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const file = join(dir, 'out.otf')
  writeFileSync(file, 'keep')
  assert.throws(
    () =>
      writeVariable(
        file,
        design((w) => (w === 900 ? oval(30, 50, 30, 40) : column(w))),
      ),
    /edge_kind/,
  )
  const d = {
    axes,
    draw: ({ wght }) => family('Ties', {}).letter('I', () => glyph(300.5, column(wght))),
    policy: ({ wght }) => ({
      rules: [
        ({ get, check }) => check('I', 'advance_exact', get('I').advance, wght === 100 ? 300.5 : [300, 301]),
      ],
    }),
  }
  assert.throws(
    () => writeVariable(file, d),
    (e) =>
      e instanceof VariableError &&
      e.findings.some((f) => f.stage === 'compiled' && f.rule === 'advance_exact'),
  )
  assert.throws(
    () => writeVariable(file, { ...design(column), opentype: { proofs: [{ text: 'I', advance: 1 }] } }),
    /expected advance/,
  )
  assert.equal(readFileSync(file, 'utf8'), 'keep')
})

test('a two-axis family survives strict checks at nine masters and sixteen intermediate locations', () => {
  const { verification: v } = compileVariable(signal)
  assert.equal(v.glyphs, 5)
  assert.equal(v.masters.length, 9)
  assert.equal(v.readback.length, 25)
  assert.ok(v.drawComparison.error <= signal.maxDrawError)
  assert.equal(v.alignments.length, 0)
  assert.ok(v.pairs >= 2)
  assert.equal(v.opentype.metadata.family, 'Signal')
  assert.equal(v.opentype.metadata.weight, 500)
  assert.ok(v.readback.every((row) => row.proofs.every((proof) => proof.text === proof.glyphs.join(''))))
  assert.equal(v.findings.length, 0)
  assert.ok(v.maxPointChange < 0.0001)
  assert.ok(v.readback.every((r) => r.proofs[0].glyphs.join('') === 'HOT'))
  assert.equal(new Set(v.readback.map((r) => r.proofs[0].advance)).size > 15, true)
})

test('the crossbar studies interpolate two foundations without moving a letter or its spacing', () => {
  for (const name of ['geometric', 'roman']) {
    const design = crossbar(name)
    const { verification: v } = compileVariable(design)
    assert.ok(v.glyphs >= 72, name)
    assert.ok(v.drawComparison.error <= design.maxDrawError, name)
    assert.equal(v.findings.length, 0, name)
    const [low, high] = design.axes.map(({ min, max }) => [min, max].map((XBAR) => design.draw({ XBAR })))[0]
    for (const k of low.keys) assert.equal(low.get(k).advance, high.get(k).advance, k)
    assert.deepEqual(low.pairs, high.pairs, name)
    assert.notEqual(low.get('A').layers[0].d, high.get('A').layers[0].d, name)
  }
})
