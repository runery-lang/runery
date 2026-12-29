import test from 'node:test'
import assert from 'node:assert/strict'
import { family, glyph, oval, path, range, rect, withBearings } from 'runery-lang'
import { withBearings as drawingBearings } from 'runery-lang/draw'

const tilt = (s, slant) => s.transform([1, 0, slant, 1, 0, 0])
const close = (a, b, tolerance = 1e-8) => assert.ok(Math.abs(a - b) < tolerance, a + ' / ' + b)

test('the default, scalar, tuple and zero slant keep the page frame and its integer advance', () => {
  const ink = tilt(rect(-20, 0, 85.5, 700), 0.25)
  const page = glyph(309, ink.translate(44, 0))
  assert.deepEqual(withBearings(ink), page)
  assert.deepEqual(withBearings(ink, 24), page)
  assert.deepEqual(withBearings(ink, [24, 24]), page)
  assert.deepEqual(withBearings(ink, { left: 24, right: 24, slant: 0 }), page)
  const asym = withBearings(ink, [-11, 45])
  assert.equal(asym.advance, 295)
  assert.equal(asym.bounds.left, -11)
  assert.deepEqual(withBearings(ink, { left: -11, right: 45, slant: -0 }), asym)
})

test('both slant directions leave real overhangs and translate ink and layer anchors together', () => {
  const source = rect(-20, -200, 80, 900).anchor('top', 20, 700).anchor('outside', 2000, 1250)
  for (const slant of [-1, -0.5, 0.5, 1]) {
    const ink = tilt(source, slant)
    const placed = withBearings(ink, { left: 24, right: 36, slant })
    assert.equal(placed.advance, 140)
    assert.ok(placed.bounds.left < 0)
    assert.ok(placed.bounds.right > placed.advance)
    assert.deepEqual(placed.layers[0], ink.translate(44, 0))
    assert.deepEqual(placed.layers[0].get('top'), [64 + slant * 700, 700])
    assert.deepEqual(placed.layers[0].get('outside'), [2044 + slant * 1250, 1250])
    assert.deepEqual(ink.get('top'), [20 + slant * 700, 700])
    assert.deepEqual(placed.anchors, {})
    const flagged = placed.anchor('top', ...placed.layers[0].get('top'))
    assert.deepEqual(flagged.get('top'), placed.layers[0].get('top'))
    const upright = tilt(placed.layers[0], -slant)
    assert.equal(upright.bounds.left, 24)
    assert.equal(placed.advance - upright.bounds.right, 36)
  }
})

test('projected cubic extrema can both occur inside edges that are monotone on the page', () => {
  // In the writing frame the first edge has x(t) = 144 t(1-t)(1-2t).
  // Its extrema are ±8√3. Neither the endpoints nor the handles give the width.
  const ribbon = path(0, 0)
    .cubic(148, 200, 152, 400, 300, 600)
    .line(320, 600)
    .cubic(172, 400, 168, 200, 20, 0)
    .close()
  const placed = drawingBearings(ribbon, { left: 11, right: 17, slant: 0.5 })
  assert.deepEqual(ribbon.bounds, { left: 0, right: 320, bottom: 0, top: 600 })
  close(placed.bounds.left, 11 + 8 * Math.sqrt(3))
  close(placed.bounds.right, 331 + 8 * Math.sqrt(3))
  assert.equal(placed.advance, 76)
  close(tilt(placed.layers[0], -0.5).bounds.left, 11)
})

test('all layers share one translation even when a separate mark sets the right edge', () => {
  const slant = -0.25
  const post = tilt(rect(80, -30, 120, 500).anchor('top', 140, 470), slant)
  const dot = tilt(oval(310, 680, 50, 45).anchor('top', 310, 725), slant)
  const placed = withBearings([post, dot], { left: -8, right: 10, slant })
  assert.equal(placed.advance, 282)
  assert.deepEqual(placed.layers, [post.translate(-88, 0), dot.translate(-88, 0)])
})

test('declarations, grouped letters, and redraw track controls read only by the bearing function', () => {
  const face = family('Lean', { lean: range(0.5, -1, 1), weight: 80 })
  const stroke = tilt(rect(0, 0, 80, 600), 0.5)
  const bearings = (p) => ({ left: 20, right: 24, slant: p.lean })
  face
    .letter('I', () => stroke, bearings)
    .letter('plain', () => stroke, [20, 24])
    .group('grouped', ['one', 'two'], (letter) => {
      letter('one', () => [stroke], bearings)
      letter('two', () => stroke, { left: 20, right: 24, slant: 0.5 })
    })
  assert.equal(face.get('I').advance, 124)
  assert.equal(face.get('plain').advance, 424)
  assert.equal(face.get('one').advance, 124)
  assert.deepEqual(face.users('lean'), ['I', 'one'])
  const fixed = face.get('two')
  face.set({ lean: 0.25 })
  assert.equal(face.get('I').advance, 274)
  assert.equal(face.get('one').advance, 274)
  assert.equal(face.get('two'), fixed)
  face.redraw('one', () => stroke, { left: 20, right: 24, slant: 0.5 })
  assert.deepEqual(face.users('lean'), ['I'])
  assert.equal(face.get('one').advance, 124)
  assert.equal(face.owner('one'), 'grouped')
  assert.throws(() => face.redraw('I', () => glyph(350, stroke), bearings).get('I'), /already specifies/)
})

test('invalid frames fail by field and never fall back to an upright measurement', () => {
  const ink = rect(0, 0, 100, 700)
  const frame = { left: 12, right: 20, slant: 0.2 }
  for (const slant of [NaN, Infinity, -Infinity, 1.01, -1.01, '0.2', undefined, null])
    assert.throws(() => withBearings(ink, { ...frame, slant }), /slant/)
  assert.throws(() => withBearings(ink, { left: 12, right: 20 }), /slant/)
  assert.throws(() => withBearings(ink, { ...frame, left: NaN }), /left bearing/)
  assert.throws(() => withBearings(ink, { left: 5, slant: 0.25 }), /right bearing/)
  assert.throws(() => withBearings(ink, { ...frame, angle: -12 }), /Unknown bearings.*angle/)
  assert.throws(() => withBearings(ink, null), /bearings/)
  assert.throws(() => withBearings(ink, [12, 20, 0.25]), /slant/)
  assert.throws(() => withBearings([], frame), /blank/)
  assert.throws(() => withBearings(path(0, 0).line(40, 500).open(), frame), /Open contour/)
})

test('the optical fitter can use the authored writing advances directly', async () => {
  const { fitSpacing, pens } = await import('runery-lang/compose')
  const familyAt = (slant) => {
    const face = family('Proof')
    for (const key of 'HOno') {
      const height = key === key.toUpperCase() ? 700 : 470
      const shape = key.toLowerCase() === 'o' ? oval(180, height / 2, 180, height / 2) : rect(0, 0, 180, height)
      const ink = tilt(shape, slant)
      const frame = { left: 26, right: 26, slant }
      face.letter(key, () => ink, frame)
      assert.deepEqual(face.get(key), pens.withBearings(ink, frame))
    }
    return face
  }
  const fit = (slant) =>
    fitSpacing(familyAt(slant), { slant, bearingFrame: 'writing', xHeight: 470, capHeight: 700 })
  const upright = fit(0)
  for (const slant of [-0.4, 0.4]) {
    const result = fit(slant)
    assert.equal(result.explain('H', 'n').frameChange, 0)
    // The optical signal uses the geometry backend's single-precision contours.
    for (const group of ['CC', 'Cl', 'lC', 'll'])
      close(result.report.targets[group], upright.report.targets[group], 0.001)
  }
})
