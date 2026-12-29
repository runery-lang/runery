const n = (v) => +v.toFixed(7)
const point = ([x, y]) => n(x) + ' ' + n(y)
const clause = (edge) => (edge.length === 2 ? 'L' : 'C') + edge.slice(1).map(point).join(' ')

// Each side of s is one complete sweep between two upright tangents.
// Match radius by scaling the vertical handle with the square root of
// the horizontal run. Keep the square flags and the original overshoots.
export function spineRow(name, shape, p) {
  const raw = shape.contours[0].edges
  const edges = name === 'roman' ? raw : raw.slice(-3).concat(raw.slice(0, -3))
  const lean = Math.max(0, Math.tan((p.slant * Math.PI) / 180)) * 0.8
  const aspect = (p.width * (name === 'roman' ? 490 : 470)) / p.xHeight
  const outside = 0.54
  const inside = 0.59
  const travel = ([x, y], dy, parameter) =>
    '$(' + n(x) + '+' + n(-lean * dy) + '*' + parameter + ') $(' + n(y) + '+' + n(dy) + '*' + parameter + ')'

  function side(i) {
    const entry = edges[i - 2]
    const [peak, , , start] = edges[i - 1]
    const [finish, , , floor] = edges[i + 2]
    const [, , control, end] = edges[(i + 3) % edges.length]
    const left = peak[0] - start[0]
    const right = floor[0] - finish[0]
    // A condensed lobe begins its turn earlier to leave room for the
    // crossing. Fit the two radii in the writing angle, then undo it.
    const rise = peak[1] - start[1]
    const high = rise - Math.sign(rise) * Math.max(0, Math.abs(rise) - 1.08 * Math.abs(left)) * 0.8
    const span = finish[0] - start[0] + lean * (floor[1] - peak[1])
    const outer = 0.55 * left
    const inner = 0.6 * right
    const entryRatio = Math.sqrt(span / (left - outer))
    const exitRatio = Math.sqrt(-span / (right - inner))

    // Retain the weight of the original waist. Project its tangent to
    // the middle of this crossing, then solve the cubic midpoint for
    // the inside return depth. Keep space for the turn under a slant.
    const [, , before, waist] = edges[i]
    const after = edges[i + 1][1]
    const slope = (after[1] - before[1]) / (after[0] - before[0])
    const target = waist[1] + slope * ((start[0] + finish[0]) / 2 - waist[0])
    const drop = high * (0.5 + 0.375 * outside * entryRatio)
    const depth = ((peak[1] + floor[1]) / 2 - drop - target) / (0.5 + 0.375 * inside * exitRatio)
    const radius = floor[1] - finish[1]
    const minimum = 0.72 + 1.15 * lean * Math.min(1, aspect)
    const low = radius * Math.max(minimum, Math.min(1, depth / radius))
    const a = [start[0] + lean * high, peak[1] - high]
    const b = [finish[0] + lean * low, floor[1] - low]
    const onset = -high * entryRatio
    const release = -low * exitRatio
    const into = outer * Math.sqrt((peak[1] - entry[1][1]) / high)
    const from = inner * Math.sqrt((floor[1] - control[1]) / low)
    return [
      'C' + point(entry[1]) + ' $(' + n(peak[0]) + '+' + n(into) + '*front) ' + n(peak[1]) + ' ' + point(peak),
      'C' + point([peak[0] - outer, peak[1]]) + ' ' + travel(a, high, 'outer') + ' ' + point(a),
      'C' + travel(a, onset, 'outer') + ' ' + travel(b, release, 'inner') + ' ' + point(b),
      'C' + travel(b, low, 'inner') + ' ' + point([floor[0] - inner, floor[1]]) + ' ' + point(floor),
      'C$(' + n(floor[0]) + '+' + n(from) + '*back) ' + n(floor[1]) + ' ' +
        point([control[0] + lean * (floor[1] - control[1]), control[1]]) + ' ' + point(end),
      ...[4, 5, 6, 7].map((step) => clause(edges[(i + step) % edges.length])),
    ].join('')
  }
  return [
    '_serifSpine: params outer=' + outside + ' inner=' + inside,
    'let front=$(1/sqrt(1-outer)) back=$(1/sqrt(1-inner))',
    'ink=path M' + point(edges[5][0]) + side(7) + side(17) + 'Z',
  ].join('; ') + '\ns: body=_serifSpine'
}
