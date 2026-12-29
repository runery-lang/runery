import test from 'node:test'
import assert from 'node:assert/strict'
import {
  project,
  outline,
  route,
  extract,
  profile,
  crossing,
  diskClearance,
  fitSpacing,
  tripleAudit,
  briefFindings,
  groupFindings,
} from '../compose/index.mjs'
import { glyph, family, oval, rect, range, reviewer, clearance } from '../dist/index.js'
import { ops } from '../scripts/runtime.mjs'
import { loadDesign } from './fixtures/geometry.mjs'
import { compile } from '../scripts/export.mjs'
import { distances } from './distance.mjs'

test('preserve or detach a named shape, promote edges, fit absolute depth', () => {
  const body = route([0, 0], { stem: [[0, 700]], rim: [[300, 700, 30]], back: [[300, 0]] })
  const variant = body.replace({ rim: [[300, 700, 40]] })
  assert.equal(body.part('stem').d, variant.part('stem').d)
  assert.notEqual(variant.part('rim').d, body.part('rim').d)
  assert.equal(extract(body.close(), 1).d, body.part('rim').d)
  assert.equal(body.part('rim').fit([0, 700], [180, 700]).bounds.bottom, 670)
  assert.throws(() => body.replace({ rim: [[320, 700, 22]] }), /connection/)
  assert.throws(() => body.replace({ bad: [[0, 700]] }), /Unknown region/)
  assert.equal(body.replace({ rim: [[320, 700, 22]] }, { detach: true }).part('back').start[0], 320)
  assert.throws(() => extract(body.close(), 0, 4), /distinct ends/)
  const edge = profile(body.part('rim'))
  assert.equal(outline([0, 0], edge(0, 800), [300, 800], [300, 0]).contours[0].edges[0][1][0], 40)
})

test('a crossing shares opposing tangents and leaves terminal choices free', () => {
  const x = crossing(100, 100, 25, 40, 0.5)
  const top = x.top([2, 180], [165, 177], [170, 200])
  assert.deepEqual(top, [
    [2, 180, 87.5, 160, 100, 140],
    [112.5, 160, 165, 177, 170, 200],
  ])
  const r = x.right([160, 190], [155, 40], [185, 0])
  assert.deepEqual(r[0].slice(2), [137.5, 120, 125, 100])
})

test('controls track their users, interpolation stays local and missing or stale groups fail', () => {
  const rig = project({
    name: 'Parts',
    keys: 'ab',
    groups: { l: 'a', r: 'b' },
    controls: { wide: range(100, 80, 140), tall: range(500, 450, 550) },
  })
  const units = {
    r: ({ p, G }) => G('b', oval(100, 250, 50, p.tall / 2)),
    l: ({ p, G }) => G('a', rect(0, 0, p.wide, 500)),
  }
  const f = rig.render(units)
  assert.deepEqual(f.font.keys, ['a', 'b'])
  assert.deepEqual(f.users('wide'), ['l'])
  assert.deepEqual(rig.render(units, { wide: 112 }).reused, ['r'])
  const changed = rig.render({ ...units, r: ({ G }) => G('b', oval(110, 235, 60, 250)) }, { wide: 112 })
  assert.deepEqual(changed.drawn, ['r'])
  assert.equal(f.font.get('a').advance, 148)
  assert.throws(() => rig.render(units, { tall: 570 }), /tall/)
  assert.throws(() => rig.render({ l: units.l }), /every group/)
  assert.throws(() => rig.render({ ...units, r: () => {} }), /Missing/)
  assert.throws(() => rig.render({ ...units, l: units.r }), /Wrong owner/)
  assert.throws(
    () =>
      rig.render({
        ...units,
        l: (kit) => {
          units.l(kit)
          units.l(kit)
        },
      }),
    /Duplicate/,
  )
  assert.deepEqual(rig.render({ r: units.r }, {}, { partial: true }).font.keys, ['b'])
  assert.throws(() => project({ name: 'Oops', keys: 'A', groups: { a: 'A', b: 'A' } }), /one owner/)
})

