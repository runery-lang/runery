import { crowns, locate, regions, trials, crownProfiles } from './regional.mjs'
import { analyzeBends, persistence, diagnostics, unevenBend, outlineReversals, flare } from './fairness.mjs'
// Opt-in static glyph fairing. Work on the
// exposed boundaries after expansion, cuts and union. No reference outline.
import { Shape, at, distance, glyph, inspect, measure, area } from '../dist/index.js'
import { mix, last, sub, turn, unit, dot, velocity, round } from '../dist/metrics.js'
import { ops } from '../scripts/runtime.mjs'
import { spine } from './pen.mjs'
import { strays, pinches } from './weld.mjs'

const add = (p, v, t) => [p[0] + v[0] * t, p[1] + v[1] * t]
const sum = (a) => a.reduce((s, x) => s + x, 0)
const windows = Object.freeze([12, 24, 48])
const tangent = (e, t) => unit(velocity(e, t))

// Never bridge a straight cut or a corner. Keep a closed smooth contour
// without a distinguished seam intact.
function partition({ edges }) {
  const groups = []
  const start = edges.findIndex((b, i) => {
    const a = edges[(i + edges.length - 1) % edges.length]
    return b.length === 2 || a.length === 2 || Math.abs(turn(tangent(a, 1), tangent(b, 0))) > 3
  })
  if (start < 0) return [{ edges, fixed: true }]
  for (let i = 0; i < edges.length; i++) {
    const b = edges[(start + i) % edges.length],
      a = last(groups)?.edges.at(-1)
    if (!a || b.length === 2 || a.length === 2 || Math.abs(turn(tangent(a, 1), tangent(b, 0))) > 3)
      groups.push({ edges: [], fixed: b.length === 2 })
    last(groups).edges.push(b)
  }
  return groups
}

// Tabulate position and unwrapped tangent angle against arc length.
function sample(edges) {
  const pts = [],
    lengths = [],
    angles = []
  let length = 0,
    prev,
    angle = 0
  for (const e of edges) {
    const n = Math.max(12, Math.min(2048, Math.ceil(sum(e.slice(1).map((p, i) => distance(p, e[i]))))))
    for (let i = 0; i <= n; i++) {
      const p = at(e, i / n),
        v = tangent(e, i / n)
      if (!prev) angle = Math.atan2(v[1], v[0])
      if (prev) {
        length += distance(p, last(pts))
        angle += (turn(prev, v) * Math.PI) / 180
      }
      prev = v
      pts.push(p)
      lengths.push(length)
      angles.push(angle)
    }
  }
  function read(s, heading = false) {
    let lo = 0,
      hi = pts.length - 1
    while (hi - lo > 1) {
      const m = (hi + lo) >> 1
      if (lengths[m] <= s) lo = m
      else hi = m
    }
    const t = (s - lengths[lo]) / (lengths[hi] - lengths[lo] || 1)
    return heading ? angles[lo] + t * (angles[hi] - angles[lo]) : mix(pts[lo], pts[hi], t)
  }
  const scales = windows.map((w) => {
    if (length <= w) return null
    const n = Math.min(8192, Math.ceil(length - w)),
      step = (length - w) / n
    return analyzeBends(
      Array.from({ length: n + 1 }, (_, i) => {
        const u = i * step
        return ((read(u + w, true) - read(u, true)) * 1000) / w
      }),
      step,
    )
  })
  return { length, read, scales, variation: scales.map((m) => m?.variation ?? 0) }
}

function profile({ edges, samples: { length, read } }) {
  const span = Math.min(24, length)
  const values = Array.from({ length: 129 }, (_, i) => {
    const s = ((length - span) * i) / 128
    return span ? round((1000 * (read(s + span, true) - read(s, true))) / span, 4) : 0
  })
  return { path: Shape.from(edges, false).d, values }
}

