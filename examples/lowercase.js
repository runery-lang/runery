import { Shape, portion, glyph, path, oval, rect } from '../dist/index.js'
import { polygon } from './parts.js'

export function lowercase(f, kit, joins) {
  const { branch, wedge, slash, tailY } = joins
  const { head, foot, bowl, stem } = kit
  const w = f.part('lowerStem', (p) => Math.round(p.stem * 0.885))
  const hair = f.part('lowerHair', (p) => Math.round(p.hair * 0.89))
  const lowerFoot = (x, left = 0.77, right = 0.77) => foot({ width: w(), left, right }).translate(x, 0)
  const cap = (x, y) => head({ width: w() }).translate(x, y)
  const post = (x, y) => stem({ width: w(), h: y - 25 }).translate(x, 11)
  const dot = f.part('dot', () => oval(0, 0, w() * 0.56 + 4))
  const flourish = f.part('ear', (p) =>
    path(0, 0)
      .cubic(35, 63, 80, 94, 113, 94)
      .cubic(171, 94, 168, 13, 117, 13)
      .cubic(86, 13, 75, 55, 16, -p.hair)
      .close(),
  )
  const arch = f.part('arch', (p, { span, drop = 0, second = false, followed = false }) => {
    const a = w(),
      t = hair(),
      k = p.shoulder
    const y = 392 - drop,
      x = span * 0.685,
      top = 499,
      inner = top - t - 6
    // Equal curvature at a shared horizontal tangent. The vertical distances
    // from the two far handles divided by squared near-handle lengths must match.
    const right = (span + a - x) * (0.21 + k * 0.35)
    const climb = 51 + drop * 0.4,
      fall = 76
    const left = right * Math.sqrt((top - y - climb) / fall)
    const u = span * 0.77,
      innerRight = (span - u) * (0.35 + k * 0.45)
    const start = y - 48 + (a - 83) * 0.2
    const rise = inner - start,
      q = 0.28
    const back = innerRight * Math.sqrt(((1 - q) * rise) / 66)
    // Keep both inner handles on the same side of the chord. A gentler
    // tangent at this join would force a reverse turn before the shoulder.
    const climbX = -8 + (u + 8 - back) * q * 0.96
    // Leave a margin inside the preceding stem. When the next arch meets
    // this arch, its two cut points stay clear of the curve-to-line seams.
    const startX = second
      ? Math.min(38 + drop * 0.24, -8 + (0.96 * (x - left + 8) * climb) / (top - y))
      : 38 + drop * 0.24
    const curve = [
      [-8, y],
      [startX, y + climb],
      [x - left, top],
      [x, top],
    ]
    const entry = Shape.from([second ? portion(curve, -0.09, 1) : curve], false)
    return path(...entry.start)
      .append(entry)
      .smooth(span + a, top - fall, span + a, followed ? 304 : 333)
      .line(span + a, 11)
      .line(span, 11)
      .line(span, 333)
      .cubic(span, inner - 66, u + innerRight, inner, u, inner)
      .smooth(climbX, start + q * rise, -8, start)
      .close()
  })
  for (const key of 'nhm') {
    f.glyph(key, () => {
      const a = w(),
        left = 76,
        height = key === 'h' ? 721 : 490
      const parts = [post(left, height), cap(left, height), lowerFoot(left)]
      const spans = key === 'm' ? [211, 212] : [245]
      let x = left
      for (const [i, span] of spans.entries()) {
        const width = span + (83 - a) * 0.46
        parts.push(
          arch({
            span: width,
            drop: key === 'h' ? 18 : i ? 15 : 0,
            second: i > 0,
            followed: i + 1 < spans.length,
          }).translate(x + a, 0),
        )
        x += a + width
        parts.push(lowerFoot(x, i === 0 && key === 'm' ? 0.59 : 0.72, key === 'm' ? 0.66 : 0.74))
      }
      return glyph(x + a + 72, ...parts).anchor('top', (x + a + 72) / 2, 546)
    })
  }
  f.glyph('u', () => {
    const a = w(),
      r = 395,
      t = hair()
    return glyph(
      r + a + 71,
      cap(70, 490),
      cap(r, 490),
      path(70, 474)
        .line(70, 145)
        .cubic(70, 42, 110, -10, 210, -10)
        .cubic(290, -10, 342, 56, r, 110)
        .line(r, 152)
        .cubic(333, 87, 300, t + 4, 242, t + 4)
        .cubic(183, t + 4, 70 + a, 73, 70 + a, 155)
        .line(70 + a, 474)
        .close(),
      rect(r, 24, a, 449),
      head({ width: a })
        .scale(-1, -1)
        .translate(r + a, 0),
    )
  })
  f.glyph('o', (p) =>
    glyph(527, bowl({ w: 467, h: 511, stem: w() * 1.05, hair: hair() }).translate(30, -11)).anchor(
      'top',
      264,
      546,
    ),
  )
  for (const key of 'bdpq') {
    f.glyph(key, (p) => {
      const a = w(),
        t = hair(),
        right = key === 'd' || key === 'q',
        desc = key === 'p' || key === 'q'
      const x = right ? 400 : 74,
        bottom = desc ? -213 : 0,
        height = desc ? 490 : 721
      // The round adapts to its left or right join rather than mirroring a whole letter.
      const k = p.roundness + 0.035,
        offset = right ? 9 : 0
      const body = path(0, 400)
        .cubic(52, 452, 101, 500, 171, 500)
        .cubic(171 + 181 * k, 500, 352, 251 + 249 * k, 352, 251)
        .cubic(352, 251 - 263 * k, 163 + 189 * k, -12, 163, -12)
        .cubic(100, -12, 45, 9, 0, 49 + offset)
        .line(0, 101 + offset)
        .cubic(49, 53, 78, t - 12, 141, t - 12)
        .cubic(224, t - 12, 352 - a * 1.07, 111, 352 - a * 1.07, 247)
        .cubic(352 - a * 1.07, 381, 230, 500 - t - 9, 144, 500 - t - 9)
        .cubic(79, 500 - t - 9, 47, 403, 0, 354)
        .close()
        .scale(right ? -1 : 1, 1)
        .translate(right ? x : x + a, 0)
      const parts = [body, rect(x, bottom + 18, a, height - bottom - 30)]
      if (key !== 'q') parts.push(cap(x, height))
      else parts.push(polygon([x, 394], [x + a - 17, 498], [x + a, 498], [x + a, 386]))
      if (desc) parts.push(lowerFoot(x).translate(0, bottom))
      else if (key === 'd')
        parts.push(
          head({ width: a })
            .scale(-1, -1)
            .translate(x + a, 0),
        )
      else parts.push(polygon([x, -6], [x + 16, -6], [x + a, 47], [x + a, 105], [x, 105]))
      return glyph(right ? x + a + 71 : x + a + 383, ...parts)
    })
  }
  for (const key of 'il') {
    f.glyph(key, () => {
      const a = w(),
        y = key === 'l' ? 721 : 490
      const parts = [cap(78, y), post(78, y), lowerFoot(78)]
      if (key === 'i') parts.push(dot().translate(78 + a / 2, 647))
      return glyph(156 + a, ...parts)
    })
  }
  f.glyph('j', () => {
    const a = w()
    return glyph(
      167 + a,
      cap(85, 490),
      dot().translate(85 + a / 2, 647),
      path(85, 470)
        .line(85 + a, 470)
        .line(85 + a, -37)
        .cubic(85 + a, -160, 98, -225, -2, -225)
        .cubic(-71, -225, -103, -193, -103, -155)
        .cubic(-103, -102, -26, -102, -26, -152)
        .cubic(-26, -178, -39, -202, 5, -202)
        .cubic(48, -202, 85, -156, 85, -70)
        .close(),
    )
  })
  // The terminal sits in the stem's local coordinates. A heavier stem moves
  // the complete terminal and its advance together instead of crushing its turn.
  const arm = f.part('rArm', () =>
    path(0, 393)
      .cubic(33, 431, 90, 500, 140, 500)
      .cubic(205, 500, 221, 396, 156, 396)
      .cubic(119, 396, 119, 433, 90, 433)
      .cubic(51, 433, 45, 380 - Math.max(0, hair() - 27), 0, 343 - Math.max(0, hair() - 27))
      .close(),
  )
  f.glyph('r', () => {
    const x = 76,
      a = w()
    return glyph(x + a + 220, post(x, 490), cap(x, 490), lowerFoot(x, 0.76, 1.1), arm().translate(x + a, 0))
  })
  f.glyph('f', () => {
    const a = w(),
      t = hair(),
      x = 97
    return glyph(
      326 + a * 0.23,
      lowerFoot(x, 0.86, 1.04),
      rect(20, 464 - t, 280, t * 1.26),
      path(x, 14)
        .line(x, 505)
        .cubic(x, 644, 159, 733, 290, 733)
        .cubic(361, 733, 410, 701, 410, 655)
        .cubic(410, 597, 324, 597, 324, 652)
        .cubic(324, 681, 337, 733 - t, 280, 733 - t)
        .cubic(184, 733 - t, x + a, 616, x + a, 532)
        .line(x + a, 14)
        .close(),
    )
  })
  f.glyph('t', (p) => {
    const a = w(),
      t = hair()
    return glyph(
      328,
      path(20, 466)
        .cubic(93, 486, 120, 554, 120, 630)
        .line(87 + a, 630)
        .line(87 + a, 477)
        .line(300, 477)
        .line(300, 477 - t * 1.22)
        .line(87 + a, 477 - t * 1.22)
        .line(87 + a, 127)
        .cubic(87 + a, 67, 192, 33, 234, 33)
        .cubic(264, 33, 283, 53, 302, 76)
        .line(318, 63)
        .cubic(285, 14, 250, -11, 194, -11)
        .cubic(122, -11, 87, 32, 87, 113)
        .line(87, 477 - t * 1.22)
        .line(20, 477 - t * 1.22)
        .close(),
    )
  })
  f.glyph('e', (p) => {
    const a = w(),
      t = hair(),
      k = p.roundness
    const y = 258 + (p.crossbar - 320) * 0.31
    const outer = path(34 + a, y)
      .cubic(34 + a, 106, 173, t + 1, 282, t + 1)
      .cubic(363, t + 1, 411, 77, 447, 137)
      .line(467, 126)
      .cubic(431, 40, 362, -11, 250, -11)
      .cubic(126, -11, 30, 86, 30, 235)
      .cubic(30, 235 + 265 * k, 123, 500, 255, 500)
      .cubic(383, 500, 457, 407, 457, y)
      .close()
    const inner = path(35 + a, y + t)
      .line(462 - a * 1.1, y + t)
      .cubic(462 - a * 1.1, 409, 333, 500 - t, 252, 500 - t)
      .cubic(183, 500 - t, 46 + a, 410, 35 + a, y + t)
      .close()
    return glyph(488, outer.compound(inner)).anchor('top', 240, 546)
  })
  f.glyph('c', (p) => {
    const a = w(),
      t = hair()
    return glyph(
      462,
      path(440, 127)
        .cubic(407, 44, 343, -11, 246, -11)
        .cubic(111, -11, 30, 95, 30, 239)
        .cubic(30, 384, 122, 500, 263, 500)
        .cubic(356, 500, 429, 452, 429, 390)
        .cubic(429, 317, 328, 317, 328, 382)
        .cubic(328, 426, 365, 500 - t, 266, 500 - t)
        .cubic(173, 500 - t, 30 + a * 1.1, 372, 30 + a * 1.1, 254)
        .cubic(30 + a * 1.1, 119, 177, t + 2, 270, t + 2)
        .cubic(341, t + 2, 385, 72, 421, 137)
        .close(),
    )
  })
  f.glyph('a', () => {
    const a = w(),
      t = hair(),
      x = 395 - a
    const cx = 235,
      top = 500 - t
    const q = (top - 392) * 0.41,
      early = 171 - 92 * (q / 67) ** 2,
      rise = (top - 365) * 0.73
    const cap = cx + 0.85 * (cx - early) * Math.sqrt((top - 365 - rise) / (top - 392 - q))
    const outer = path(79, 384)
      .cubic(79, 452, 163, 500, 244, 500)
      .cubic(347, 500, 395, 454, 395, 349)
      .line(395, 93)
      .cubic(395, 38, 423, 26, 462, 62)
      .line(473, 49)
      .cubic(420, -31, 332, -28, x + 3, 66)
      .cubic(264, 13, 215, -11, 154, -11)
      .cubic(82, -11, 31, 31, 31, 101)
      .cubic(31, 199, 132, 241, x, 300)
      .line(x, 365)
      .cubic(x, 365 + rise, cap, top, cx, top)
      .smooth(171, 392 + q, 171, 392, cx - early)
      .cubic(171, 325, 79, 325, 79, 384)
      .close()
    // The eye widens toward the upper right. Recompute both sides of
    // the bottom turn from the room left by each stem.
    const left = 32 + a,
      low = t + 11
    const up = (113 - low) * 0.53,
      below = 113 - up,
      corner = x - 1.02 * (93 - below)
    const center = 190 + (a - 83) * 0.52
    const length = center - left,
      next = left + length * 0.4,
      prev = left + length * 0.4 * 1.15 ** 2
    const inner = path(x, 274)
      .cubic(prev, 219, left, 113 + up * 1.15, left, 113)
      .smooth(next, low, center, low)
      .smooth(corner, below, x, 93)
      .close()
    return glyph(488, outer.compound(inner)).anchor('top', 235, 546)
  })
  f.glyph('s', () => {
    const d = w() - 83,
      t = hair()
    const left = 100 + d * 0.46,
      top = 394 + d * 0.43,
      right = 316 - d * 0.56,
      low = 99 - d * 0.43
    const before = Math.max(t - 11 + 3, low - (152 - d * 0.56 - low) * Math.sqrt((right - 267) / (right - 273)))
    return glyph(
      405,
      path(336, 472)
        .line(350, 494)
        .line(364, 494)
        .line(368, 344)
        .line(349, 344)
        .cubic(321, 443, 272, 500 - t, 206, 500 - t)
        .cubic(147 + d * 0.37, 500 - t, left, 441 + d * 0.36, left, top)
        .smooth(152, 323 + d * 0.48, 225, 294 + d * 0.46)
        .cubic(323, 255 + d * 0.52, 376, 215, 376, 137)
        .cubic(376, 50, 303, -11, 202, -11)
        .cubic(156, -11, 107, 6, 76, 17)
        .line(56, -3)
        .line(42, -3)
        .line(36, 158)
        .line(56, 158)
        .cubic(80, 64, 128, t - 11, 206, t - 11)
        .cubic(267, t - 11, right, before, right, low)
        .smooth(273, 176 - d * 0.43, 181, 213 - d * 0.46)
        .cubic(93, 248 - d * 0.46, 43, 290, 43, 363)
        .cubic(43, 441, 110, 500, 205, 500)
        .cubic(254, 500, 306, 481, 336, 472)
        .close(),
    )
  })
  f.glyph('g', (p) => {
    const a = w(),
      t = hair()
    const ring = bowl({ w: 375, h: 323, stem: a * 0.96, hair: t * 0.94 }).translate(48, 177)
    const loop = path(132, 40)
      .cubic(24, 55, 26, 155, 149, 205)
      .line(177, 190)
      .cubic(98, 156, 83, 103, 174, 100)
      .line(326, 95)
      .cubic(443, 91, 486, 41, 486, -27)
      .cubic(486, -146, 364, -226, 228, -226)
      .cubic(111, -226, 18, -187, 18, -106)
      .cubic(18, -45, 73, 9, 132, 40)
      .close()
    const hole = path(161, 29)
      .cubic(113, -20, 86, -38, 86, -90)
      .cubic(86, -159, 147, -226 + t, 238, -226 + t)
      .cubic(340, -226 + t, 427, -143, 427, -61)
      .cubic(427, 13, 358, 21, 302, 23)
      .close()
    return glyph(512, ring, loop.compound(hole), flourish().translate(368, 428))
  })
  f.glyph('k', () =>
    glyph(
      521,
      post(75, 721),
      cap(75, 721),
      lowerFoot(75),
      branch({ x: 75 + w(), height: 489, upper: 393, lower: 409, width: w() * 0.95, hair: hair() * 1.11 }),
    ),
  )
  f.glyph('v', () =>
    glyph(498, wedge({ l: 91, r: 423, tip: 244, height: 489, width: w(), hair: hair() * 1.17 })),
  )
  f.glyph('y', () => glyph(498, tailY({ x: 278, l: 91, r: 423, w: w(), t: hair() * 1.17 })))
  f.glyph('w', () => {
    const args = { height: 489, width: w() * 0.92, hair: hair() * 1.09 }
    return glyph(738, joins.doubleV({ ...args, l: 89, center: 358, r: 663, a: 221, b: 487 }))
  })
  f.glyph('x', () =>
    glyph(
      512,
      slash({ x0: 414, x1: 98, h: 489, w: w() * 0.93, left: 0.64, right: 0.64 }),
      slash({ x0: 95, x1: 418, h: 489, w: hair() * 1.17, left: 0.94, right: 0.94 }),
    ),
  )
  f.glyph('z', () => {
    const a = w(),
      t = hair()
    return glyph(
      432,
      path(35, 0)
        .line(35, t * 0.7)
        .line(393 - a, 489 - t)
        .line(150, 489 - t)
        .cubic(88, 489 - t, 78, 441 - t * 0.55, 62, 345)
        .line(43, 345)
        .line(51, 489)
        .line(393, 489)
        .line(393, 489 - t * 0.7)
        .line(35 + a, t)
        .line(298, t)
        .cubic(357, t, 370, 59 + t * 0.64, 383, 150)
        .line(402, 150)
        .line(393, 0)
        .close(),
    )
  })
  return { arch }
}
