// Opt-in comparison to a locked, approved outline in the same drawing coordinates.
// Sample both directions so missing and extra contours are equally visible.
// A control polygon within tolerance of its chord bounds the Bézier's error.
import { distance, split } from '../dist/index.js'
const cache = new WeakMap()
function squared([x, y], [[a, b], [c, d]]) {
  const dx = c - a,
    dy = d - b
  const u = Math.max(0, Math.min(1, ((x - a) * dx + (y - b) * dy) / (dx * dx + dy * dy || 1)))
  return (x - a - u * dx) ** 2 + (y - b - u * dy) ** 2
}
function flatten(shape) {
  if (cache.has(shape)) return cache.get(shape)
  const pieces = [],
    edges = new Map()
  function walk(e) {
    const s = [e[0], e.at(-1)]
    if (e.length === 4 && Math.max(squared(e[1], s), squared(e[2], s)) > 0.01 ** 2) {
      const [a, b] = split(e)
      walk(a)
      walk(b)
    } else pieces.push(s)
  }
  for (const c of shape.contours)
    for (const e of c.edges) {
      const start = pieces.length
      walk(e)
      edges.set(JSON.stringify(e), pieces.slice(start))
    }
  const result = { edges, pieces }
  cache.set(shape, result)
  return result
}
function nearest(lines, p) {
  let best = Infinity
  for (const s of lines) {
    const [a, b] = s,
      dx = p[0] - a[0],
      dy = p[1] - a[1]
    if (dx * (p[0] - b[0]) > 0 && Math.min(dx * dx, (p[0] - b[0]) ** 2) >= best) continue
    if (dy * (p[1] - b[1]) > 0 && Math.min(dy * dy, (p[1] - b[1]) ** 2) >= best) continue
    best = Math.min(best, squared(p, s))
  }
  return best
}
export function outlineDrift(reference, current) {
  let worst = { distance: 0 }
  function measure(a, b, side) {
    for (const [key, lines] of a.edges)
      if (!b.edges.has(key))
        for (const [p, q] of lines) {
          const n = Math.max(1, Math.ceil(distance(p, q) / 4))
          for (let j = 0; j < n; j++) {
            const u = j / n,
              x = [p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u]
            const d = Math.sqrt(nearest(b.pieces, x))
            if (d > worst.distance) worst = { distance: d, at: x, side }
          }
        }
  }
  const a = flatten(reference),
    b = flatten(current)
  measure(a, b, 'reference')
  measure(b, a, 'current')
  return worst
}
