// Work on the visible boundary, after overlaps, cuts and corner treatment.
import { Shape, at, distance, portion, curvature } from '../dist/geometry.js'
import { sub, dot, unit, velocity, polygonLength } from '../dist/metrics.js'
import { intersections } from '../dist/intersections.js'
const last = (e) => e.at(-1)
const plus = (p, v, s = 1) => [p[0] + s * v[0], p[1] + s * v[1]]
const normal = ([x, y]) => [-y, x]
const tangent = (e, t) => unit(velocity(e, t))
function mismatch(a, b) {
  const u = tangent(a, 1),
    v = tangent(b, 0)
  return {
    degrees: (Math.abs(Math.atan2(dot(normal(u), v), dot(u, v))) * 180) / Math.PI,
    jump: Math.abs(curvature(a, 1) - curvature(b, 0)),
  }
}
// Three cubic spans. Integrate a quadratic velocity spline with continuous
// acceleration. Fix the two normal accelerations using a.n = k |v|².
// Free tangential accelerations and speeds are selected by bending variation.
function bridge(p, q, u, v, k, l, a, b, x, y) {
  const A = plus(p, u, a),
    D = plus(q, v, -b)
  const B = plus(plus(p, u, x * a), normal(u), 3 * k * a * a)
  const C = plus(plus(q, v, -y * b), normal(v), 3 * l * b * b)
  const h = plus(A, sub(B, A), 0.5),
    j = plus(D, sub(C, D), 0.5)
  const m = plus(B, sub(C, B), 1 / 3),
    n = plus(C, sub(B, C), 1 / 3)
  const r = plus(h, sub(m, h), 0.5),
    s = plus(j, sub(n, j), 0.5)
  return [
    [p, A, h, r],
    [r, m, n, s],
    [s, j, D, q],
  ]
}
function bestBridge(left, right) {
  const p = last(left),
    q = right[0],
    u = tangent(left, 1),
    v = tangent(right, 0)
  const k = curvature(left, 1),
    l = curvature(right, 0),
    d = distance(p, q)
  let best = Infinity,
    winner
  for (const a of [0.11, 0.085, 0.135, 0.16, 0.065])
    for (const b of [0.11, 0.085, 0.135, 0.16, 0.065])
      for (const x of [3, 2.3, 3.7])
        for (const y of [3, 2.3, 3.7]) {
          const edges = bridge(p, q, u, v, k, l, d * a, d * b, x, y)
          let score = 0,
            prev = k * d
          for (const e of edges) {
            for (let i = 1; i <= 8; i++) {
              const speed = Math.hypot(...velocity(e, i / 8)) / d
              if (speed < 0.09 || speed > 1.15) {
                score = Infinity
                break
              }
              const c = curvature(e, i / 8) * d
              score += (c - prev) ** 2 / speed + 0.018 * c * c * speed + 0.6 * (speed - 0.333) ** 2
              prev = c
            }
            if (score >= best) break
          }
          if (score < best) {
            best = score
            winner = edges
          }
        }
  if (!winner) throw Error('Flow needs more room between turns')
  return winner
}
// Locate ownership changes on the union, including a split inside a cubic.
function on(shape, p) {
  const near = (e, depth = 0) => {
    for (let i = 0; i < 2; i++)
      if (e.every((q) => q[i] > p[i] + 0.08) || e.every((q) => q[i] < p[i] - 0.08)) return false
    if (e.length === 4 && depth < 13 && polygonLength(e) > 1)
      return near(portion(e, 0, 0.5), depth + 1) || near(portion(e, 0.5, 1), depth + 1)
    const v = sub(last(e), e[0]),
      t = dot(v, sub(p, e[0])) / (dot(v, v) || 1)
    return distance(p, plus(e[0], v, Math.max(0, Math.min(1, t)))) < 0.09
  }
  return shape.contours.some((c) => c.edges.some((e) => near(e)))
}
function contact(es, i, a, b) {
  const left = es.at(i - 1),
    right = es[i],
    p = right[0]
  if (!on(a, p) || !on(b, p)) return false
  const before = at(left, 0.8),
    after = at(right, 0.2)
  return (on(a, before) && on(b, after)) || (on(b, before) && on(a, after))
}
function shelf(es, i, w) {
  const e = es[i],
    n = es.length
  if (e.length !== 2) return false
  const transverse =
    Math.abs(last(e)[1] - e[0][1]) < 0.15 &&
    [es.at(i - 1), es[(i + 1) % n]].some((r) => r.length === 2 && Math.abs(last(r)[1] - r[0][1]) > 0.65 * w)
  if (polygonLength(e) > (transverse ? 1.1 : 0.48) * w) return false
  return mismatch(es.at(i - 1), e).degrees > 25 && mismatch(e, es[(i + 1) % n]).degrees > 25
}
function replace(es, i, w, ratio) {
  const n = es.length,
    prev = (i + n - 1) % n
  const start = shelf(es, prev, w) ? prev : i,
    skip = start !== i || shelf(es, i, w) ? 1 : 0
  // The end of a round pen can survive between the seam and its stem.
  const stub = (edge, stem) =>
    edge.length === 4 &&
    polygonLength(edge) < w * 0.8 &&
    stem.length === 2 &&
    polygonLength(stem) > w &&
    Math.min(mismatch(stem, edge).degrees, mismatch(edge, stem).degrees) < 0.1
  const first = (start + n - 1) % n
  const back = !skip && stub(es[first], es[(first + n - 1) % n]) ? 1 : 0
  const forward = !skip && stub(es[i], es[(i + 1) % n]) ? 1 : 0
  const startLeft = (first + n - back) % n
  const count = skip + back + forward
  const rotated = es.slice(startLeft).concat(es.slice(0, startLeft))
  const a = rotated[0],
    b = rotated[1 + count]
  const trim = (e) => Math.min(0.8, (ratio * w) / polygonLength(e))
  const left = portion(a, 0, 1 - trim(a)),
    right = portion(b, trim(b), 1)
  const patch = bestBridge(left, right)
  const result = [left, ...patch, right, ...rotated.slice(2 + count)]
  const checks = result.slice(1, 5).map((e, j) => mismatch(result[j], e))
  if (checks.some((m) => !(m.degrees < 0.001 && m.jump < 1e-6)))
    throw Error('Flow failed tangent or curvature validation')
  return {
    result,
    checks,
    knots: result.slice(1, 5).map((e) => e[0]),
    trimmed: rotated.slice(1, count + 1).reduce((sum, e) => sum + polygonLength(e), 0),
  }
}
function candidate(shape, made, w, ratio) {
  const reports = []
  const contours = shape.contours.map((c) => [...c.edges])
  for (let j = 1; j < made.length; j++) {
    const intent = made[j].q.seam
    if (!intent) continue
    const a = made[j - 1],
      b = made[j]
    const report = { intent, from: a.q.from, to: b.q.from, sites: [] }
    reports.push(report)
    if (intent !== 'flow') continue
    for (let c = 0; c < contours.length; c++) {
      const es = contours[c]
      const sites = es.filter((e, i) => contact(es, i, a.shape, b.shape)).map((e) => e[0])
      for (const p of sites) {
        const edges = contours[c],
          i = edges.findIndex((e) => distance(e[0], p) < 0.001)
        if (i < 0) continue
        const before = mismatch(edges.at(i - 1), edges[i])
        if (before.degrees < 0.001 && before.jump < 1e-6) {
          report.sites.push({ at: p, before, checks: [before], knots: [p], trimmed: 0 })
          continue
        }
        const { result, checks, knots, trimmed } = replace(edges, i, w, ratio)
        contours[c] = result
        report.sites.push({ at: p, before, trimmed, checks, knots })
      }
    }
    if (!report.sites.length) throw Error('Flow requires two adjacent parts meeting on the visible outline: '+report.from+' → '+report.to)
  }
  const [first, ...rest] = contours.map((es) => Shape.from(es, true))
  const result = first.compound(...rest)
  if (intersections(result).length)
    throw Error('Flow would cross the outline. Move the join or extend the stem.')
  validateFlow(result, reports)
  return { shape: result, flow: reports }
}