test('a disk catches a diagonal gap even when horizontal projections do not share a row', () => {
  const a = glyph(130, rect(0, 0, 130, 100)),
    b = glyph(140, rect(0, 110, 115, 100))
  assert.equal(clearance(30, 2)(a, b, 'A', 'B'), undefined)
  const bound = diskClearance(30, 2)(a, b, 'A', 'B')
  assert.ok(bound.required >= 29)
  assert.ok(Math.hypot(bound.required, 10) >= 30)
  assert.equal(diskClearance(30, 2, () => true)(a, b, 'A', 'B'), undefined)
})
test('illustrative pairwise-safe corrections can fail in a triplet', () => {
  const r = tripleAudit(
    ['A', 'i', 'V'],
    [100, 20, 100],
    [0, -15, 0, 0, 0, -15, 0, 0, 0],
    [0, -20, 0, -20, -20, -20, -20, -20, 0],
  )
  assert.equal(r.worst, 10)
  assert.deepEqual(r.witness, ['A', 'i', 'V'])
  assert.equal(r.checked, 27)
})
test('pair floor works in both directions, anchored exceptions and word spaces survive export', () => {
  const f = family('Metrics', {})
  f.glyph('H', () => glyph(320, rect(15, 0, 290, 700)).anchor('top', 160, 700))
  f.glyph('O', () => glyph(555, oval(267, 350, 253, 359)))
  f.glyph(' ', () => glyph(300))
  const opts = {
    ops,
    minimum: 20,
    exceptions: [['H', 'O', -7]],
    models: [['O', 'H', 4]],
    wordSpace: 264,
    setWordSpace: true,
  }
  const { font, report } = fitSpacing(f, opts)
  const delta = (a, b) =>
    font.get(a).advance +
    font.pair(a, b) +
    font.get(b).bounds.left -
    font.get(a).bounds.left -
    (f.get(a).advance + f.get(b).bounds.left - f.get(a).bounds.left)
  assert.equal(delta('H', 'O'), -7)
  assert.equal(delta('O', 'H'), 4)
  assert.equal(font.get(' ').advance, 264)
  assert.equal(f.get(' ').advance, 300)
  assert.equal(font.get('H').get('top')[0] - font.get('H').bounds.left, 145)
  assert.equal(report.triples.checked, 8)
  assert.throws(() => fitSpacing(f, { ...opts, exceptions: [['H', 'H', -180]] }), /Locked/)
  assert.throws(() => fitSpacing(f, { ...opts, wordSpace: 5 }), /Word space/)
  assert.throws(() => fitSpacing(f, { ...opts, exceptions: [['O', 'H', 1]] }), /Conflicting/)
  const { verification } = compile(font, { strict: true, policy: { required: 'HO ', separated: true } })
  assert.equal(verification.compiled.pairs, 9)
})

import {
  evaluate,
  contracts,
  pens,
  sweep,
  stem,
  bridge,
  splice,
  part,
  stroke,
  createSpacer,
  repairGlyph,
} from '../compose/index.mjs'
import { workshop } from '../compose/example.mjs'
import { Shape, Glyph, joinError, inspect, at } from '../dist/index.js'
import { readFileSync } from 'node:fs'

test('curve interpolation follows directed knots and borrows both neighbor tangents', () => {
  const edges = sweep([0, 0, 'N'], [100, 100, 'E'], [200, 0, 'S', 0.9])
  assert.ok(Math.abs(edges[0][1] - 55.228474983) < 1e-6)
  assert.equal(edges[0][0], 0)
  const c = stroke([0, 0], ...edges)
  assert.equal(joinError(...c.contours[0].edges).degrees, 0)
  const a = stroke([0, -80], [0, 0]),
    b = stroke([100, 100], [300, 100])
  const v = bridge(a, b)
  assert.equal(joinError(a.contours[0].edges[0], v.contours[0].edges[0]).degrees, 0)
  assert.equal(joinError(v.contours[0].edges[0], b.contours[0].edges[0]).degrees, 0)
  assert.equal(splice([a, b]).contours[0].edges.length, 3)
  const elbow = stroke([0, 0], [100, 0])
  assert.throws(() => splice([a, elbow]), /Tangent mismatch/)
  assert.equal(splice([a, elbow], { joins: ['line'] }).contours[0].edges.length, 2)
  assert.throws(() => bridge(a, b, { maxGap: 90 }), /limit/)
  assert.throws(() => sweep([0, 0, 50], [0, 0, 'E']), /coincide/)
  assert.throws(() => sweep([0, 0, 'north'], [0, 1, 'E']), /angle/)
})

