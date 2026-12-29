import { glyph, path, Shape } from '../dist/index.js'
import { diagonal } from '../examples/parts.js'

const ratio = (n) => Math.min(1, Math.max(0, n))

// Fit the ascender to the actual east tangent of o. Both sides meet
// at its half-unit centerline. A compressed ascender has less room for
// the cross stroke, so move both ends inward to preserve the crossing.
export function eth(bowl, hair, { ascender, xHeight, width }) {
  const [outer, inner] = bowl.contours
  const [far, center] = outer.edges[0][0]
  const [near] = inner.edges[0][0]
  const short = ratio((240 - (ascender - xHeight)) / 110)
  const inset = (44 + 24 * (width - 1)) * short
  return glyph(
    527,
    bowl,
    path(far, center)
      .cubic(far, 484, 358, 650, 122, 725)
      .line(112, 725 - hair)
      .cubic(298, 617, near, 483, near, center)
      .close(),
    diagonal(127 + inset, 500 + 16 * short, 406 - inset, 701 + 15 * short, hair * 1.85),
  )
}

// Carry the same ball and its approach from a into æ. The fixed
// flank of e takes the place of the movable a upright. Fit both sides
// of the join to it, leaving each notch open even in a light cut.
export function ash(a, e, { stem, hair, crossbar }, { width, slant, xHeight }, refine = true) {
  const w = Math.round(stem * 0.885)
  const t = Math.round(hair * 0.89)
  const end = 326 + w * 0.6
  const contact = ratio(Math.max(0, 1 - width) * 5 + Math.abs(slant) / 10 + Math.max(0, 490 - xHeight) / 80)
  const capEnd = end + Math.max(0, 381 - end) * contact
  const amount = ratio(Math.max(Math.abs(width - 1) / 0.13, Math.abs(slant) / 5, Math.abs(xHeight - 490) / 50))
  const thin = ratio((99 - stem) / 23)
  const narrow = ratio((0.93 - width) / 0.18) * ratio((xHeight - 460) / 55)
  const low = ratio((455 - xHeight) / 55)
  // In a light, condensed italic the notch against e closes at both
  // ends. Open the arch into e, bringing its outside shoulder along,
  // and let the lower counter meet e sooner on tall designs.
  const lean = refine ? ratio((slant - 2) / 8) * ratio((0.9 - width) / 0.15) * thin : 0
  const notch = lean * ratio((27 - hair) / 8)
  const outer = a.contours[0].edges
  const [, turn, lead, tip] = outer.at(-2)
  const top = 500 - t
  // At the crest, match the pressure to the incoming cubic by scaling
  // the handle by the square root of the two control depths.
  const crest = 235 - (10 + 5 * low) * amount - 5 * ratio(slant / 4)
  const lift = 414 - (40 - 49 * low + 16 * narrow) * amount
  const cap = crest + 0.9 * (crest - turn[0]) * Math.sqrt((top - lift) / (top - lead[1]))
  const ball = Shape.from([[[crest, top], turn, lead, tip], outer.at(-1), outer[0]], false)
  const arch = path(...ball.start)
    .append(ball)
    .cubic(321, 500, 358 - 12 * low + 20 * low * notch, 454, capEnd, 390)
    .line(end, 295)
    .cubic(
      end + (26 * thin + 24 * narrow) * amount - 12 * low + (9 + 10 * low) * notch,
      lift,
      320 + amount * (cap - 320),
      top,
      ...ball.start,
    )
    .close()

  // Land the bowl on the two edges of the bar. A high x-height and
  // backward lean need a shorter turn at the outer left tangent.
  const y = 258 + (crossbar - 320) * 0.31
  const left = 31 + w
  const base = t + 11
  const center = 197 + (w - 83) * 0.45
  const radius = (center - left) * 0.47
  const tall = ratio((xHeight - 430) / 75)
  const packed = ratio((stem - 100) / 20) * ratio((0.94 - width) / 0.17)
  const back = tall * ratio(-slant / 7) * (1 + 0.18 * packed)
  const entry = 331 - 24 * ratio((88 - stem) / 15) * amount - 34 * tall * ratio((0.94 - width) / 0.18)
  // Spread the two entries apart as the shared waist loses height.
  const reach = 30 * low
  const bowl = path(end, y + t)
    .cubic(161, y + t, 31, 227 - 18 * back - 4 * tall * lean, 31, 101)
    .cubic(31, 31 + 9 * back, 82, -11, 154, -11)
    .cubic(255, -11, 330 + reach, 48, end + 0.6 * reach, 141)
    .line(end + 0.6 * reach, 186 - 16 * tall * lean)
    .cubic(entry + reach, 88, center + radius * Math.sqrt((88 - base) / (62 - base)), base, center, base)
    .cubic(center - radius, base, left, 62, left, 115)
    .cubic(left, 183, 198, y, end, y)
    .close()
  return glyph(784, e.translate(296, 0), arch, bowl)
}

// Fit the common drop after the vertical metric move. The two sides
// of its vertical tangent share a curvature when their far controls'
// horizontal depths are in the ratio of the squared handle lengths.
export function fitDrop(key, shape, { width, xHeight, slant }) {
  if (slant <= 0) return shape
  const [outer, counter] = shape.contours
  const upright = key === 'a'
  // In æ only the six-edge crest carries the drop.
  if (outer.edges.length !== (upright ? 15 : 6)) return shape
  const edges = outer.edges.map((edge) => edge.map((p) => p.slice()))
  const [entry, bulb] = upright ? edges.slice(-2) : edges
  const arch = upright ? edges.at(-3) : edges.at(-1)
  const [[cx, cy], turn, lead, [x, y]] = entry
  const [, fall, , left] = bulb
  const amount = ratio(slant / 1.2)
  const lean = ratio((slant - 4) / 6)
  const broad = ratio(((width * 490) / xHeight - 1) / 0.2) * lean
  const low = ratio((470 - xHeight) / 40)
  const depth = cy - y
  const below = (y - fall[1]) * (0.95 + 0.06 * broad * (1 + 0.25 * low))
  const above = Math.min(0.52 * depth, 0.8 * below)
  const approach = x - (x - left[0]) * (above / below) ** 2

  // The independent stem can move the vertical handle. The ligature
  // lands on e, so use the horizontal handle instead. Limit the crest
  // radius in the final width before it develops a straight patch.
  if (upright) {
    arch[2][0] += (0.04 * lean + 0.025 * broad) * (arch[0][0] - cx)
    const lift = (depth - above) * ((arch[2][0] - cx) / (0.88 * (cx - approach))) ** 2
    arch[1][1] += (cy - lift - arch[1][1]) * amount
  } else {
    const run = Math.sqrt((depth - above) * 220) / width
    const join = cx - amount * Math.max(0, cx - approach - run)
    const cap = join + 0.87 * (join - approach) * Math.sqrt((cy - arch[1][1]) / (depth - above))
    arch[2][0] += (Math.min(arch[0][0] - 2, cap) - arch[2][0]) * amount
    arch[3][0] = entry[0][0] = join
  }
  lead[1] += (y + above - lead[1]) * amount
  fall[1] += (y - below - fall[1]) * amount
  turn[0] += (approach - turn[0]) * amount
  const body = Shape.from(edges, true)
  return upright ? body.compound(Shape.from(counter.edges, true)) : body
}
