import { curvature, band, glyph, path, oval, rect, crosscuts, Shape, split } from '../dist/index.js'
import { polygon } from './parts.js'

export function figures(f, { bowl, foot }) {
  const dot = f.part('period', (p) => oval(0, 0, 32 + p.stem * 0.22))
  f.glyph('.', () => glyph(248, dot().translate(124, 46)))
  f.glyph(',', (p) =>
    glyph(
      248,
      path(69, 48)
        .cubic(69, 125, 183, 130, 183, 26)
        .cubic(183, -38, 143, -100, 72, -136)
        .line(62, -117)
        .cubic(118, -78, 133, -48, 135, -5)
        .cubic(93, -5, 69, 16, 69, 48)
        .close(),
    ),
  )
  f.glyph(':', () => glyph(252, dot().translate(126, 46), dot().translate(126, 405)))
  f.glyph(';', () => glyph(252, ...f.get(',').layers, dot().translate(126, 405)))
  f.glyph('-', (p) => glyph(346, rect(38, 216, 270, p.hair * 1.68)))
  f.glyph('!', (p) => {
    const a = p.stem * 0.54,
      b = p.hair * 0.55
    return glyph(
      286,
      dot().translate(143, 46),
      path(143 - b, 205)
        .line(143 - a, 641)
        .cubic(143 - a - ((a - b) * 89) / 436, 730, 143 + a + ((a - b) * 89) / 436, 730, 143 + a, 641)
        .line(143 + b, 205)
        .close(),
    )
  })
  f.glyph('?', (p) => {
    const x = 451 - p.stem,
      top = 712 - p.hair,
      center = 243 + (x - 357) * 0.35
    const rise = (top - 577) * 0.56
    // The inside of the hook picks up the exact curvature of the terminal.
    const inner = 136 - 101 * (rise / 92) ** 2
    return glyph(
      483,
      dot().translate(226, 46),
      path(136, 577)
        .cubic(136, 577 + rise, inner, top, center, top)
        .cubic(center + (x - center) * 0.95, top, x, 542 + (top - 542) * 0.55, x, 542)
        .cubic(x, 385, 206, 388, 206, 237)
        .line(206, 203)
        .line(234, 203)
        .line(234, 225)
        .cubic(234, 344, 451, 362, 451, 546)
        .cubic(451, 650, 374, 712, 234, 712)
        .cubic(121, 712, 35, 649, 35, 566)
        .cubic(35, 485, 136, 485, 136, 577)
        .close(),
    )
  })
  f.glyph('0', (p) =>
    glyph(555, bowl({ w: 475, h: 724, stem: p.stem * 0.97, hair: p.hair * 0.91 }).translate(40, -12)),
  )
  f.glyph('1', (p) => {
    const x = 266 - p.stem * 0.35
    return glyph(
      555,
      foot({ left: 1.61, right: 1.61 }).translate(x, 0),
      path(x, 14)
        .line(x, 615)
        .line(105, 586)
        .line(100, 611)
        .line(x + p.stem - 15, 712)
        .line(x + p.stem, 712)
        .line(x + p.stem, 14)
        .close(),
    )
  })
  // Use the available space for the upper return on both 2 and 3.
  const arch = f.part('figureArch', (p, { digit }) => {
    const two = digit === 2
    const x = two ? 484 - p.stem : 473 - p.stem * 0.96,
      y = two ? 534 : 542
    const left = two ? 70 : 88,
      base = two ? 541 : 559,
      top = (two ? 705 : 696) - p.hair
    const center = left + 0.55 * (x - left)
    return path(x, y)
      .cubic(x, two ? y + (top - y) * 0.58 : 625, center + (x - center) * 0.56, top, center, top)
      .smooth(left + 0.21 * (center - left), base + (top - base) * 0.59, left, base)
      .open()
  })
  f.glyph('2', (p) => {
    const x = 484 - p.stem,
      w = p.stem * 0.88
    return glyph(
      555,
      path(42, 0)
        .line(42, 33)
        .cubic(176, 172, x, 362, x, 534)
        .append(arch({ digit: 2 }))
        .line(46, 547)
        .cubic(66, 645, 139, 712, 263, 712)
        .cubic(394, 712, 484, 644, 484, 525)
        .cubic(484, 385, 300, 234, 143, w)
        .line(377, w)
        .cubic(451, w, 469, w + 16, 494, w + 94)
        .line(516, w + 90)
        .line(486, 0)
        .close(),
    )
  })
  // A turned terminal is shared across numerals. Match the curvature at the
  // bottom by solving the return handle from the two flanking depths.
  const turn = f.part('turnedTerminal', (p, { digit }) => {
    const three = digit === 3,
      low = p.hair - 12
    const x = three ? 47 : 42,
      y = three ? 93 : 97
    const right = (three ? 506 : 507) - p.stem * (three ? 0.96 : 1)
    const start = three ? 234 : 236,
      end = three ? 204 : 199
    const exit = x + 92,
      join = y + 6,
      cx = 191 + 0.275 * (94 - p.stem)
    const bend = 31 + 0.16 * (28 - p.hair),
      cap = join - bend,
      incoming = cx - exit + 92 * (bend / 47) ** 2
    const outgoing = 0.55 * (right - cx)
    const next = low + (cap - low) * (outgoing / incoming) ** 2
    return path(start, -12)
      .cubic(three ? 107 : 97, -12, x, y - 50, x, y)
      .cubic(x, y + 54, exit, join + 47, exit, join)
      .smooth(cx - incoming, low, cx, low)
      .smooth(right, next, right, end)
      .open()
  })
  f.glyph('3', (p) => {
    const w = p.stem * 0.96,
      t = p.hair
    return glyph(
      555,
      path(67, 569)
        .cubic(110, 671, 190, 712, 280, 712)
        .cubic(406, 712, 473, 639, 473, 558)
        .cubic(473, 469, 406, 410, 300, 383)
        .cubic(427, 373, 506, 313, 506, 209)
        .cubic(506, 77, 392, -12, 234, -12)
        .append(turn({ digit: 3 }))
        .cubic(506 - w, 301, 343, 357, 236, 357)
        .line(172, 357)
        .line(172, 357 + t)
        .cubic(303, 360 + t, 473 - w, 434, 473 - w, 542)
        .append(arch({ digit: 3 }))
        .close(),
    )
  })
  f.glyph('4', (p) => {
    const x = 416 - p.stem,
      t = p.hair * 1.55
    const shape = polygon(
      [x, 13],
      [416, 13],
      [416, 178],
      [530, 178],
      [530, 178 + t],
      [416, 178 + t],
      [416, 710],
      [382, 710],
      [16, 205],
      [16, 178],
      [x, 178],
    )
    const counter = polygon([x, 178 + t], [67 + t * 0.7, 178 + t], [x, 178 + t + (x - 67 - t * 0.7) * 1.397])
    return glyph(555, shape.compound(counter), foot({ left: 1.15, right: 1.14 }).translate(x, 0))
  })
  f.glyph('5', (p) => {
    const w = p.stem,
      h = 700 - w * 0.88
    return glyph(
      555,
      path(125, 700)
        .line(474, 700)
        .line(455, h)
        .line(147, h)
        .line(119, 440)
        .cubic(351, 466, 507, 365, 507, 224)
        .cubic(507, 84, 400, -12, 236, -12)
        .append(turn({ digit: 5 }))
        .cubic(507 - w, 317 - 0.5 * Math.max(0, w - 100), 312, 399, 82, 393)
        .close(),
    )
  })
  f.glyph('6', (p) => {
    const w = p.stem * 0.95,
      t = p.hair
    const shape = path(473, 712)
      .line(477, 689)
      .cubic(288, 656, 168, 531, 46 + w, 342)
      .cubic(218, 400, 246, 427, 315, 427)
      .cubic(442, 427, 518, 339, 518, 217)
      .cubic(518, 86, 427, -12, 286, -12)
      .cubic(136, -12, 38, 99, 38, 281)
      .cubic(38, 504, 200, 688, 473, 712)
      .close()
    const hole = path(38 + w, 300)
      .cubic(38 + w, 124, 185, t - 12, 287, t - 12)
      .cubic(370, t - 12, 518 - w, 86, 518 - w, 211)
      .cubic(518 - w, 318, 378, 417 - t, 297, 417 - t)
      .cubic(242, 417 - t, 38 + w + (204 - w) * 0.6, 300 + (117 - t) * 0.58, 38 + w, 300)
      .close()
    return glyph(555, shape.compound(hole))
  })
  f.glyph('9', () => glyph(555, ...f.get('6').layers.map((s) => s.rotate(180, [277.5, 350]))))
  f.glyph('7', (p) => {
    const w = p.stem * 0.85
    return glyph(
      555,
      path(60, 700)
        .line(521, 700)
        .line(521, 671)
        .cubic(301, 417, 297, 213, 279, -6)
        .line(279 - w, -6)
        .cubic(297 - w, 213, 301 - w * 0.78, 417, 521 - 0.98 * w - 0.8 * (w - 29), 700 - w)
        .line(162, 700 - w)
        .cubic(99, 700 - w, 88, 586, 57, 515)
        .line(35, 519)
        .close(),
    )
  })
  // Each edge of the 8 runs all the way across its crossing. Cut it only
  // after solving the position and direction at its own parameter midpoint.
  f.glyph('8', (p) => {
    const w = p.stem * 0.85,
      t = p.hair
    const a = 67 + w,
      b = 484 - w,
      c = 38 + w,
      d = 515 - w,
      cap = 712 - t,
      low = t - 12
    const light = band([275, 370], [375, 425], t * 1.18)
    const dark = band([275, 370], [375, 316], p.stem * 1.07)
    function crossing(rail, x, y, X, Y) {
      const center = rail.atX((x + X) / 2)[1]
      const h = Y - y - (X - x) / rail.slope
      const delta = ((center - (y + Y) / 2) * 4) / 3
      return [
        [x, y],
        [x, y + h + delta],
        [X, Y - h + delta],
        [X, Y],
      ]
    }
    const contrast = Math.max(0, (p.stem - p.hair) / 118),
      lift = 570 + 6 * contrast
    const up = crossing(light.left, 38, 170, b, 552),
      back = crossing(light.right, c, 170, 484, 547)
    const front = crossing(dark.right, a, lift, 515, 186),
      down = crossing(dark.left, 67, 537, d, 151)
    const cut = (e, f) => {
      const hits = crosscuts(e, f)
      if (hits.length !== 1) throw Error('Use a single crossing on each side of the 8')
      const { t, u } = hits[0]
      return [...split(e, t), ...split(f, u)].map((edge) => Shape.from([edge], false))
    }
    const [fromOuter, , outerLeft] = cut(up, down)
    const [innerStart, , , innerEnd] = cut(front, up)
    const [lowerStart, , , lowerEnd] = cut(back, down)
    const [, upperRight, , lowerRight] = cut(back, front)
    const body = path(279, 712)
      .cubic(402, 712, 484, 635, 484, 547)
      .append(upperRight.reverse())
      .append(lowerRight)
      .cubic(515, 76, 415, -12, 275, -12)
      .cubic(130, -12, 38, 63, 38, 170)
      .append(fromOuter)
      .append(outerLeft.reverse())
      .cubic(67, 638, 155, 712, 279, 712)
      .close()
    // Partially match curvature across each waist-to-bowl transition.
    // A full match overfits the very wide and thin settings.
    const topReach = 0.51 + 0.04 * contrast,
      swell = 0.57 + 0.02 * contrast,
      bottomReach = 0.5 - 0.055 * contrast
    const arc = (edge, W, H, width, blend, base) => {
      const k = Math.abs(curvature(edge, edge === up || edge === down ? 1 : 0))
      const fitted = Math.sqrt(((2 / 3) * W * (1 - width)) / k) / H
      return Math.max(0.45, Math.min(0.67, base + blend * (fitted - base)))
    }
    const upper = path(...innerEnd.start)
      .append(innerEnd)
      .cubic(
        b,
        552 + (cap - 552) * arc(up, b - 275, cap - 552, topReach, 0.4, swell),
        275 + (b - 275) * topReach,
        cap,
        275,
        cap,
      )
      .cubic(
        275 - (275 - a) * topReach,
        cap,
        a,
        lift + (cap - lift) * arc(front, 275 - a, cap - lift, topReach, 0.4, swell),
        a,
        lift,
      )
      .append(innerStart)
      .close()
    const lower = path(...lowerStart.end)
      .append(lowerStart.reverse())
      .cubic(
        c,
        170 + (low - 170) * arc(back, 281 - c, 170 - low, bottomReach, 0.1, 0.58),
        281 - (281 - c) * bottomReach,
        low,
        281,
        low,
      )
      .cubic(
        281 + (d - 281) * bottomReach,
        low,
        d,
        151 + (low - 151) * arc(down, d - 281, 151 - low, bottomReach, 0.1, 0.58),
        d,
        151,
      )
      .append(lowerEnd.reverse())
      .close()
    return glyph(555, body.compound(upper, lower))
  })
  // The crossing comes from two uninterrupted edges. Sample the same two
  // functions on each side of the gap, then independently sculpt the loops.
  f.glyph('&', (p) => {
    const t = p.hair,
      w = p.stem
    const bridge = band([564, 10], [193, 410], w * 0.99)
    const L = (y) => bridge.left.at(y)[0],
      R = (y) => bridge.right.at(y)[0]
    // Two independent thin ribbons run under the broad stroke. Keep their
    // support lines through all four corners, even at intermediate weights.
    const neck = band([217, 382], [407, 482], t)
    const rise = band([454, 130], [546, 230], t * 1.1)
    const [a, b, c, d] = crossings(neck, bridge)
    const [e, f, g, h] = crossings(rise, bridge)
    const x = 79 + w * 0.87,
      r = 466 - w * 0.79,
      l = 22 + w * 0.91 - (w - 94) * 0.24
    // Match curvature where the upper crossing feeds the lower bowl.
    const approach = 22 + 107 * (87 / 106) ** 2
    const body = path(R(0), 0)
      .line(...h)
      .cubic(...rise.right.at(h[1] + 0.37 * (331 - h[1])), 553, 331, 652, 331)
      .line(652, 331 + t)
      .line(457, 331 + t)
      .line(457, 331)
      .cubic(554, 331, ...rise.left.at(g[1] + 63), ...g)
      .line(...d)
      .cubic(...neck.right.at(d[1] + 56), 466, 472, 466, 560)
      .cubic(466, 648, 395, 712, 282, 712)
      .cubic(160, 712, 79, 636, 79, 540)
      .cubic(79, 477, 107, 438, ...a)
      .cubic(...neck.left.atX(approach), 22, 268, 22, 181)
      .smooth(129, -12, 259, -12)
      .smooth(...rise.right.at(28), ...f)
      .line(L(0), 0)
      .close()
    const mid = (x + r) / 2,
      cap = 712 - t
    const upper = path(...c)
      .cubic(x + 19, 487, x, 528, x, 569)
      .cubic(x, 569 + (cap - 569) * 0.63, mid - (mid - x) * 0.64, cap, mid, cap)
      .smooth(r, 568 + (cap - 568) * 0.63, r, 568)
      .cubic(r, 470 + 0.005 * Math.max(0, t - 25) * Math.max(0, r - x - 190), ...neck.left.at(c[1] + 33), ...c)
      .close()
    const bottom = 264,
      low = t - 3
    const depth = 196 - low
    const length = (bottom - l) * 0.54
    const startY = low + (e[1] - low) * 0.36
    const riseY = 196 - depth * 0.54
    const right = length * Math.sqrt((startY - low) / (riseY - low))
    const lower = path(...b)
      .line(...e)
      .cubic(...rise.left.at(startY), bottom + right, low, bottom, low)
      .smooth(l, riseY, l, 196)
      .smooth(...neck.right.atX(l + (b[0] - l) * 0.74), ...b)
      .close()
    return glyph(691, body.compound(upper, lower))
  })
  return { turn, figureArch: arch }
}
function crossings(thin, heavy) {
  return [heavy.left, heavy.right].flatMap((r) => [r.meet(thin.left), r.meet(thin.right)])
}
