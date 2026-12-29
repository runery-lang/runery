import { glyph, oval, path, rect, section, Shape } from '../dist/index.js'
import { bareExit } from './open-joins.mjs'
import { ball } from './numeral-return.mjs'

// Draw the two sides of a stemmed bowl in stem-local coordinates. The counter
// comes into the stem vertically. The outside starts further up, leaving a
// distinct notch. Match the curvature on either side of the crown and floor.
function joinedBowl({ roundness }, w, t) {
  const k = roundness + 0.012
  const crown = 154 - (w - 83) * 0.22
  const reach = (352 - crown) * k
  const back = reach * Math.sqrt(59 / (256 * (1 - k)))
  const far = 352 - w * 1.07
  const inner = far * 0.505 + (w - 64) * 0.15
  const top = 500 - t * 1.12
  const low = -12 + t * 1.12
  const h = roundness + 0.025
  const turn = 39 - (t - 23) * 0.9
  const innerBack = (far - inner) * h * Math.sqrt(1 - turn / (top - 244))
  return path(-8, 345)
    .cubic(21, 441, crown - back, 500, crown, 500)
    .cubic(crown + reach, 500, 352, 244 + 256 * k, 352, 244)
    .cubic(352, 244 - 256 * k, crown + reach, -12, crown, -12)
    .cubic(crown - back, -12, 21, 47, -8, 143)
    .line(-8, 244 - turn)
    .line(0, 244 - turn)
    .cubic(0, low + (top - 244 - turn) * (1 - h), inner - innerBack, low, inner, low)
    .cubic(inner + (far - inner) * h, low, far, 244 - (top - 244) * h, far, 244)
    .cubic(far, 244 + (top - 244) * h, inner + (far - inner) * h, top, inner, top)
    .cubic(inner - innerBack, top, 0, top - (top - 244 - turn) * (1 - h), 0, 244 + turn)
    .line(-8, 244 + turn)
    .close()
}

// As a bracket grows taller the same pressure leaves a long flat
// leading to a sudden turn. At shallow rises tame the two extremes
// instead. Use the family's original tension between those ranges.
function support({ font }, axes) {
  const { bracket, tension } = font.values
  const tall = Math.max(0, (bracket - 42) / 15)
  const shallow = Math.max(0, (37 - bracket) / 17.5)
  font.set({ tension: tension + Math.max(0, 0.78 - tension) * tall + (0.59 - tension) * shallow })

  // The outside rail of a wedge moves away from its foot as the rise
  // grows. Taper the extra projection on these wide feet. Capture the
  // wedges before restoring the full reach for upright stems.
  const { reach, hair } = font.values
  const overhang = Math.max(0, reach - 61) * Math.min(0.8, (bracket - 20) / 7)
  if (overhang > 0) {
    font.set({ reach: reach - overhang })
    const wedges = [...'AVWYvwy'].map((key) => [key, font.get(key)])
    font.set({ reach })
    for (const [key, form] of wedges) font.redraw(key, () => form)
  }

  // I keeps its longer fixed projection, even when the other feet
  // are abbreviated. Draw the bend into a wide lip more gradually.
  // Thorn and the open four both borrow this post.
  const broad = Math.min(1, Math.max(0, (axes.width - 1) / 0.12))
  const flare = axes.serifStyle === 'flare'
  const fit =
    broad * (flare ? 1 : axes.serifStyle === 'bracketed' ? Math.min(1, Math.max(0, (bracket - 42) / 10)) : 0)
  if (fit) {
    const {
      advance,
      layers: [base, post],
    } = font.get('I')
    const edges = base.contours[0].edges.map((edge) => {
      if (edge.length !== 4 || edge[0][1] === edge[3][1]) return edge
      const back = edge[0][0] === edge[1][0]
      const [a, b, c, d] = back ? edge.slice().reverse() : edge
      const lead = [b[0] + fit * (a[0] + (d[0] - a[0]) * 0.92 - b[0]), b[1]]
      const into = [c[0], c[1] + fit * (d[1] + (a[1] - d[1]) * 0.92 - c[1])]
      return back ? [d, into, lead, a] : [a, lead, into, d]
    })
    const foot = Shape.from(edges, true)
    font.redraw('I', () => glyph(advance, foot, post, foot.scale(1, -1).translate(0, 700)))
  }

  // With a deep bar, ease the T's long hanging spurs into the flat.
  if (hair > 28) {
    const form = font.get('T')
    const layers = [...form.layers]
    for (const index of [1, 2]) {
      const tip = layers[index]
      const [end, control] = tip.contours[0].edges[3]
      layers[index] = tip.map(([x, y]) =>
        x === control[0] && y === control[1] ? [x + (end[0] - x) * Math.min(1, (hair - 28) / 6), y] : [x, y],
      )
    }
    font.redraw('T', () => glyph(form.advance, ...layers))
  }
}