function stats(runs, profiles = false, review = false) {
  const variation = windows.map((_, i) => round(sum(runs.map((r) => r.samples.variation[i])), 3))
  return {
    variation: variation.map((v, i) => (runs.some((r) => r.samples.scales[i]) ? v : null)),
    coverage: windows.map((_, i) => runs.filter((r) => r.samples.scales[i]).length),
    cubics: sum(runs.map((r) => r.edges.length)),
    runs: runs.map((r) => ({
      ...(review ? { reversals: outlineReversals(r.samples, windows) } : {}),
      ...(profiles ? { profile: profile(r) } : {}),
      start: r.edges[0][0],
      end: last(last(r.edges)),
      cubics: r.edges.length,
      length: round(r.samples.length),
      windows,
      scales: r.samples.scales.map((m) => {
        if (!m) return null
        const { turns, ...rest } = m
        return rest
      }),
      extrema: persistence(r.samples.scales, windows, r.samples.read),
      variation: r.samples.scales.map((m) => (m ? round(m.variation, 3) : null)),
    })),
  }
}
// Bracketed serif: two short vertical cuts flanking a level cap.
// Only compare the common, monotone part of the adjoining curves.
function bracketChecks(rows) {
  const hits = []
  const cut = (r) => r.edges.length === 1 && r.edges[0].length === 2 && r.edges[0][0][0] === r.edges[0][1][0]
  for (let i = 0; i < rows.length && rows.length >= 5; i++) {
    const [left, a, cap, b, right] = Array.from({ length: 5 }, (_, j) => rows[(i + j) % rows.length])
    if (!left.samples || !right.samples || !cut(a) || !cut(b) || cap.edges.length !== 1) continue
    const [[x0, y], [, top]] = a.edges[0]
    const [[x1, other], [, base]] = b.edges[0]
    if (top !== other || y !== base || Math.abs(top - y) * 2 >= Math.abs(x1 - x0)) continue
    const direction = Math.sign(top - y)
    const height = Math.min(...[left.edges[0][0], last(last(right.edges))].map((p) => direction * (y - p[1])))
    if (height < 48) continue
    function side({ length, read }, reverse) {
      const point = (u) => read((reverse ? 1 - u : u) * length)
      const depth = (p) => direction * (y - p[1])
      let prev = 0
      for (let j = 1; j <= 64; j++) {
        const d = depth(point(j / 64))
        if (d <= prev) return
        prev = d
      }
      return Array.from({ length: 65 }, (_, j) => {
        const target = height * (1 - j / 64)
        let lo = 0,
          hi = 1
        for (let k = 0; k < 18; k++) {
          const m = (lo + hi) / 2
          if (depth(point(m)) < target) lo = m
          else hi = m
        }
        return point((lo + hi) / 2)[0]
      })
    }
    const l = side(left.samples, true),
      r = side(right.samples, false)
    if (!l || !r) continue
    const widths = l.map((x, j) => (r[j] - x) * Math.sign(x1 - x0))
    if (Math.min(...widths) <= 0) continue
    const hit = flare(widths)
    if (hit) {
      const j = hit.dip
      hits.push({
        rule: 'serif_pinch',
        at: [(l[j] + r[j]) / 2, y - direction * height * (1 - j / 64)],
        drop: hit.drop,
        width: widths[j],
      })
    }
  }
  return hits
}

export function ampFairness(shape, { profiles = false, review = false } = {}) {
  const groups = shape.contours.map(partition)
  const runs = groups.flat().filter((r) => r.edges[0].length === 4)
  for (const r of runs) r.samples = sample(r.edges)
  const report = stats(runs, profiles, review)
  if (review) report.brackets = groups.flatMap(bracketChecks)
  return report
}

// Uniform cubic interpolant. Solve the tridiagonal equations for shared
// derivatives so curvature doesn't jump at internal knots.
function spline(p, a, b) {
  const n = p.length - 1,
    d = [a],
    upper = [0]
  for (let i = 1; i < n; i++) {
    const m = 1 / (4 - upper[i - 1])
    upper.push(m)
    const rhs = add(sub(p[i + 1], p[i - 1]), d[i - 1], -1 / 3)
    d.push([3 * m * rhs[0], 3 * m * rhs[1]])
  }
  d.push(b)
  for (let i = n - 1; i > 0; i--) d[i] = add(d[i], d[i + 1], -upper[i])
  return p.slice(1).map((q, i) => [p[i], add(p[i], d[i], 1 / 3), add(q, d[i + 1], -1 / 3), q])
}

