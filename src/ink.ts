/** Compare the filled ink of several shapes with the result of merging them. */
import { type Point, type Shape } from './geometry.js'
import { roots } from './metrics.js'
import { filled, type Interval } from './section.js'

/** Ink differences below this are numerical noise. */
export const inkTolerance = 0.125
/** A difference this deep changes the drawing. Anything less is too thin to see. */
export const visibleInk = 1

// The first stretch of an interval that no other interval covers.
function gap([a, b]: Interval, others: readonly Interval[], tolerance: number): Interval | undefined {
  let covered = a
  for (const [left, right] of others) {
    if (left - covered > tolerance) return [covered, Math.min(left, b)]
    covered = Math.max(covered, right)
    if (covered >= b) return
  }
  return b - covered > tolerance ? [covered, b] : undefined
}

// One stretch of an edge that only rises or only falls across an axis.
type Piece = { low: number; high: number; up: boolean; from: number; to: number; across: number[]; along: number[] }
const known = new WeakMap<Shape, Piece[][]>()
const blend = (n: number[], t: number) => {
  if (n.length === 2) return n[0] + (n[1] - n[0]) * t
  const u = 1 - t
  return u * u * (u * n[0] + 3 * t * n[1]) + t * t * (3 * u * n[2] + t * n[3])
}
// Split each edge once. A merge is cut at hundreds of levels, and glyphs repeat.
function pieces(shape: Shape): Piece[][] {
  let split = known.get(shape)
  if (split) return split
  split = [[], []]
  for (const { edges } of shape.contours)
    for (const e of edges)
      for (const axis of [0, 1]) {
        const across = e.map((p) => p[axis]),
          along = e.map((p) => p[1 - axis]),
          turns = [0, 1]
        if (across.length === 4) {
          const [a, b, c, d] = across
          for (const t of roots(d - 3 * c + 3 * b - a, 2 * (c - 2 * b + a), b - a)) if (t > 0 && t < 1) turns.push(t)
          turns.sort((a, b) => a - b)
        }
        for (let i = 1; i < turns.length; i++) {
          const from = turns[i - 1],
            to = turns[i],
            start = blend(across, from),
            end = blend(across, to)
          if (start !== end)
            split[axis].push({
              low: Math.min(start, end),
              high: Math.max(start, end),
              up: start < end,
              from,
              to,
              across,
              along,
            })
        }
      }
  known.set(shape, split)
  return split
}
// Find where a level meets a shape, and return the filled intervals.
function crossings(shape: Piece[], level: number): Interval[] {
  const hits: number[][] = []
  for (const { low, high, up, from, to, across, along } of shape) {
    if (level < low || level >= high) continue
    let t = (level - across[0]) / (across[1] - across[0])
    if (across.length === 4) {
      // Newton steps, kept inside a shrinking bracket.
      let a = from,
        b = to
      const [p, q, r, s] = across
      t = a + ((b - a) * (up ? level - low : high - level)) / (high - low)
      for (let i = 0; i < 40; i++) {
        const miss = blend(across, t) - level
        if (Math.abs(miss) < 1e-7) break
        if (miss > 0 === up) b = t
        else a = t
        const u = 1 - t,
          slope = 3 * (u * u * (q - p) + 2 * u * t * (r - q) + t * t * (s - r)),
          next = t - miss / slope
        t = next > a && next < b ? next : (a + b) / 2
      }
    }
    hits.push([blend(along, t), up ? 1 : -1])
  }
  return filled(hits)
}

/** Return a point where a union has lost or added ink deeper than the tolerance.
 * Cut between every pair of neighboring knots and extrema, along both axes.
 * Bounds alone cannot show a loss inside the letter. A retraced spur has
 * bounds but no ink, so only an actual interval of absent ink counts. */
export function missingInk(
  shapes: readonly Shape[],
  result: Shape | null,
  tolerance = inkTolerance,
): Point | undefined {
  const inputs = shapes.map(pieces),
    output = result ? pieces(result) : [[], []]
  const stations = [0, 1].map((axis) => {
    const set = new Set<number>()
    for (const shape of [...inputs, output]) for (const p of shape[axis]) set.add(p.low).add(p.high)
    return set
  })
  const cut = (axis: number, level: number) =>
    // Union the filled intervals of each input separately. A counter in one
    // layer is not a cut through every other layer.
    [
      inputs.flatMap((shape) => crossings(shape[axis], level)).sort(([a], [b]) => a - b),
      crossings(output[axis], level),
    ] as const
  // A long cut along a thin sliver proves little. Cross it the other way too.
  const depth = (axis: number, level: number, [a, b]: Interval, side: number) => {
    const middle = (a + b) / 2,
      rows = cut(1 - axis, middle)
    for (const span of rows[side]) {
      let rest: Interval | undefined = span
      while ((rest = gap(rest, rows[1 - side], 0))) {
        if (rest[0] <= level && rest[1] >= level) return Math.min(b - a, rest[1] - rest[0])
        if (rest[1] >= span[1]) break
        rest = [rest[1], span[1]]
      }
    }
    return 0
  }
  for (const [axis, set] of stations.entries()) {
    const levels = [...set].sort((a, b) => a - b)
    for (let i = 1; i < levels.length; i++) {
      if (levels[i] - levels[i - 1] < inkTolerance) continue
      const level = (levels[i] + levels[i - 1]) / 2,
        rows = cut(axis, level)
      for (const side of [0, 1])
        for (const span of rows[side]) {
          let rest: Interval | undefined = span
          while ((rest = gap(rest, rows[1 - side], tolerance))) {
            if (depth(axis, level, rest, side) > tolerance) {
              const middle = (rest[0] + rest[1]) / 2
              return axis ? [middle, level] : [level, middle]
            }
            if (rest[1] >= span[1]) break
            rest = [rest[1], span[1]]
          }
        }
    }
  }
}