// Isolated posts and descenders have room on both sides. The arm has
// a longer projection and carries a little extra weight under its ball.
export function freeFoot(foot, p, arm = false) {
  const base = foot.with({ hair: arm ? Math.round(p.hair * 1.26) : p.hair })
  return base({ width: Math.round(p.stem * 0.885), left: arm ? 1.22 : 1.15, right: arm ? 1.52 : 1.15 })
}

function uprights({ font, foot, head }) {
  for (const key of 'il') {
    const form = font.get(key)
    font.redraw(key, (p) =>
      glyph(
        form.advance,
        head({ width: Math.round(p.stem * 0.885) }).translate(78, key === 'i' ? 490 : 721),
        form.layers[1],
        freeFoot(foot, p).translate(78, 0),
        ...form.layers.slice(3),
      ),
    )
  }
}

function bowls({ font, head, foot }, { width = 1, xHeight = 490 } = {}) {
  for (const key of 'bdpq') {
    font.redraw(key, (p) => {
      const w = Math.round(p.stem * 0.885)
      const t = Math.round(p.hair * 0.89)
      const right = key === 'd' || key === 'q'
      const desc = key === 'p' || key === 'q'
      const x = right ? 400 : 74
      const bottom = desc ? -213 : 0
      const top = desc ? 490 : 721
      const body = joinedBowl(p, w, t)
        .scale(right ? -1 : 1, 1)
        .translate(right ? x : x + w, 0)
      // The old rectangular post protruded beyond both of these wedges.
      // Cut the post short and let the curved wedge define the entire edge.
      // Keep the spur distinct from the stem in a tall narrow cut.
      // q and the single-storey a and g turn this same piece over.
      const depth = Math.min(19, (0.84 * 0.36 * w * width * 490) / xHeight)
      const cut = path(0, -6)
        .line(15, -6)
        .cubic(29, 36, w * 0.64, 87 - depth, w, 87)
        .line(w, 150)
        .line(0, 150)
        .close()
      const start = key === 'b' ? 111 : bottom + 18
      const end = key === 'q' ? 377 : top - 12
      return glyph(
        right ? x + w + 71 : x + w + 383,
        body,
        rect(x, start, w, end - start),
        key === 'q' ? cut.scale(-1, -1).translate(x + w, 490) : head({ width: w }).translate(x, top),
        desc
          ? freeFoot(foot, p).translate(x, bottom)
          : key === 'd'
            ? head({ width: w })
                .scale(-1, -1)
                .translate(x + w, 0)
            : cut.translate(x, 0),
      )
    })
  }
}

// Keep the horizontal crest and ball of the Roman arm, but use a full
// shoulder like n. The counter turns into the upright on a vertical tangent.
function arm({ font, head, foot }) {
  font.redraw('r', (p) => {
    const { stem, hair, shoulder, reach } = p
    const w = Math.round(stem * 0.885)
    const t = Math.round(hair * 0.89)
    // The upright stands alone under a projecting ball. Give both ends
    // a little more bearing surface without changing the thin arm.
    const support = { hair: Math.round(hair * 1.26) }
    const x = 76
    const y = 236 - 1.3 * (t - 23)
    const rise = 416 + (shoulder - 0.6) * 65
    const top = 434 - 0.35 * (t - 23)
    const tip = top - 37 - 0.16 * (w - 83)
    // Build the master with the same bare arch and turned numeral ball
    // that agents can edit in the emitted .letters drawing.
    const neck = 500 - top
    const shoulderInk = bareExit(132, 500, {
      thin: neck,
      inside: 99,
      entry: 312,
      join: y,
      overlap: 8,
      approach: 20,
      rise,
      pull: 66,
      innerPull: 47 / 99,
      turn: y + (top - y) * 0.52,
    })
    const terminal = ball(500 - tip, 132, 99, 198, {
      inset: neck,
      center: 59,
      side: 160,
      neck: 29,
      lead: 28,
      rise: 21,
      rx: 25,
      lx: 33,
      fall: 38,
    })
    // Remove only the common chord. Each pressure joint remains one
    // knot as the master moves through the vertical metric adjustment.
    const [entry, , ...counter] = shoulderInk.contours[0].edges
    const cap = terminal.path.transform([0, -1, 1, 0, 0, 500]).contours[0].edges
    const branch = Shape.from(
      [
        entry,
        ...cap
          .slice(0, 3)
          .reverse()
          .map((e) => e.slice().reverse()),
        ...counter,
      ],
      true,
    )
    return glyph(
      x + w + 220,
      rect(x, 11, w, 465),
      head
        .with({ ...support, reach: Math.round(reach * 1.12) })({ width: w })
        .translate(x, 490),
      freeFoot(foot, p, true).translate(x, 0),
      branch.translate(x + w, 0),
    )
  })
}

