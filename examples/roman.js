import {
  band,
  Shape,
  crosscuts,
  split,
  clearance,
  graft,
  family,
  glyph,
  path,
  rect,
} from '../dist/index.js'
import { romanControls, romanParts, diagonal as diag } from './parts.js'
import { joinery } from './joinery.js'
import { lowercase } from './lowercase.js'
import { figures } from './figures.js'

// Shared construction for the serif foundations.
export function makeRoman(style = 'Roman') {
  const f = family(style, romanControls)
  const kit = romanParts(f)
  const { foot, stem, bowl, acute } = kit
  const joins = joinery(f, kit)
  const { column, wedge, slash, branch, forkY } = joins
  const cap = 700
  const base = (x, w, l = 1, r = 1, thickness = 0) =>
    foot({ width: w, left: l, right: r, thickness }).translate(x, 0)
  const top = (x, w, l = 1, r = 1, thickness = 0, both = false) =>
    foot({ width: w, left: l, right: r, thickness, both }).scale(1, -1).translate(x, cap)
  // The bar of I stays at a fixed reach while H follows the family.
  const lockedFoot = foot.with({ reach: 76 })
  const shaft = (x, w, h = cap) => stem({ width: w, h: h - 22 }).translate(x, 11)
  const pillar = (x, w, l = 1, r = 1) => [column({ x, w, left: l, right: r })]
  f.glyph(' ', () => glyph(244))
  f.glyph('I', ({ stem: w }) => {
    const x = 108,
      b = lockedFoot({ width: w })
    return glyph(2 * x + w, b.translate(x, 0), shaft(x, w), b.scale(1, -1).translate(x, cap)).anchor(
      'top',
      x + w / 2,
      752,
    )
  })
  f.glyph('H', ({ stem: w, hair: t, crossbar: y }) => {
    const l = 96,
      r = 596 - w
    return glyph(692, ...pillar(l, w, 1, 0.93), ...pillar(r, w, 0.93, 1), rect(l + w / 2, y, r - l, t * 1.22))
  })
  f.glyph('O', ({ stem: w }) =>
    glyph(721, bowl({ w: 641, h: 724, stem: w * 1.06 }).translate(40, -12)).anchor('top', 360, 751),
  )
  f.glyph('Q', (p) => {
    const a = p.stem,
      entry = 76 + p.hair * 0.86,
      extra = Math.max(0, p.hair - 28)
    return glyph(
      726,
      graft(
        f.get('O').layers[0],
        path(268, entry)
          .cubic(415, entry + 6, 441, -105 + a * 0.5, 648, -82 + a * 0.25)
          .line(649, -98 + a * 0.25)
          .cubic(453, -135 - a * 0.28, 410, entry - 14 - extra, 279, entry - 21 - extra * 0.62)
          .close(),
      ),
    )
  })
  // A terminal can be placed on the baseline or rotated along a crossbar.
  const spur = f.part('spur', (p, { h = 152, w = 102 }) => {
    const t = p.hair,
      available = w + 8 - t * 0.7
    // Both handles respond to the space left after subtracting the lip.
    return path(0, 0)
      .line(w, 0)
      .line(w + 8, h)
      .line(available, h)
      .cubic(available * 0.96, t + (h - t) * 0.16, available * 0.45, t, 0, t)
      .close()
  })
  const middle = f.part('beak', (p) => {
    const t = p.hair
    return path(0, 0)
      .cubic(66, 0, 83, -19, 90, -87)
      .line(90 + t * 0.8, -87)
      .line(90 + t * 0.8, 87 + t)
      .line(90, 87 + t)
      .cubic(83, 19 + t, 66, t, 0, t)
      .close()
  })
  for (const key of 'EFL') {
    f.glyph(key, (p) => {
      const { stem: w, hair: t } = p,
        y = key === 'L' ? 0 : p.crossbar
      const W = key === 'L' ? 568 : key === 'F' ? 541 : 567,
        x = 93
      const layers = [shaft(x, w)]
      if (key !== 'F')
        layers.push(
          base(x, w, 1, 0.63, t),
          rect(x + w * 0.44, 0, W - 130 - x - w * 0.44, t),
          spur({ h: 171, w: 104 }).translate(W - 142, 0),
        )
      else layers.push(base(x, w, 1, 1.28))
      if (key !== 'L') {
        const r = W - 168
        layers.push(
          top(x, w, 1, 0.7, t),
          rect(x + w * 0.44, 700 - t, W - 142 - x - w * 0.44, t),
          spur()
            .scale(1, -1)
            .translate(W - 157, 700),
          rect(x + w * 0.56, y + 7, r - 78 - x - w * 0.56, t),
          middle().translate(r - 92, y + 7),
        )
      } else layers.push(top(x, w, 1, 1.15))
      return glyph(W, ...layers)
    })
  }
  f.glyph('T', ({ stem: w, hair: t }) =>
    glyph(
      628,
      rect(46, 700 - t, 536, t),
      spur({ h: 174 }).scale(-1, -1).translate(147, 700),
      spur({ h: 174 }).scale(1, -1).translate(481, 700),
      shaft(314 - w / 2, w),
      top(314 - w / 2, w, 1, 1, t, true),
      base(314 - w / 2, w, 1.21, 1.21),
    ),
  )
  const bowlPost = (p, both = true) => [
    shaft(94, p.stem),
    top(94, p.stem, 1, 0.6, p.hair),
    base(94, p.stem, 1, both ? 0.6 : 0.89, both ? p.hair : 0),
  ]
  f.glyph('D', (p) => {
    const { stem: w, hair: t } = p
    const x = 94,
      l = x + w * 0.66
    const k = p.roundness
    const arc = path(l, 700)
      .line(310, 700)
      .cubic(310 + 370 * k, 700, 678, 350 + 350 * k, 678, 350)
      .cubic(678, 350 - 350 * k, 310 + 370 * k, 0, 310, 0)
      .line(l, 0)
      .line(l, t)
      .line(302, t)
      .cubic(
        302 + (365 - w) * (k + 0.025),
        t,
        678 - w * 1.08,
        350 - (350 - t) * (k + 0.03),
        678 - w * 1.08,
        350,
      )
      .cubic(678 - w * 1.08, 350 + (350 - t) * (k + 0.03), 302 + (365 - w) * (k + 0.025), 700 - t, 302, 700 - t)
      .line(l, 700 - t)
      .close()
    return glyph(722, ...bowlPost(p), arc)
  })
  const loop = f.part('loop', (p, { right, high, low, join = 298 }) => {
    const { stem: w, hair: t } = p
    const m = (high + low) / 2,
      r = (high - low) / 2,
      k = p.roundness + 0.09,
      l = 94 + w * 0.6
    const to = right - w * 1.02
    return path(l, high)
      .line(join, high)
      .cubic(join + (right - join) * k, high, right, m + r * k, right, m)
      .cubic(right, m - r * k, join + (right - join) * k, low, join, low)
      .line(l, low)
      .line(l, low + t)
      .line(join - 6, low + t)
      .cubic(join - 6 + (to - join + 6) * k, low + t, to, m - (r - t) * k, to, m)
      .cubic(to, m + (r - t) * k, join - 6 + (to - join + 6) * k, high - t, join - 6, high - t)
      .line(l, high - t)
      .close()
  })
  f.glyph('B', (p) =>
    glyph(
      624,
      ...bowlPost(p),
      loop({ right: 535, high: 700, low: 342 }),
      loop({ right: 574, high: 342 + p.hair, low: 0, join: 305 }),
    ),
  )
  f.glyph('P', (p) =>
    glyph(
      583,
      base(94, p.stem, 1, 1.23),
      shaft(94, p.stem),
      top(94, p.stem, 1, 0.65, p.hair),
      loop({ right: 552, high: 700, low: 307 }),
    ),
  )
  // Carve a leg directly into the outer bowl. The straight run is measured
  // normal to its direction, so it stays in the same weight class as the stem.
  const cutBowl = f.part('bowlWithLeg', (p) => {
    const w = p.stem,
      level = 334,
      seat = 344 + (w - 94) * 0.26,
      land = 554 - (w - 94) * 0.31
    const leg = band([seat, level], [land, 0], 0.975 * w)
    const L = (y) => leg.left.at(y)[0],
      R = (y) => leg.right.at(y)[0]
    const bowl = loop({ right: 554, high: 700, low: level })
    const es = bowl.contours[0].edges
    const hits = crosscuts(es[2], [leg.right.at(70), leg.right.at(430)])
    if (hits.length !== 1) throw Error('The right leg must enter the underside of the bowl once')
    const rim = split(es[2], hits[0].t)[0]
    const lip = kit.lip(),
      tip = R(lip) + 0.86 * p.reach
    const start = Math.min(291, L(level) - 41),
      baseX = R(0) - 0.17 * w
    const bend = level - 49,
      handle = bend + 49 * 0.64
    const tail = path(...rim.at(-1))
      .line(R(94), 94)
      .cubic(R(54), 54, tip - (tip - R(lip)) * 0.58, lip, tip, lip)
      .line(tip, 0)
      .line(baseX, 0)
      .cubic(baseX - w * 0.82, 0, L(35), 35, L(94), 94)
      .line(L(bend), bend)
      .cubic(L(handle), handle, start + 0.62 * (L(level) - start), level, start, level)
      .line(...es[3].at(-1))
      .open()
    return Shape.from([es[0], es[1], rim, ...tail.contours[0].edges, ...es.slice(4)], true)
  })
  f.glyph('R', (p) => glyph(666, ...bowlPost(p, false), cutBowl()))
  const cBowl = f.part('openBowl', (p, { bar = false }) => {
    const w = p.stem,
      t = p.hair,
      k = p.roundness
    const outline = path(591, 674)
      .line(615, 704)
      .line(634, 704)
      .line(639, 480)
      .line(616, 480)
      .cubic(578, 620, 507, 712 - t, 381, 712 - t)
      .cubic(
        381 - (341 - w) * (k + 0.045),
        712 - t,
        40 + w * 1.08,
        350 + (362 - t) * (k + 0.055),
        40 + w * 1.08,
        350,
      )
      .cubic(40 + w * 1.08, 350 - (362 - t) * (k + 0.055), 381 - (341 - w) * (k + 0.045), t - 12, 381, t - 12)
    if (bar) {
      const x = 642 - w
      outline
        .cubic(455, t - 12, x - 34, 31, x, 72)
        .line(x, 210)
        .line(642, 210)
        .line(642, 48)
        .cubic(565, 22, 469, -12, 370, -12)
    } else
      outline
        .cubic(502, t - 12, 588, 72, 631, 207)
        .line(655, 198)
        .cubic(618, 58, 521, -12, 370, -12)
    return outline
      .cubic(184, -12, 40, 126, 40, 346)
      .cubic(40, 560, 189, 712, 376, 712)
      .cubic(484, 712, 539, 687, 591, 674)
      .close()
  })
  f.glyph('C', () => glyph(693, cBowl()))
  f.glyph('G', (p) => {
    const x = 642 - p.stem
    const barStart = Math.min(450, x - 0.82 * p.reach - 6)
    return glyph(
      727,
      cBowl({ bar: true }),
      rect(x, 180, p.stem, 85),
      rect(barStart, 253, 705 - barStart, p.hair),
      foot({ left: 0.82, right: 0.58, thickness: p.hair })
        .scale(1, -1)
        .translate(x, 253 + p.hair),
    )
  })
  f.glyph('J', (p) =>
    glyph(
      408,
      top(210, p.stem, 1.17, 1),
      path(210, 690)
        .line(210 + p.stem, 690)
        .line(210 + p.stem, 183)
        .cubic(210 + p.stem, 61, 233, -13, 129, -13)
        .cubic(53, -13, 9, 26, 9, 75)
        .cubic(9, 142, 99, 143, 99, 81)
        .cubic(99, 53, 78, 17, 135, 17)
        .cubic(192, 17, 210, 60, 210, 147)
        .close(),
    ),
  )
  f.glyph('A', (p) => {
    const y = p.crossbar * 0.64
    return glyph(
      654,
      wedge({ l: 86, r: 545, tip: 326, height: 700, width: p.stem, hair: p.hair * 1.17, invert: true }),
      rect(86 + ((326 - 86) * y) / 700, y, 459 * (1 - y / 700), p.hair * 1.15),
    ).anchor('top', 326, 752)
  })
  f.glyph('V', (p) =>
    glyph(660, wedge({ l: 109, r: 577, tip: 326, height: 700, width: p.stem, hair: p.hair * 1.18 })),
  )
  f.glyph('W', (p) => {
    const args = { height: 700, width: p.stem * 0.92, hair: p.hair * 1.1 }
    return glyph(946, joins.doubleV({ ...args, l: 104, center: 465, r: 863, a: 276, b: 642 }))
  })
  f.glyph('Y', (p) => glyph(647, forkY({ height: 700, x: 320, l: 113, r: 569, w: p.stem, t: p.hair * 1.19 })))
  f.glyph('U', (p) => {
    const w = p.stem,
      t = p.hair * 1.33
    return glyph(
      696,
      top(91, w),
      top(575, t, 1.22, 1),
      path(91, 690)
        .line(91, 245)
        .cubic(91, 59, 185, -12, 355, -12)
        .cubic(520, -12, 575 + t, 74, 575 + t, 248)
        .line(575 + t, 690)
        .line(575, 690)
        .line(575, 246)
        .cubic(575, 100, 506, 24, 379, 24)
        .cubic(247, 24, 91 + w, 96, 91 + w, 245)
        .line(91 + w, 690)
        .close(),
    )
  })
  f.glyph('N', () => glyph(710, joins.shoulders({ double: false })))
  f.glyph('M', () => glyph(844, joins.shoulders({ double: true })))
  f.glyph('K', (p) =>
    glyph(
      680,
      column({ x: 91, w: p.stem }),
      branch({
        x: 91 + p.stem,
        height: 700,
        upper: 526,
        lower: 538,
        width: p.stem * 0.97,
        hair: p.hair * 1.12,
      }),
    ),
  )
  f.glyph('X', (p) =>
    glyph(
      670,
      slash({ x0: 553, x1: 115, h: 700, w: p.stem, left: 0.75, right: 0.75 }),
      slash({ x0: 106, x1: 562, h: 700, w: p.hair * 1.19, left: 1.05, right: 1.05 }),
    ),
  )
  f.glyph('Z', (p) => {
    const t = p.hair,
      w = p.stem * 1.21
    return glyph(
      601,
      rect(70, 700 - t, 488, t),
      rect(40, 0, 480, t),
      spur().scale(-1, -1).translate(171, 700),
      spur({ h: 178 }).translate(452, 0),
      diag(558 - w / 2, 700, 40 + w / 2, 0, w),
    )
  })
  // Free cubic outline. The inner and outer spine have independent controls.
  f.glyph('S', (p) => {
    const w = p.stem - 94,
      t = p.hair
    return glyph(
      548,
      path(457, 672)
        .line(477, 702)
        .line(494, 702)
        .line(499, 504)
        .line(477, 504)
        .cubic(450, 624, 380, 712 - t, 270, 712 - t)
        .cubic(187, 712 - t, 127 + w * 0.4, 642, 127 + w * 0.4, 573 + w * 0.45)
        .cubic(127 + w * 0.4, 497 + w * 0.58, 190, 465 + w * 0.57, 301, 421 + w * 0.5)
        .cubic(447, 363 + w * 0.5, 510 + w * 0.16, 301, 510 + w * 0.16, 191)
        .cubic(510 + w * 0.16, 70, 408, -12, 272, -12)
        .cubic(194, -12, 124, 15, 83, 31)
        .line(60, 1)
        .line(42, 1)
        .line(35, 226)
        .line(57, 226)
        .cubic(85, 97, 163, t - 12, 275, t - 12)
        .cubic(372, t - 12, 432 - w * 0.5, 71, 432 - w * 0.5, 151 - w * 0.47)
        .cubic(432 - w * 0.5, 224 - w * 0.5, 382, 264 - w * 0.55, 248, 316 - w * 0.5)
        .cubic(113, 369 - w * 0.5, 54 - w * 0.2, 429, 54 - w * 0.2, 532)
        .cubic(54 - w * 0.2, 628, 142, 712, 265, 712)
        .cubic(343, 712, 410, 688, 457, 672)
        .close(),
    )
  })
  const lower = lowercase(f, kit, joins)
  const { turn, figureArch } = figures(f, kit)
  for (const [key, parent] of [
    ['Á', 'A'],
    ['Ó', 'O'],
    ['Í', 'I'],
    ['ó', 'o'],
    ['á', 'a'],
    ['é', 'e'],
    ['ń', 'n'],
  ]) {
    f.glyph(key, () => {
      const g = f.get(parent)
      return glyph(g.advance, ...g.layers, acute().place('base', g.get('top')))
    })
  }
  for (const [pair, k] of Object.entries({
    AV: -74,
    VA: -68,
    TA: -58,
    AT: -54,
    To: -53,
    Te: -52,
    Ta: -54,
    Ty: -46,
    Tu: -38,
    Tr: -45,
    Ti: -18,
    Yo: -55,
    YA: -60,
    AW: -63,
    WA: -46,
    Wo: -40,
    Vo: -46,
    Ve: -40,
    Va: -52,
    We: -34,
    Wy: -29,
    Wa: -33,
    LT: -52,
    LV: -61,
    LA: 18,
    LY: -68,
    PA: -40,
    FA: -35,
    Fo: -28,
    Fe: -28,
    Fa: -28,
    Ro: -17,
    RA: 4,
    ry: -9,
    rv: -8,
    rt: 6,
    oo: -4,
    oa: -5,
    oe: -5,
    ol: -5,
    of: -6,
    fi: 49,
    fl: 112,
    ff: 98,
    fo: -5,
    ea: -4,
    ov: -11,
    ow: -9,
    or: -4,
    ox: -7,
    ke: -12,
    ko: -12,
    va: -13,
    ve: -14,
    vo: -14,
    wa: -13,
    we: -12,
    wo: -13,
    ya: -14,
    yo: -14,
    ye: -14,
  })) {
    f.kern(pair[0], pair[1], k)
  }
  f.spacing(clearance(16))
  return { font: f, ...kit, ...lower, spur, turn, figureArch }
}
