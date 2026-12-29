import { flag as makeFlag } from './flag.mjs'
import { fitCounterPost } from './editorial-cap-brackets.mjs'
import { section } from '../dist/index.js'
// All dimensions below are native design units with the canonical baselines.
// Changing a rail moves the controls on both sides with the same support.
const clamp = (t) => Math.min(1, Math.max(0, t))
const remap = (x, a, b, c, d) => x + (c - a) + clamp((x - a) / (b - a)) * (d - b - (c - a))
const knots = (x, pts) => {
  if (x < pts[0][0]) return x + pts[0][1] - pts[0][0]
  for (let i = 1; i < pts.length; i++) {
    const [a, c] = pts[i - 1],
      [b, d] = pts[i]
    if (x <= b) return c + ((x - a) * (d - c)) / (b - a)
  }
  return x + pts.at(-1)[1] - pts.at(-1)[0]
}
const map = (s, X = (x) => x, Y = (y) => y) => s.map(([x, y]) => [X(x, y), Y(y, x)])

export function skeletons(k, p) {
  const { D, H, V, O, post, end, stem, rect, band, path, lowAngles: a, lip, rise } = k
  const { stem: w, hair, roundness: r, shoulder: sh } = p
  const scale = w / 112,
    weight = 94 * scale,
    thin = hair / 16,
    reach = p.reach / 74
  const changed = w !== 112 || hair !== 16
  const plate =
    p.lip !== 15 || p.bracket !== 25 || p.tension !== 0.81 || p.serifStyle !== 'bracketed' || p.reach !== 74

  const bottomCross = 'BDEÆŒÐL',
    topCross = 'BDEÆŒÐFPRT'
  const endings = (key, s, x, width, span = width * scale, origin = x) => {
    const right = x + width
    const top = key && topCross.includes(key),
      bottom = key && bottomCross.includes(key)
    return s.map(([u, v]) => {
      let to = remap(u, x, right, origin, origin + span)
      // The shoulder facing a neighbouring arm stops before the spur.
      if (((key === 'T' && v > 530) || key === 'Œ') && u < x) to = origin + (u - x) * 0.65
      if (key === 'T' && v > 530 && u > right) to = origin + span + (u - right) * 0.65
      const socket = key === 'T' || u >= right - 1e-4 || (key === 'Œ' && u <= x + 1e-4)
      // A very shallow lip can sit below the control points of the cup.
      const rim = p.cup > 0 && Math.abs(Math.min(v, 700 - v) - (4 * p.cup) / 3) < 1e-5
      if (socket && !rim && (plate || changed)) {
        // A bracket tucked into a bowl has less room to rise than one
        // facing the margin. Keep the interior rail horizontal throughout.
        const ease = rise > 25 ? (25 + 0.23 * (rise - 25)) / rise : 1
        if (top && v > 530 && v <= 700 - lip + 0.001) return [to, 684 - (700 - lip - v) * ease]
        if (bottom && v < 170 && v >= lip - 0.001) return [to, 16 + (v - lip) * ease]
      }
      return [to, v]
    })
  }
  const staff = (s, left = 0) => endings('', s, left, 94, weight)
  // The upper beak (and its inverted foot on u/d) takes the same lip
  // as the free serif. It joins a post 72 units below the top. Reserve
  // eight units of straight stem so a heavy slab cannot clip the bracket.
  const head = makeFlag(weight, 61 * reach, { lip, rise: Math.min(29, 47 - lip), depth: 98 }).path
  const flag = (s, left = 0, invert = false) =>
    invert ? head.scale(-1, -1).translate(left + weight, s.bounds.bottom) : head.translate(left, s.bounds.top)
  const arch = (s, dx, step) =>
    map(
      s,
      (x) =>
        dx +
        knots(x - dx, [
          [0, 0],
          [94, weight],
          [step - 72, step - 72 + (sh - 1) * 60],
          [step, step],
          [step + 94, step + weight],
        ]),
    )
  // The shared entry of b, q and the open a/g keeps the same attack
  // angle as the post gains weight. Stretch the back of the turn instead.
  const toe = (s, invert = false) =>
    map(s, (x) => {
      const u = invert ? 94 - x : x
      const shift = u === 44 ? 14 * scale + 30 : u * scale
      return invert ? weight - shift : shift
    })
  const belly = (s, mirror) =>
    map(s, (x) => {
      const u = mirror ? 94 - x : x
      const q = knots(u, [
        [0, 0],
        [94, weight],
        [230, 230],
        [343, 444 - 101 * scale],
        [444, 444],
      ])
      return mirror ? weight - q : q
    })
  const loop = (s) => {
    const es = s.contours[0].edges
    const lo = es[0][0][1],
      hi = es[3][0][1],
      mid = (lo + hi) / 2
    const x = es[0][1][0],
      edge = es[1].at(-1)[0]
    const inner = es[6].at(-1)[0],
      right = edge - (edge - inner) * scale
    const t = 16
    const outer = (es[1][1][0] - x) / (edge - x)
    const innerT = (es[6][1][0] - x + 4) / (inner - x + 4)
    // Full loop handles are already longer than those of a round O. Give
    // them less gain, so the outer return stays rounded at display cuts.
    const full = outer * Math.pow(r, outer > 0.6 ? 0.28 : 0.8)
    const q = (Math.abs(innerT - 0.644) < 0.001 ? 0.58 : innerT) * Math.sqrt(r)
    return D(
      [56, lo],
      [x, lo],
      H(edge, mid, full),
      V(x, hi, full),
      [56, hi],
      [56, hi - t],
      [x - 4, hi - t],
      H(right, mid, q),
      V(x - 4, lo + t, q),
      [56, lo + t],
    )
  }
  const yShape = () => {
    const l = band([83, 470 - lip], [243, 0], 92 * scale),
      t = band([415, 470 - lip], [203, 0], 18 * thin)
    const cap = (b, u, v) => a.terminal({ reach: 57, bracket: 25 }, b, 470, true, u, v)
    const left = cap(l, 0.76, 0.81),
      right = cap(t, 1.08, 0.85)
    const u = t.right.at(-52),
      v = t.left.at(-52)
    // A deep descender carries the curl farther down the ray. Move the
    // ball along that slope to keep its entrance from pinching the tail.
    const stretch = Math.max(0, p.descender - 220)
    const follow = t.left.at(-201)[0] - t.left.at(-201 - stretch)[0]
    const d = Math.max((p.tailLength - 1) * 48, 90 - t.left.at(-201)[0]) + follow
    const b = 47.5 * (0.55 + 0.45 * scale)
    const outer = Math.min(123 - d, t.right.at(-219)[0] - 7)
    const inner = Math.min(109 - d, t.left.at(-201)[0] - 6)
    const outerY = -219 + 30 * ((outer - 49 + d) / 48) ** 2
    const innerY = -201 + 5 * ((inner - 57 + d) / 13) ** 2
    // Blend the hand-drawn return into the fitted return as the tail,
    // weight and lip move. A bracket-only change leaves the curl alone.
    const displacement = Math.hypot(
      (p.descender - 220) / 27,
      (p.tailLength - 1) / 0.18,
      (p.stem - 112) / 18,
      (p.hair - 16) / 9,
      (lip - 15) / 11,
    )
    const phase = clamp(displacement)
    const gain = phase * phase * (3 - 2 * phase)
    const move = (from, to) => from + gain * (to - from)
    const entry = (x, y, point) => [move(x, point[0]), move(y, point[1])]
    return path(...left.start)
      .append(left)
      .line(...l.right.meet(t.left))
      .line(...right.start)
      .append(right)
      .line(...u)
      .cubic(...entry(u[0] - 51, -161, t.right.at(outerY)), move(123 - d, outer), -219, 49 - d, -219)
      .cubic(move(-3, 1) - d, -219, 7.5 - b - d, -189, 7.5 - b - d, -145)
      .cubic(7.5 - b - d, -114, -20 - d, -95, 8 - d, -95)
      .cubic(36 - d, -95, 7.5 + b - d, -115, 7.5 + b - d, -140)
      .cubic(7.5 + b - d, -165, 35 - d, -174, 35 - d, -188)
      .cubic(35 - d, -196, 44 - d, -201, 57 - d, -201)
      .cubic(move(109 - d, inner), -201, ...entry(v[0] - 40, -138, t.left.at(innerY)), ...v)
      .line(...l.left.meet(t.left))
      .close()
  }
  const data = {}
  return (key, ink) => {
    const layers = [ink].flat()
    const forms =
      (p.aForm === 'single' && 'aqd'.includes(key)) || (p.gForm === 'single' && 'gqj'.includes(key))
    const targeting =
      forms ||
      (sh !== 1 && 'nhmu'.includes(key)) ||
      (p.legForm === 'straight' && key === 'R') ||
      (p.tailLength !== 1 && 'QRy'.includes(key)) ||
      (p.descender !== 220 && key === 'y') ||
      (p.crossbar !== 318 && 'HAÆ'.includes(key)) ||
      (r !== 1 && 'BÐDPRÞ'.includes(key))
    if (!changed && !plate && !targeting) return ink
    const [s, b, c, d, e, f, , h] = layers
    const stash = (v) => {
      data[key] = v
      return v
    }
    if (key === 'H')
      return [endings(key, s, 0, 112), endings(key, b, 402, 112), rect(58, p.crossbar, 402, 17 * thin)]
    if (key === 'I') return endings(key, s, 0, 112)
    if ('EFÆŒLT'.includes(key)) {
      const left = { Æ: 366, Œ: 389, T: 241 }[key] ?? 0
      const head = endings(key, s, left, 112)
      const out = [head, ...layers.slice(1)]
      if (key === 'Œ')
        out[7] = map(h, (x) =>
          knots(x, [
            [0, 0],
            [122, 122 * scale],
            [313, 313],
          ]),
        )
      if (key === 'Æ') {
        const dy = (p.crossbar - 318) * 0.4
        out[8] = rect(127 + dy * 0.5, 208 + dy, 286, 16)
      }
      return out
    }
    if ('DBPRÐÞ'.includes(key)) {
      const out = [endings(key, s, 0, 112), scale === 1 && r === 1 ? b : loop(b)]
      if (key === 'B') out.push(scale === 1 && r === 1 ? c : loop(c))
      if (key !== 'Þ') out[0] = fitCounterPost(out[0], w, out[1], bottomCross.includes(key) && (out[2] ?? out[1]))
      if (key === 'Ð') out.push(rect(-86, 326, 310, 19))
      if (key === 'R') {
        const leg =
          p.legForm === 'straight'
            ? stem([487, 0], [242, 346], w * 0.92, { bottom: end(55, 68) })
            : map(c, (x, y) => {
                // The outside turn starts at the knee. Lengthen the free
                // exit, leaving the arc into the leg on its original angle.
                const advance = 126 * (p.tailLength - 1)
                const travel = clamp((x - 445) / 11)
                const ease = y === 18 && x === 456 ? 0.56 : y === 18 && x === 509 ? 0.18 : 0
                return x + travel * advance - ease * Math.max(0, advance)
              })
        out.push(leg)
      }
      return out
    }
    if (key === 'Q') {
      // Give the entry room inside the actual counter at bold and round settings.
      const hole = section(s, [0, 78]).ink[0][1]
      const offset = Math.max(0, hole + 17 - 193)
      return [
        s,
        map(b, (x) => x + offset * clamp((304 - x) / 90) + Math.max(0, x - 299) * (p.tailLength - 1)),
      ]
    }
    if (key === 'K') return [endings('', s, 0, 112), b]
    if (key === 'A') {
      // Intersect the full bar thickness with the sides, including the narrow
      // entry of a light A when the crossbar moves up.
      const y = 210 + (p.crossbar - 318) * 0.65,
        t = 17 * thin
      const low = section(s, [0, y]).ink,
        high = section(s, [0, y + t]).ink
      const l = Math.max(low[0][0], high[0][0]) + 2
      const u = Math.min(low.at(-1)[1], high.at(-1)[1]) - 2
      return [s, rect(l, y, u - l, t)]
    }
    if (key === 'U') {
      const hairW = 20 * thin
      return [
        endings('', s, 0, 112),
        // Keep the wide hairline serif. A flare or bevel already has
        // a long approach, so match the depth of the full-weight post.
        p.serifStyle === 'flare' || p.serifStyle === 'wedge'
          ? post(468, hairW, 314, 700, undefined, end(106, 91))
          : endings('', b, 468, 20, hairW),
        map(c, (x) =>
          knots(x, [
            [0, 0],
            [112, w],
            [280, 280],
            [468, 468],
            [488, 468 + hairW],
          ]),
        ),
      ]
    }
    if (key === 'G' || key === 'C') {
      const outer = map(s, (x) =>
        knots(x, [
          [0, 0],
          [123, 123 * scale],
          [322, 322],
          [458, 458],
          [570, 458 + w],
        ]),
      )
      if (key === 'C') return outer
      const postG = post(458, w, 162, 270, undefined, { ...end(45.6, 33.3), lip: 16, cup: 0 })
      const capG = rect(458 - 89 * reach, 254, w + 154 * reach, 16)
      return [outer, postG, capG]
    }
    if ('nhm'.includes(key)) {
      const step = key === 'm' ? 282 : 294
      const body = [staff(s), flag(b), arch(c, 0, step), staff(d, step)]
      if (key === 'm') body.push(arch(e, step, step), staff(f, step * 2))
      return body
    }
    if (key === 'u')
      return [
        flag(s),
        flag(b, 294),
        staff(c, 294),
        flag(d, 294, true),
        map(e, (x) =>
          knots(x, [
            [0, 0],
            [94, weight],
            [166, 166 - (sh - 1) * 60],
            [294, 294],
          ]),
        ),
      ]
    if (key === 'e' || key === 'c' || key === 'œ' || key === 'æ') {
      const curve = (shape, x0) =>
        map(shape, (x) => {
          const t = x - x0
          if (t === 101 || t === 105) return x + 101 * (scale - 1)
          if (key !== 'c' && (t === 301 || t === 277)) return x - 101 * (scale - 1)
          return x
        })
      if (key === 'œ') return [s, curve(b, 333).translate(101 * (1 - scale), 0)]
      if (key === 'æ') return ink
      return curve(s, 0)
    }
    if (key === 'J') return [endings('', s, 199, 112), map(b, (x) => (x === 311 ? 199 + w : x))]
    if (key === '1') return [endings('', s, 104, 108), map(b, (x) => (x >= 197 ? x + 108 * (scale - 1) : x))]
    if (key === '4')
      return [
        endings('', s, 286, 105),
        map(b, (x) => (x === 391 || x === 364 || x === 481 ? x + 105 * (scale - 1) : x)),
      ]
    if (key === 'ß') {
      const side = (x) =>
        knots(x, [
          [0, 0],
          [94, weight],
          [205, 205],
          [344, 445 - 101 * scale],
          [445, 445],
        ])
      const run = Math.min(58, (side(173) - weight - 16) / reach)
      return [post(0, weight, 0, 405, end(58, run, 22)), map(b, side)]
    }
    if (key === 'i')
      return [staff(s), flag(b), O(weight / 2, 637, 55 * Math.sqrt(scale), 55 * Math.sqrt(scale))]
    if (key === 'l') return [staff(s), flag(b)]
    if (key === 'k') return [staff(s), flag(b), c]
    if (key === 'j')
      return stash([
        flag(s),
        staff(b),
        map(c, (x) => (x > 0 ? x * scale : x)),
        O(weight / 2, 637, 55 * Math.sqrt(scale), 55 * Math.sqrt(scale)),
      ])
    if (key === 'r') return [staff(s), flag(b), map(c, (x) => remap(x, 94, 235, weight, 235))]
    if (key === 'f')
      return [
        staff(s),
        map(b, (x) =>
          knots(x, [
            [0, 0],
            [94, weight],
            [159, 159],
          ]),
        ),
        rect(-72, 470 - hair, 298, hair),
      ]
    if (key === 't')
      return map(
        s,
        (x) =>
          knots(x, [
            [0, 0],
            [94, weight],
            [216, 216],
          ]),
        (y) => (y === 454 ? 470 - hair : y),
      )
    if (key === 'b') return [flag(s), staff(b), toe(c), belly(d, false)]
    if (key === 'd') return stash([flag(s), staff(b), flag(c, 0, true), belly(d, true)])
    if (key === 'p' || key === 'þ') return stash([staff(s), flag(b), belly(c, false)])
    if (key === 'q') return stash([belly(s, true), staff(b), toe(c, true)])
    if (key === 'a') {
      if (p.aForm === 'single') return [data.q[2], rect(0, 60, weight, 300), data.d[2], data.d[3]]
      return [
        map(s, (x) => (x === 97 ? 97 * scale : x === 154 ? 154 + 65 * (scale - 1) : x)),
        map(b, (x) =>
          knots(x, [
            [257, 257],
            [351, 257 + weight],
          ]),
        ),
      ]
    }
    if (key === 'g' && p.gForm === 'single')
      return [data.q[0], data.q[2], rect(0, 36, weight, 278), data.j[2]]
    if (key === 'y' && (changed || plate || p.tailLength !== 1 || p.descender !== 220)) return yShape()
    return ink
  }
}
