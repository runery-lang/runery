import { at, curvature } from '../dist/geometry.js'

// Two cubics per quarter. The first three controls are collinear (zero
// starting curvature). Reflect the handles and match second differences
// across the knot. Mirrored halves then meet at the same crown curvature.
const cache = new Map()
function quarter(width, height) {
  const key = width + '/' + height
  if (cache.has(key)) return cache.get(key)
  let best = Infinity,
    result
  for (const a of [0.16, 0.21, 0.26, 0.31])
    for (const b of [0.38, 0.42, 0.46, 0.5, 0.54])
      for (const m of [0.12, 0.13, 0.14, 0.15, 0.16, 0.17, 0.18]) {
        const z = b + (1 - a) / 4
        if (2 * z - b > 0.95) continue
        const p = (x, y) => [width * x, height * y]
        const edges = [
          [p(0, 0), p(0, a), p(0, b), p(m, z)],
          [p(m, z), p(2 * m, 2 * z - b), p(4 * m, 1), p(1, 1)],
        ]
        // Penalize both total variation and concentration of curvature change.
        let k = 0,
          energy = 0,
          variation = 0,
          peak = 0,
          prev = edges[0][0]
        for (const edge of edges)
          for (let i = 1; i <= 20; i++) {
            const next = Math.abs(curvature(edge, i / 20)) * 1000,
              q = at(edge, i / 20)
            const ds = Math.hypot(q[0] - prev[0], q[1] - prev[1]),
              d = Math.abs(next - k)
            variation += d
            energy += (d * d) / ds
            peak = Math.max(peak, d / ds)
            k = next
            prev = q
          }
        const cost = variation + energy + 2 * peak
        if (cost < best) {
          best = cost
          result = edges
        }
      }
  if (!result) throw Error('Invalid smooth arch proportions')
  if (cache.size >= 256) cache.delete(cache.keys().next().value)
  cache.set(key, result)
  return result
}

export function smoothArch(outline, foot, { rail, distance, crown, turn, inside, crest, left, entryHandle }) {
  // Leave room for the entry turn on heavy stems before matching the crest.
  crown = Math.max(crown, Math.min(2.64 * rail, distance * 0.62))
  const outer = quarter(distance + rail - crown, crest - turn)
  const inner = quarter(distance / 2 - rail, inside - turn)
  // Solve the incoming control height for equal curvature at the outer crest.
  const lift = crest - 1.5 * Math.abs(curvature(outer[1], 1)) * left ** 2
  if (lift <= turn) throw Error('Reduce arch apex or join height for a smooth shoulder')
  function bend(edges, x, sign, reverse) {
    for (const e of reverse ? [...edges].reverse() : edges) {
      const controls = reverse ? [e[2], e[1], e[0]] : e.slice(1)
      outline.cubic(...controls.flatMap(([u, v]) => [x + sign * u, turn + v]))
    }
  }
  outline.cubic(entryHandle, lift, crown - left, crest, crown, crest)
  bend(outer, distance + rail, -1, true)
  outline
    .line(...foot.start)
    .append(foot)
    .line(distance - rail, turn)
  bend(inner, distance - rail, -1, false)
  bend(inner, rail, 1, true)
  return outline.close()
}
