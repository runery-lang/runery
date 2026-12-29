import test from 'node:test'
import assert from 'node:assert/strict'
import { family, glyph, rect, oval, stroke } from 'runery-lang'
import { letters } from 'runery-lang/letters'
import { accents, baseLetter, bases, completeLatin, latinMarks, western } from 'runery-lang/latin'
import { foundation } from 'runery-lang/foundation'

const theme = { cap: 700, x: 500, stem: 86, hair: 79, slant: 0, mark: 'round', word: 236 }
const { font: input } = letters(await foundation('geometric'), { cache: false })
const copy = (transform = (g) => g) => {
  const f = family('Proof', {})
  for (const k of bases) {
    const drawing = transform(input.get(k), k)
    f.glyph(k, () => drawing)
  }
  return f
}

test('Western Latin inventory distinguishes drawn letters, composites and signs', () => {
  assert.equal(bases.length, 72)
  assert.equal(western.length, 271)
  assert.equal(new Set(western).size, western.length)
  assert.ok([...bases].every((k) => western.includes(k)))
  assert.equal(accents.size, 103)
  assert.deepEqual(accents.get('Č'), ['C', '\u030c'])
  assert.equal(baseLetter('İ'), 'I')
  assert.equal(baseLetter('í'), 'i')
  assert.equal(baseLetter('≠'), '≠')
  assert.equal(baseLetter('a.swash'), 'a.swash')
  assert.ok(!western.includes('\u00ad'))
  assert.ok(western.includes('\u00a0'))
  assert.ok(Object.isFrozen(accents.get('Č')))
})

test('marks keep anchors and join points, accept a custom mark and place it in a slanted writing frame', () => {
  const marks = latinMarks({ ...theme, slant: 0.4, stem: 36, hair: 19 })
  assert.ok(marks.metrics.dot < 60 && marks.metrics.bar < 25 && marks.metrics.symbolStem < 40)
  assert.deepEqual(latinMarks({ ...theme, bar: 20, dot: 45, symbolStem: 26 }).metrics, {
    bar: 20,
    dot: 45,
    symbolStem: 26,
  })
  const base = glyph(350, rect(30, 0, 120, 400))
    .anchor('top', 418, 514)
    .anchor('join', 350, 128)
    .anchor('bottom', 66, 10)
  const custom = rect(50, 70, 50, 80)
  const a = marks.decorate('á', base, { anchor: 'top', custom, shift: 5, raise: 10 })
  assert.equal(a.advance, 350)
  assert.deepEqual(a.get('join'), base.get('join'))
  assert.equal(a.layers[0], base.layers[0])
  const upright = a.layers[1].transform([1, 0, -0.4, 1, 0, 0]).bounds
  assert.ok(Math.abs((upright.left + upright.right) / 2 - (418 - 0.4 * 514 + 5)) < 0.001)
  assert.equal(upright.bottom, 524)
  const below = marks.decorate('ą', base, { anchor: 'bottom', custom })
  assert.equal(below.layers[1].bounds.top, 10)
  assert.equal(marks.decorate('ç', base, { overlap: 22 }).layers[1].bounds.top, 22)
  assert.throws(() => marks.decorate('á', base, { overlap: 12 }), /cedilla or ogonek/)
  assert.throws(() => marks.decorate('ç', base, { overlap: 12, anchor: 'bottom' }), /either an anchor/)
  assert.deepEqual(base.layers.length, 1)
  assert.throws(() => marks.decorate('á', base, { anchor: 'other' }), /Unknown glyph anchor/)
  assert.throws(() => marks.decorate('á', base, { custom: stroke([0, 0], [10, 10]) }), /closed mark/)
  assert.throws(() => marks.decorate('á', base, { shift: NaN }), /finite/)
  assert.throws(() => marks.decorate('á', base, { left: 10 }), /Unknown accent/)
  assert.throws(() => marks.decorate('a', base), /No diacritic/)
  assert.throws(() => latinMarks({ ...theme, dot: 0 }), /positive Latin dot/)
  assert.throws(() => latinMarks({ ...theme, stroke: 5 }), /Unknown Latin theme/)
})

test('a dotless i retains its base anchors, even when the dot is in the same layer', () => {
  const f = copy((g, k) =>
    k === 'i' ? glyph(300, rect(20, 0, 70, 500).compound(rect(20, 600, 70, 70))).anchor('top', 55, 553) : g,
  )
  const marks = latinMarks(theme)
  const signs = marks.signs(f)
  assert.equal(signs.get('ı').bounds.top, 500)
  assert.deepEqual(signs.get('ı').get('top'), [55, 553])
  assert.equal(marks.decorate('í', signs.get('ı'), { anchor: 'top' }).layers.length, 2)
  const stem = rect(36, 0, 121, 438)
  const fraction = copy((g, k) => (k === 'i' ? glyph(200, stem, oval(91, 622.2573, 61, 70.61)) : g))
  assert.equal(marks.signs(fraction).get('ı').layers[0], stem)
  const solid = copy((g, k) => (k === 'i' ? glyph(220, rect(40, 0, 136, 688)) : g))
  assert.throws(() => marks.signs(solid), /dotless i/)
  const alternate = glyph(220, rect(40, 0, 136, 516))
  assert.equal(marks.signs(solid, { dotlessI: alternate }).get('ı'), alternate)
})

