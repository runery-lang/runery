import { contains, at, curvature, distance, tangent, Shape, portion } from '../dist/index.js'
import { turn, sub, cross, unit, velocity } from '../dist/metrics.js'
const chord = (e) => distance(e[0], e.at(-1))
const angle = (a, b) => Math.abs(turn(tangent(a, 1), tangent(b, 0)))
const valid = (e) => distance(e[0], e[1]) > 1e-6 && distance(e.at(-2), e.at(-1)) > 1e-6

// Opposing, nearly coincident cut faces on the same or different contours.
function cracks(contours, hits, shape) {
  for (const [i, c] of contours.entries())
    for (const other of contours.slice(i))
      for (const a of c.edges)
        if (a.length === 2 && chord(a) > 15)
          for (const b of other.edges)
            if (
              b.length === 2 &&
              chord(b) > 15 &&
              (c !== other || c.edges.indexOf(a) < c.edges.indexOf(b)) &&
              angle(a, b) > 178
            ) {
              const u = tangent(a, 0),
                v = sub(b[0], a[0])
              const gap = Math.abs(cross(u, v))
              if (gap < 0.1 || gap > 14) continue
              const hi = u[0] * v[0] + u[1] * v[1],
                lo = hi - chord(b)
              const overlap = Math.min(hi, chord(a)) - Math.max(lo, 0)
              if (overlap <= 12 || overlap <= 0.65 * Math.min(chord(a), chord(b))) continue
              const middle = Math.max(lo, 0) + overlap / 2
              const p = at(a, middle / chord(a)),
                q = at(b, (hi - middle) / chord(b))
              const center = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]
              // Parallel faces bounding ink are a hairline, not a gap.
              if (!contains(shape, center)) hits.push({ rule: 'broken_stroke', at: center, gap })
            }
}

// A rail leaves the chord and returns to the same heading. Only suggest
// straightening when several connected pieces support the same axis.
function rail(es) {
  const p = es[0][0],
    q = es.at(-1).at(-1),
    u = unit(sub(q, p))
  if (
    distance(p, q) < 85 ||
    Math.abs(turn(tangent(es[0], 0), u)) > 1 ||
    Math.abs(turn(tangent(es.at(-1), 1), u)) > 1
  )
    return
  let peak = 0,
    point
  for (const e of es)
    for (let j = 0; j <= 8; j++) {
      const x = at(e, j / 8),
        h = Math.abs(cross(sub(x, p), u))
      if (h > peak) {
        peak = h
        point = x
      }
      if (Math.abs(turn(velocity(e, j / 8), u)) > 62) return
    }
  if (peak > 2 && peak < 0.17 * distance(p, q)) return { rule: 'bent_rail', at: point, peak }
}

// Compare against a single tangent-preserving cubic. Relative lengths of
// the incoming and outgoing handles estimate the split parameter.
// A displaced knot can retain G1 continuity but add two extra turns.
function displaced(es) {
  // Clamped splines also have proportional handles. Require evidence of
  // an actual break in curvature before proposing a different fit.
  if (!es.slice(1).some((e, i) => Math.abs(curvature(es[i], 1) - curvature(e, 0)) > 1e-6)) return
  const spans = [1]
  for (let i = 1; i < es.length; i++) {
    const a = es[i - 1],
      b = es[i]
    spans.push((spans.at(-1) * distance(b[0], b[1])) / distance(a[2], a[3]))
  }
  const total = spans.reduce((a, b) => a + b, 0)
  if (Math.min(...spans) < total * 0.15) return
  const a = es[0],
    b = es.at(-1)
  const extend = (p, q, f) => p.map((x, i) => x + ((q[i] - x) * total) / f)
  const e = [a[0], extend(a[0], a[1], 1), extend(b[3], b[2], spans.at(-1)), b[3]]
  if (chord(e) < 55) return
  let start = 0,
    peak = 0,
    point
  for (const [i, part] of es.slice(0, -1).entries()) {
    const end = start + spans[i] / total
    const l = portion(e, start, end)
    const v = sub(l[3], l[2]),
      u = sub(part[3], part[2])
    if (
      Math.abs(turn(v, u)) > 0.5 ||
      Math.abs(distance(l[2], l[3]) - distance(part[2], part[3])) > 0.02 * distance(part[2], part[3])
    )
      return
    const offset = Math.abs(cross(sub(l[3], part[3]), unit(u)))
    if (offset > peak) {
      peak = offset
      point = part[3]
    }
    start = end
  }
  if (peak > 2 && peak <= Math.min(28, 0.24 * chord(e)))
    return { rule: 'displaced_knot', at: point, offset: peak, replacement: e }
}