test('a reusable bracket seats against straight rails, inclines and local end exceptions', () => {
  const base = part({ reach: 64, lip: 22, rise: 48, ease: true }, (x) => x)
  const custom = base.with({ reach: 74 })
  assert.equal(base().reach, 64)
  assert.equal(custom().reach, 74)
  assert.equal(custom({ lip: 18 }).lip, 18)
  assert.throws(() => custom({ reech: 20 }), /Unknown/)
  for (const dx of [-240, -140, -70, 0, 70, 140, 240]) {
    const s = stem([dx, 700], [0, 0], 88, { bottom: base(), top: custom() })
    const rev = stem([0, 0], [dx, 700], 88, { bottom: base(), top: custom() })
    assert.equal(s.d, rev.d)
    const r = inspect('I', glyph(640, s), { ops, expect: { bodies: 1, counters: 0 } })
    assert.deepEqual(r.findings, [])
    const { ink } = pens.section(s, [0, 350])
    assert.ok(Math.abs((ink[0][1] - ink[0][0]) / Math.hypot(dx / 700, 1) - 88) < 0.001)
  }
  assert.throws(() => stem([0, 0], [0, 100], 60, { bottom: base(), top: base() }), /overlap/)
  assert.throws(
    () =>
      stem([0, 0], [0, 600], 60, {
        bottom: { ...base(), ease: false, profile: (x, y) => stroke([0, 0], [x, y]) },
      }),
    /tangent/,
  )
})

test('briefs test local and shared metrics again after exporting a settings grid', () => {
  const { rig, modules } = workshop()
  const samples = [
    {},
    { reach: 76 },
    { reach: 48, stem: 104, bowl: 250, hair: 22 },
    { stem: 72, bowl: 310, hair: 42 },
  ]
  const grid = evaluate(rig, modules, samples, {
    verify: (out) => compile(out.font, { policy: out.policy, strict: true }),
  })
  assert.ok(grid.ok, JSON.stringify(grid.rows.filter((r) => !r.ok)))
  assert.equal(grid.passed, samples.length)
  assert.deepEqual(grid.rows[1].reused, ['round'])
  const rejected = evaluate(rig, modules, [{ reach: 800 }, {}], { stopOnFailure: true })
  assert.equal(rejected.samples, 1)
  assert.match(rejected.rows[0].error, /reach/)
  const a = rig.render(modules),
    b = rig.render(modules, { reach: 72 })
  assert.equal(a.input.get('I').layers[0].d, b.input.get('I').layers[0].d)
  assert.notEqual(a.input.get('H').layers[0].d, b.input.get('H').layers[0].d)
  assert.deepEqual(a.users('reach'), ['straight'])
  assert.throws(() => contracts({ defaults: { hieght: 12 } }), /Unknown measurement/)
})

