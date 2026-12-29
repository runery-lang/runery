import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import {
  Shape,
  area,
  at,
  contains,
  distance,
  family,
  glyph,
  lint,
  path,
  rect,
  ribbon,
  section,
  split,
  visible,
  withBearings,
} from 'runery-lang'
import { ops, pens, review, weld } from 'runery-lang/compose'
import { compile } from 'runery-lang/export'
import { python } from '../scripts/compiler.mjs'

const upright = [
  rect(40, 0, 72, 700),
  path(40, 261)
    .cubic(40, 388, 130, 492, 240, 492)
    .cubic(350, 492, 440, 388, 440, 261)
    .line(440, 0)
    .line(368, 0)
    .line(368, 261)
    .cubic(368, 357, 310, 436, 240, 436)
    .cubic(170, 436, 112, 357, 112, 261)
    .close(),
]
const lean = (slope) => upright.map((s) => s.transform([1, 0, slope, 1, 0, 0]))
const loop = ribbon(
  path(40, 80).cubic(610, 560, 40, 600, 160, 255).cubic(220, 82.5, 295, 116, 400, 190).open(),
  32,
)
const count = (shape) => shape.contours.reduce((n, c) => n + c.edges.length, 0)

test('weld is explicit, requires closed ink and carries the first shape’s anchors', () => {
  const a = rect(10, 0, 80, 500).anchor('entry', 12, 100)
  const b = rect(70, 140, 250, 60).anchor('exit', 320, 140)
  assert.equal(pens.weld, weld)
  for (const args of [[], [undefined], [[a, b]], [a, {}], [path(0, 0).line(100, 20).open()]])
    assert.throws(() => weld(...args), /one or more closed Shapes/)
  assert.throws(() => weld(a.compound(a.reverse())), /no filled ink/)
  assert.throws(() => weld(path(0, 0).line(90, 0).line(0, 0).close()), /no filled ink/)
  const shape = weld(a, b)
  assert.ok(shape instanceof Shape && Object.isFrozen(shape))
  assert.deepEqual(shape.anchors, a.anchors)
  assert.equal(shape.contours.length, 1)
  assert.ok(shape.contours[0].closed)
  assert.equal(area(shape.contours[0]), 80 * 500 + 230 * 60)
  assert.equal(ops.outline(glyph(350, shape)), shape)
  assert.notEqual(ops.outline(glyph(350, shape, rect(240, 0, 60, 200))), shape)
})

test('a crossing ribbon becomes one ink body with its loop open, including under reversed winding', () => {
  assert.ok(lint(loop).some((f) => f.rule === 'self_intersection'))
  for (const shape of [weld(loop), weld(loop.reverse())]) {
    assert.deepEqual(lint(shape), [])
    const { bodies, counters, findings } = visible('e', shape, { bodies: 1, counters: 1 })
    assert.deepEqual([bodies, counters, findings], [1, 1, []])
  }
  // Each argument adds ink. A reversed contour in the same shape cuts a counter.
  const outer = rect(40, 0, 300, 500),
    cut = rect(100, 60, 180, 380).reverse()
  assert.equal(contains(weld(outer, cut), [200, 300]), true)
  assert.equal(contains(weld(outer.compound(cut)), [200, 300]), false)
})

test('a sheared h loses exactly the generated 0.032-unit knot and keeps every other control', () => {
  const layers = lean(0.176)
  const input = layers.map((s) => s.d)
  const raw = ops.union(...layers)
  const edges = raw.contours[0].edges
  const i = edges.findIndex((e) => e.length === 2 && distance(...e) < 0.04)
  assert.ok(i > 0 && Math.abs(distance(...edges[i]) - 0.03204) < 0.00001)
  const welded = weld(...layers)
  const expected = [...edges.slice(0, i - 1), [edges[i - 1][0], edges[i][1]], ...edges.slice(i + 1)]
  assert.deepEqual(welded.contours, [{ closed: true, edges: expected }])
  assert.deepEqual(
    layers.map((s) => s.d),
    input,
  )
  assert.deepEqual(ops.union(...layers).contours, raw.contours)
  assert.deepEqual(ops.outline(glyph(500, ...layers)).contours, raw.contours)
  assert.deepEqual(
    visible('h', raw).findings.map((f) => f.rule),
    ['micro_segment'],
  )
  assert.deepEqual(visible('h', welded).findings, [])
  for (const slant of [-0.4, -0.25, -0.176, -0.08, 0, 0.08, 0.176, 0.25, 0.4]) {
    const placed = withBearings(weld(...lean(slant)), { left: 26, right: 30, slant })
    assert.deepEqual(visible('h', ops.outline(placed), { bodies: 1, counters: 0 }).findings, [])
  }
})

