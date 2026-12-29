import { Shape } from '../dist/index.js'

// Global metric moves are applied after inking. Protect the serif and
// overshoot near each horizontal reference, stretching the gap between.
function mapper(key, source, target) {
  const lower = /[a-zæœðþß]/.test(key)
  const zones = [[0, 0]]
  const add = (name, sign = 1) =>
    zones.push([source[name] * sign, ((target[name] ?? source[name]) - source[name]) * sign])
  if (lower) {
    if ('gjpqyþ'.includes(key)) add('descender', -1)
    if (!'lß'.includes(key)) add('xHeight')
    if ('bdfhijkltðþß'.includes(key)) add('ascender')
  } else add('capHeight')
  zones.sort((a, b) => a[0] - b[0])
  if (zones.every(([, delta]) => !delta)) return null
  return (y) => {
    for (let i = 1; i < zones.length; i++) {
      const [base, lo] = zones[i - 1],
        [next, hi] = zones[i]
      if (y > next) continue
      const keep = Math.min(40, (next - base) * 0.2, (next - base + hi - lo) * 0.2)
      const t = Math.min(1, Math.max(0, (y - base - keep) / (next - base - 2 * keep)))
      return y + lo + (hi - lo) * t
    }
    return y + zones.at(-1)[1]
  }
}

// A rail and the side of a slab or hairline serif can form one long
// diagonal with a knot where the pieces meet. Preserve the measured y
// position, then slide that knot along its rail to keep the stroke straight.
function alignDiagonals(edges, moved, closed) {
  const count = edges.length
  const previous = (i) => (i === 0 ? count - 1 : i - 1)
  const next = (i) => (i + 1) % count
  const continues = (i) => {
    if (!closed && !i) return false
    const a = edges[previous(i)],
      b = edges[i]
    if (a.length !== 2 || b.length !== 2) return false
    const dx = a[1][0] - a[0][0],
      dy = a[1][1] - a[0][1]
    const u = b[1][0] - b[0][0],
      v = b[1][1] - b[0][1]
    return dx * u > 0 && dy * v > 0 && Math.abs(dx * v - dy * u) < 1e-6 * Math.hypot(dx, dy) * Math.hypot(u, v)
  }
  for (let i = 0; i < count; i++) {
    if (!continues(i)) continue
    let left = previous(i),
      right = i
    while (left !== i && continues(left)) left = previous(left)
    if (left === i) continue
    while (continues(next(right))) right = next(right)
    const [a, b] = moved[left][0],
      [c, d] = moved[right][1],
      y = moved[i][0][1]
    if ((b - y) * (d - y) >= 0) continue
    const point = [a + ((c - a) * (y - b)) / (d - b), y]
    moved[previous(i)][1] = point
    moved[i][0] = point
  }
  return moved
}

export function proportion(key, shape, source, target) {
  const Y = mapper(key, source, target)
  if (!Y) return shape
  const move = ([x, y]) => [x, Y(y)]
  // A sloping handle at a smooth join must follow the tangent of the
  // adjoining stroke, even when its endpoints are in different zones.
  function handle(p, q, other, straight) {
    const [x, y] = p,
      [u, v] = q
    if (x === u || y === v || !other) return move(q)
    const [a, b] = other
    if (
      Math.abs((a - x) * (v - y) - (b - y) * (u - x)) >
        1e-4 * Math.hypot(a - x, b - y) * Math.hypot(u - x, v - y) ||
      b === v
    )
      return move(q)
    const ratio = straight && b !== y ? (Y(y) - Y(b)) / (y - b) : (Y(v) - Y(b)) / (v - b)
    return [u, Y(y) + (v - y) * ratio]
  }
  const contours = shape.contours.map(({ edges, closed }) => {
    if ('ij'.includes(key) && edges.every((e) => e[0][1] > source.xHeight + 40)) {
      const dot = Shape.from(edges, closed)
      const { bottom, top } = dot.bounds
      const min = (target.xHeight ?? source.xHeight) + 34 - bottom
      return dot.translate(0, Math.max(min, Y((top + bottom) / 2) - (top + bottom) / 2))
    }
    return Shape.from(
      alignDiagonals(
        edges,
        edges.map((edge, i) => {
          if (edge.length === 2) return edge.map(move)
          const [p, u, v, q] = edge
          const prev = i ? edges[i - 1] : closed ? edges.at(-1) : null
          const next = edges[i + 1] ?? (closed ? edges[0] : null)
          return [
            move(p),
            handle(p, u, prev?.at(-2), prev?.length === 2),
            handle(q, v, next?.[1], next?.length === 2),
            move(q),
          ]
        }),
        closed,
      ),
      closed,
    )
  })
  let result = contours.length === 1 ? contours[0] : contours[0].compound(...contours.slice(1))
  for (const [name, p] of Object.entries(shape.anchors)) result = result.anchor(name, ...move(p))
  return result
}
