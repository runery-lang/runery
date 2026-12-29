// Floe is an italic study for “office life”. Shape “office” to see the ffi ligature.
// Try --features liga=0,ss01=1 to separate the letters and give i a diamond dot.
import { family, glyph, range, path, oval, rect, punch, clearance } from 'runery-lang'

const font = family('Floe', {
  stem: range(102, 90, 112),
  lean: range(0.14, 0.08, 0.19, 0.01),
})
const slant = (shape, p) => shape.transform([1, 0, p.lean, 1, 0, 0])
function draw(key, width, build, ...tops) {
  font.letter(key, (p) => {
    const ink = build(p).map((part) => slant(part, p))
    let g = glyph(width, ...ink)
    for (const [index, [x, y]] of tops.entries())
      g = g.anchor(tops.length > 1 ? 'top_' + (index + 1) : 'top', x + p.lean * y, y)
    return g
  })
}

// The c and e share the same lower exit, paper-thin at its tip.
const side = () =>
  path(435, 134)
    .line(457, 121)
    .cubic(416, 35, 350, -12, 247, -12)
    .cubic(109, -12, 24, 92, 24, 245)
    .cubic(24, 409, 120, 512, 256, 512)
const exit = (pen, x) => pen.cubic(x, 102, 185, 31, 275, 31).cubic(346, 31, 395, 68, 435, 134).close()
draw(
  'c',
  478,
  (p) => {
    const x = 24 + p.stem
    return [
      exit(
        side()
          .cubic(367, 512, 438, 456, 438, 384)
          .cubic(438, 348, 415, 325, 382, 325)
          .cubic(351, 325, 330, 345, 330, 375)
          .cubic(330, 405, 355, 418, 355, 441)
          .cubic(355, 471, 304, 482, 263, 482)
          .cubic(169, 482, x, 412, x, 268),
        x,
      ),
    ]
  },
  [247, 555],
)

draw(
  'e',
  488,
  (p) => {
    const x = 24 + p.stem
    const outer = exit(side().cubic(386, 512, 453, 419, 453, 276).line(x, 248), x)
    const eye = path(x, 279).cubic(x, 402, 177, 482, 249, 482).cubic(319, 482, 353, 423, 353, 299).close()
    return [punch(outer, eye)]
  },
  [247, 555],
)

draw('o', 526, (p) => [punch(oval(263, 250, 239, 262), oval(263, 250, 239 - p.stem, 232))], [263, 555])

const shaft = font.part('shaft', { x: 131, height: 510, joined: false }, (p, { x, height, joined }) => {
  const r = p.stem / 2
  const side = path(x - r, joined ? height : height - 75)
  if (!joined)
    side
      .cubic(x - r, height - 42, x - 63, height - 42, x - 113, height - 39)
      .line(x - 113, height - 16)
      .line(x + r, height + 2)
  else side.line(x + r, height)
  return side
    .line(x + r, 102)
    .cubic(x + r, 20, x + 111, 25, x + 144, 124)
    .line(x + 166, 116)
    .cubic(x + 140, 32, x + 98, -12, x + 32, -12)
    .cubic(x - 17, -12, x - r, 28, x - r, 102)
    .close()
})
draw('l', 289, () => [shaft({ height: 735 })], [131, 781])
draw('i', 289, () => [shaft(), oval(131, 656, 61, 60)], [131, 759])
draw(
  'i.ss01',
  289,
  () => [shaft(), path(131, 578).line(214, 656).line(131, 734).line(48, 656).close()],
  [131, 777],
)