function score(samples) {
  return (
    sum(
      samples.scales.map((m) =>
        m ? m.variation + 0.6 * m.excess + 0.25 * Math.sqrt(m.energy * samples.length) : 0,
      ),
    ) / 3
  )
}

// Relax abrupt changes in the second differences of evenly spaced knots.
// Reflect a neighbor in the endpoint normal to keep the tangent fixed.
function relax(knots, a, b) {
  const last = knots.length - 1
  function point(i) {
    if (i >= 0 && i <= last) return knots[i]
    const edge = i < 0 ? 0 : last
    const t = i < 0 ? a : b
    const p = knots[2 * edge - i]
    return add(p, t, -2 * dot(sub(p, knots[edge]), t))
  }
  return knots.map((p, i) => {
    if (!i || i === last) return p
    return p.map(
      (v, axis) =>
        v -
        0.06 *
          (point(i - 2)[axis] - 4 * point(i - 1)[axis] + 6 * v - 4 * point(i + 1)[axis] + point(i + 2)[axis]),
    )
  })
}

function choices(run, limit, lock, extra = false) {
  const { edges, samples: s } = run
  const list = [{ edges, samples: s, travel: 0, mean: 0 }]
  if ((run.fixed && edges.length < 6) || s.length < 36 || s.length > 10000) return list
  const a = tangent(edges[0], 0),
    b = tangent(last(edges), 1)
  const count = Math.min(4096, Math.ceil(s.length / 2))
  const original = Array.from({ length: count + 1 }, (_, i) => s.read((s.length * i) / count))
  function propose(es) {
    const samples = sample(es)
    if (Math.abs(samples.length - s.length) > limit * 2) return
    let travel = 0,
      error = 0
    for (let j = 1; j < count; j++) {
      const diff = distance(original[j], samples.read((samples.length * j) / count))
      travel = Math.max(travel, diff)
      error += diff * diff
      if (travel > limit) break
    }
    if (
      travel <= limit &&
      s.scales.every((m, i) => !m || samples.scales[i]) &&
      sum(samples.variation) <= sum(s.variation) + 0.25
    )
      list.push({ edges: es, samples, travel, mean: error / count })
  }
  // Long sweeps may include a tight bracket, both lobes of an S or a
  // rounded cap. Keep landmarks and tangent directions for local trials.
  if (!extra && s.length > 650 && edges.length <= 32) {
    let best = list[0]
    for (let i = 0; i < edges.length; i++) {
      const e = best.edges[i]
      const base = best.edges
      for (const factor of [0.86, 1.14, 0.95, 1.05]) {
        const q = base.slice()
        q[i] = [e[0], add(e[0], sub(e[1], e[0]), factor), add(e[3], sub(e[2], e[3]), factor), e[3]]
        const n = list.length
        propose(q)
        if (n < list.length && score(last(list).samples) < score(best.samples)) best = last(list)
      }
    }
  }
  if (run.fixed) return list
  if (extra && (!lock || edges.length === 1)) {
    const p = edges[0][0],
      q = last(last(edges))
    for (const f of [0.16, 0.24, 0.32, 0.4, 0.48, 0.56, 0.64])
      for (const g of [0.16, 0.24, 0.32, 0.4, 0.48, 0.56, 0.64])
        propose([[p, add(p, a, f * s.length), add(q, b, -g * s.length), q]])
  }
  // Sample a family of clamped interpolants with different amounts of
  // optical correction. All suggestions fade to zero at the exact ends.
  for (let n = lock ? edges.length : 1; n <= Math.min(edges.length, 12); n++) {
    const step = s.length / n
    if (step < 16) break
    for (const gain of !extra && run.targets.some((t) => t.shift[0] || t.shift[1]) ? [0, 1] : [0]) {
      if (n === 1 && gain) continue
      const p = Array.from({ length: n + 1 }, (_, i) => {
        if (!i) return edges[0][0]
        if (i === n) return last(last(edges))
        const q = s.read(step * i)
        if (!gain) return q
        let total = 0,
          delta = [0, 0]
        for (const t of run.targets) {
          const weight = Math.exp(-(((t.u * s.length - i * step) / 32) ** 2))
          delta = add(delta, t.shift, weight)
          total += weight
        }
        return add(q, delta, 1 / Math.max(1, total))
      })
      if (extra) {
        if (n < 2 || n > 9) continue
        let relaxed = p
        for (let pass = 1; pass <= 12; pass++) {
          relaxed = relax(relaxed, a, b)
          if ([1, 4, 12].includes(pass)) {
            for (const scale of [0.7, 0.85, 1, 1.15, 1.3])
              propose(spline(relaxed, add([0, 0], a, step * scale), add([0, 0], b, step * scale)))
          }
        }
        continue
      }
      for (const scale of [1, 0.89, 1.12]) {
        const es = spline(p, add([0, 0], a, scale * step), add([0, 0], b, scale * step))
        propose(es)
      }
    }
  }
  return list
}