// Remove exact subdivision seams before looking at handle ratios. A
// harmless change in the number of nodes must not create a new defect.
function canonical(edges) {
  const chain = []
  for (const e of edges) {
    chain.push(e)
    while (chain.length >= 2) {
      const [a, b] = chain.slice(-2)
      if (a.length !== b.length || !valid(a) || !valid(b) || angle(a, b) > 1e-5) break
      if (a.length === 2) {
        chain.splice(-2, 2, [a[0], b[1]])
        continue
      }
      const u = distance(a[2], a[3]),
        v = distance(b[1], b[0]),
        t = u / (u + v)
      if (t < 1e-5 || t > 1 - 1e-5) break
      const extend = (p, q, k) => p.map((x, i) => x + (q[i] - x) / k)
      const curve = [a[0], extend(a[0], a[1], t), extend(b[3], b[2], 1 - t), b[3]]
      const test = portion(curve, 0, t)
      if (distance(test[2], a[2]) > 1e-5 || distance(test[3], a[3]) > 1e-5) break
      chain.splice(-2, 2, curve)
    }
  }
  return { edges: chain }
}

// A degree-elevated quadratic has a single implied control point. A lone
// inconsistent pair in a field of quadratics merits inspection. This is
// construction evidence only, so it stays out of the default sheet.
function construction(contours, hits) {
  const curves = []
  for (const [contour, { edges }] of contours.entries())
    for (const [index, e] of edges.entries()) {
      if (e.length !== 4 || !valid(e)) continue
      const [a, b, c, d] = e
      const implied = (p, q) => p.map((v, i) => 1.5 * q[i] - 0.5 * v)
      const mismatch = distance(implied(a, b), implied(d, c))
      curves.push({ e, mismatch, contour, index })
    }
  if (curves.length < 3) return
  const exceptions = curves.filter((x) => x.mismatch > 0.02)
  if (exceptions.length === 1 && exceptions[0].mismatch > 3) {
    const { e, mismatch, index, contour } = exceptions[0]
    const hit = { rule: 'unmatched_quadratic', at: at(e, 0.5), mismatch }
    const u = tangent(e, 0),
      v = tangent(e, 1),
      span = sub(e[3], e[0])
    // In a quadratic the two tangent rays meet at its control point.
    // A nearly parallel pair is too ill-conditioned to repair.
    if (Math.abs(cross(u, v)) > 0.15) {
      const h = cross(span, v) / cross(u, v),
        k = cross(u, span) / cross(u, v)
      if (Math.min(h, k) > 0 && Math.max(h, k) < chord(e)) {
        const b = e[0].map((x, i) => x + (2 * h * u[i]) / 3),
          c = e[3].map((x, i) => x - (2 * k * v[i]) / 3)
        if (Math.min(distance(b, e[1]), distance(c, e[2])) < 0.05)
          Object.assign(hit, { contour, index, count: 1, replacement: [e[0], b, c, e[3]] })
      }
    }
    hits.push(hit)
  }
}

// A chord across a shallow, slowly varying arc turns by approximately
// k * length / 2 at each end. Require both adjacent curves to predict
// their respective turns. A tangent straight or a serif is not sufficient.
function flattenedSweep(a, b, c) {
  if (a.length !== 4 || c.length !== 4 || chord(b) < 15) return false
  const l = turn(tangent(a, 1), tangent(b, 0)),
    r = turn(tangent(b, 1), tangent(c, 0))
  if (l * r <= 0 || Math.max(Math.abs(l), Math.abs(r)) > 12) return false
  const agrees = (k, angle) => Math.abs(1 - (k * chord(b) * 90) / (Math.PI * angle)) < 0.6
  return agrees(curvature(a, 1), l) && agrees(curvature(c, 0), r)
}