// Independent of the small-kink threshold. A cap shelf is a short
// transverse straight trapped between a long rail and a turning arc.
// For round pen joins require evidence from both sides of the splice.
export function residuals(shape, made, settings) {
  const w = settings.thick,
    issues = []
  for (const { edges: es } of shape.contours) {
    for (let i = 0; i < es.length; i++) {
      const e = es[i],
        before = es.at(i - 1),
        after = es[(i + 1) % es.length]
      if (e.length !== 2 || Math.abs(e[0][1] - last(e)[1]) > 0.15 || !shelf(es, i, w)) continue
      const size = distance(e[0], last(e))
      if (
        size < 0.04 * w ||
        ![before, after].some((r) => r.length === 2 && Math.abs(r[0][1] - last(r)[1]) > 0.65 * w) ||
        ![before, after].some((r) => r.length === 4)
      )
        continue
      const join = before.length === 2 ? (i + 1) % es.length : i
      for (let j = 1; j < made.length; j++)
        for (let k = 0; k < j; k++) {
          const a = made[k],
            b = made[j]
          if ((b.q.seam && k === j - 1) || !contact(es, join, a.shape, b.shape)) continue
          issues.push({
            rule: 'exposed_cap',
            at: e[0],
            detail:
              'Exposed ' +
              size.toFixed(2) +
              ' unit shelf between ' +
              a.q.from +
              ' and ' +
              b.q.from +
              '. Use → for a continuous exit.',
          })
        }
    }
    for (let j = 1; j < made.length; j++) {
      const a = made[j - 1],
        b = made[j]
      if (b.q.seam || a.q.path || b.q.path || a.q.fill || b.q.fill || a.q.loop || b.q.loop) continue
      const p = last(a.q.k),
        q = b.q.k[0]
      if (distance(p, q) > 0.25 * w || (a.q.k.length === 2 && b.q.k.length === 2)) continue
      const defects = es
        .map((e, i) => ({ at: e[0], i, degrees: mismatch(es.at(i - 1), e).degrees }))
        .filter(
          (v) =>
            distance(v.at, p) < 1.1 * w &&
            v.degrees > 12 &&
            v.degrees < 75 &&
            contact(es, v.i, a.shape, b.shape),
        )
      if (defects.length >= 2)
        issues.push({
          rule: 'exposed_pen_join',
          at: defects[0].at,
          detail:
            'Joined ends of ' +
            a.q.from +
            ' and ' +
            b.q.from +
            ' turn ' +
            defects.map((v) => v.degrees.toFixed(1) + '°').join(' and ') +
            '. Use → to flow or ;corner; for an intentional kink.',
        })
    }
  }
  return issues
}

