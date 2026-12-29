// Anatomy that makes an old style an old style, measured on the finished ink.
// Curve quality and body counts belong to the ordinary checks. These catch a
// design that kept clean outlines but lost its leaning axis, its thin branch,
// its sloping heads, or the white inside a letter.
import { area, section, Shape } from '../dist/index.js'
import { ops } from '../scripts/runtime.mjs'
import { oldstyleRegistry } from './oldstyle-foundation.mjs'

const row = (shape, y) => section(shape, [0, y]).ink
const column = (shape, x) => section(shape, [x, 0], [0, 1]).ink
const weight = (span) => (span ? span[1] - span[0] : 0)
const round = (n) => Math.round(n * 100) / 100
const defaults = Object.fromEntries(Object.entries(oldstyleRegistry).map(([k, f]) => [k, f.default]))

/** Where a contour first reaches an extreme, averaged over a flat top. */
function extreme(contour, side) {
  const points = contour.edges.flatMap((e) => [e[0], e.at(-1)])
  const best = points.reduce((a, p) => (side * p[1] > side * a ? p[1] : a), -side * Infinity)
  const hits = points.filter((p) => Math.abs(p[1] - best) < 0.5).map((p) => p[0])
  return { x: (Math.min(...hits) + Math.max(...hits)) / 2, y: best }
}

