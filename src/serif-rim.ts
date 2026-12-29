import type { Contour, Edge } from './geometry.js'
import { last, sub } from './metrics.js'

// A flat arm can conceal part of a dished serif after union. In a section
// through the step the ink is still connected. Follow the exposed boundary
// and require the flat to continue in the same direction as the rim. At a
// real serif tip the outline turns back on itself instead.
export function clippedRims({ edges, closed }: Contour, height = 700) {
  const hits: { edge: number; before: boolean; after: boolean; level: number; depth: number }[] = []
  if (!closed || edges.length < 5) return hits
  const edge = (i: number) => edges[(i + edges.length) % edges.length]
  const delta = (e: Edge) => sub(last(e), e[0])
  const limit = 0.032 * height
  for (let i = 0; i < edges.length; i++) {
    const e = edges[i]
    if (e.length !== 4) continue
    const [span, rise] = delta(e)
    if (Math.abs(span) < 0.011 * height || Math.abs(rise) > limit) continue
    // A shallow, monotone-in-x rim, including the tiny window left between
    // two overlapping arms. Ignore the upright curves of the brackets.
    if (e.some(([x, y], j) => j && ((x - e[j - 1][0]) * span <= 0 || Math.abs(y - e[0][1]) > limit * 1.6))) continue
    const cut = (dir: number) => {
      const wall = edge(i + dir), rail = edge(i + 2 * dir)
      if (wall.length !== 2 || rail.length !== 2) return false
      const [x, y] = delta(wall), [run, tilt] = delta(rail)
      return Math.abs(y) >= 0.35 && Math.abs(y) <= limit && Math.abs(x) <= 0.88 * Math.abs(y) + 0.06 &&
        Math.abs(tilt) < 0.18 && Math.abs(run) > 0.04 * height && span * run > 0
    }
    const before = cut(-1), after = cut(1)
    if (!before && !after) continue
    const level = before ? edge(i - 1)[0][1] : e[0][1]
    if (Math.abs((after ? last(edge(i + 1)) : last(e))[1] - level) > 0.18) continue
    const depths = e.map(p => p[1] - level)
    const depth = Math.abs(depths[0]) > Math.abs(depths[3]) ? depths[0] : depths[3]
    if (depths.some(d => Math.sign(depth) * d < -0.18 || Math.abs(d) > Math.abs(depth) * 1.9 + 0.18)) continue
    if (!before || !after) {
      // Only one side is covered. The free end must be a genuine lip,
      // projecting beyond a bracket on the same side of the baseline.
      const lip = edge(i + (before ? 1 : -1))
      const [dx, dy] = delta(lip)
      if (lip.length !== 2 || Math.abs(dx) > Math.abs(dy) || Math.abs(dy) > height * 0.12 ||
        dy * (before ? 1 : -1) * Math.sign(depth) < Math.abs(depth) - 0.18) continue
    }
    hits.push({ edge: i, before, after, level, depth })
  }
  return hits
}
