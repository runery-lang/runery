import { curvature, at } from '../dist/geometry.js'
import { distance } from '../dist/index.js'

// Each knot is [x,y,heading in degrees]. Position and tangent are hard
// constraints. Vary the free handle lengths, limiting normal drift from
// the starting design. Coordinates and stroke widths stay in drawing units.
export function fitTurns(knots, budget) {
  if (knots.length < 2 || !(budget >= 0))
    throw Error('Give turns two or more landmarks and a movement budget')
  const point = knots.map(([x, y]) => [x, y]),
    unit = knots.map(([, , a]) => [Math.cos((a * Math.PI) / 180), Math.sin((a * Math.PI) / 180)])
  const move = (i, length) => point[i].map((v, j) => v + length * unit[i][j])
  const handles = []
  for (let i = 1; i < point.length; i++) {
    const d = distance(point[i - 1], point[i])
    if (d < 1e-5) throw Error('Separate the turning landmarks')
    const [x, y] = point[i].map((v, j) => (v - point[i - 1][j]) / d)
    for (const j of [i - 1, i]) {
      const side = j === i ? i - 1 : i
      const cross = Math.abs(unit[j][0] * unit[side][1] - unit[j][1] * unit[side][0])
      const hit = Math.abs(x * unit[side][1] - y * unit[side][0])
      handles.push(d * (cross < 0.1 ? 0.333 : Math.min(0.72, Math.max(0.14, (0.552285 * hit) / cross))))
    }
  }
  // An inflection with a fixed direction has zero curvature on both
  // sides when the adjacent controls lie on its tangent. Intersect
  // the neighboring rays with that line to eliminate two variables.
  const locked = new Set()
  for (let i = 1; i + 1 < point.length; i++)
    if (knots[i][3]) {
      for (const sign of [-1, 1]) {
        const j = i + sign
        const cross = ([x, y]) => x * unit[i][1] - y * unit[i][0]
        const length = (sign * cross(point[j].map((v, k) => v - point[i][k]))) / cross(unit[j])
        if (!(length > 0 && length < distance(point[i], point[j])))
          throw Error('Adjust inflection angle or landmark spacing')
        const index = sign < 0 ? 2 * i - 2 : 2 * i + 1
        handles[index] = length
        locked.add(index)
      }
    }
  const curve = () =>
    point.slice(1).map((q, i) => [point[i], move(i, handles[2 * i]), move(i + 1, -handles[2 * i + 1]), q])
  const initial = handles.slice()
  // Each Bernstein basis is nonnegative and sums to one. Constraining the
  // control displacements bounds the corresponding point displacement too.
  function score() {
    let energy = 0,
      variation = 0,
      jumps = 0,
      prev
    for (const edge of curve()) {
      let k = curvature(edge, 0) * 1000,
        p = edge[0]
      if (prev !== undefined) jumps += (k - prev) ** 2
      for (let j = 1; j <= 16; j++) {
        const q = at(edge, j / 16),
          next = curvature(edge, j / 16) * 1000,
          d = next - k
        energy += (d * d) / Math.max(0.0001, distance(q, p))
        variation += Math.abs(d)
        k = next
        p = q
      }
      prev = k
    }
    return energy + 0.08 * variation + 12 * jumps
  }
  let best = score()
  for (const scale of [0.5, 0.25, 0.125, 0.0625, 0.03125, 0.015625, 0.0078125, 0.00390625]) {
    for (let pass = 0; pass < 2; pass++)
      for (let i = 0; i < handles.length; i++) {
        if (locked.has(i)) continue
        const h = handles[i]
        let pick = h
        for (const dir of [-1, 1]) {
          const candidate = h + dir * budget * scale
          if (candidate < 0.4 * initial[i] || Math.abs(candidate - initial[i]) > budget) continue
          handles[i] = candidate
          const cost = score()
          if (cost < best) {
            pick = candidate
            best = cost
          }
        }
        handles[i] = pick
      }
  }
  return curve()
}