// The sloped cap starts ten units below the origin. Measure the exposed
// lip from that point, so the projection is not starved in high contrast
// cuts. Keep both the original flag angle and the family's bracket.
function flag({ head, bracket, lip }) {
  head.replace((p, { width = p.stem }) => {
    const run = p.reach * 0.95
    const base = -10 - Math.round(lip() * 0.89)
    const join = base - p.bracket
    const edge = bracket({ run })
    return path(-run, -10)
      .line(width, 9)
      .line(width, join - 6)
      .line(0, join - 6)
      .line(0, join)
      .append(edge.scale(1, -1).reverse().translate(-run, base))
      .close()
  })
}

// A single softened return serves the upper and lower ends of S and
// the open bowls. The short exposed edge is square to the long one.
function returnCut(pen, [x, y], tip, size, thickness) {
  const sign = Math.sign(tip - y)
  const reach = size * sign
  const edge = x + sign * thickness
  return pen
    .cubic(x - reach / 2, tip - reach, x - reach / 4, tip - reach / 2, x, tip)
    .line(edge, tip)
    .line(edge, y)
    .line(x, y)
}

function returns({ font, foot }) {
  for (const key of 'sS') {
    const lower = key === 's'
    const form = font.get(key)
    const edges = form.layers[0].contours[0].edges
    // Preserve the two original sweeps of the spine between the end cuts.
    const [peak, left, farLeft] = edges[5]
    const length = (peak[0] - left[0]) * Math.sqrt((peak[1] - edges[4][1][1]) / (peak[1] - farLeft[1]))
    const front = path(...edges[4][0])
      .cubic(...edges[4][1], peak[0] + length, peak[1], ...peak)
      .append(Shape.from(edges.slice(5, 9), false))
      .open()
    const back = Shape.from(edges.slice(14, 19), false)
    font.redraw(key, ({ hair }) => {
      const thickness = Math.round((lower ? 8 : 10) + hair * (lower ? 0.42 : 0.49))
      const size = lower ? 24 : 31
      const pen = path(...front.start).append(front)
      if (lower) pen.cubic(149, -11, 96, 21, 80, 21)
      else pen.cubic(194, -12, 121, 32, 88, 32)
      returnCut(pen, back.start, lower ? -3 : 1, size, thickness).append(back)
      if (lower) pen.cubic(258, 500, 303, 470, 325, 470)
      else pen.cubic(343, 712, 411, 671, 446, 671)
      return glyph(form.advance, returnCut(pen, front.start, lower ? 494 : 702, size, thickness).close())
    })
  }
  for (const key of 'CG') {
    const form = font.get(key)
    const edges = form.layers[0].contours[0].edges
    const [peak, left, farLeft] = edges[5]
    const length = (peak[0] - left[0]) * Math.sqrt((peak[1] - 620) / (peak[1] - farLeft[1]))
    const open = path(616, 480)
      .cubic(578, 620, peak[0] + length, peak[1], ...peak)
      .append(Shape.from(edges.slice(5, 7), false))
      .open()
    const close = Shape.from(edges.slice(8, -1), false)
    font.redraw(key, (p) => {
      const { hair } = p
      // Match curvature across the floor. A fixed outgoing handle
      // creates a flat spot when a heavier stem shortens the inner radius.
      const [, far, near, [cx, low]] = edges[6]
      const [x, y] = close.start
      const height = (y - low) * 0.4
      const run = (cx - near[0]) * Math.sqrt(height / (far[1] - low))
      const join = x - (y - low - height) * (key === 'C' ? 0.375 : 0.8)
      const pen = path(...open.start)
        .append(open)
        .cubic(cx + run, low, join, low + height, x, y)
        .append(close)
        .cubic(484, 712, 548, 673, 585, 673)
      const bowl = returnCut(pen, open.start, 704, 31, Math.round(10 + hair * 0.49)).close()
      if (key === 'C') return glyph(form.advance, bowl)
      const bar = foot({ left: 0.82, right: 0.58, thickness: hair })
      return glyph(
        form.advance,
        bowl,
        form.layers[1],
        form.layers[2],
        bar.scale(1, -1).translate(642 - p.stem, 253 + hair),
      )
    })
  }
  const u = font.get('U')
  font.redraw('U', (p) => {
    const { stem, hair } = p
    const right = 575 + hair * 1.33
    const low = -12 + hair * 1.2
    const body = path(91, 690)
      .line(91, 245)
      .cubic(91, 59, 185, -12, 355, -12)
      .cubic(520, -12, right, 74, right, 248)
      .line(right, 690)
      .line(575, 690)
      .line(575, 246)
      .cubic(575, 100, 506, low, 379, low)
      .cubic(247, low, 91 + stem, 96, 91 + stem, 245)
      .line(91 + stem, 690)
      .close()
    return glyph(
      u.advance,
      foot({ width: stem }).scale(1, -1).translate(91, 700),
      foot({ width: right - 575, left: 1.22 })
        .scale(1, -1)
        .translate(575, 700),
      body,
    )
  })
}