function probes(shape, made, runs, H) {
  const out = []
  const points = []
  for (const r of runs) {
    const n = Math.min(4096, Math.ceil(r.samples.length / 4))
    for (let i = 1; i < n; i++) points.push({ r, u: i / n, p: r.samples.read((i * r.samples.length) / n) })
  }
  function match(point) {
    let best = 2.2,
      hit
    for (const x of points) {
      const dist = distance(point, x.p)
      if (dist < best) {
        best = dist
        hit = x
      }
    }
    return hit
  }
  function record(probe, track, s, outline = false) {
    const m = measure(shape, probe)
    if (!m || m.width < 3 || Math.abs(m.center) > 0.18 * m.width) return
    const sides = m.span.map((v) => match(add(probe.at, probe.direction, v)))
    if (sides.some((x) => !x)) return
    if (outline) {
      const angles = sides.map(({ r, u }) => r.samples.read(r.samples.length * u, true))
      // Reject non-opposing tangents, crossings and duplicate reverse cuts.
      if (Math.cos(angles[0] - angles[1]) > -0.85 || out.some((c) => distance(c.probe.at, probe.at) < 12))
        return
    }
    out.push({ probe, sides, width: m.width, center: m.center, track, s })
  }
  for (const [track, { q }] of made.entries()) {
    if (q.path || q.fill || q.cut || q.oval) continue
    const line = spine(q.k, q.loop)
    let next = 24
    for (const { s, p, g } of line) {
      if (s < next || s > last(line).s - 24) continue
      next = s + 24
      record({ at: p, direction: [-Math.sin(g), Math.cos(g)] }, track, s)
    }
  }
  if (!out.length) {
    for (const [track, r] of runs.entries()) {
      const { length, read } = r.samples
      for (let s = 24; s < length - 24; s += 24) {
        const p = read(s),
          g = read(s, true),
          direction = [-Math.sin(g), Math.cos(g)]
        for (const side of [1, -1]) {
          const at = add(p, direction, side)
          const m = measure(shape, { at, direction })
          if (!m || m.width < 3 || m.width > 250) continue
          record({ at: add(at, direction, m.center), direction }, track, s, true)
          break
        }
      }
    }
  }
  // Control contrast about the median of measured widths. Ignore wide
  // crossing sections. Preserve widths by default.
  const widths = out.map((p) => p.width).sort((a, b) => a - b)
  const pivot = widths[Math.floor(widths.length / 2)]
  return out
    .filter((p) => p.width <= 2.2 * pivot)
    .map((p) => {
      const change = Math.max(-H.ampFair, Math.min(H.ampFair, (p.width - pivot) * (H.ampContrast - 1)))
      p.target = p.width + change
      p.sides.forEach(({ r, u }, j) =>
        r.targets.push({ u, shift: add([0, 0], p.probe.direction, (j - 0.5) * change) }),
      )
      return p
    })
}

