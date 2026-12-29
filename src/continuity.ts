/** Visible-boundary checks inspired by Runery's continuity.py.
 * A model may use the witnesses and residuals without parsing prose. */
import { roundCapJoins } from './flow.js'
import { distance, type Point, type Edge, type Contour } from './geometry.js'
import {
  cross,
  dot,
  norm,
  turn,
  round,
  roundPt,
  unit,
  sub,
  rotateTo,
  headings,
  positions,
  last,
  locate,
  lengths,
  mix,
  degrees,
  finding,
  type Finding,
} from './metrics.js'

interface Piece {
  capJoin: boolean
  start: Point
  end: Point
  pts: Point[]
  turn: number
  top: number
  bottom: number
  right: number
  line: boolean
}
function pieces(contour: Contour): Piece[] {
  const parts: Piece[] = []
  const joins = contour.closed ? roundCapJoins(contour.edges) : undefined
  for (const [i, e] of contour.edges.entries()) {
    const d = sub(last(e), e[0])
    function first(v: Point, e: Edge, sign: number) {
      for (let i = 1; i < e.length; i++) {
        const p = e[sign === 1 ? i : e.length - 1 - i],
          z = sign === 1 ? sub(p, v) : sub(v, p)
        if (norm(z)) return unit(z)
      }
      return unit(d)
    }
    const start = first(e[0], e, 1),
      end = first(last(e), e, -1)
    if (norm(start) && norm(end)) {
      let top = -Infinity,
        bottom = Infinity,
        right = -Infinity
      for (const p of e) {
        top = Math.max(top, p[1])
        bottom = Math.min(bottom, p[1])
        right = Math.max(right, p[0])
      }
      parts.push({
        capJoin: joins?.has(i) ?? false,
        start,
        end,
        pts: positions(e, 3),
        turn: 0,
        top,
        bottom,
        right,
        line: e.length === 2,
      })
    }
  }
  parts.forEach((p, i) => {
    p.turn = turn(parts[(i + parts.length - 1) % parts.length].end, p.start)
  })
  return parts
}
function sections(parts: Piece[], angle: number, separateCaps = false) {
  const cuts = parts.flatMap((p, i) => (Math.abs(p.turn) > angle || (separateCaps && p.capJoin) ? [i] : []))
  if (!cuts.length) return [{ parts, closed: true }]
  const twice = parts.concat(parts)
  return cuts.map((i, j) => ({ parts: twice.slice(i, cuts[j + 1] ?? cuts[0] + parts.length), closed: false }))
}
// A softened corner between two straight edges is a corner, not a bend. The run must
// be short, turn one way and have a longer straight edge on each side.
function corners(parts: Piece[], closed: boolean) {
  const n = parts.length,
    sizes = parts.map((p) => last(lengths(p.pts))),
    starts = sizes.map((_, i) => sizes.slice(0, i).reduce((a, b) => a + b, 0)),
    soft: [number, number][] = [],
    inside = new Set<number>()
  for (let i = 0; i < n; i++) {
    if (!parts[i].line) continue
    let run = 0,
      swing = 0,
      total = 0,
      j = i + 1
    for (; j < i + n && (closed || j < n) && !parts[j % n].line && run <= 40; j++) {
      const p = parts[j % n],
        steps = headings(p.pts)
      run += sizes[j % n]
      swing += Math.abs(p.turn)
      total += p.turn
      for (let k = 1; k < steps.length; k++) {
        swing += Math.abs(steps[k] - steps[k - 1])
        total += steps[k] - steps[k - 1]
      }
    }
    if (!run || run > 40 || j >= i + n || (!closed && j >= n) || !parts[j % n].line) continue
    if (Math.min(sizes[i], sizes[j % n]) < run || Math.abs(total) < 8 || swing > Math.abs(total) + 1) continue
    const from = starts[(i + 1) % n]
    soft.push([from, from + run])
    for (let k = i + 1; k < j; k++) inside.add(k % n)
  }
  // Every other curve is a bend, and any window that reaches one is still measured.
  const bends = parts.flatMap((p, i): [number, number][] =>
    p.line || inside.has(i) ? [] : [[starts[i], starts[i] + sizes[i]]],
  )
  return { soft, bends }
}
function basis() {
  const vectors: number[][] = []
  for (let k = 0; k < 6; k++) {
    const p = Array.from({ length: 81 }, (_, i) => (i / 40 - 1) ** k)
    for (const q of vectors) {
      const dot = p.reduce((sum, v, i) => sum + v * q[i], 0)
      for (let j = 0; j < p.length; j++) p[j] -= dot * q[j]
    }
    const scale = Math.hypot(...p)
    vectors.push(p.map((v) => v / scale))
  }
  return vectors
}
const polynomials = basis()
function rms(samples: Point[], start: number, t: number, X: Float64Array, Y: Float64Array) {
  const origin = t > 1e-6 ? mix(samples[start], samples[start + 1], t) : samples[start]
  let err = 0
  for (let i = 0; i <= 80; i++) {
    const p = samples[start + i],
      q = samples[start + i + 1]
    const x = (t > 1e-6 ? p[0] + (q[0] - p[0]) * t : p[0]) - origin[0]
    const y = (t > 1e-6 ? p[1] + (q[1] - p[1]) * t : p[1]) - origin[1]
    X[i] = x
    Y[i] = y
    err += x * x + y * y
  }
  for (const vec of polynomials) {
    let x = 0,
      y = 0
    for (let i = 0; i < 81; i++) {
      x += vec[i] * X[i]
      y += vec[i] * Y[i]
    }
    err -= x * x + y * y
  }
  return Math.sqrt(Math.max(0, err) / 81)
}
// A short quarter-turn at the end of a rail (a serif bracket) and a
// shoulder beyond the rail are independent curves. Fitting both in one
// polynomial reports a bump on a perfectly straight stem. Check each turn
// at the original resolution with the common tangent continued through
// the full 240-unit window, as on a taller stem. Neither turn is dropped.
function sweepSections(edges: Piece[]): { parts: Piece[]; closed: boolean; startAt?: Point; endAt?: Point }[] {
  return sections(edges, 8, true).flatMap(({ parts, closed }) => {
    const keep = [{ parts, closed }]
    if (closed || parts.length < 3) return keep
    for (let i = 1; i < parts.length - 1; i++) {
      const rail = parts[i]
      if (!rail.line || parts[i - 1].line) continue
      let j = i + 1
      while (j < parts.length && parts[j].line && Math.abs(parts[j].turn) < 1e-6) j++
      if (j === parts.length || parts[j].line) continue
      const a = rail.pts[0],
        b = last(parts[j - 1].pts),
        span = distance(a, b)
      if (span < 60 || span >= 240 || Math.abs(rail.turn) > 0.1 || Math.abs(parts[j].turn) > 0.1) continue
      const bracket = (end: Piece[], heading: Point) => {
        if (end.some((p) => p.line) || Math.abs(dot(heading, rail.start)) > 0.45) return false
        return end.reduce((sum, p) => sum + last(lengths(p.pts)), 0) <= 110
      }
      const before = parts.slice(0, i),
        after = parts.slice(j)
      if (!bracket(before, parts[0].start) && !bracket(after, last(parts).end)) continue
      const continuation = (from: Point, to: Point) => mix(from, to, 240 / span)
      return [
        { parts: [...before, { ...rail, pts: [a, continuation(a, b)] }], closed: false, endAt: a },
        { parts: [{ ...rail, turn: 0, pts: [continuation(b, a), b] }, ...after], closed: false, startAt: b },
      ]
    }
    return keep
  })
}
function sweep(edges: Piece[], id: number) {
  let best: Finding | undefined,
    peak = -1,
    excess = 0,
    windows = 0
  // Retain full sampling density and reuse the three working arrays for all
  // windows on a contour. A turn of 45° in 30 units ends a sweep candidate.
  const h = new Float64Array(80),
    X = new Float64Array(81),
    Y = new Float64Array(81)
  for (const { parts, closed, startAt, endAt } of sweepSections(edges)) {
    if (!parts.length || (parts.length === 1 && parts[0].line)) continue
    const pts = parts.flatMap((e) => e.pts.slice(0, -1))
    pts.push(last(last(parts).pts))
    const s = lengths(pts),
      n = last(s)
    if (n < 240 || n > 100000) continue
    const span = closed ? n : n - 240,
      m = Math.ceil(span / 18)
    const samples = Array.from({ length: Math.ceil(span / 3) + 81 }, (_, i) =>
      locate(pts, s, closed ? (i * 3) % n : Math.min(i * 3, n)),
    )
    const angles = headings(samples),
      { soft, bends } = corners(parts, closed)
    windowsLoop: for (let j = 0; j < m + Number(!closed); j++) {
      const x = (span * j) / (m || 1) / 3,
        i = Math.floor(x),
        t = x - i
      const from = x * 3
      const over = ([l, r]: [number, number]) =>
        [0, closed ? n : 0].some((d) => from < r + d && from + 240 > l + d)
      if (soft.some(over) && !bends.some(over)) continue
      let min = Infinity,
        max = -Infinity
      for (let k = 0; k < 80; k++) {
        const a = angles[i + k]
        const value = t > 1e-6 ? a + (angles[i + k + 1] - a) * t : a
        if (k >= 10 && Math.abs(value - h[k - 10]) >= 45) continue windowsLoop
        min = Math.min(min, value)
        max = Math.max(max, value)
        h[k] = value
      }
      if (max - min < 20 || max - min > 135) continue
      let variation = 0
      for (let a = 0; a + 9 < h.length; a++) variation += Math.abs(h[a + 9] - h[a + 1] - (h[a + 8] - h[a]))
      const residual = rms(samples, i, t, X, Y),
        ratio = Math.max(residual / 1.118, variation / 77.15)
      if (ratio >= 1) {
        windows++
        excess += ratio - 1
      }
      if (ratio > peak) {
        const mid = t > 1e-6 ? mix(samples[i + 40], samples[i + 41], t) : samples[i + 40]
        peak = ratio
        // Point to the actual tangent contact when the center of a
        // diagnostic window falls on the continued straight edge.
        const at = startAt && from + 120 < 240 ? startAt : endAt && from + 120 > n - 240 ? endAt : mid
        best = finding('curve_sweep', at, id, 'Uneven sweep over 240 units. Check both sides of this bend.', {
          ratio,
          rms: round(residual, 4),
          variation: round(variation),
        })
      }
    }
  }
  // Keep the same peak test while making progress on other failing windows
  // measurable. Repeated terminals can have exactly equal peak scores.
  if (best) {
    best.evidence.windows = windows
    best.evidence.excess = round(excess, 6)
  }
  return best
}
function exposed(es: Piece[], i: number, sign: number) {
  const pts: Point[] = []
  for (let j = 0; j < es.length; j++) {
    const k = (i + j * sign + es.length) % es.length
    if (j && Math.abs(es[k].turn) > 6) break
    pts.push(...(sign === 1 ? es[k].pts : [...es[(k + es.length - 1) % es.length].pts].reverse()))
    if (distance(pts[0], last(pts)) >= 80) break
  }
  const s = lengths(pts)
  if (last(s) < 25) return
  return Array.from({ length: 33 }, (_, i) => locate(pts, s, (i * Math.min(last(s), 75)) / 32))
}
function wall(pts: Point[], heading: Point, dir: Point) {
  const p = pts.map((z) => rotateTo(sub(z, pts[0]), dir)),
    x = last(p)[0]
  if (Math.abs(x) < 18 || p.some((v, i) => i && (v[0] - p[i - 1][0]) * x <= 0)) return
  const m = cross(dir, heading) / dot(dir, heading)
  const c = p.reduce((a, [x, y]) => a + x * x * (y - m * x), 0) / p.reduce((a, [x]) => a + x ** 4, 0)
  const err = Math.max(...p.map(([x, y]) => Math.abs(y - m * x - c * x * x)))
  return { m, c, err, span: Math.abs(x) }
}
function inside(all: Piece[][], [x, y]: Point) {
  // Winding on the densely sampled union. Used only as supporting evidence for a hidden edge.
  let winding = 0
  for (const es of all)
    for (const piece of es) {
      if (y < piece.bottom || y >= piece.top || x >= piece.right) continue
      const pts = piece.pts
      for (let j = 1; j < pts.length; j++) {
        const a = pts[j - 1],
          b = pts[j]
        if (a[1] > y !== b[1] > y && x < a[0] + ((y - a[1]) * (b[0] - a[0])) / (b[1] - a[1]))
          winding += b[1] > a[1] ? 1 : -1
      }
    }
  return Boolean(winding)
}
const square = (a: Point, b: Point) => ((d) => Math.min(d, 180 - d))(Math.abs(turn(a, b)))
// Thickness of the bar that stops at this corner, read along the stem it stops on.
function bar(
  tips: { p: Point; incoming: Point; outgoing: Point }[],
  p: Point,
  along: Point,
  stem: Point,
  leaving: boolean,
) {
  let best = Infinity
  for (const t of tips) {
    const z = sub(t.p, p)
    if (!norm(z) || Math.abs(cross(z, stem)) > 1 + 0.08 * norm(z)) continue
    if (dot(leaving ? t.outgoing : t.incoming, along) < -0.999) best = Math.min(best, Math.abs(cross(along, z)))
  }
  return best
}
function crossings(all: Piece[][]) {
  const tips = all.flatMap((es, id) =>
    es.flatMap((e, i) => {
      if (e.turn <= -147 || e.turn >= -33) return []
      return [
        {
          id,
          p: e.pts[0],
          incoming: es[(i + es.length - 1) % es.length].end,
          outgoing: e.start,
          before: exposed(es, i, -1),
          after: exposed(es, i, 1),
        },
      ]
    }),
  )
  const links = new Map<Point, Point>(),
    matches: { from: Point; to: Point; f: Finding }[] = []
  for (const a of tips) {
    if (!a.before) continue
    let shortest = 225,
      chosen
    for (const b of tips) {
      const gap = distance(a.p, b.p)
      if (!b.after || gap <= 20 || gap >= shortest) continue
      const dir = unit(sub(b.p, a.p)),
        angle = Math.abs(turn(a.incoming, b.outgoing))
      if (
        Math.abs(turn(a.outgoing, b.incoming)) < 150 ||
        angle > 50 ||
        Math.max(Math.abs(turn(dir, a.incoming)), Math.abs(turn(dir, b.outgoing))) > 35
      )
        continue
      const l = wall(a.before, a.incoming, dir),
        r = wall(b.after, b.outgoing, dir)
      if (!l || !r) continue
      const fit = Math.max(l.err, r.err)
      if (fit >= 1.5 || Math.min(l.span, r.span) < Math.min(45, gap * 0.4)) continue
      if (![0.12, 0.3, 0.5, 0.7, 0.88].every((t) => inside(all, mix(a.p, b.p, t)))) continue
      const miss = round(Math.abs(((l.m + r.m) * gap) / 2 + ((l.c - r.c) * gap ** 2) / 4), 3)
      const straight = Math.max(Math.abs(l.c) * l.span, Math.abs(r.c) * r.span) < 0.015 && fit < 0.5
      const reach = round(Math.min(distance(last(a.before), a.p), distance(last(b.after), b.p)))
      // Two parallel bars that each stop on one stem are two bars, not a broken
      // stroke, once they are out of line by more than two fifths of their thickness.
      if (
        straight &&
        angle < 1 &&
        Math.min(square(a.incoming, a.outgoing), square(b.incoming, b.outgoing)) > 60
      ) {
        const wide = Math.max(
            bar(tips, a.p, a.incoming, a.outgoing, true),
            bar(tips, b.p, b.outgoing, b.incoming, false),
          ),
          offset = Math.abs(cross(a.incoming, sub(b.p, a.p)))
        const across = Math.abs(dot(a.incoming, sub(b.p, a.p)))
        if (offset > wide * 0.4 && across < wide * 1.5) continue
        // A high-contrast design can have a stem several times the bar
        // thickness. If there is at least a whole bar of clear vertical
        // separation between the two complete ends on parallel rails,
        // a projected crossing would miss the other bar altogether.
        if (offset >= 2 * wide && dot(a.outgoing, b.incoming) < -0.999) continue
      }
      const ratio = miss / (straight ? 8 : 15)
      const f = finding(
        'stroke_continuation',
        a.p,
        a.id,
        'Projected edges miss by ' + miss + ' units across the crossing.',
        {
          ratio,
          miss,
          gap: round(gap),
          angle: round(angle),
          reach,
          fit: round(fit, 3),
          edge: straight ? 'straight' : 'curved',
        },
      )
      f.other = roundPt(b.p)
      shortest = gap
      chosen = { from: a.p, to: b.p, f }
    }
    if (chosen) {
      links.set(chosen.from, chosen.to)
      matches.push(chosen)
    }
  }
  return matches
    .filter(({ from, to, f: { evidence: e } }) => {
      if (e.edge !== 'straight' || (Number(e.reach) >= 75 && Number(e.angle) <= 18)) return true
      return links.get(links.get(links.get(to)!)!) === from
    })
    .map((m) => m.f)
}
function lower(es: Piece[]) {
  let low = Infinity
  for (const e of es) low = Math.min(low, e.pts[0][0] + e.pts[0][1])
  for (const { parts, closed } of sections(es, 30)) {
    if (closed || !parts.length) continue
    const pts = parts.flatMap((p) => p.pts)
    if (pts[0][1] < last(pts)[1]) pts.reverse()
    if (
      pts[0][0] >= last(pts)[0] ||
      !pts.some(([x, y]) => x + y <= low + 1) ||
      !pts.some((p) => p[1] < last(pts)[1] - 5)
    )
      continue
    const s = lengths(pts)
    if (last(s) < 100) continue
    const points = Array.from({ length: 501 }, (_, i) => locate(pts, s, (i * last(s)) / 500)),
      h = headings(points)
    if (last(h) - h[0] > 125 && last(h) - h[0] < 245) return { points, h }
  }
}
function bowl(all: Piece[][]) {
  if (all.length !== 3) return
  const areas = all.map((es) =>
    es.reduce((sum, { pts }) => sum + pts.reduce((v, p, i) => (i ? v + cross(pts[i - 1], p) : v), 0), 0),
  )
  if (areas.filter((n) => n > 0).length !== 1) return
  const outside = areas.findIndex((n) => n > 0)
  const base = all.map((es) => es.reduce((y, e) => Math.min(y, ...e.pts.map((p) => p[1])), Infinity))
  const inside = base.indexOf(Math.min(...base.filter((_, i) => i !== outside)))
  const a = lower(all[outside]),
    b = lower(all[inside])
  if (!a || !b) return
  const h = a.h,
    angles = b.h
  const reverse = Math.max(...angles) - last(angles)
  let deficit = 0,
    pt = b.points[angles.indexOf(Math.max(...angles))],
    id = inside
  for (let k = 45; k <= 100; k += 5)
    for (let i = 0; i < h.length - 3 * k; i += 2) {
      const low = Math.min(h[i + k] - h[i], h[i + 3 * k] - h[i + 2 * k]),
        d = h[i + 2 * k] - h[i + k]
      const m = i + Math.floor((3 * k) / 2)
      if (low > 8 && h[i + 3 * k] - h[i] < 145 && d > 0 && d < low - deficit && Math.abs(h[m]) < 35) {
        deficit = low - d
        pt = a.points[m]
        id = outside
      }
    }
  const widths: number[] = []
  for (let angle = -90; angle <= 20; angle += 2) {
    const stops = angles.flatMap((x, i) => (x <= angle && angle < angles[i + 1] ? [i] : []))
    if (stops.length !== 1) break
    const i = stops[0],
      t = (angle - angles[i]) / (angles[i + 1] - angles[i])
    const start = mix(b.points[i + 1], mix(b.points[i], b.points[i + 2], t), 0.5)
    const axis: Point = [Math.cos(angle / degrees), Math.sin(angle / degrees)]
    let best = Infinity,
      index = -1,
      prev = rotateTo(sub(a.points[0], start), axis)
    for (let j = 1; j < a.points.length; j++) {
      const q = rotateTo(sub(a.points[j], start), axis)
      if (prev[0] <= 0 && q[0] > 0) {
        const w = -mix(prev, q, -prev[0] / (q[0] - prev[0]))[1]
        if (w > 0 && w < best) {
          best = w
          index = j - 1
        }
      }
      prev = q
    }
    if (index < 0 || Math.abs(h[index] - angle) > 15) break
    widths.push(best)
  }
  const rebound = widths.length === 56 ? 100 * (last(widths) / Math.min(...widths) - 1) : null
  const ratio = [reverse / 3, deficit / 8, (rebound ?? 0) / 8].sort((x, y) => x - y)[1]
  return finding('bowl_rebound', pt, id, 'Two signals suggest an uneven lower bowl. Inspect both edges.', {
    ratio,
    reverse: round(reverse),
    deficit: round(deficit),
    rebound: rebound === null ? null : round(rebound),
  })
}
/** Requires oriented union contours, CCW outside. No witness is different from a pass. */
export function continuity(contours: readonly Contour[], key: string) {
  const all = contours.map(pieces),
    result = crossings(all)
  if (key === '&') {
    const h = bowl(all)
    if (h) result.push(h)
  }
  all.forEach((es, i) => {
    const row = sweep(es, i)
    if (row) result.push(row)
  })
  return result
}