// Preserve the fitted spine and double-storey loop at the selected
// parameters. Replace only their ends before flattening this snapshot.
function terminals({ font }) {
  const a = font.get('a')
  const [outer, counter] = a.layers[0].contours
  const stem = path(79, 384)
    .cubic(79, 452, 163, 500, 244, 500)
    .cubic(244 + 81 * Math.sqrt(46 / 48), 500, 395, 454, 395, 349)
    .line(395, 93)
    .open()
  const bowl = Shape.from(outer.edges.slice(6, 10), false)
  const [[x], , , [, top]] = outer.edges[10]
  // The same three cubics form the drop in a and æ. Its pressure
  // is fitted after the vertical metric change, before either weld.
  const [, turn, lead, ball] = outer.edges[11]
  // Move the apex with the upright. A fixed apex leaves too little
  // horizontal run to turn into the stem in high contrast cuts.
  const crown = ball[0] + (x - ball[0]) * 0.42
  const cap = crown + (x - crown) * 0.62
  const lift = top - (top - lead[1]) * ((cap - crown) / ((crown - turn[0]) * 0.88)) ** 2
  font.redraw('a', ({ hair }) => {
    const end = 486 - Math.round(hair * 0.8)
    const body = path(...stem.start)
      .append(stem)
      .cubic(395, 46, 406, 31, 427, 31)
      .cubic(448, 31, end, 54, end, 85)
      .line(486, 85)
      .cubic(486, 27, 450, -10, 402, -10)
      .cubic(402 - 48 * Math.sqrt(25 / 37), -10, bowl.start[0] + 9, 15, ...bowl.start)
      .append(bowl)
      .cubic(x, lift, cap, top, crown, top)
      .cubic(...turn, ...lead, ...ball)
      .cubic(ball[0], ball[1] - 67, 79, 325, 79, 384)
      .close()
    return glyph(a.advance, body.compound(Shape.from(counter.edges, true)))
  })

  const g = font.get('g')
  font.redraw('g', ({ stem }) => {
    const tip = 426 - (stem - 94) * 0.25
    const ear = path(359, 415)
      .cubic(402, 466, 454, 503, 497, 503)
      .cubic(523, 503, 541, 485, 541, 463)
      .cubic(541, 442, 525, tip, 504, tip)
      .cubic(478, tip, 469, 454, 447, 454)
      .cubic(426, 454, 402, 432, 381, 400)
      .close()
    return glyph(g.advance, g.layers[0], g.layers[1], ear)
  })
}