test('declarative rules catch aliases, holes and widths, including source coordinates', () => {
  const design = project({
    name: 'Block',
    keys: 'ab',
    groups: { p: 'ab' },
    width: () => 1.25,
    policy: contracts({
      defaults: { bodies: 1, counters: 1, rows: [{ y: 250, ink: [38, 37], gaps: [70] }] },
      unique: true,
    }),
    spacing: { minimum: 22 },
  })
  const s = design.render({
    p: ({ G, rect }) => {
      G('a', rect(-140, 0, 90, 510))
      G('b', rect(-250, 0, 200, 530))
    },
  })
  const report = s.review()
  assert.equal(report.ok, false)
  assert.ok(report.findings.some((f) => f.rule === 'outline matches a'))
  assert.ok(report.findings.some((f) => f.rule === 'counter_count'))
  assert.ok(report.findings.some((f) => f.rule === 'row 250 gap 1'))
  assert.match(report.brief, /p\//)
  assert.equal(s.sourcePoint('a', [s.font.get('a').bounds.left, 0])[0], -140)
  const duplicate = report.findings.filter((f) => f.rule === 'counter_count')
  assert.equal(groupFindings({ findings: duplicate }).length, 1)
  assert.equal(duplicate.length, 2)
  assert.match(briefFindings({ findings: duplicate }), /also b@/)
  assert.equal(groupFindings({ findings: duplicate }, { owner: (k) => k }).length, 2)
})

test('bounded automatic repair can be declined and cannot erase a structural error', () => {
  const fixture = JSON.parse(readFileSync(new URL('./fairing-input.json', import.meta.url)))
  const [first, ...others] = fixture.contours.map((es) => Shape.from(es, true))
  const ink = first.compound(...others).anchor('top', 24, 570)
  const orig = new Glyph(fixture.advance, [ink], fixture.anchors)
  const adjusted = repairGlyph('a', orig)
  assert.equal(adjusted.record.accepted, true)
  assert.ok(adjusted.record.bound <= 8 && adjusted.record.changes.length)
  assert.deepEqual(adjusted.glyph.anchors, orig.anchors)
  assert.deepEqual(adjusted.glyph.layers[0].anchors, ink.anchors)
  assert.equal(inspect('a', adjusted.glyph, { ops }).findings.length, 0)
  const blocked = repairGlyph('a', orig, { expect: { bodies: 8 } })
  assert.equal(blocked.glyph, orig)
  assert.equal(blocked.record.accepted, false)
  const rig = project({ name: 'Frozen', keys: 'a', groups: { draft: 'a' }, repair: true })
  const frozen = rig.render({
    draft: ({ G, lock }) => {
      lock('a')
      G('a', orig)
    },
  })
  assert.equal(frozen.repairs.length, 0)
  assert.equal(frozen.font.get('a'), orig)
  assert.equal(frozen.review().ok, false)
})

test('clearance handles half-unit ties, features outside the reading band and absent ink', () => {
  const tie = glyph(100.5, rect(0, 0, 100.25, 460))
  assert.equal(diskClearance(1, 4)(tie, tie).required, 2)
  const f = family('Below', {})
  f.glyph('H', () => glyph(260, rect(10, 0, 240, 700)))
  f.glyph('j', () => glyph(260, rect(10, -260, 260, 220)))
  f.glyph('^', () => glyph(0, rect(5, 690, 110, 85)))
  f.glyph(' ', () => glyph(280))
  const out = fitSpacing(f, { minimum: 36 })
  assert.equal(out.report.pairs, 4)
  assert.deepEqual(out.report.outsideZone, ['j'])
  assert.equal(out.font.get('^'), f.get('^'))
  assert.equal(out.font.get(' '), f.get(' '))
  const j = out.font.get('j')
  assert.ok(j.advance - j.bounds.right + j.bounds.left + out.font.pair('j', 'j') >= 36)
  assert.throws(() => fitSpacing(f, { models: [['j', 'j', 42]] }), /reading zone/)
  assert.throws(() => fitSpacing(f, { exceptions: [['H', 'H', 1.5]] }), /integer/)
  assert.throws(() => fitSpacing(f, { depth: -1 }), /positive/)
})

test('incremental spacing is identical to full recomputation across parameter and zone changes', () => {
  const f = loadDesign('Book').font
  const fit = createSpacer()
  const opts = { mode: 'refine', minimum: 20, only: (k) => 'IHOnouphX'.includes(k) }
  const first = fit(f, opts)
  assert.equal(first.report.profilesReused, 0)
  assert.equal(fit(f, opts).report.profilesReused, 9)
  f.set({ reach: 76 })
  for (const settings of [
    opts,
    { ...opts, capHeight: 720 },
    { ...opts, minimum: 30, band: 7, step: 6 },
    { ...opts, rim: 0.33, depth: 0.19, mode: 'fit' },
  ]) {
    const a = fit(f, settings),
      b = fitSpacing(f, settings)
    assert.deepEqual(a.font.pairs, b.font.pairs)
    assert.deepEqual(a.report.sides, b.report.sides)
    assert.equal(a.report.triples.failures, 0)
  }
  fit.clear()
  assert.equal(fit(f, opts).report.profilesReused, 0)
})

test('independently measured diagonal and curved distances obey the floor across irregular bands', () => {
  let seed = 348549
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWX',
    glyphs = {},
    draw = {}
  for (const k of chars) {
    const curve = oval(115, 200, 36 + 105 * rnd(), 41 + 145 * rnd()).rotate(165 * rnd(), [115, 200])
    const spur = rect(-50 + 300 * rnd(), 100 + 200 * rnd(), 40, 118).rotate(-80 + 160 * rnd(), [110, 200])
    const g = glyph(100 + Math.floor(120 * rnd()), curve, spur)
    draw[k] = g
    glyphs[k] = { a: g.advance, paths: g.layers.flatMap((s) => s.contours.map((c) => c.edges)) }
  }
  for (const [d, step] of [
    [9, 3],
    [36, 5],
    [46, 14],
  ]) {
    const policy = diskClearance(d, step),
      kern = {}
    for (const a of chars) for (const b of chars) kern[a + b] = policy(draw[a], draw[b])?.required ?? 0
    const measured = distances({ chars, glyphs, kern })
    assert.equal(Object.keys(measured).length, chars.length ** 2)
    for (const [k, [gap]] of Object.entries(measured)) assert.ok(gap >= d - 0.021, k + ' ' + gap)
  }
})

test('contracts preserve intentional script connections and guard accidental respacing', () => {
  const { font, policy } = loadDesign('Connectors')
  const rig = project({
    name: 'Linked',
    keys: font.keys,
    groups: { a: font.keys },
    policy,
    spacing: { mode: 'fit' },
  })
  assert.throws(
    () =>
      rig.render({
        a: ({ G }) => {
          for (const k of font.keys) G(k, font.get(k))
        },
      }),
    /Connected key/,
  )
})

for (const [name, mode] of Object.entries({ Book: 'refine', Display: 'refine', Fit: 'fit', Connectors: 'preserve' }))
  test('roundtrip in another style / ' + name, () => {
    const { font, policy } = loadDesign(name)
    const { font: out, report } = fitSpacing(font, { mode, minimum: 14, only: (k) => /^[A-Za-z]$/.test(k) })
    const result = reviewer({ ...policy, ops, strict: true })(out)
    assert.equal(result.ok, true, result.findings[0]?.detail)
    if (mode === 'preserve') {
      assert.equal(out, font)
      assert.equal(result.summary.connected, 30)
    } else {
      assert.ok(report.changed > 0)
      assert.equal(report.triples.failures, 0)
      assert.equal(result.summary.pairs, font.keys.length ** 2)
    }
    const { verification } = compile(out, { policy, strict: true })
    assert.equal(verification.compiled.warnings, 0)
    assert.equal(verification.compiled.errors, 0)
    assert.equal(verification.compiled.connected, result.summary.connected)
    assert.equal(verification.compiled.pairs, result.summary.pairs)
  })

test('guard keeps soft positions, deliberate zeros and ink origins, and reports every change', () => {
  const f = family('Existing', {})
  f.glyph('v', () => glyph(220, rect(8, 0, 204, 490)))
  f.glyph('o', () => glyph(300, oval(150, 245, 139, 254)))
  f.kern('v', 'v', -11)
  f.kern('o', 'o', 2)
  f.kern('v', 'o', -3)
  f.spacing(clearance(9, 1))
  const before = f.pair('v', 'v')
  const { font, report, explain } = fitSpacing(f, { mode: 'guard', minimum: 14, exceptions: [['o', 'v', 0]] })
  for (const k of f.keys) assert.equal(font.get(k), f.get(k))
  assert.equal(font.pair('o', 'o'), 2)
  assert.equal(font.pair('o', 'v'), 0)
  assert.equal(explain('o', 'v').locked, true)
  assert.equal(font.pair('v', 'o'), -3)
  assert.ok(font.pair('v', 'v') > before)
  assert.equal(report.corrected, 1)
  assert.equal(report.adjustedExisting[0].from, before)
  const pair = explain('v', 'v')
  assert.equal(pair.bearingChange, 0)
  assert.equal(pair.kern, font.pair('v', 'v'))
  assert.equal(pair.after, pair.before + pair.kern)
  assert.equal(f.pair('v', 'v'), before)
  assert.throws(() => fitSpacing(f, { mode: 'guard', models: [['v', 'o', 2]] }), /Guard mode/)
  assert.throws(() => fitSpacing(f, { mode: 'fit', context: 'prose' }), /prose/)
  assert.throws(() => explain('x', 'y'), /excluded/)
})

test('prose leaves a lowercase to uppercase transition alone, with safety and explicit pins still in force', () => {
  const f = loadDesign('Book').font
  const options = { mode: 'refine', keepExisting: false, minimum: 9, only: (k) => 'HOnovATY'.includes(k) }
  const regular = fitSpacing(f, options),
    prose = fitSpacing(f, { ...options, context: 'prose' })
  for (const a of 'nov')
    for (const b of 'HOATY') assert.equal(prose.font.pair(a, b), Math.max(0, prose.explain(a, b).sourceFloor))
  assert.ok(prose.report.changed <= regular.report.changed)
  const pinned = fitSpacing(f, { ...options, context: 'prose', exceptions: [['o', 'Y', 12]] })
  assert.equal(pinned.font.pair('o', 'Y'), 12)
})

test('a small kink gives editable tangent suggestions in the correct drawing frame', () => {
  const shape = outline([0, 0], [0, 120, 20, 160, 50, 200], [74, 251, 130, 289, 205, 295], [205, 0])
  const rig = project({ name: 'Proposals', keys: 'a', groups: { arch: 'a' }, width: () => 1.08 })
  const out = rig.render({ arch: ({ G }) => G('a', shape, 18) })
  const group = out.review().groups.find((g) => g.rule === 'tangent_break')
  assert.ok(group)
  const hit = group.hits[0]
  assert.ok(Math.abs(hit.at[0] - 50) < 1e-6)
  const [l, r] = hit.hint.map((v) => v.to)
  const [x, y] = hit.at
  assert.ok(Math.abs((l[0] - x) * (r[1] - y) - (l[1] - y) * (r[0] - x)) < 0.001)
  assert.match(out.review().brief, /if smooth/)
})
