// Signed curvature samples are 1000 * radians / font unit. Evaluate
// each side of an inflection independently, including the zero crossing.
export function analyzeBends(values, step) {
  let excess = 0,
    energy = 0,
    peakRate = 0,
    variation = 0,
    inflections = 0
  const turns = []
  let start = 0
  function lobe(end) {
    let max = 0,
      total = 0,
      prev = start === 0 ? Math.abs(values[0]) : 0
    const points = [{ i: start, k: prev }]
    for (let i = start; i < end; i++) {
      const k = Math.abs(values[i])
      max = Math.max(max, k)
      total += Math.abs(k - prev)
      prev = k
      const last = points.at(-1)
      if (k === last.k) continue
      if (points.length > 1 && (last.k - points.at(-2).k) * (k - last.k) > 0) points.pop()
      points.push({ i, k })
    }
    if (end < values.length) {
      total += prev
      prev = 0
      points.push({ i: end, k: 0 })
    }
    excess += Math.max(0, total - 2 * max + points[0].k + prev)
    for (let i = 1; i < points.length - 1; i++) {
      const { i: index, k } = points[i],
        a = points[i - 1].k,
        b = points[i + 1].k
      const prominence = Math.min(Math.abs(k - a), Math.abs(k - b))
      if (prominence < max * 0.025) continue
      turns.push({
        offset: index * step,
        kind: k < a ? 'valley' : 'peak',
        prominence,
        drop: k < a ? 1 - k / Math.min(a, b) : 0,
      })
    }
    start = end
  }
  let sign = 0
  for (let i = 0; i < values.length; i++) {
    const dir = Math.sign(values[i])
    if (dir && sign && dir !== sign) {
      lobe(i)
      inflections++
    }
    if (dir) sign = dir
    if (!i) continue
    const delta = Math.abs(values[i] - values[i - 1])
    variation += delta
    energy += (delta * delta) / step
    peakRate = Math.max(peakRate, delta / step)
  }
  lobe(values.length)
  const length = step * (values.length - 1)
  return {
    variation,
    excess,
    energy,
    normalizedEnergy: (energy * length ** 3) / 1e6,
    peakRate,
    inflections,
    turns,
  }
}

export function persistence(scales, windows, read) {
  const mid = scales[1]
  if (!mid) return []
  return mid.turns.map((t) => {
    const s = t.offset + windows[1] / 2
    const support = scales.filter((m, i) =>
      m?.turns.some((x) => x.kind === t.kind && Math.abs(x.offset + windows[i] / 2 - s) <= windows[i] / 2 + 6),
    ).length
    return { ...t, offset: s, at: read(s), support }
  })
}

export const unevenBend = (t) => t.kind === 'valley' && t.support >= 2 && t.drop >= 0.25

// For each smooth arc-length run, pass {length, read} from sample.
// Assess broad sign reversals by integrating each same-sign lobe's
// smoothed curvature in degrees. Trim half-window end effects.
function turns({ length, read }, span) {
  if (length <= span) return []
  const n = Math.min(8192, Math.ceil(length - span))
  const step = (length - span) / n
  const lobes = []
  for (let j = 0; j < n; j++) {
    const u = (j + 0.5) * step
    const angle = ((((read(u + span, true) - read(u, true)) * step) / span) * 180) / Math.PI
    if (Math.abs(angle) < 1e-10) continue
    if (Math.sign(lobes.at(-1)?.angle) !== Math.sign(angle)) {
      lobes.push({ angle: 0, start: u + span / 2 })
    }
    lobes.at(-1).angle += angle
    lobes.at(-1).end = u + span / 2
  }
  return lobes
}
export function outlineReversals(samples, windows) {
  if (!samples.scales[1]?.inflections) return []
  const { length, read } = samples
  const findings = []
  const lobes = turns(samples, windows[1])
  const extras = [windows[0], windows[2]].map((span) => turns(samples, span))
  for (let i = 0; i + 2 < lobes.length; i++) {
    const [a, b, c] = lobes.slice(i, i + 3)
    if (Math.min(...[a, b, c].map((l) => Math.abs(l.angle))) < 3) continue
    if (
      !extras.some((ls) =>
        ls.some(
          (x, j) =>
            j > 0 &&
            j < ls.length - 1 &&
            Math.sign(x.angle) === Math.sign(b.angle) &&
            Math.abs(x.start - b.start) < 24 &&
            Math.abs(x.end - b.end) < 24 &&
            Math.abs(x.angle) >= 3,
        ),
      )
    )
      continue
    findings.push({
      rule: 'reverse_wave',
      at: read((b.start + b.end) / 2),
      angles: [a.angle, b.angle, c.angle],
      excess: Math.abs(b.angle),
    })
  }
  // Short counterturn near a corner in an otherwise broad sweep.
  for (const rev of [false, true]) {
    function hook(ls) {
      const [a, b] = rev ? ls.slice().reverse() : ls
      return (
        b &&
        Math.abs(a.angle) >= 0.35 &&
        Math.abs(a.angle) <= 3 &&
        Math.abs(b.angle) >= 12 &&
        (rev ? length - a.start : a.end) <= Math.min(48, length * 0.16)
      )
    }
    if (hook(lobes) && extras.some(hook)) {
      const a = rev ? lobes.at(-1) : lobes[0]
      findings.push({
        rule: 'reverse_tip',
        at: read(rev ? a.start : a.end),
        angle: a.angle,
        excess: Math.abs(a.angle),
      })
    }
  }
  return findings
}
// For a paired serif, feed width along slices parallel to the cap,
// sampled uniformly toward the cap from the overlap of the two stems.
// Report bulge >5% followed by the actual flare. A simple taper
// into a bracket or a single inflection on one side is fine.
export function flare(widths) {
  let peak = 0,
    worst
  for (let i = 1; i < widths.length - 1; i++) {
    if (widths[i] > widths[peak]) peak = i
    const drop = 1 - widths[i] / widths[peak]
    if (peak > 0 && widths[peak] > 1.02 * widths[0] && drop > 0.05 && widths.at(-1) > 2 * widths[peak])
      if (!worst || drop > worst.drop) worst = { peak, dip: i, drop }
  }
  return worst
}