export function outlineReview(shape) {
  const hits = []
  const contours = shape.contours.map((c) => canonical(c.edges))
  cracks(contours, hits, shape)
  construction(contours, hits)
  for (const [contour, { edges }] of contours.entries())
    for (const [i, b] of edges.entries()) {
      const a = edges.at(i - 1),
        p = b[0],
        c = edges[(i + 1) % edges.length]
      if (!valid(a) || !valid(b) || !valid(c)) continue
      const join = angle(a, b),
        reach = Math.min(chord(a), chord(b))
      const line = a.length === 2 && b.length === 2
      const sag = Math.abs(cross(sub(p, a[0]), unit(sub(b.at(-1), a[0]))))
      if (
        reach >= 12 &&
        a.length === b.length &&
        (line ? join > 0.6 && join < 34 && sag > 2 && sag < 20 : join > 3.5 && join < 48)
      )
        hits.push({
          rule: 'outline_kink',
          straight: line,
          at: p,
          angle: join,
          contour,
          index: (i + edges.length - 1) % edges.length,
          count: 2,
        })
      if (join < 1.4 && reach > 12 && a.length === 4 && b.length === 4) {
        const l = curvature(a, 1),
          r = curvature(b, 0)
        const jump = Math.abs(l - r) * Math.min(48, reach)
        if (jump > 0.4 && Math.abs(l - r) > 0.95 * Math.max(Math.abs(l), Math.abs(r)))
          hits.push({ rule: 'bend_step', at: p, jump })
      }
      if (b.length === 2) {
        if (flattenedSweep(a, b, c)) hits.push({ rule: 'flattened_sweep', at: at(b, 0.5) })
        if (
          a.length === 4 &&
          c.length === 4 &&
          Math.max(join, angle(b, c)) < 40 &&
          Math.min(join, angle(b, c)) > 0.2
        )
          hits.push({ rule: 'flat_insert', at: at(b, 0.5) })
        if (
          chord(b) < 12 &&
          a.length === 2 &&
          c.length === 4 &&
          join > 75 &&
          join < 105 &&
          angle(a, c) < 6 &&
          chord(a) > 28
        )
          hits.push({ rule: 'clipped_join', at: p })
        if (
          chord(b) < 22 &&
          a.length === 2 &&
          c.length === 2 &&
          angle(a, c) < 1 &&
          join > 60 &&
          join < 120 &&
          Math.min(chord(a), chord(c)) > 12
        ) {
          const d = edges[(i + 2) % edges.length],
            e = edges[(i + 3) % edges.length]
          const returned =
            edges.length > 5 &&
            d.length === 2 &&
            e.length === 2 &&
            valid(d) &&
            valid(e) &&
            angle(b, d) > 179 &&
            angle(a, e) < 1 &&
            Math.abs(chord(b) - chord(d)) < 0.1
          hits.push({
            rule: 'rail_step',
            at: p,
            ...(returned ? { contour, index: (i + edges.length - 1) % edges.length, count: 5 } : {}),
          })
        }
      } else {
        const es = [b]
        for (let j = 1; j < Math.min(8, edges.length); j++) {
          const e = edges[(i + j) % edges.length]
          if (e.length !== 4 || !valid(e) || angle(es.at(-1), e) > 2) break
          es.push(e)
          const hit = rail(es) ?? (es.length <= 3 && displaced(es))
          if (hit) hits.push({ ...hit, contour, index: i, count: es.length })
        }
      }
    }
  // Prefer the complete run over overlapping partial repairs.
  return hits.filter(
    (h) =>
      h.rule !== 'bent_rail' ||
      !hits.some((other) => {
        if (other.rule !== 'bent_rail' || h.contour !== other.contour || other.count <= h.count) return false
        const n = contours[h.contour].edges.length
        return ((h.index - other.index + n) % n) + h.count <= other.count
      }),
  )
}

// Produce a suggestion only. Callers must recheck topology and ink and
// inspect the drawing before adopting any local straightening.
export function proposeRepair(shape, hit) {
  const { contour, index, count, rule } = hit
  if (
    !count ||
    !['rail_step', 'bent_rail', 'outline_kink', 'displaced_knot', 'unmatched_quadratic'].includes(rule)
  )
    return
  const { edges } = canonical(shape.contours[contour].edges)
  const rotated = edges.slice(index).concat(edges.slice(0, index))
  if (rule === 'outline_kink' && rotated[0].length !== 2) return
  const e = hit.replacement ?? [rotated[0][0], rotated[count - 1].at(-1)]
  const parts = shape.contours.map((c, i) =>
    Shape.from(i === contour ? [e, ...rotated.slice(count)] : c.edges, true),
  )
  return parts.length === 1 ? parts[0] : parts[0].compound(...parts.slice(1))
}