// Try alternative trim distances if the independent whole-outline inspector
// detects a reversal, flat or other defect. Never discard the inspector's result.
export function flowJoins(shape, made, w, inspect) {
  if (!made.some((m) => m.q.seam === 'flow')) return candidate(shape, made, w, 0.6)
  let winner,
    count = Infinity,
    error
  for (const ratio of [0.6, 0.44, 0.75, 0.33, 0.9, 1.12]) {
    let trial
    try {
      trial = candidate(shape, made, w, ratio)
    } catch (e) {
      error ??= e
      continue
    }
    const n = inspect(trial.shape)
    if (n < count) {
      count = n
      winner = trial
    }
    if (!n) break
  }
  if (!winner) throw error
  return winner
}

// A later splice (or a whole-glyph fairing pass) can touch the end of a
// previous patch. Re-evaluate the actual exported joins, including chains.
export function validateFlow(shape, reports) {
  for (const r of reports)
    for (const site of r.sites) {
      site.checks = site.knots.map((p) => {
        for (const c of shape.contours) {
          const i = c.edges.findIndex((e) => distance(e[0], p) < 0.0001)
          if (i < 0) continue
          const m = mismatch(c.edges.at(i - 1), c.edges[i])
          if (m.degrees < 0.001 && m.jump < 1e-6) return m
        }
        throw Error('Another edit displaced a flow join. Give adjacent turns more room.')
      })
    }
}