function optical(cuts, chosen) {
  let cost = 0
  let prev, prior
  for (const cut of cuts) {
    const { probe, sides, width, target, track, s } = cut
    const [l, r] = sides.map(({ r, u }) => {
      const a = r.samples,
        b = chosen.get(r).samples
      return dot(sub(b.read(b.length * u), a.read(a.length * u)), probe.direction)
    })
    const value = width + r - l
    if (prior?.track === track && prev.track === track && s - prev.s < 28 && prev.s - prior.s < 28) {
      const fraction = (prev.s - prior.s) / (s - prior.s)
      cost += 0.18 * (prev.value - (1 - fraction) * prior.value - fraction * value) ** 2
    }
    prior = prev
    prev = { track, s, value }
    // The sum moves the optical center, the difference changes pressure.
    cost += ((width + r - l - target) ** 2 + 0.65 * (l + r) ** 2) / Math.max(1, width / 50)
  }
  return cost
}
function readings(cuts, shape, maxWidth = Infinity) {
  const rows = cuts.map((c) => {
    const m = measure(shape, c.probe)
    if (!m || Math.abs(m.width - c.width) > maxWidth + 1e-8) return null
    return {
      at: c.probe.at,
      width: round(m.width),
      target: round(c.target),
      original: round(c.width),
      drift: round(m.center - c.center),
    }
  })
  if (rows.includes(null)) return null
  // Only compare consecutive, nearly equally spaced cuts on the same track.
  const waves = []
  for (let i = 1; i < rows.length - 1; i++) {
    const a = cuts[i - 1],
      b = cuts[i],
      c = cuts[i + 1]
    if (a.track !== b.track || b.track !== c.track || c.s - b.s > 28 || b.s - a.s > 28) continue
    const t = (b.s - a.s) / (c.s - a.s)
    const delta = (k) => 2 * (rows[i][k] - (1 - t) * rows[i - 1][k] - t * rows[i + 1][k])
    waves.push({
      at: rows[i].at,
      width: rows[i].width,
      delta: delta('width'),
      originalDelta: delta('original'),
    })
  }
  return {
    rows,
    waves,
    centerRms: rows.length ? Math.sqrt(sum(rows.map((r) => r.drift ** 2)) / rows.length) : null,
    error: rows.length
      ? round(Math.sqrt(sum(rows.map((r) => (r.width - r.target) ** 2)) / rows.length), 3)
      : null,
  }
}