test('completion fits 271 characters plus a Unicode ornament and a named alternate, preserving an authored pair', () => {
  const core = copy((g, k) => (k === 'A' ? g.anchor('top', 495, 761) : g))
  core.kern('A', 'V', -40)
  const result = completeLatin(core, theme, {
    spacing: { minimum: 30 },
    placement: { Á: { anchor: 'top', custom: rect(-31, 0, 62, 125) }, Ç: { overlap: 24 } },
    supplements: { '✧': glyph(430, oval(210, 290, 146)), 'a.alt': glyph(530, oval(250, 242, 202, 248)) },
    overrides: { '!': glyph(287, rect(54, 137, 105, 563), rect(54, 0, 105, 98)) },
    policy: { expect: { '!': { bodies: 2 }, 'a.alt': { bodies: 1 } } },
  })
  const { font, report, policy } = result
  assert.equal(font.keys.length, 273)
  assert.deepEqual(font.keys, [...western, '✧', 'a.alt'])
  assert.equal(report.characters, 273)
  assert.equal(report.triples, 271 ** 3)
  assert.equal(report.accents, 103)
  assert.equal(policy.expect['!'].bodies, 2)
  assert.equal(policy.expect.Ç.bodies, 1)
  assert.equal(policy.expect.ç.bodies, 2)
  assert.equal(font.get('!').layers.length, 2)
  assert.equal(font.get(' ').advance, font.get('\u00a0').advance)
  assert.equal(font.get('Á').layers.at(-1).bounds.bottom, 761)
  assert.equal(font.get('Á').get('top')[1], 761)
  const distance = (f) =>
    f.get('A').advance + f.pair('A', 'V') + f.get('V').bounds.left - f.get('A').bounds.left
  assert.equal(distance(font), distance(core))
  assert.deepEqual(core.pairs, [['A', 'V', -40]])
  assert.deepEqual(core.get('A').get('top'), [495, 761])
  assert.equal(core.keys.length, 72)
})

test('fixed cells retain exact advances, base positions and anchors while fitting generated symbols', () => {
  const core = copy((g) => {
    const { left, right } = g.bounds
    const scale = Math.min(1, 540 / (right - left))
    return glyph(
      600,
      ...g.layers.map((s) =>
        s
          .translate(-(left + right) / 2, 0)
          .scale(scale, 1)
          .translate(300, 0),
      ),
    ).anchor('mark', 300, 737)
  })
  const settings = { ...theme, stem: 98, word: 600 }
  const { font, opentype, report } = completeLatin(core, settings, { fixedPitch: 600 })
  assert.equal(font.keys.length, 271)
  assert.ok(font.keys.every((k) => font.get(k).advance === 600))
  assert.equal(font.pairs.length, 0)
  assert.equal(report.targets, null)
  assert.equal(report.tripleRepairs, 0)
  assert.deepEqual(opentype, { metadata: { fixedPitch: 600 } })
  for (const k of bases) assert.equal(font.get(k), core.get(k))
  assert.deepEqual(font.get('í').get('mark'), [300, 737])
  for (const k of ['—', '@', 'Œ', '…', '‰']) {
    const { left, right } = font.get(k).bounds
    assert.ok(left >= 3 && right <= 597, k)
  }
  assert.throws(() => completeLatin(core, settings, { fixedPitch: 601 }), /Expected fixedPitch 601 for A/)
  assert.throws(
    () => completeLatin(core, settings, { fixedPitch: 600, overrides: { '!': input.get('A') } }),
    /for !/,
  )
  const overhang = glyph(600, rect(-30, 0, 652, 685))
  assert.throws(
    () => completeLatin(core, settings, { fixedPitch: 600, supplements: { 'A.alt': overhang } }),
    /more units of clearance/,
  )
  core.kern('A', 'V', -20)
  assert.throws(() => completeLatin(core, settings, { fixedPitch: 600 }), /Remove pair/)
})

test('invalid or conflicting Latin recipes fail with an actionable message', () => {
  const g = input.get('O')
  for (const [options, error] of [
    [{ unknown: true }, /Unknown Latin completion/],
    [{ spacing: { mode: 'guard' } }, /fit mode/],
    [{ spacing: { minimumDistance: 12 } }, /Unknown Latin spacing/],
    [{ policy: { connections: () => [] } }, /latinMarks/],
    [{ policy: { strict: 'on' } }, /boolean/],
    [{ policy: { required: ['✦'] } }, /missing.*✦/],
    [{ policy: { required: 10 } }, /iterable/],
    [{ policy: { required: [1] } }, /nonempty key/],
    [{ policy: { expect: () => ({ 'foo.alt': {} }) } }, /foo.alt/],
    [{ policy: { rules: ['broken'] } }, /array of design rules/],
    [{ policy: { deep: 'no' } }, /boolean for deep/],
    [{ policy: { expect: { abc: { bodies: 1 } } } }, /abc/],
    [{ placement: { Á: { anchor: '' } } }, /glyph anchor/],
    [{ placement: { Á: {} }, overrides: { Á: g } }, /either placement/],
    [{ overrides: { A: g } }, /override for A/],
    [{ supplements: { A: g } }, /distinct/],
    [{ supplements: { '✦': glyph(100) } }, /visible/],
    [{ supplements: { 'bad name': g } }, /named alternate/],
    [{ supplements: { '\ud800': g } }, /distinct/],
    [{ fixedPitch: 601.5 }, /integer fixedPitch/],
    [{ fixedPitch: 600, spacing: { targets: { CC: 56 } } }, /Only spacing.minimum/],
    [{ allowance: -1 }, /nonnegative/],
  ])
    assert.throws(() => completeLatin(input, theme, options), error)
  assert.throws(() => completeLatin(family('Empty', {}), theme), /Missing base A/)
  const extra = copy()
  extra.glyph('a.alt', () => g)
  assert.throws(() => completeLatin(extra, theme), /Move extra/)
})