// Advisory measurements only. Compare like runs, never count missing
// samples as an improvement.
export function diagnostics(before, after, weight) {
  const notes = []
  after.runs.forEach((r, i) => {
    const push = (rule, fields) => notes.push({ rule, run: i, ...fields })
    for (const [j, m] of r.scales.entries()) {
      const b = before.runs[i].scales[j]
      if (!m) {
        push('curve_coverage', { window: r.windows[j] })
        continue
      }
      if (b && m.variation > b.variation * 1.05 + 0.1)
        push('fairness_regression', { window: r.windows[j], before: b.variation, after: m.variation })
    }
    const m = r.scales[1]
    if (!m) return
    if (m.excess > 0.05 * m.variation) push('curve_excess', { excess: m.excess })
    if (m.peakRate > (4 * m.variation) / (r.length - 24)) push('curve_acceleration', { peakRate: m.peakRate })
    for (const t of r.extrema)
      if (t.support >= 2 && t.kind === 'valley' && t.drop >= 0.15) push('curve_depression', t)
    const peaks = r.extrema.filter((t) => t.support >= 2 && t.kind === 'peak')
    if (peaks.length > m.inflections + 1) push('curve_extrema', { peaks: peaks.length })
    if (r.cubics > 1 && m.variation < 0.05) push('curve_complexity', { cubics: r.cubics })
  })
  for (const row of weight.rows) {
    if (Math.abs(row.drift) > 0.08 * row.original)
      notes.push({ rule: 'center_drift', at: row.at, drift: row.drift })
    if (Math.abs(row.width - row.target) > 0.1 * row.original)
      notes.push({ rule: 'weight_transition', at: row.at, width: row.width, target: row.target })
  }
  for (const w of weight.waves)
    if (Math.abs(w.delta) > 0.15 * w.width) notes.push({ rule: 'weight_wave', ...w })
  return notes
}

// Natural cubic interpolation in chord length. The tridiagonal system
// solves for second derivatives, zero at both open ends.
export function landmarks(points) {
  if (points.length < 3) throw Error('F needs at least two points after the start')
  const h = points.slice(1).map(([x, y], i) => Math.hypot(x - points[i][0], y - points[i][1]))
  if (h.some((l) => l < 1e-6)) throw Error('F needs distinct neighboring landmarks')
  const n = h.length,
    upper = [0],
    second = [[0, 0]]
  for (let i = 1; i < n; i++) {
    const a = h[i - 1],
      b = h[i],
      den = 2 * (a + b) - a * upper[i - 1]
    upper.push(b / den)
    second.push(
      points[i].map(
        (x, j) => (6 * ((points[i + 1][j] - x) / b - (x - points[i - 1][j]) / a) - a * second[i - 1][j]) / den,
      ),
    )
  }
  second.push([0, 0])
  for (let i = n - 1; i > 0; i--) second[i] = second[i].map((x, j) => x - upper[i] * second[i + 1][j])
  return h.map((l, i) => {
    const handle = (a, b) =>
      points[a].map((x, j) => x + (points[b][j] - x) / 3 - (l * l * (2 * second[a][j] + second[b][j])) / 18)
    return [points[i], handle(i, i + 1), handle(i + 1, i), points[i + 1]]
  })
}
