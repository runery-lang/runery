/** Checks on the motion of the pen, before the ink hides it. ribbon() keeps its
 * centerline, so a finished letter can still show how each stroke was drawn. */
import { strokes, type Stroke } from './boundary.js'
import { at, curvature, distance, type Edge, type Point, type Shape } from './geometry.js'
import { cross, finding, norm, positions, round, roundPt, sub, turn, velocity, type Finding } from './metrics.js'

// A bend the other way has to be this large before it reads as a wobble.
const reversal = 4
// How far a loop can cave in before it stops looking full.
const dent = 3
const samples = 32
const spacing = 6

type Station = { at: Point; heading: number; length: number }
function follow(edges: readonly Edge[]): Station[] {
  const out: Station[] = []
  let heading = 0,
    length = 0,
    last: Point | undefined
  for (const e of edges)
    for (let k = out.length ? 1 : 0; k <= samples; k++) {
      const t = k / samples,
        p = at(e, t),
        v = velocity(e, t)
      if (norm(v) < 1e-6) continue
      if (last) heading += turn(last, v)
      last = v
      if (out.length) length += distance(out[out.length - 1].at, p)
      out.push({ at: p, heading, length })
    }
  return out
}

// A short bend one way, between two larger bends the other way.
function reversals(path: Station[]): Finding[] {
  const peaks = [0]
  let sign = 0,
    peak = 0
  for (let i = 1; i < path.length; i++) {
    const d = path[i].heading - path[peak].heading
    if (!sign && Math.abs(d) >= 0.6) sign = Math.sign(d)
    if (!sign) continue
    if (sign * d >= 0) peak = i
    else if (Math.abs(d) >= 0.6) {
      peaks.push(peak)
      peak = i
      sign *= -1
    }
  }
  peaks.push(path.length - 1)
  const bend = (a: number, b: number) => Math.abs(path[a].heading - path[b].heading)
  const out: Finding[] = []
  for (let j = 1; j < peaks.length - 2; j++) {
    let a = peaks[j],
      b = peaks[j + 1]
    // Leave the straight stretch at either end out of the measured run.
    while (a < b && bend(a + 1, peaks[j]) < 0.3) a++
    while (b > a && bend(b - 1, peaks[j + 1]) < 0.3) b--
    const back = bend(a, b),
      run = path[b].length - path[a].length
    if (back < reversal || back > 25 || run > 450) continue
    if (bend(peaks[j - 1], a) < 20 || bend(b, peaks[j + 2]) < 20) continue
    out.push({
      ...finding(
        'stroke_reversal',
        roundPt(path[a].at),
        0,
        'The pen bends backward in the middle of a curve that otherwise turns one way.',
        { reverseDegrees: round(back), length: round(run) },
      ),
      other: roundPt(path[b].at),
    })
  }
  return out
}