export function fairGlyph(merged, made, H, key) {
  const limit = H.ampFair
  if (!(limit > 0 && limit <= 24))
    throw Error('fair/ampFair needs a displacement budget above 0 and at most 24')
  const shape = merged.shape
  if (!shape.contours.length) return merged
  const groups = shape.contours.map(partition),
    runs = groups.flat().filter((r) => r.edges[0].length === 4)
  for (const r of runs) {
    r.samples = sample(r.edges)
    r.targets = []
  }
  const cuts = probes(shape, made, runs, H)
  const chosen = new Map(runs.map((r) => [r, choices(r, limit, H.ampLock === 'segments')]))
  const active = new Map(runs.map((r) => [r, chosen.get(r)[0]]))
  const before = stats(runs)
  // Alternate boundary updates with the opposite edge held at its current
  // solution. Evaluate the actual expanded ink again before committing.
  for (let pass = 0; pass < 3; pass++)
    for (const r of runs) {
      const local = cuts.filter((c) => c.sides.some((s) => s.r === r))
      let best = Infinity,
        pick
      const ranked = []
      for (const c of chosen.get(r)) {
        active.set(r, c)
        const cost =
          score(c.samples) +
          0.55 * c.edges.length +
          (3 * c.mean) / (limit * limit) +
          (optical(local, active) * 0.75) / Math.max(1, local.length)
        ranked.push({ c, cost })
        if (cost < best) {
          best = cost
          pick = c
        }
      }
      const baseline = ranked[0].cost
      r.backups = ranked
        .filter((x) => x.cost < baseline && x.c !== pick)
        .sort((a, b) => a.cost - b.cost)
        .slice(0, 6)
        .map((x) => x.c)
      active.set(r, pick)
    }
  const base = readings(cuts, shape)
  const maxWidth = H.ampWidth ?? 2 * limit
  const build = () => {
    const pieces = groups.map((rows) =>
      Shape.from(
        rows.flatMap((r) => (active.get(r) ?? r).edges),
        true,
      ),
    )
    return pieces[0].compound(...pieces.slice(1))
  }
  const { bodies, counters } = inspect(key, glyph(1000, shape), { ops })
  const acceptable = (s, tolerance = 0) => {
    if (
      s.contours.length !== shape.contours.length ||
      s.contours.some((c, i) => Math.sign(area(c)) !== Math.sign(area(shape.contours[i])))
    )
      return false
    const g = glyph(1000, s)
    if (strays(g).length || pinches(g).length) return false
    const result = inspect(key, g, { ops })
    if (
      result.bodies !== bodies ||
      result.counters !== counters ||
      result.findings.some((f) => f.severity !== 'note')
    )
      return false
    const w = readings(cuts, s, maxWidth)
    if (!w || (H.ampContrast !== 1 && w.error > base.error + tolerance)) return false
    return w.rows.every((r) => r.width >= 0.75 * r.original)
  }
  let out = build()
  if (!acceptable(out)) {
    const proposals = new Map(active)
    for (const r of runs) active.set(r, chosen.get(r)[0])
    out = shape
    // Revisit rejected edges after their opposite boundaries have moved.
    for (let pass = 0; pass < 2; pass++)
      for (const r of runs) {
        const c = proposals.get(r)
        if (!c.travel || active.get(r) === c) continue
        if (active.get(r).travel) continue
        const original = chosen.get(r)[0]
        for (const attempt of [c, ...(r.backups ?? [])]) {
          active.set(r, attempt)
          const trial = build()
          if (acceptable(trial)) {
            out = trial
            break
          }
          active.set(r, original)
        }
      }
  }
  // A weight-preserving fit can retain oscillations from the source.
  // Only revisit damaged glyphs, and validate each change against the
  // original ink, displacement budget and locked segments.
  function uneven(c) {
    const { scales, read } = c.samples
    return persistence(scales, windows, read).some(unevenBend)
  }
  const cost = (c) => score(c.samples) + 4 * (c.samples.scales[1]?.inflections ?? 0)
  if (out !== shape) {
    for (const r of runs) {
      const initial = active.get(r)
      const dip = uneven(initial)
      if (!dip && !outlineReversals(initial.samples, windows).length) continue
      const ranked = chosen
        .get(r)
        .concat(choices(r, limit, H.ampLock === 'segments', true).slice(1))
        .filter(
          (c) => (dip || cost(c) < cost(initial)) && !uneven(c) && !outlineReversals(c.samples, windows).length,
        )
        .sort((a, b) => cost(a) - cost(b))
      for (const c of ranked) {
        active.set(r, c)
        const trial = build()
        if (acceptable(trial)) {
          out = trial
          break
        }
        active.set(r, initial)
      }
    }
  }
  const experiment = H.fairMode && H.fairMode !== 'classic' ? refine() : undefined
  function refine() {
    const tips = crowns(made, H),
      shear = Math.tan((H.slant * Math.PI) / 180)
    const tolerance = Math.min(0.1, limit / 60)
    const initialWidth = readings(cuts, out).error
    const report = { mode: H.fairMode, tolerance, attempts: {}, accepted: [], runs: [] }
    for (const [index, r] of runs.entries()) {
      const caps = locate(r.edges, tips)
      const metrics = (c) => {
        const byRegion = regions(c.samples, caps)
        const upright = shear ? sample(c.edges.map((e) => e.map(([x, y]) => [x - shear * y, y]))) : null
        const penalty = sum(
          Object.entries(byRegion).map(
            ([k, m]) => Math.sqrt(m.secondEnergy * m.span) * { crown: 6, transition: 2, bowl: 3, spine: 4 }[k],
          ),
        )
        const cost =
          score(c.samples) +
          penalty +
          2 * (byRegion.crown?.curvatureError ?? 0) +
          (upright?.scales[1]?.excess ?? 0) * 0.45
        return { cost, byRegion, uprightExcess: upright?.scales[1]?.excess ?? null }
      }
      const first = active.get(r)
      const info = { caps, original: metrics(r), classic: metrics(first) }
      let best = info.classic
      if (r.samples.length >= 80 && r.samples.length <= 10000 && r.edges.length <= 32) {
        for (let pass = 0; pass < (caps.length ? 8 : 4); pass++) {
          const start = active.get(r)
          const options = []
          const candidates = trials(start.edges, locate(start.edges, tips), H.fairMode === 'spiral', shear)
          for (const [kind, edges] of candidates) {
            report.attempts[kind] = (report.attempts[kind] ?? 0) + 1
            const t = sample(edges),
              s = r.samples
            if (
              s.scales.some((m, j) => m && !t.scales[j]) ||
              t.variation[1] > start.samples.variation[1] + 0.001 ||
              sum(t.variation) > sum(start.samples.variation) + 0.001
            )
              continue
            let travel = 0
            const n = Math.min(5000, Math.ceil(s.length / 2))
            for (let i = 1; i < n && travel <= limit; i++)
              travel = Math.max(travel, distance(s.read((s.length * i) / n), t.read((t.length * i) / n)))
            if (travel > limit) continue
            const c = { edges, samples: t, travel },
              m = metrics(c)
            if (
              m.cost < best.cost - 0.01 &&
              (m.uprightExcess === null || m.uprightExcess <= best.uprightExcess + 0.02)
            )
              options.push({ kind, c, m })
          }
          options.sort((a, b) => a.m.cost - b.m.cost)
          let improved = false
          for (const { kind, c, m } of options) {
            active.set(r, c)
            const trial = build()
            if (!acceptable(trial, tolerance)) continue
            const w = readings(cuts, trial)
            if (w.error > Math.max(base.error, initialWidth) + tolerance || w.centerRms > limit * 0.5) continue
            out = trial
            report.accepted.push({ index, kind })
            best = m
            improved = true
            break
          }
          if (!improved) {
            active.set(r, start)
            break
          }
        }
      }
      const last = active.get(r)
      report.runs.push({
        ...info,
        final: best,
        classicTips: crownProfiles(first.samples, locate(first.edges, tips)),
        finalTips: crownProfiles(last.samples, locate(last.edges, tips)),
      })
    }
    return report
  }
  const after = stats([...active.values()])
  const weight = readings(cuts, out)
  return {
    ...merged,
    shape: out,
    ampReport: {
      windows,
      before,
      after,
      travel: round(Math.max(0, ...[...active.values()].map((c) => c.travel)), 3),
      weightBefore: base.error,
      weight,
      ...(experiment && { experiment }),
      diagnostics: diagnostics(before, after, weight),
    },
  }
}

// Read-only measurement for unoptimized drawings. This entry point takes
// visible geometry, with no access to solver candidates or source handles.
export function evaluateFairness(shape) {
  const runs = shape.contours.flatMap(partition).filter((r) => r.edges[0].length === 4)
  for (const r of runs) {
    r.samples = sample(r.edges)
    r.targets = []
  }
  const cuts = probes(shape, [], runs, { ampFair: 0, ampContrast: 1 })
  const after = stats(runs),
    weight = readings(cuts, shape)
  return { windows, after, weight, diagnostics: diagnostics(after, after, weight) }
}
