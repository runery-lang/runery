// Reusable geometry for inclined and upright stems. No preset letters in the engine.
import { Rail, band, capped, serif, path } from '../dist/index.js'

export function joinery(font, { bracket, underside, lip }) {
  const terminal = (p, b, y, top, l, r, flat = false) =>
    serif(b, {
      y,
      end: top ? 'top' : 'bottom',
      left: p.reach * l,
      right: p.reach * r,
      lip: lip(),
      rise: p.bracket,
      profile: (run) => bracket({ run }),
      rim: flat ? undefined : underside(),
    })
  const column = font.part('column', (p, { x, w, h = 700, left = 1, right = 1 }) => {
    const stem = band([x + w / 2, 0], [x + w / 2, h], w)
    return capped(terminal(p, stem, 0, false, left, right), terminal(p, stem, h, true, left, right))
  })
  const branch = font.part('fork', (p, { x, height, upper, lower, width, hair }) => {
    const small = height < 600
    const hinge = height * (small ? 0.456 : 0.469)
    const arm = band([x, hinge], [upper, height - lip()], hair)
    const leg = band([lower, lip()], [x + height * 0.13, hinge + height * 0.079], width)
    const crown = terminal(p, arm, height, true, small ? 1.22 : 1.36, small ? 0.78 : 1.13)
    const boot = terminal(p, leg, 0, false, small ? 0.73 : 0.94, small ? 0.6 : 0.78)
    // Clip both leg boundaries to the same exposed edge of the arm.
    const outer = arm.right.meet(leg.right),
      inner = arm.right.meet(leg.left)
    const high = arm.left.atX(x),
      low = arm.right.atX(x)
    if (inner[0] <= x || outer[1] >= crown.end[1] || inner[1] <= boot.start[1] || low[1] >= high[1])
      throw Error('Fork exceeds available arm. Move hinge or reduce weight.')
    // The two-unit seam lies entirely inside the upright.
    return path(x - 2, high[1] - 2 / arm.left.slope)
      .line(...crown.start)
      .append(crown)
      .line(...outer)
      .line(...boot.end)
      .append(boot.reverse())
      .line(...inner)
      .line(x - 2, low[1] - 2 / arm.right.slope)
      .close()
  })
  function wedgeRails({ l, r, tip, height, width, hair, invert = false }) {
    const y = invert ? 0 : height,
      end = invert ? height + 9 : -9,
      level = invert ? lip() : height - lip()
    const split = Math.max(16, Math.min(39, hair * 0.77))
    // Position the OUTSIDE edges of both rails on the ends of the flat.
    const a = invert ? hair : width,
      b = invert ? width : hair
    const leg = (x, w, side) => {
      const target = tip + (side * split) / 2
      // Solve the perpendicular width where the outside rail ends.
      let center = target
      for (let i = 0; i < 9; i++)
        center = target - ((side * w) / 2) * Math.hypot(1, (center - x) / (end - level))
      return band([x, level], [center, end], w)
    }
    const left = leg(l, a, -1),
      right = leg(r, b, 1)
    return { left, right, y, end }
  }
  const wedge = font.part('wedge', (p, options) => {
    const { left, right, y, end } = wedgeRails(options)
    const L = terminal(p, left, y, !options.invert, 0.78, 1.02)
    const R = terminal(p, right, y, !options.invert, 1.04, 0.75)
    const joint = left.right.meet(right.left)
    if ((joint[1] - L.end[1]) * (end - y) <= 0)
      throw Error('The wedge is closed. Increase the distance between stems.')
    return path(...L.start)
      .append(L)
      .line(...joint)
      .line(...R.start)
      .append(R)
      .line(...right.right.at(end))
      .line(...left.left.at(end))
      .close()
  })
  // Four diagonals, three crowns and two flats in one contour. The middle
  // crown has a different slope at each side. The white triangle under it
  // ends exactly where the two inward-facing boundaries intersect.
  const doubleV = font.part('doubleV', (p, { l, r, center, a, b, height, width, hair }) => {
    const params = { height, width, hair }
    const { left: A, right: B, end } = wedgeRails({ ...params, l, r: center, tip: a })
    const { left: C, right: D } = wedgeRails({ ...params, l: center, r, tip: b })
    const middle = { left: B.left, right: C.right, span: C.right.x - B.left.x }
    const left = terminal(p, A, height, true, 0.64, 0.78, true)
    const cap = terminal(p, middle, height, true, 0.84, 0.86, true)
    const right = terminal(p, D, height, true, 1.04, 0.75, true)
    const first = A.right.meet(B.left),
      second = C.right.meet(D.left),
      cusp = B.right.meet(C.left)
    if (Math.max(first[1], second[1]) >= left.end[1] || cusp[1] <= end || cusp[1] >= height - lip())
      throw Error('Double V is closing. Adjust stroke weight or spacing.')
    return path(...left.start)
      .append(left)
      .line(...first)
      .line(...cap.start)
      .append(cap)
      .line(...second)
      .line(...right.start)
      .append(right)
      .line(...D.right.at(end))
      .line(...C.left.at(end))
      .line(...cusp)
      .line(...B.right.at(end))
      .line(...A.left.at(end))
      .close()
  })
  const slash = font.part('slash', (p, { x0, x1, h, w, left = 0.92, right = 0.92 }) => {
    const b = band([x0, lip()], [x1, h - lip()], w)
    return capped(terminal(p, b, 0, false, left, right), terminal(p, b, h, true, left, right))
  })
  const forkY = font.part('forkY', (p, { height, x, l, r, w, t }) => {
    const y = height * 0.445
    const left = band([l, height - lip()], [x, y], w)
    const right = band([r, height - lip()], [x, y], t)
    const a = terminal(p, left, height, true, 0.74, 0.95),
      b = terminal(p, right, height, true, 1.12, 0.76)
    const body = band([x, 0], [x, y], w)
    const c = terminal(p, body, 0, false, 1.16, 1.16)
    const mid = left.right.meet(right.left)
    return path(...a.start)
      .append(a)
      .line(...mid)
      .line(...b.start)
      .append(b)
      .line(...right.right.meet(body.right))
      .line(...c.end)
      .append(c.reverse())
      .line(...left.left.meet(body.left))
      .close()
  })
  const tailY = font.part('tailY', (p, { x, l, r, w, t }) => {
    const h = 489,
      b = 26,
      inside = -198 + Math.max(0, t - 28) * 0.9
    const left = band([l, h - lip()], [x, b], w)
    const right = band([r, h - lip()], [x, b], t)
    const a = terminal(p, left, h, true, 0.75, 0.8),
      c = terminal(p, right, h, true, 0.96, 0.8)
    const joint = left.right.meet(right.left),
      cut = left.left.meet(right.left)
    const u = right.right.at(-70),
      v = right.left.at(-70),
      s = right.right.slope
    return path(...a.start)
      .append(a)
      .line(...joint)
      .line(...c.start)
      .append(c)
      .line(...u)
      .cubic(u[0] - 83 * s, -153, 180, -225, 105, -225)
      .cubic(48, -225, 24, -196, 24, -161)
      .cubic(24, -105, 102, -107, 102, -153)
      .cubic(102, -153 + (inside + 153) * 0.5, 98, inside, 127, inside)
      .cubic(188, inside, v[0] - 54 * s, -124, ...v)
      .line(...cut)
      .close()
  })
  // A single contour connects each diagonal to a stem. The left and right
  // top outside brackets come from the same profile as the bottoms.
  const shoulders = font.part('capJoin', (p, { double }) => {
    const t = 1.21 * p.hair,
      w = p.stem,
      h = 700
    const left = band([95 + t / 2, 0], [95 + t / 2, h], t)
    const span = double ? w : t,
      edge = double ? 748 : 616
    const right = band([edge - span / 2, 0], [edge - span / 2, h], span)
    const bottom = terminal(p, left, 0, false, 0.96, 1.16)
    const start = terminal(p, right, double ? 0 : h, !double, 1.08, 0.99)
    const outside = bracket({ run: p.reach })
    const corner = outside.scale(1, -1).translate(95 - p.reach, h - lip())
    const draw = path(95 - p.reach, h)
      .line(...corner.start)
      .append(corner)
      .line(...bottom.start)
      .append(bottom)
    if (!double) {
      // The diagonal touches the inner rail near the top and terminates flush at the right edge.
      const tip = edge - t * 0.8,
        angle = (tip - 95 - t * 0.31) / (-6 - h)
      const down = new Rail(tip, -6, angle)
      const up = new Rail(tip + w * 1.13, -6, angle)
      draw
        .line(...down.meet(left.right))
        .line(...down.at(-6))
        .line(edge, -6)
        .line(...start.end)
        .append(start.reverse())
        .line(...up.meet(right.left))
        .line(...up.at(h))
    } else {
      const cut = 28,
        x = 405,
        s = (x - 95 - t * 0.39) / (cut - h)
      const outerL = new Rail(x, cut, s),
        outerR = new Rail(x + t * 0.74, cut, (x + t * 0.74 - edge + w * 0.5) / (cut - h))
      const innerL = new Rail(x + w * 1.04, cut, s),
        innerR = new Rail(x - t * 0.33, cut, outerR.slope)
      const mirror = outside
        .scale(-1, -1)
        .translate(edge + p.reach, h - lip())
        .reverse()
      draw
        .line(...left.right.meet(outerL))
        .line(...outerL.at(cut))
        .line(...outerR.at(cut))
        .line(...right.left.meet(outerR))
        .line(...start.start)
        .append(start)
        .line(...mirror.start)
        .append(mirror)
        .line(edge + p.reach, h)
        .line(...innerR.at(h))
        .line(...innerR.meet(innerL))
        .line(...innerL.at(h))
    }
    return draw.close()
  })
  return { shoulders, terminal, column, branch, wedge, doubleV, slash, forkY, tailY }
}