test('a float fragment between cubics can be trimmed in either direction', () => {
  const side = rect(15, 80, 80, 260)
  const arch = path(214, 399).cubic(263, 399, 303, 401, 303, 396).line(303, 90).line(214, 90).close()
  const font = family('Cubic Trial', {})
  const slopes = { u: 0, v: 0.176 }
  for (const [key, slope] of Object.entries(slopes)) {
    const layers = [arch.transform([1, 0, slope, 1, 0, 0]), side]
    const raw = ops.union(...layers),
      joined = weld(...layers)
    assert.ok(lint(raw).some((f) => f.rule === 'zero_segment'))
    assert.equal(count(joined), count(raw) - 1)
    assert.deepEqual(visible(key, joined, { bodies: 2, counters: 0 }).findings, [])
    assert.deepEqual(lint(joined), [])
    font.glyph(key, () => glyph(420, joined))
  }
  // Undo the lean and recover the split parameter using the monotone
  // original x coordinate. Check the entire emitted curve against the
  // original unsplit cubic, even near its almost horizontal inflection.
  const source = arch.contours[0].edges[0]
  const emitted = readCFF(compile(font, { strict: true }).bytes, font)
  for (const [key, slope] of Object.entries(slopes)) {
    const curves = emitted[key]
      .transform([1, 0, -slope, 1, 0, 0])
      .reverse()
      .contours.flatMap((c) => c.edges)
      .filter((e) => e.length === 4)
    assert.equal(curves.length, 2)
    let lo = 0,
      hi = 1
    for (let i = 0; i < 48; i++) {
      const mid = (lo + hi) / 2
      if (at(source, mid)[0] < curves[1][0][0]) lo = mid
      else hi = mid
    }
    const exact = split(source, (lo + hi) / 2).flat()
    for (const [i, p] of curves.flat().entries()) assert.ok(distance(p, exact[i]) < 0.001)
  }
})

test('a fragment on the closing edge leaves an exact contour seam', () => {
  // Change the starting knot chosen by PathKit without changing the construction.
  const layers = lean(0.176).map((s) => s.transform([-1, -1, 0, -0.5, 0, 0]))
  const raw = ops.union(...layers)
  const closing = raw.contours[0].edges.at(-1)
  assert.ok(distance(...closing) < 0.03)
  const result = weld(...layers)
  assert.equal(count(result), count(raw) - 1)
  assert.deepEqual(result.start, result.end)
  assert.deepEqual(result.start, raw.start)
  assert.deepEqual(lint(result), [])
})

test('authored detail, true ledges, tiny counters and islands keep their diagnostics', () => {
  const authored = path(0, 0)
    .line(0, 500)
    .line(120, 500)
    .line(120.03, 500.0004)
    .line(240, 500.0004)
    .line(240, 0)
    .close()
  const eye = rect(0, 0, 250, 500).compound(rect(120, 100, 0.03, 250).reverse())
  for (const layers of [
    [authored],
    [rect(0, 0, 80, 500), rect(70, 200, 10.03, 100)],
    [eye, rect(330, 80, 0.03, 240)],
  ]) {
    const joined = weld(...layers)
    assert.deepEqual(joined.contours, ops.union(...layers).contours)
    assert.ok(lint(joined).some((f) => f.rule === 'micro_segment'))
  }
  const font = family('Ledge', {}).glyph('I', () => glyph(300, weld(authored)))
  assert.equal(review(font, { strict: true }).ok, false)
})

test('a close second island or excessive deviation vetoes an otherwise possible join', () => {
  const base = rect(0, -490, 240, 500)
  const tip = (h) =>
    path(120, -40)
      .line(120, 10 + h)
      .line(125, 10 - 62.5 * h)
      .line(125, -40)
      .close()
  const small = tip(0.0008)
  const unsafe = rect(124, 10.0004, 5, 20)
  // Following the long edge through this tip would reach into the other island.
  assert.equal(count(weld(base, small)), count(ops.union(base, small)) - 1)
  assert.equal(contains(weld(base, small), [125, 10.0005]), true)
  for (const layers of [
    [base, small, unsafe],
    [base, tip(0.002)],
  ])
    assert.deepEqual(weld(...layers).contours, ops.union(...layers).contours)
})

