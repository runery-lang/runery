// Both open bowls turn from a fine lower blade through an upright side
// and into a reverse curve at the drop. The families keep their own cut,
// weight, ball and outer curves. Only the inside and its joins are fitted.
const n = (v) => +v.toFixed(8)
const point = ([x, y]) => n(x) + ' ' + n(y)

export function openRow(name, shape, p) {
  const roman = name === 'roman'
  // Begin with the lower inside turn for both drawings.
  const raw = shape.contours[0].edges
  const base = roman ? raw.slice(3).concat(raw.slice(0, 3)) : raw
  const e = base.map((edge) => edge.map((pt) => pt.slice()))
  const [foot, wall, crown, , drop] = e
  const back = e.at(-1)
  const [left] = wall[0]
  const [, high] = crown[0]
  const [, low] = foot[0]
  const [tip, entry] = drop[0]
  const normal = roman ? 490 : 470
  const ratio = (p.width * normal) / p.xHeight
  const h = roman ? 0.56 : 0.57
  const v = roman ? 0.55 : 0.57

  // Preserve a round impression at the bottom of the ball, even in
  // a compressed letter. The Roman drop is a single sweep. Editorial
  // has a separate low point on its ball.
  const factor = ratio ** (roman ? 0.5 : 0.6)
  const stretch = (pt, y) => (pt[1] = y + (pt[1] - y) * factor)
  if (roman) {
    stretch(drop[1], entry)
    stretch(drop[2], drop[3][1])
  } else {
    const exit = e[5]
    const center = (entry + exit[3][1]) / 2
    for (const pt of [...drop.slice(1), ...exit.slice(0, 3)]) stretch(pt, center)
  }

  // The bottom of the Roman counter follows the weight of the inside
  // wall, keeping the approach to the blade open even in a heavy italic.
  const mid = (low + high) / 2
  const floor = roman ? (back[0][0] + left) / 2 : foot[0][0]
  const depth = (mid - low) * (1 - v)
  const descent = (back[0][1] - low) * (roman ? 0.36 : 0.4)
  const baseHandle = h * (floor - left)
  back[1][1] = low + descent
  back[2][0] = floor + baseHandle * Math.sqrt(descent / depth)
  back[3] = [floor, low]
  e[0] = [[floor, low], [floor - baseHandle, low], [left, mid - v * (mid - low)], [left, mid]]

  // At each turn, curvature is proportional to the crosswise run
  // divided by the square of the tangent handle. Solve for the shared
  // apex and the two successive handles from the available neck space.
  const elbow = entry + (high - entry) * (roman ? 0.63 : 0.68)
  const turn = (high - elbow) * (roman ? 0.52 : 0.56)
  const bend = ((roman ? 21 : 23) * p.width) / Math.min(1, ratio) ** 0.75
  const shoulder = tip + bend
  const inner = h * Math.sqrt((high - elbow - turn) / depth)
  const outer = roman ? 0.56 : 0.5
  const apex = (shoulder * outer + left * inner) / (outer + inner)
  const run = apex - left
  const handle = apex + run * inner
  const into = turn * Math.sqrt(bend / (shoulder - handle))
  const from = (entry - drop[1][1]) * Math.sqrt(bend / (drop[2][0] - tip))
  e[1] = [[left, mid], [left, mid + v * (high - mid)], [apex - run * h, high], [apex, high]]
  e[2] = [[apex, high], [handle, high], [shoulder, elbow + turn], [shoulder, elbow]]
  e[3] = [[shoulder, elbow], [shoulder, elbow - into], [tip, entry + from], [tip, entry]]

  // Retain the original regular cuts. Blend in the fitted turn as
  // metrics depart from the master and keep the oblique neck tangent.
  const fit = Math.min(1, Math.max(Math.abs(p.xHeight - normal) / 21, Math.abs(p.slant) / 3, Math.abs(p.width - 1) / 0.06))
  const edges = e.map((edge, i) => edge.map((pt, j) => pt.map((value, d) =>
    base[i][j][d] * (1 - fit) + value * fit)))
  if (roman && fit > 0 && fit < 1) {
    const a = edges[2][2], b = edges[3][1], at = edges[3][0]
    const slope = (a[0] - b[0]) / (a[1] - b[1])
    for (const pt of [a, b]) pt[0] = at[0] + slope * (pt[1] - at[1])
  }

  // Use Runery turns for the fixed tangents. Opening moves both edges
  // of the blade and their handles without changing its cut angle.
  const turnTo = ([start, a, b, end], axis) => {
    const fraction = (s, c, d, i) => n((c[i] - s[i]) / (d[i] - s[i]))
    return (axis ? 'Y' : 'X') + point(end) + ' ' +
      fraction(start, a, end, axis) + ' ' + fraction(end, b, start, 1 - axis)
  }
  const blade = ([x, y]) => n(x) + ' $(' + n(y) + '-opening)'
  const [out, cut, inside] = edges.slice(-3)
  const d = 'M' + point(edges[0][0]) + turnTo(edges[0], 0) + turnTo(edges[1], 1) +
    edges.slice(2, -3).map((edge) => 'C' + edge.slice(1).map(point).join(' ')).join('') +
    'C' + point(out[1]) + ' ' + blade(out[2]) + ' ' + blade(out[3]) + 'L' + blade(cut[1]) +
    'C' + blade(inside[1]) + ' ' + point(inside[2]) + ' ' + point(inside[3]) + 'Z'
  return '_serifOpen: params opening=0; ink=path ' + d + '\nc: body=_serifOpen'
}