function hull(points: Point[]) {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const half = (list: Point[]) => {
    const out: Point[] = []
    for (const p of list) {
      while (out.length > 1 && cross(sub(out[out.length - 1], out[out.length - 2]), sub(p, out[out.length - 1])) <= 0)
        out.pop()
      out.push(p)
    }
    return out.slice(0, -1)
  }
  return [...half(sorted), ...half(sorted.reverse())]
}
// The smallest loops where a stroke crosses itself, each starting at its crossing.
function loops({ edges, widths }: Stroke) {
  const path: Point[] = edges.flatMap((e, i) => positions(e, spacing).slice(i ? 1 : 0))
  // The stroke starts inside the ink of whatever it leaves. Reach back a little
  // so a start that only touches the return still closes the loop.
  const first = velocity(edges[0], 0.001),
    reach = (widths[0] * 0.75) / (norm(first) || 1)
  path.unshift([path[0][0] - first[0] * reach, path[0][1] - first[1] * reach])
  const found: { from: number; to: number; points: Point[] }[] = []
  for (let i = 0; i < path.length - 1; i++)
    for (let j = i + 3; j < path.length - 1; j++) {
      const a = path[i],
        b = path[j],
        u = sub(path[i + 1], a),
        v = sub(path[j + 1], b),
        den = cross(u, v)
      if (Math.abs(den) < 1e-9) continue
      const s = cross(sub(b, a), v) / den,
        t = cross(sub(b, a), u) / den
      if (s < 0 || s >= 1 || t < 0 || t >= 1 || j - i < 12) continue
      found.push({ from: i, to: j, points: [[a[0] + s * u[0], a[1] + s * u[1]], ...path.slice(i + 1, j + 1)] })
    }
  // Several crossings can fall within one width of the pen, as at the foot of J.
  // Allow for that, or two loops and their shared crossing read as one dented loop.
  const slack = Math.ceil(Math.max(...widths) / spacing)
  const size = (l: (typeof found)[number]) => l.to - l.from
  return found.filter(
    (a) => !found.some((b) => size(b) < size(a) && b.from >= a.from - slack && b.to <= a.to + slack),
  )
}
function dents(stroke: Stroke): Finding[] {
  return loops(stroke).flatMap(({ points }) => {
    const outer = hull(points),
      deepest = new Map<number, { depth: number; at: Point }>()
    for (const p of points) {
      let depth = Infinity,
        side = 0
      outer.forEach((a, i) => {
        const along = sub(outer[(i + 1) % outer.length], a),
          d = Math.abs(cross(along, sub(p, a))) / norm(along)
        if (d < depth) [depth, side] = [d, i]
      })
      if (depth >= dent && depth > (deepest.get(side)?.depth ?? 0)) deepest.set(side, { depth, at: p })
    }
    return [...deepest.values()].map(({ depth, at }) =>
      finding('hollow_loop', roundPt(at), 0, 'One side of the loop caves inward.', { depth: round(depth) }),
    )
  })
}

// Optional measurements for tuning a stroke. Good lettering often breaks these.
function handles({ edges, widths }: Stroke): Finding[] {
  const out: Finding[] = []
  const note = (rule: string, p: Point, detail: string, evidence: Finding['evidence']) =>
    out.push(finding(rule, roundPt(p), 0, detail, evidence, 'note'))
  let tight: { at: Point; radius: number; limit: number } | undefined
  const close = () => {
    if (tight)
      note('pinched_turn', tight.at, 'The turn is tight for the width of the pen, so the white inside comes to a point.', {
        radius: round(tight.radius),
        limit: round(tight.limit),
      })
    tight = undefined
  }
  for (const [i, e] of edges.entries()) {
    if (e.length === 2) {
      close()
      continue
    }
    for (let k = 0; k <= samples; k++) {
      const t = k / samples
      if (norm(velocity(e, t)) < 1e-6) continue
      const radius = 1 / Math.abs(curvature(e, t)),
        limit = 0.62 * (widths[i] + (widths[i + 1] - widths[i]) * t)
      if (radius >= limit) close()
      else if (!tight || radius < tight.radius) tight = { at: at(e, t), radius, limit }
    }
    const u = sub(e[1], e[0]),
      v = sub(e[2], e[3]),
      w = sub(e[3], e[0]),
      den = cross(u, v),
      swing = Math.abs(turn(u, sub(e[3], e[2])))
    if (norm(u) < 0.5 || norm(v) < 0.5 || swing < 25) continue
    // How far each handle reaches toward the point where the two handle lines meet.
    const a = den / cross(w, v),
      b = den / cross(w, u)
    if (!(a > 0 && b > 0)) continue
    const high = Math.max(a, b),
      low = Math.min(a, b),
      evidence = { leaving: round(a), arriving: round(b) }
    if (high > 1.12)
      note('handle_overshoot', at(e, 0.5), 'A handle reaches past the corner where the two handle lines meet.', evidence)
    else if (swing >= 40 && (high > 0.92 || low < 0.33 || high / low > 2.2))
      note('handle_balance', at(e, 0.5), 'The two handles share the bend unevenly.', evidence)
  }
  close()
  return out
}

/** Check every ribbon() stroke that is still attached to this drawing. */
export function strokeChecks(shape: Shape, notes = false): Finding[] {
  return (strokes.get(shape) ?? []).flatMap((s) => [
    ...reversals(follow(s.edges)),
    ...dents(s),
    ...(notes ? handles(s) : []),
  ])
}