// Reopen the actual Type 2 charstrings with a recording pen, independently
// of the compiler's reports or either geometry backend's boolean operations.
function readCFF(bytes, font) {
  const events = execFileSync(
    python,
    [
      '-B',
      '-c',
      `
import io, json, sys
from fontTools.pens.recordingPen import RecordingPen
from fontTools.ttLib import TTFont
font = TTFont(io.BytesIO(sys.stdin.buffer.read()), checkChecksums=2)
out = {}
for cp, name in font.getBestCmap().items():
    pen = RecordingPen()
    font.getGlyphSet()[name].draw(pen)
    out[chr(cp)] = pen.value
print(json.dumps(out))
`,
    ],
    { input: bytes, encoding: 'utf8' },
  )
  function draw(key, commands) {
    // Compare the explicit Type 2 operations one by one. Fixed-point
    // deltas can leave a microscopic implicit close. Measure it too and
    // include it in the cross-sections below.
    const source = font.get(key).layers[0]
    const expected = source.contours.flatMap(({ edges }) => [
      ['moveTo', [edges[0][0]]],
      ...edges.map((e) => [e.length === 2 ? 'lineTo' : 'curveTo', e.slice(1)]),
      ['closePath', []],
    ])
    assert.equal(commands.length, expected.length)
    let pen, ink
    for (const [i, [cmd, args]] of commands.entries()) {
      const [verb, points] = expected[i]
      assert.equal(cmd, verb)
      assert.equal(args.length, points.length)
      for (const [j, p] of args.entries()) assert.ok(distance(p, points[j]) < 0.001)
      if (cmd === 'moveTo') pen = path(...args[0])
      else if (cmd === 'lineTo') pen.line(...args[0])
      else if (cmd === 'curveTo') pen.cubic(...args.flat())
      else if (cmd === 'closePath') {
        const contour = pen.close()
        assert.ok(distance(pen.current, contour.start) < 0.001)
        ink = ink ? ink.compound(contour) : contour
      } else assert.fail('Unexpected CFF command ' + cmd)
    }
    return ink
  }
  return Object.fromEntries(
    Object.entries(JSON.parse(events)).map(([key, commands]) => [key, draw(key, commands)]),
  )
}

// Take each cross-section on the original, unmerged shapes. Union the
// 1D ink intervals directly, keeping nonzero winding within each layer.
function coverage(layers, origin, direction) {
  const intervals = layers.flatMap((s) => section(s, origin, direction).ink).sort((a, b) => a[0] - b[0])
  const result = []
  for (const [left, right] of intervals) {
    if (!result.length || result.at(-1)[1] < left - 1e-7) result.push([left, right])
    else result.at(-1)[1] = Math.max(result.at(-1)[1], right)
  }
  return result.flat()
}

test('strict export keeps the slanted h and script e faithful to the original strokes', () => {
  const source = { h: lean(0.176), e: [loop] }
  const font = family('Weld Trial', {})
  for (const [key, layers] of Object.entries(source)) font.glyph(key, () => glyph(525, weld(...layers)))
  const policy = { strict: true, expect: { h: { bodies: 1, counters: 0 }, e: { bodies: 1, counters: 1 } } }
  assert.equal(review(font, policy).ok, true)
  const { bytes, verification } = compile(font, { policy })
  assert.deepEqual(verification.warnings, [])
  assert.ok(verification.maxPointChange < 0.001)
  const emitted = readCFF(bytes, font)
  // Offset the regular rows from knots, then cut straight through the sliver.
  const scans = [...Array.from({ length: 700 }, (_, i) => i + 0.371), 261.01, 261.02, 261.03, 261.04]
  for (const [key, layers] of Object.entries(source)) {
    for (const d of [
      [1, 0],
      [0, 1],
    ])
      for (const s of scans) {
        const origin = [s * d[1], s * d[0]]
        const expected = coverage(layers, origin, d)
        const actual = section(emitted[key], origin, d).ink.flat()
        const where = key + ' through ' + origin + ' along ' + d
        assert.equal(actual.length, expected.length, where)
        for (const [i, x] of expected.entries()) assert.ok(Math.abs(actual[i] - x) < 0.001, where)
      }
  }
})