/** Returns the same {ok, findings, measurements} report as reviewFoundation. */
export function reviewOldstyle(L, values = {}) {
  const p = { ...defaults, ...values }
  const { x, cap, asc, desc, thick, thin, slant, lip } = L.settings
  const slope = Math.tan((slant * Math.PI) / 180)
  const findings = [],
    measurements = {}
  const drawn = new Map()
  // Every measurement is taken with the writing angle removed.
  function drawing(key) {
    if (!L.font.keys.includes(key)) return
    if (drawn.has(key)) return drawn.get(key)
    const ink = ops.outline(L.font.get(key))
    if (!ink) {
      findings.push({ key, rule: 'missing_ink', severity: 'error', evidence: {} })
      drawn.set(key)
      return
    }
    const shape = slope ? ink.transform([1, 0, -slope, 1, 0, 0]) : ink
    drawn.set(key, shape)
    return shape
  }
  function check(key, rule, value, min, max = Infinity, level) {
    const evidence = { actual: Number.isFinite(value) ? round(value) : null }
    if (Number.isFinite(level)) evidence.level = round(level)
    if (Number.isFinite(min)) evidence.min = round(min)
    if (Number.isFinite(max)) evidence.max = round(max)
    ;(measurements[key] ??= {})[rule] = evidence
    if (!Number.isFinite(value) || value < min || value > max)
      findings.push({ key, rule, severity: 'error', evidence })
  }
  const counters = (shape) =>
    shape.contours
      .filter((c) => area(c) < 0)
      .map((c) => ({ contour: c, area: -area(c), box: Shape.from(c.edges, true).bounds }))
      .sort((a, b) => b.area - a.area)

  // ---- the leaning axis. The top of the counter sits left of its foot, and the
  // wall is heavier at two o'clock than at ten.
  for (const key of 'oOQ') {
    const shape = drawing(key)
    if (!shape) continue
    const [hole] = counters(shape)
    if (!hole) {
      check(key, 'missing_counter', 0, 1)
      continue
    }
    const { left, right, bottom, top } = hole.box
    const lean = (extreme(hole.contour, -1).x - extreme(hole.contour, 1).x) / (right - left)
    check(key, 'stress_lean', lean, p.stress * 0.006, 0.6)
    if (key === 'Q') continue
    const y = (bottom + top) / 2 + (top - bottom) * 0.33
    const walls = row(shape, y)
    check(key, 'stress_weight', walls.length === 2 ? weight(walls[1]) / weight(walls[0]) : 0, 1 + p.stress * 0.004)
    // The nib never lifts, so even the thinnest wall keeps a hairline.
    const crown = column(shape, extreme(hole.contour, 1).x).at(-1)
    check(key, 'crown_weight', weight(crown), thin * 0.85, thick)
  }

  // ---- arches grow out of the stem thin and below the crest, and swell over the shoulder
  for (const key of 'nhm') {
    const shape = drawing(key)
    if (!shape) continue
    const stems = row(shape, x * 0.3)
    if (stems.length !== (key === 'm' ? 3 : 2)) {
      check(key, 'missing_stem', stems.length, key === 'm' ? 3 : 2, key === 'm' ? 3 : 2)
      continue
    }
    const edge = stems[0][1]
    const branch = column(shape, edge + 3).filter(([, hi]) => hi > x * 0.45 && hi < x + 40)
    const join = branch.at(-1)
    check(key, 'branch_depth', join ? (x + 11 - join[1]) / x : 0, 0.1, 0.4)
    // Measure along the normal of a branch that leaves at about 45 degrees.
    check(key, 'branch_weight', weight(join) * 0.72, thin * 0.55, thick)
    const gap = stems[1][0] - edge
    check(key, 'arch_counter', gap / thick, 1.2)
    const spans = [0.3, 0.4, 0.5, 0.6].map((t) => weight(column(shape, edge + gap * t).at(-1)))
    check(key, 'crest_weight', Math.min(...spans), thin * 0.8, thick * 1.1)
  }

  // ---- bowls join on both sides without filling the corner
  for (const key of 'bdpqþ' + (p.aForm === 'single' ? 'a' : '') + (p.gForm === 'single' ? 'g' : '')) {
    const shape = drawing(key)
    if (!shape) continue
    const hole = counters(shape)[0]
    if (!hole) {
      check(key, 'missing_counter', 0, 1)
      continue
    }
    check(key, 'bowl_counter', hole.box.right - hole.box.left, thick * 1.15)
    const flip = 'dqag'.includes(key)
    const mid = row(shape, x * 0.5)
    const stem = flip ? mid.at(-1) : mid[0]
    const at = (d) => (flip ? stem[0] - d : stem[1] + d)
    const thinnest = Math.min(
      ...[8, 16, 24, 32, 40].map((d) => {
        const spans = column(shape, at(d)).filter(([lo, hi]) => hi > -20 && lo < x + 20)
        return spans.length === 2 ? Math.min(...spans.map(weight)) : 0
      }),
    )
    check(key, 'bowl_joint', thinnest * 0.8, thin * 0.55)
  }

  // ---- sloping heads, bracketed feet
  const heads = { i: x, n: x, r: x, p: x, l: asc, b: asc, h: asc, k: asc }
  for (const [key, top] of Object.entries(heads)) {
    const shape = drawing(key)
    if (!shape) continue
    // Above every bowl and below every arch, so the first run is the stem alone.
    const stem = row(shape, top === asc ? (x + asc) / 2 : x * 0.5)[0]
    const surface = (at) =>
      column(shape, at)
        .filter(([, hi]) => hi < top + 24)
        .at(-1)?.[1]
    const right = surface(stem[1] - 1),
      left = surface(stem[0] - p.reach * 0.55)
    check(key, 'head_slope', right - left, p.flag * 0.45, p.flag + 6)
    if ('bp'.includes(key)) continue
    const foot = row(shape, Math.max(lip * 0.6, p.cup + 1))[0]
    const incoming = stem[0] - foot[0],
      outgoing = foot[1] - stem[1]
    check(key, 'foot_reach', incoming, p.reach * 0.45, p.reach * 1.1)
    if ('il'.includes(key)) check(key, 'foot_asymmetry', outgoing / incoming, 0.98 + p.asymmetry * 1.4)
  }

  // ---- white that has to survive at text size
  const white = { a: p.aForm === 'double' ? 0.018 : 0.06, e: 0.03, g: 0.03, æ: 0.018, œ: 0.03, ð: 0.05, A: 0.05, B: 0.04, P: 0.05, R: 0.045, 8: 0.03, 6: 0.04, 9: 0.04, '&': 0.03 }
  for (const [key, share] of Object.entries(white)) {
    const shape = drawing(key)
    if (!shape) continue
    const holes = counters(shape)
    const height = key === key.toLowerCase() && key !== key.toUpperCase() ? x : cap
    check(key, 'counter_white', holes.length ? holes.at(-1).area / height ** 2 : 0, share)
  }
  // The C and G share a folded top terminal. Read the inner edge of the
  // *finished* stroke. A separate beak can be attached and well formed yet
  // leave a short line travelling back into the counter at the join.
  for (const key of 'CG') {
    const shape = drawing(key)
    if (!shape) continue
    const mid = (shape.bounds.left + shape.bounds.right) / 2
    let far = -Infinity, retreat = 0, level
    for (let y = cap * .92; y > cap * .66; y -= 1) {
      const edge = row(shape, y).find(([a]) => a > mid)?.[0]
      if (edge === undefined) continue
      far = Math.max(far, edge)
      if (far - edge > retreat) {
        retreat = far - edge
        level = y
      }
    }
    check(key, 'beak_notch', Number.isFinite(far) ? retreat : NaN, 0, 1, level)
  }

  // A real cross stroke projects into the opening. Compare its reach with
  // the exposed post and outside serif, including cupped and flared heads.
  const gate = drawing('G')
  if (gate) {
    const mid = (gate.bounds.left + gate.bounds.right) / 2
    const edge = (y) => row(gate, y).at(-1)?.[1]
    let shelf = 0, level
    // Test both sides of each join as well as the full run. This catches a
    // shelf split by a weld or lightly tilted during a slant adjustment.
    const levels = gate.contours.flatMap(c => c.edges.map(e => e[0][1]))
    for (let y = cap * .065; y < cap * .24; y += 2) levels.push(y)
    for (const y of levels) {
      if (y < cap * .065 || y > cap * .24) continue
      const jump = edge(y + 1) - edge(y - 1)
      if (jump > shelf) {
        shelf = jump
        level = y
      }
    }
    check('G', 'gate_shelf', shelf, 0, Math.max(9, thick * .14), level)
    let post, start = Infinity, end = -Infinity, top
    for (let y = cap * .18; y <= cap * .56; y += 3) {
      const spans = row(gate, y).filter(([a]) => a > mid * .65)
      if (!spans.length) continue
      if (y < cap * .28 && (!post || weight(spans[0]) < weight(post))) post = spans[0]
      if (y < cap * .31) continue
      start = Math.min(start, spans[0][0])
      end = Math.max(end, spans.at(-1)[1])
      top = y
    }
    const inward = post ? post[0] - start : NaN
    const outward = post ? Math.max(0, end - post[1]) : 0
    check('G', 'short_cross_stroke', inward, Math.max(.82 * thick, 1.45 * outward), Infinity, top)
  }

  // The mouths stay open. Scan the band where each letter opens to the right.
  const mouths = { c: [0.3, 0.62, x], e: [0.2, 0.5, x], C: [0.24, 0.68, cap] }
  for (const [key, [from, to, height]] of Object.entries(mouths)) {
    const shape = drawing(key)
    if (!shape) continue
    const middle = (shape.bounds.left + shape.bounds.right) / 2
    let open = 0
    for (let y = height * from; y <= height * to; y += 2) if (row(shape, y).every(([, r]) => r < middle)) open += 2
    check(key, 'mouth', open / height, key === 'e' ? 0.06 : 0.2)
  }

  // ---- diagonals close in one cut point
  for (const [key, base] of Object.entries({ v: 0, w: 0, V: -11, W: -11 })) {
    const shape = drawing(key)
    if (!shape) continue
    const points = row(shape, base + 1)
    const wanted = 'wW'.includes(key) ? 2 : 1
    check(key, 'vertex_count', points.length, wanted, wanted)
    check(key, 'vertex_width', Math.max(...points.map(weight)), thick * 0.2, thick * 0.95)
  }
  for (const key of 'kK') {
    const shape = drawing(key)
    if (!shape) continue
    // The leg lands on the arm. Below the joint there is white beside the stem.
    const spans = row(shape, (key === 'k' ? x : cap) * 0.24)
    check(key, 'leg_clearance', spans.length === 2 ? (spans[1][0] - spans[0][1]) / thick : 0, 0.35)
  }
  const m = drawing('M')
  if (m) {
    const low = row(m, cap * 0.2),
      high = row(m, cap * 0.8)
    const spread = low.length >= 3 && high.length >= 2 ? low.at(-1)[1] - low[0][0] - (high.at(-1)[1] - high[0][0]) : NaN
    check('M', 'splay', spread, -1, 150)
  }

  // ---- figures stand or hang together
  const hanging = p.figureForm === 'oldstyle'
  for (const key of '0123456789') {
    const shape = drawing(key)
    if (!shape) continue
    const { bottom, top } = shape.bounds
    const low = hanging && '34579'.includes(key) ? x - cap : 0
    const high = hanging && !'68'.includes(key) ? x : cap
    check(key, 'figure_base', bottom, low - 20, low + 3)
    check(key, 'figure_top', top, high - 6, high + 24)
  }
  // ---- descenders reach the same line
  for (const key of 'pqgjy' + 'þ') {
    const shape = drawing(key)
    if (shape) check(key, 'descent', shape.bounds.bottom, desc - 16, desc + 12)
  }
  return { ok: findings.length === 0, findings, measurements }
}