// A ligature extends the f's hook over the i, replacing its dot. All stems
// in a ligature share one uninterrupted crossbar.
const hook = font.part('hook', { x: 155, reach: 160, lift: 0 }, (p, { x, reach, lift }) => {
  const r = p.stem / 2,
    tip = x + reach,
    h = 732 + lift
  const wide = reach > 200
  return path(x - r, 510)
    .line(x - r, 12)
    .cubic(x - r, -103, x - 78, -156, x - 152, -183)
    .line(x - 144, -206)
    .cubic(x - 27, -184, x + r, -102, x + r, 31)
    .line(x + r, 510)
    .cubic(x + r, 639 + lift, x + (wide ? 134 : 71), h - 30, tip - 37, h - 30)
    .cubic(tip + 8, h - 30, tip - 54, h - 60, tip - 54, h - 112)
    .cubic(tip - 54, h - 145, tip - 32, h - 167, tip, h - 167)
    .cubic(tip + 33, h - 167, tip + 55, h - 142, tip + 55, h - 106)
    .cubic(tip + 55, h - 50, tip + (wide ? 15 : 5), h, tip - 64, h)
    .cubic(x + (wide ? 88 : 4), h, x - r, 654 + lift, x - r, 510)
    .close()
})
draw('f', 321, () => [hook(), rect(24, 459, 285, 36)], [225, 775])
draw(
  'f_i',
  570,
  () => [hook({ reach: 258 }), shaft({ x: 413, height: 495, joined: true }), rect(24, 459, 389, 36)],
  [202, 775],
  [413, 775],
)
draw(
  'f_f_i',
  867,
  () => [
    hook({ lift: -38 }),
    hook({ x: 452, reach: 258 }),
    shaft({ x: 710, height: 495, joined: true }),
    rect(24, 459, 686, 36),
  ],
  [225, 737],
  [499, 775],
  [710, 775],
)

font.letter('acutecomb', (p) =>
  glyph(0, slant(path(-68, 0).line(12, 139).line(104, 139).line(-34, 0).close(), p))
    .anchor('_top', 0, 0)
    .anchor('top', p.lean * 172, 172),
)
// Some hosts select a fallback font before decomposing an accented letter.
// Give é its own mapping and an outline that works even with ccmp disabled.
font.letter('é', () => {
  const base = font.get('e')
  const mark = font.get('acutecomb')
  const [x, y] = base.get('top')
  const [mx, my] = mark.get('_top')
  const [sx, sy] = mark.get('top')
  const accent = mark.layers.map((part) => part.translate(x - mx, y - my))
  return glyph(base.advance, ...base.layers, ...accent).anchor('top', x - mx + sx, y - my + sy)
})
font.letter(' ', () => glyph(245))
const basePair = (a, b) => a !== 'acutecomb' && b !== 'acutecomb'
font.spacing(clearance(26, 4, (a, b) => !basePair(a, b)))
font.kern('o', 'f', -28).kern('o', 'f_f_i', -28).kern('o', 'f_i', -28)
font.kern('f', 'e', -32).kern('f', 'é', -32).kern('f', 'o', -30)
for (const key of ['i', 'i.ss01']) font.kern(key, 'f', -22).kern('l', key, -15)

const opentype = {
  metadata: {
    style: 'Italic',
    get italicAngle() {
      return Number(((-Math.atan(font.values.lean) * 180) / Math.PI).toFixed(3))
    },
    xHeight: 500,
    copyright: 'Copyright (c) 2026 The Runery Project Authors (https://github.com/runery-lang/runery)',
    license: 'This Font Software is licensed under the SIL Open Font License, Version 1.1.',
    licenseURL: 'https://openfontlicense.org',
  },
  glyphs: { acutecomb: { unicode: 0x301 } },
  features: {
    ccmp: [{ from: 'é', to: ['e', 'acutecomb'] }],
    liga: [
      { from: ['f', 'f', 'i'], to: 'f_f_i', ignoreMarks: true },
      { from: ['f', 'i'], to: 'f_i', ignoreMarks: true },
    ],
    ss01: [{ from: 'i', to: 'i.ss01' }],
  },
  marks: ['top'],
  proofs: [
    { text: 'office', glyphs: ['o', 'f_f_i', 'c', 'e'] },
    { text: 'fi', features: { liga: false }, glyphs: ['f', 'i'] },
    { text: 'life', features: { ss01: true }, glyphs: ['l', 'i.ss01', 'f', 'e'] },
    { text: 'fée', glyphs: ['f', 'e', 'acutecomb', 'e'] },
    { text: 'fée', features: { ccmp: false }, glyphs: ['f', 'é', 'e'] },
  ],
}

const policy = {
  separated: basePair,
  expect: {
    o: { counters: 1 },
    e: { counters: 1 },
    é: { counters: 1, bodies: 2 },
    f_i: { bodies: 1 },
    f_f_i: { bodies: 1 },
  },
}
export default { font, policy, opentype, word: 'office life' }