function figures({ font, turn }, { slant = 0 } = {}) {
  // Adjust the shared return once, before the family turns the terminal
  // of 5 upside down for 6 and again for 9. In a light backslant the
  // handle needs more sweep before the ball meets the floor.
  const back = Math.min(1, Math.max(0, -slant / 10)) * Math.min(1, Math.max(0, (96 - font.values.stem) / 18))
  if (back) {
    const three = turn({ digit: 3 })
    const five = turn({ digit: 5 })
    const edges = five.contours[0].edges.map((e) => e.map((pt) => [...pt]))
    edges[2][1][1] -= 6 * back
    edges[2][2][0] -= 10 * back
    const curved = Shape.from(edges, false)
    turn.replace((_, { digit }) => (digit === 3 ? three : curved))
  }
  // Carry the weight further into the waist while leaving both turned
  // ends alone. Keep the notch centered on the visible middle stroke.
  const three = font.get('3')
  const edges = three.layers[0].contours[0].edges
  const upper = Shape.from(edges.slice(0, 2), false)
  const lower = Shape.from(edges.slice(4), false)
  font.redraw('3', () => {
    // Position the pinch between the two counter edges, which move by
    // different amounts as the contrast changes.
    const [, [bottom], [, top]] = section(three.layers[0], [327, 0], [0, 1]).ink
    const waist = bottom + (top - bottom) * 0.48
    const body = path(...upper.start)
      .append(upper)
      .cubic(473, 465, 415, waist + 29, 327, waist)
      .cubic(435, waist - 24, 506, 306, ...lower.start)
      .append(lower)
      .close()
    return glyph(three.advance, body)
  })

  // Ease the lower counter into its floor. The light and heavy strokes
  // crossing the waist keep their original trajectories.
  const eight = font.get('8')
  font.redraw('8', ({ stem, hair }) => {
    const [outer, top, bottom] = eight.layers[0].contours
    const [start, [left, down, , base], [, , up, right], end] = bottom.edges
    const reach = 0.5 - (0.035 * (stem - hair)) / 118
    const handle = ([x]) => [base[0] + (x - base[0]) * reach, base[1]]
    const floor = Shape.from(
      [start, [left, down, handle(left), base], [base, handle(right), up, right], end],
      true,
    )
    return glyph(eight.advance, Shape.from(outer.edges, true).compound(Shape.from(top.edges, true), floor))
  })

  // The original nine rotates this six. Round the abrupt diagonal join,
  // use a vertical tangent in the counter, and carry the ball from 3/5
  // onto the open end. The two figures continue to share every control.
  font.redraw('6', ({ stem, hair }) => {
    const w = stem * 0.95
    const x = 38 + w
    const right = 518 - w
    const top = 427 - hair
    const low = -12 + hair
    const hooked = turn({ digit: 5 }).scale(-0.86, -1).translate(546, 700)
    // A thin stroke between the two curves of a backslanted terminal
    // needs additional room through the crown. Carry both horizontal
    // handles further into it without moving the crown or the tip.
    const spread = Math.min(1, Math.max(0, -slant / 9)) * Math.min(1, Math.max(0, (26 - hair) / 7))
    const arc = hooked.contours[0].edges.slice(0, 3).map((e) => e.map((pt) => [...pt]))
    arc[2][2][0] += 8 * spread
    const hook = Shape.from(arc, false)
    const rise = 386 + (w - 89) * 0.5
    const left = 112 * Math.sqrt((427 - rise) / (427 - 339))
    const outer = path(...hook.start)
      .append(hook)
      .cubic(262 - 18 * spread, 712 - hair, x + 42, 535, x + 9, rise - 62)
      .cubic(x + 52, rise, 295 - left, 427, 295, 427)
      .cubic(407, 427, 518, 339, 518, 217)
      .cubic(518, 86, 427, -12, 286, -12)
      .cubic(136, -12, 38, 99, 38, 281)
      .cubic(38, 504, 186, 712, ...hook.start)
      .close()
    const rx = (right - x) / 2
    const ry = (top - low) / 2
    const hole = oval(x + rx, low + ry, rx, ry, 0.56)
    return glyph(555, outer.compound(hole))
  })
}

export function refineRoman(kit, axes) {
  support(kit, axes)
  figures(kit, axes)
  returns(kit)
  terminals(kit)
  flag(kit)
  uprights(kit)
  arm(kit)
  bowls(kit, axes)
}
