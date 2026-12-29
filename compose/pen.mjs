// A pen with placed weight. Supply the centre line and how thick it is where.
// Both edges are computed. No letter lives here, only the way ink follows a path.
//
// The centre line is a chain of curves whose curvature varies as a polynomial
// of arc length (an Euler spiral wherever that suffices). Free knots are solved
// so curvature agrees on both sides. A knot with a heading keeps that heading,
// and the two sides are bent to one shared curvature.
import { Shape, at, split } from '../dist/index.js'

const { hypot, sin, cos, atan2, PI, abs, max, min, sqrt, tan, sign } = Math
const wrap = (a) => a - 2 * PI * Math.round(a / (2 * PI))
const rad = (a) => (a * PI) / 180
const cross = (a, b) => a[0] * b[1] - a[1] * b[0]
const minus = (a, b) => [a[0] - b[0], a[1] - b[1]]
const gap = (a, b) => hypot(a[0] - b[0], a[1] - b[1])
const unit = ([x, y]) => {
  const l = hypot(x, y) || 1
  return [x / l, y / l]
}
const signed = (edges) => {
  let sum = 0
  for (const e of edges) {
    let p = e[0]
    for (let i = 1; i <= 8; i++) {
      const q = at(e, i / 8)
      sum += cross(p, q) / 2
      p = q
    }
  }
  return sum
}
const closed = (edges) => {
  const s = Shape.from(edges, true)
  return signed(edges) < 0 ? s.reverse() : s
}

// Heading along a unit-length curve, relative to its middle. The four terms
// are turning, change of turning, and two corrections with zero mean.
const heading = (k, s) =>
  k[0] * s + (k[1] * s * s) / 2 + k[2] * (s ** 3 / 3 - s / 12) + k[3] * (s ** 4 / 4 - (3 * s * s) / 40)
const bend = (k, s) => k[0] + k[1] * s + k[2] * (s * s - 1 / 12) + k[3] * (s ** 3 - (3 * s) / 20)
function travel(k, a = -0.5, b = 0.5, n = 24) {
  let x = 0,
    y = 0
  const h = (b - a) / n
  for (let i = 0; i <= n; i++) {
    const q = heading(k, a + i * h),
      w = i && i < n ? (i % 2 ? 4 : 2) : 1
    x += w * cos(q)
    y += w * sin(q)
  }
  return [(x * h) / 3, (y * h) / 3]
}
// The Euler spiral with these angles to its chord.
function euler(t0, t1) {
  const f = (k) => {
    const v = travel([t0 + t1, k, 0, 0])
    return k / 4 - 2 * atan2(v[1], v[0]) - (t1 - t0)
  }
  let a = 6 * (t1 - t0),
    b = a + 0.01,
    fa = f(a),
    fb = f(b)
  for (let i = 0; i < 12 && abs(fb) > 1e-11 && fb !== fa; i++) {
    const c = b - (fb * (b - a)) / (fb - fa)
    a = b
    fa = fb
    b = c
    fb = f(c)
  }
  return [t0 + t1, b, 0, 0]
}
function solve(A) {
  const n = A.length
  for (let i = 0; i < n; i++) {
    let p = i
    for (let r = i; r < n; r++) if (abs(A[r][i]) > abs(A[p][i])) p = r
    ;[A[i], A[p]] = [A[p], A[i]]
    for (let r = 0; r < n; r++)
      if (r !== i && A[i][i]) {
        const m = A[r][i] / A[i][i]
        for (let c = i; c <= n; c++) A[r][c] -= m * A[i][c]
      }
  }
  return A.map((r, i) => r[n] / r[i])
}
// Same angles and chord, with a chosen curvature at each end.
function matched(t0, d, ends, from) {
  let k = [...from]
  const residual = (k) => {
    const v = travel(k),
      L = d / hypot(...v)
    return [bend(k, -0.5) - ends[0] * L, bend(k, 0.5) - ends[1] * L, heading(k, -0.5) - atan2(v[1], v[0]) + t0]
  }
  let r = residual(k)
  for (let i = 0; i < 25 && hypot(...r) > 1e-9; i++) {
    const J = [[], [], []]
    for (let j = 0; j < 3; j++) {
      const q = [...k]
      q[j + 1] += 1e-5
      residual(q).forEach((v, m) => (J[m][j] = (v - r[m]) / 1e-5))
    }
    const step = solve(J.map((row, m) => [...row, -r[m]]))
    if (!step.every(Number.isFinite)) return
    let m = 1,
      next
    for (let q = 0; q < 8; q++, m /= 2) {
      next = [k[0], k[1] + m * step[0], k[2] + m * step[1], k[3] + m * step[2]]
      if (hypot(...residual(next)) < hypot(...r)) break
    }
    k = next
    r = residual(k)
  }
  if (hypot(...r) > 1e-6) return
  // Reject a curve that has to swing past what its ends and its turn ask for.
  const limit = 1.9 * max(...[-0.5, 0, 0.5].map((s) => abs(bend(from, s))), abs(k[0])) + 0.05
  for (let s = -0.5; s <= 0.5; s += 0.05) if (abs(bend(k, s)) > limit) return
  return k
}
const shared = (a, b) => (a * b <= 0 ? 0 : sign(a) * sqrt(a * b))
// Headings leave a jump in curvature at their knots. Give both sides one value,
// chosen so curvature changes as gently as it can along the whole stroke.
function settle(segs, d, loop) {
  const n = segs.length,
    count = loop ? n : n + 1,
    straight = segs.map((s) => abs(s.t0) + abs(s.t1) < 2e-3),
    around = Array.from({ length: count }, (_, i) =>
      (loop ? [(i + n - 1) % n, i] : [i - 1, i]).filter((j) => j >= 0 && j < n),
    )
  const jump = (i) => around[i].length === 2 && abs(segs[around[i][0]].b - segs[around[i][1]].a) > 1e-5
  if (!around.some((_, i) => jump(i))) return
  const at = around.map((s, i) => {
    if (s.some((j) => straight[j])) return 0
    if (s.length === 1) return i ? segs[n - 1].b : segs[0].a
    return shared(segs[s[0]].b, segs[s[1]].a)
  })
  // How hard curvature has to change, integrated along one segment.
  function effort(j, a, b) {
    const { t0, k } = segs[j],
      q = matched(t0, d[j], [a, b], k)
    if (!q) return
    let sum = 0
    for (let s = -0.5; s <= 0.501; s += 0.125) sum += (q[1] + 2 * q[2] * s + q[3] * (3 * s * s - 0.15)) ** 2
    return { q, cost: sum / d[j] ** 3 }
  }
  const total = (i, v) => {
    let sum = 0
    for (const j of around[i]) {
      if (straight[j]) continue
      const from = j,
        to = (j + 1) % count,
        e = effort(j, from === i ? v : at[from], to === i ? v : at[to])
      if (!e) return Infinity
      sum += e.cost
    }
    return sum
  }
  for (let pass = 0; pass < 3; pass++)
    for (let i = 0; i < count; i++) {
      if (around[i].some((j) => straight[j])) continue
      const h = max(1e-4, 0.15 * abs(at[i])),
        [a, b, c] = [at[i] - h, at[i], at[i] + h].map((v) => total(i, v)),
        curve = a - 2 * b + c
      if (!Number.isFinite(curve) || curve <= 0) continue
      const next = at[i] + max(-3, min(3, (a - c) / (2 * curve))) * h
      if (total(i, next) < b) at[i] = next
    }
  for (let j = 0; j < n; j++) {
    if (straight[j]) continue
    const s = segs[j],
      goal = [at[j], at[(j + 1) % count]]
    // Go as far toward it as a fair curve can.
    for (const f of [1, 0.85, 0.7, 0.5, 0.3]) {
      const k = matched(s.t0, d[j], [s.a + (goal[0] - s.a) * f, s.b + (goal[1] - s.b) * f], s.k)
      if (k) {
        s.k = k
        break
      }
    }
  }
}

// The same line is asked for several times while a letter is drawn, so recent ones are kept.
const lines = new Map()
/** Samples of the curve through [x, y, weight, { d }] knots, about 3 units apart. */
export function spine(knots, loop) {
  const id = JSON.stringify([knots.map((k) => [k[0], k[1], k[3]?.d]), !!loop])
  let line = lines.get(id)
  if (line) lines.delete(id)
  else line = follow(knots, loop)
  if (lines.size > 600) lines.delete(lines.keys().next().value)
  lines.set(id, line)
  return [...line]
}
function follow(knots, loop) {
  const P = loop ? [...knots, knots[0]] : knots,
    n = P.length - 1
  if (n < 1) throw Error('A stroke needs two points')
  const chord = [],
    d = []
  for (let i = 0; i < n; i++) {
    const v = minus(P[i + 1], P[i])
    if (hypot(...v) < 0.5) throw Error('Two neighboring points sit on the same spot')
    chord.push(atan2(v[1], v[0]))
    d.push(hypot(...v))
  }
  const N = loop ? n : n + 1,
    prev = (i) => (i + n - 1) % n
  const fix = knots.map((k) => (k[3]?.d === undefined ? undefined : rad(k[3].d)))
  const phi = Array.from({ length: N }, (_, i) => {
    if (fix[i] !== undefined) return fix[i]
    if (!loop && !i) return chord[0]
    if (!loop && i === n) return chord[n - 1]
    const p = d[prev(i)],
      q = d[i % n]
    return chord[prev(i)] + (wrap(chord[i % n] - chord[prev(i)]) * p) / (p + q)
  })
  const angles = (i) => [wrap(chord[i] - phi[i]), wrap(phi[(i + 1) % N] - chord[i])]
  const seg = (i) => {
    const [t0, t1] = angles(i),
      k = euler(t0, t1),
      c = hypot(...travel(k))
    return { t0, t1, k, a: (bend(k, -0.5) * c) / d[i], b: (bend(k, 0.5) * c) / d[i] }
  }
  const residual = () => {
    const S = d.map((_, i) => seg(i))
    return phi.map((_, i) => {
      if (fix[i] !== undefined) return 0
      if (!loop && !i) return (100 * (S[0].t0 - S[0].t1)) / d[0]
      if (!loop && i === n) return (100 * (S[n - 1].t1 - S[n - 1].t0)) / d[n - 1]
      return 100 * (S[prev(i)].b - S[i].a)
    })
  }
  if (fix.some((f) => f === undefined)) {
    let R = residual()
    for (let it = 0; it < 60 && max(...R.map(abs)) > 1e-7; it++) {
      const J = phi.map(() => Array(N).fill(0))
      for (let j = 0; j < N; j++) {
        if (fix[j] !== undefined) {
          J[j][j] = 1
          continue
        }
        const s = phi[j]
        phi[j] += 1e-5
        residual().forEach((v, i) => (J[i][j] = (v - R[i]) / 1e-5))
        phi[j] = s
      }
      const step = solve(J.map((r, i) => [...r, -R[i]])),
        old = [...phi],
        e0 = hypot(...R)
      if (!step.every(Number.isFinite)) break
      let m = min(1, 0.5 / max(...step.map(abs)))
      for (let q = 0; q < 8; q++, m /= 2) {
        old.forEach((v, i) => (phi[i] = v + m * step[i]))
        R = residual()
        if (hypot(...R) < e0) break
      }
    }
  }
  const segs = d.map((_, i) => seg(i))
  settle(segs, d, loop)
  const out = []
  let s = 0
  for (let i = 0; i < n; i++) {
    const { k } = segs[i],
      whole = travel(k),
      L = d[i] / hypot(...whole),
      r = chord[i] - atan2(whole[1], whole[0]),
      m = max(6, Math.ceil(L / 3))
    let p = [0, 0]
    for (let j = 0; j <= m; j++) {
      const b = j / m - 0.5
      if (j) {
        const v = travel(k, (j - 1) / m - 0.5, b, 4)
        p = [p[0] + v[0], p[1] + v[1]]
      }
      if (j || !i)
        out.push({
          p: [P[i][0] + L * (p[0] * cos(r) - p[1] * sin(r)), P[i][1] + L * (p[0] * sin(r) + p[1] * cos(r))],
          g: r + heading(k, b),
          k: bend(k, b) / L,
          s: s + (L * j) / m,
          u: i + j / m,
        })
    }
    s += L
  }
  return out
}

// Around a closed bowl, express thickness as slow harmonics of the heading. The
// first harmonic only moves the counter, so it can't dent either edge.
function around(stops, S) {
  const way = sign(S.at(-1).g - S[0].g)
  if (S.some((q, i) => i && way * (q.g - S[i - 1].g) < -1e-4)) return
  const place = (s) => S.find((q) => q.s >= s - 1e-6).g,
    n = stops.length,
    terms = (g) =>
      Array.from({ length: n }, (_, i) => (i ? (i % 2 ? cos : sin)(Math.ceil(i / 2) * (g - base)) : 1)),
    base = place(stops[0][0]),
    c = solve(stops.map(([s, w]) => [...terms(place(s)), w])),
    values = stops.map((q) => q[1]),
    spread = max(...values) - min(...values),
    w = S.map((q) => terms(q.g).reduce((a, t, i) => a + t * c[i], 0))
  if (!w.every((v) => v >= min(...values) - 0.12 * spread && v <= max(...values) + 0.12 * spread)) return
  return w
}
function steady(stops, h, D, loop, level) {
  const n = stops.length
  if (n < 3) return
  const A = stops.map((_, i) => {
    const row = Array(n + 1).fill(0)
    if (!i || i === n - 1) {
      if (!loop && level[+!!i]) {
        row[i] = 1
        return row
      }
      if (!loop) {
        const [a, b, d] = i ? [n - 1, n - 2, D[n - 2]] : [0, 1, D[0]]
        row[a] = 2
        row[b] = 1
        row[n] = 3 * d
        return row
      }
      // The stops of a loop repeat one knot past each end.
      row[i] = 1
      row[i ? (n > 4 ? 2 : i - 1) : n - 3] = -1
      return row
    }
    row[i - 1] = h[i]
    row[i] = 2 * (h[i - 1] + h[i])
    row[i + 1] = h[i - 1]
    row[n] = 3 * (h[i] * D[i - 1] + h[i - 1] * D[i])
    return row
  })
  const m = solve(A)
  if (!m.every(Number.isFinite)) return
  for (let i = 0; i < n - 1; i++) {
    const [a, b] = [stops[i][1], stops[i + 1][1]],
      slack = 0.06 * abs(a - b) + 0.004 * max(a, b)
    for (let q = 1; q < 8; q++) {
      const t = q / 8,
        u = 1 - t,
        v =
          a * (1 + 2 * t) * u * u +
          m[i] * h[i] * t * u * u +
          b * t * t * (3 - 2 * t) -
          m[i + 1] * h[i] * t * t * u
      if (v < min(a, b) - slack || v > max(a, b) + slack) return
    }
  }
  return m
}
// A monotone cubic through the stops, then a small blur so nothing changes abruptly.
export function pressure(stops, S, soft, loop, level = [], monotone = false) {
  stops = stops.sort((a, b) => a[0] - b[0]).filter((q, i, l) => !i || q[0] > l[i - 1][0] + 0.01)
  const T = S.at(-1).s
  if (loop)
    stops = [
      [stops.at(-1)[0] - T, stops.at(-1)[1]],
      ...stops,
      [stops[0][0] + T, stops[0][1]],
      [stops[1 % stops.length][0] + T, stops[1 % stops.length][1]],
    ].filter((q, i, l) => !i || q[0] > l[i - 1][0] + 0.01)
  const n = stops.length
  if (loop && n > 4) {
    const w = around(stops.slice(1, -2), S)
    if (w) return w
  }
  if (n === 1 || stops.every((q) => q[1] === stops[0][1])) return S.map(() => stops[0][1])
  const h = [],
    D = []
  for (let i = 0; i < n - 1; i++) {
    h.push(stops[i + 1][0] - stops[i][0])
    D.push((stops[i + 1][1] - stops[i][1]) / h[i])
  }
  const m = stops.map((_, i) => {
    if (!i) return loop ? 0 : D[0]
    if (i === n - 1) return loop ? 0 : D[n - 2]
    if (D[i - 1] * D[i] <= 0) return 0
    return ((h[i - 1] + h[i]) * 3) / ((2 * h[i] + h[i - 1]) / D[i - 1] + (h[i] + 2 * h[i - 1]) / D[i])
  })
  // Prefer slopes that also keep the change of thickness continuous, as long as
  // that never swells or pinches the stroke beyond the weights it was given.
  const fair = !monotone && steady(stops, h, D, loop, level)
  if (fair) fair.forEach((v, i) => (m[i] = v))
  if (level[0]) m[0] = 0
  if (level[1]) m[n - 1] = 0
  const f = (s) => {
    if (s <= stops[0][0]) return stops[0][1]
    if (s >= stops[n - 1][0]) return stops[n - 1][1]
    let i = 0
    while (s > stops[i + 1][0]) i++
    const t = (s - stops[i][0]) / h[i],
      u = 1 - t
    return (
      stops[i][1] * (1 + 2 * t) * u * u +
      m[i] * h[i] * t * u * u +
      stops[i + 1][1] * t * t * (3 - 2 * t) -
      m[i + 1] * h[i] * t * t * u
    )
  }
  if (monotone && soft === 0) return S.map(({ s }) => f(s))
  // Reflect about each end so blurring keeps the end thickness and its slope.
  const g = (s) =>
    loop ? f(((s % T) + T) % T) : s < 0 ? 2 * f(0) - f(-s) : s > T ? 2 * f(T) - f(2 * T - s) : f(s)
  const kernel = Array.from({ length: 17 }, (_, q) => Math.exp((-(q - 8) * (q - 8)) / 14)),
    total = kernel.reduce((a, b) => a + b, 0)
  return S.map(({ s }) => kernel.reduce((a, w, q) => a + w * g(s + ((q - 8) * soft) / 3), 0) / total)
}

// Curvature of a cubic at either end.
const curl = (e, tail) => {
  if (e.length === 2) return 0
  const [a, b, c] = tail ? [e[3], e[2], e[1]] : e,
    l = gap(a, b)
  return ((tail ? -1 : 1) * (2 / 3) * cross(minus(b, a), minus(c, b))) / l ** 3
}
/** Fit cubics to a smooth run of points. Nodes fall at extremes, and only
 * elsewhere when one curve can't follow. Neighbors share tangent and curvature. */
function fit(P, D, K, tolerance, loop, plan) {
  const segments = plan?.segments
  const n = P.length,
    s = [0]
  for (let i = 1; i < n; i++) s.push(s[i - 1] + gap(P[i], P[i - 1]))
  const nodes = []
  if (plan) {
    // The same authored knot belongs to both rails, even when shear or
    // a change of pressure moves an extremum past the cut.
    for (let i = 0; i < n; i++)
      if (!i || i === n - 1 || plan.guides.has(P[i])) nodes.push(i)
    if (nodes.length !== plan.guides.size / 2 + 2)
      throw Error('A cut removed a fixed knot. Move it away from the end or omit segments.')
  } else {
    const cut = [0]
    for (const c of [0, 1])
      for (let i = 2; i < n - 2; i++)
        if (D[i][c] * D[i + 1][c] < 0 || D[i][c] === 0) {
          const a = D[max(0, i - 4)][c],
            b = D[min(n - 1, i + 5)][c]
          if (a * b < 0 && abs(a - b) > 0.012) cut.push(i + (abs(D[i][c]) < abs(D[i + 1][c]) ? 0 : 1))
        }
    cut.push(n - 1)
    cut.sort((a, b) => a - b)
    for (const [i, k] of cut.entries())
      if (
        !i ||
        i === cut.length - 1 ||
        (k - nodes.at(-1) > 1 && s[k] - s[nodes.at(-1)] > 9 && s[n - 1] - s[k] > 9)
      )
        nodes.push(k)
    for (const k of nodes.slice(1, -1)) {
      const c = abs(D[k][0]) < abs(D[k][1]) ? 0 : 1
      if (abs(D[k][c]) < 0.12) {
        D[k] = [...D[k]]
        D[k][c] = 0
        D[k][1 - c] = sign(D[k][1 - c])
      }
    }
  }
  const out = []
  function measure(e, a, u) {
    // The point and speed of a cubic, written out. This runs more than anything else in Runery.
    const [[ax, ay], [bx, by], [cx, cy], [dx, dy]] = e
    let worst = 0
    for (let i = 1; i < u.length - 1; i++) {
      const t = u[i],
        m = 1 - t,
        p = m ** 3,
        q = 3 * m * m * t,
        r = 3 * m * t * t,
        s = t ** 3,
        x = ax * p + bx * q + cx * r + dx * s - P[a + i][0],
        y = ay * p + by * q + cy * r + dy * s - P[a + i][1],
        n = m ** 2,
        o = 2 * t * m,
        l = t * t,
        v = 3 * ((bx - ax) * n + o * (cx - bx) + l * (dx - cx)),
        w = 3 * ((by - ay) * n + o * (cy - by) + l * (dy - cy))
      worst = max(worst, hypot(x, y))
      u[i] = min(1, max(0, t - (x * v + y * w) / (v ** 2 + w ** 2 || 1)))
    }
    return worst
  }
  const agrees = (k, wanted) =>
    abs(k - wanted) < 0.12 * max(abs(k), abs(wanted)) || abs(k - wanted) * 32 < 0.045
  function go(a, b) {
    const p = P[a],
      q = P[b],
      t0 = D[a],
      t1 = D[b],
      L = s[b] - s[a] || 1e-6,
      d = minus(q, p),
      flat = hypot(...d) || 1
    let off = 0
    for (let i = a + 1; i < b; i++) off = max(off, abs(cross(d, minus(P[i], p))) / flat)
    if (segments && L < 1.5) return false
    if (!segments && off < 0.02) return out.push([p, q])
    const make = (x, y) => [p, [p[0] + t0[0] * x, p[1] + t0[1] * x], [q[0] - t1[0] * y, q[1] - t1[1] * y], q]
    const start = () => P.slice(a, b + 1).map((_, i) => (s[a + i] - s[a]) / L)
    // A shallow bend may be a line in one sample and a curve in the next.
    // Fixed spans retain cubic handles through that change of pressure.
    if (segments && off < 0.02) {
      const flat = make(L / 3, L / 3)
      if (measure(flat, a, start()) < tolerance) return out.push(flat)
    }
    if (b - a < 3) return segments ? false : out.push(make(L / 3, L / 3))
    const good = (x, y) => x > 0.06 * L && y > 0.06 * L && x < 0.9 * L && y < 0.9 * L
    const u = start(),
      dot = t0[0] * t1[0] + t0[1] * t1[1]
    let best
    for (let it = 0; it < 16; it++) {
      let c0 = 0,
        c1 = 0,
        c2 = 0,
        x0 = 0,
        x1 = 0
      for (let i = 0; i < u.length; i++) {
        const t = u[i],
          m = 1 - t,
          b1 = 3 * m * m * t,
          b2 = 3 * m * t * t,
          b0 = m ** 3 + b1,
          b3 = t ** 3 + b2,
          o = P[a + i],
          rx = o[0] - p[0] * b0 - q[0] * b3,
          ry = o[1] - p[1] * b0 - q[1] * b3
        c0 += b1 * b1
        c2 += b2 * b2
        c1 -= b1 * b2 * dot
        x0 += b1 * (t0[0] * rx + t0[1] * ry)
        x1 -= b2 * (t1[0] * rx + t1[1] * ry)
      }
      const det = c0 * c2 - c1 * c1
      let x = (x0 * c2 - x1 * c1) / det,
        y = (c0 * x1 - c1 * x0) / det
      if (!good(x, y)) x = y = L / 3
      const e = make(x, y),
        err = measure(e, a, u)
      if (!best || err < best.err - 1e-4) best = { err, e, x, y }
      else if (it > 4) break
    }
    // Then ask for the true curvature at both ends, starting from that fit.
    const exact = handles(p, q, t0, t1, K[a], K[b], best.x, best.y, good)
    if (exact) {
      const e = make(...exact),
        v = start()
      let err = 0
      for (let i = 0; i < 6; i++) err = measure(e, a, v)
      if (err < tolerance * 1.6) return out.push(e)
    }
    // An open end meets a cut or a corner, so nothing there needs matching.
    const free = [!loop && !a, !loop && b === n - 1]
    if (
      best.err < tolerance &&
      (free[0] || agrees(curl(best.e), K[a])) &&
      (free[1] || agrees(curl(best.e, true), K[b]))
    )
      return out.push(best.e)
    // A fixed count must meet both fit and curvature tolerances. Let its
    // caller move a knot instead of silently relaxing either test.
    if (segments) return false
    if (L < 26) return out.push(best.e)
    let total = 0,
      sum = 0,
      m = (a + b) >> 1
    const w = []
    for (let i = a; i < b; i++) {
      w.push(abs(cross(D[i], D[i + 1])) + 0.0006 * (s[i + 1] - s[i]))
      total += w.at(-1)
    }
    for (let i = 0; i < w.length; i++) {
      sum += w[i]
      if (sum > total / 2) {
        m = a + i
        break
      }
    }
    while (s[m] - s[a] < 9 && m < b - 2) m++
    while (s[b] - s[m] < 9 && m > a + 2) m--
    m = min(b - 2, max(a + 2, m))
    go(a, m)
    go(m, b)
  }
  // Fixed counts describe each rail between consecutive authored knots.
  // Prefer equal lengths, shifting each split by up to 40% of one step.
  // Tight turns can need two splits in one interval. Only then consider
  // nearby intervals too, keeping the same error and curvature tests.
  function partition(a, b, count = segments) {
    const step = (s[b] - s[a]) / count
    function search(radius) {
      const breaks = Array.from({ length: count - 1 }, (_, i) => {
        const target = s[a] + (i + 1) * step
        const options = []
        for (let k = a + 1; k < b; k++)
          if (abs(s[k] - target) <= step * radius) options.push(k)
        return options.sort((j, k) => abs(s[j] - target) - abs(s[k] - target))
      })
      const failed = Array.from({ length: count }, () => new Set())
      function tryFrom(start, i) {
        if (i === breaks.length) {
          if (go(start, b)) return true
        } else {
          for (const end of breaks[i]) {
            if (end <= start || failed[i + 1].has(end) || !go(start, end)) continue
            if (tryFrom(end, i + 1)) return true
            out.pop()
          }
        }
        failed[i].add(start)
        return false
      }
      return tryFrom(a, 0)
    }
    if (search(0.4) || (count > 1 && search(1.1))) return
    // A short interval can contain too few samples for independent fits.
    // Subdividing a verified longer cubic preserves its shape exactly and
    // still supplies the requested number of edges.
    if (count > 1 && step >= 1.5 && step < 16) {
      const first = out.length
      partition(a, b, count - 1)
      let longest = first
      const length = i => gap(out[i][0], out[i][3])
      for (let i = first + 1; i < out.length; i++) if (length(i) > length(longest)) longest = i
      const halves = split(out[longest])
      if (halves.every(edge => gap(edge[0], edge[3]) >= 1.5)) {
        out.splice(longest, 1, ...halves)
        return
      }
    }
    throw Error(
      'Cannot fit this stroke with segments=' + segments +
        ' at the requested tolerance. Change the count or omit segments for automatic fitting.',
    )
  }
  for (let i = 1; i < nodes.length; i++) {
    if (segments) partition(nodes[i - 1], nodes[i])
    else go(nodes[i - 1], nodes[i])
  }
  return out
}
// Drop the swallowtail where a tight inside turn folds over, then fit each run
// between the corners that remain.
export function rail(P, tolerance, loop, plan) {
  const runs = []
  let run = [P[0]]
  for (let i = 0; i < P.length - 1; i++) {
    let hit
    const a = P[i],
      b = P[i + 1],
      r = minus(b, a)
    for (let j = min(P.length - 2, i + 160); j > i + 2; j--) {
      const c = P[j],
        e = P[j + 1]
      if (
        max(a[0], b[0]) < min(c[0], e[0]) ||
        min(a[0], b[0]) > max(c[0], e[0]) ||
        max(a[1], b[1]) < min(c[1], e[1]) ||
        min(a[1], b[1]) > max(c[1], e[1])
      )
        continue
      const v = minus(e, c),
        z = cross(r, v)
      if (!z) continue
      const q = minus(c, a),
        t = cross(q, v) / z,
        u = cross(q, r) / z
      if (t < 0 || t > 1 || u < 0 || u > 1) continue
      let L = 0
      for (let k = i; k < j; k++) L += gap(P[k + 1], P[k])
      if (L < 260 && !(loop && i < 2)) {
        hit = [j, [a[0] + r[0] * t, a[1] + r[1] * t]]
        break
      }
    }
    if (hit) {
      run.push(hit[1])
      runs.push(run)
      run = [hit[1]]
      i = hit[0]
    }
    run.push(P[i + 1])
  }
  runs.push(run)
  if (plan && runs.length > 1) throw Error('This stroke folds back on itself. Ease the bend or omit segments.')
  const whole = loop && runs.length === 1
  return runs.flatMap((r) => {
    const q = r.filter((p, i) => !i || i === r.length - 1 || gap(p, r[i - 1]) > 0.25)
    if (q.length > 2 && gap(q.at(-1), q.at(-2)) < 0.25) q.splice(-2, 1)
    const n = q.length
    if (n < 2) return []
    if (n === 2 && plan)
      throw Error('This short rail cannot fit segments=' + plan.segments)
    if (n === 2) return [[q[0], q[1]]]
    // Second-order tangents and curvature, one-sided at an open end.
    const D = [],
      K = []
    for (let i = 0; i < n; i++) {
      let A, B, C, t
      if (whole && (!i || i === n - 1)) {
        ;[A, B, C] = [q[n - 2], q[0], q[1]]
        t = 1
      } else {
        const a = min(n - 3, max(0, i - 1))
        ;[A, B, C] = [q[a], q[a + 1], q[a + 2]]
        t = i - a
      }
      const h = gap(A, B),
        g = gap(B, C),
        x = [0, h, h + g][t]
      const second = [0, 1].map((c) => ((C[c] - B[c]) / g - (B[c] - A[c]) / h) / (h + g)),
        first = [0, 1].map((c) => (B[c] - A[c]) / h + second[c] * (2 * x - h))
      D.push(unit(first))
      K.push((2 * cross(first, second)) / hypot(...first) ** 3)
    }
    return fit(q, D, K, tolerance, whole, plan)
  })
}
const back = (edges) => edges.map((e) => [...e].reverse()).reverse()
export function arc(c, r, a0, a1) {
  const n = max(1, Math.ceil(abs(a1 - a0) / 1.6)),
    h = (a1 - a0) / n,
    k = (4 / 3) * tan(h / 4) * r
  return Array.from({ length: n }, (_, i) => {
    const a = a0 + i * h,
      b = a + h,
      p = [c[0] + r * cos(a), c[1] + r * sin(a)],
      q = [c[0] + r * cos(b), c[1] + r * sin(b)]
    return [p, [p[0] - k * sin(a), p[1] + k * cos(a)], [q[0] + k * sin(b), q[1] - k * cos(b)], q]
  })
}
// A large disc would snap from a nearly straight edge to a tight bend. Ease
// into it instead, starting a little earlier. The tip stays where the disc
// would have put it, and curvature steps stay below what an eye picks up.
const EASE = 29
const entry = (r) => 0.14 / min(32, 0.56 * r)
const reach = (r) => {
  const x = 0.75 * r,
    y = r - 1.5 * entry(r) * x * x
  return x + (1.5 * 0.7 * y * y) / r
}
// Handle lengths that give a cubic these curvatures at its two ends.
function handles(p, q, t0, t1, K0, K1, x, y, fits) {
  const d = minus(q, p),
    turn = cross(t0, t1),
    A = cross(t0, d),
    B = cross(d, t1)
  for (let i = 0; i < 20; i++) {
    const f = 1.5 * K0 * x * x + y * turn - A,
      g = 1.5 * K1 * y * y + x * turn - B,
      det = 9 * K0 * x * K1 * y - turn * turn
    if (abs(f) + abs(g) < 1e-9) break
    if (abs(det) < 1e-12) return
    x -= (f * 3 * K1 * y - g * turn) / det
    y -= (g * 3 * K0 * x - f * turn) / det
    if (!fits(x, y)) return
  }
  return fits(x, y) ? [x, y] : undefined
}
// from and to are the two edge ends. u and v are their outward directions,
// j and k the curvature each edge arrives with.
function tip(from, to, point, along, [u, v], [j, k]) {
  const r = gap(from, to) / 2,
    side = [-along[1], along[0]],
    move = (p, v, k) => [p[0] + v[0] * k, p[1] + v[1] * k],
    fits = (x, y) => x > 0.2 * r && y > 0.2 * r && x < 2 * r && y < 1.3 * r
  const sides = [
    [from, u, j, 1],
    [to, v, k, -1],
  ].map(([p, t, curve, way]) => {
    const across = [side[0] * way, side[1] * way],
      bend = curve + min(entry(r), 0.8 / r),
      x = min((bend < 0 ? 0.5 : 0.75) * r, 0.85 * gap(p, point)),
      turn = abs(cross(t, across)),
      y = max(0.3 * r, min(1.1 * r, (abs(cross(t, minus(point, p))) - 1.5 * bend * x * x) / turn)),
      peak = max(0.3 / r, (abs(cross(minus(point, p), across)) - x * turn) / (1.5 * y * y))
    return { p, t, across, bend, x, y, peak, way }
  })
  // Both halves meet at the tip with one curvature.
  const peak = (sides[0].peak + sides[1].peak) / 2
  const [a, b] = sides.map(({ p, t, across, bend, x, y, way }) => {
    const q = handles(p, point, t, across, bend * way, peak * way, x, y, fits) ?? [x, y]
    return [p, move(p, t, q[0]), move(point, across, -q[1]), point]
  })
  return [a, b.reverse()]
}

/** Ink around a path. knots are [x, y, weight?, { d, b, l, r }?].
 *  d heading in degrees. b shifts ink left (+1) or right (-1) of the line.
 *  l and r move the left and right edge outward there, blending to the next knot.
 *  start, end: undefined for a square cut, a number for an absolute cut angle, or 'round'.
 *  at adds [knot position, weight] stops between knots. */
export function pen(
  knots,
  { start, end, loop = false, at: extra = [], soft = 14, tolerance = 0.18, segments, path } = {},
) {
  if (segments !== undefined && (!Number.isInteger(segments) || segments < 1 || segments > 8))
    throw Error('segments must be a whole number from 1 to 8')
  let S = path ?? spine(knots, loop)
  const place = (u) => {
    const i = max(
        1,
        S.findIndex((q) => q.u >= u - 1e-9),
      ),
      a = S[i - 1],
      b = S[i]
    return a.s + ((b.s - a.s) * (u - a.u)) / (b.u - a.u)
  }
  const stops = knots
    .flatMap((k, i) => (k[2] == null ? [] : [[place(i), k[2]]]))
    .concat(extra.map(([u, v]) => [place(u), v]))
  if (!stops.length) throw Error('Give the stroke a weight')
  if (stops.some(([, w]) => !(w > 0))) throw Error('A stroke weight must be positive')
  // A round end reads best when the stroke has stopped swelling before it.
  const round = [start === 'round', end === 'round']
  let w = pressure(stops, S, soft, loop, loop ? [] : round)
  const track = (name) => {
    if (!knots.some((k) => k[3]?.[name])) return
    return pressure(
      knots.map((k, i) => [place(i), k[3]?.[name] ?? 0]),
      S,
      soft,
      loop,
    )
  }
  const bias = track('b'),
    left = track('l'),
    right = track('r')
  // Everything that moves ink off the centre line, in units to the left.
  let shift = S.map((_, i) => ((bias?.[i] ?? 0) * w[i] + (left?.[i] ?? 0) - (right?.[i] ?? 0)) / 2)
  if (left || right) w = w.map((v, i) => max(1, v + (left?.[i] ?? 0) + (right?.[i] ?? 0)))
  // A cut end runs on along the same curve, so a slanted cut never leaves a flat.
  function grow(head) {
    const i = head ? 0 : S.length - 1,
      near = head ? min(6, S.length - 1) : max(0, i - 6),
      e = S[i],
      W = w[i],
      slope = (w[i] - w[near]) / abs(S[near].s - e.s),
      dir = head ? -1 : 1,
      k = max(-1.2 / W, min(1.2 / W, e.k)),
      step = 3,
      more = [],
      weight = [],
      moved = []
    let p = e.p,
      g = e.g
    for (let j = 1; j <= Math.ceil((W * 1.3) / step) + 2; j++) {
      const h = g + (dir * k * step) / 2
      p = [p[0] + dir * step * cos(h), p[1] + dir * step * sin(h)]
      g += dir * k * step
      more.push({ p, g, k, s: e.s + dir * j * step })
      weight.push(max(2, W + slope * j * step * 0.7))
      moved.push(shift[i])
    }
    S = head ? [...more.reverse(), ...S] : [...S, ...more]
    w = head ? [...weight.reverse(), ...w] : [...w, ...weight]
    shift = head ? [...moved.reverse(), ...shift] : [...shift, ...moved]
  }
  const ends = [S[0], S.at(-1)],
    offsets = [shift[0], shift.at(-1)]
  if (!loop) {
    if (!round[0]) grow(true)
    if (!round[1]) grow(false)
  }
  const C = S.map((q, i) => [q.p[0] - sin(q.g) * shift[i], q.p[1] + cos(q.g) * shift[i]]),
    m = C.length,
    moved = shift.some((v) => v)
  const plan = segments ? { segments, guides: new Set() } : undefined
  let L = [],
    R = []
  const T = []
  for (let i = 0; i < m; i++) {
    const p = loop && !i ? m - 2 : max(0, i - 1),
      q = loop && i === m - 1 ? 1 : min(m - 1, i + 1),
      t = moved ? unit(minus(C[q], C[p])) : [cos(S[i].g), sin(S[i].g)],
      seam = loop && (!i || i === m - 1),
      ds = seam ? S[1].s - S[0].s + (S[m - 1].s - S[m - 2].s) : S[q].s - S[p].s,
      r = w[i] / 2,
      v = max(-0.93, min(0.93, (w[q] - w[p]) / 2 / ds)),
      h = sqrt(1 - v * v)
    T.push(t)
    L.push([C[i][0] + r * (-v * t[0] - h * t[1]), C[i][1] + r * (-v * t[1] + h * t[0])])
    R.push([C[i][0] + r * (-v * t[0] + h * t[1]), C[i][1] + r * (-v * t[1] - h * t[0])])
    if (plan && Number.isInteger(S[i].u) && S[i].u > 0 && S[i].u < ends[1].u) {
      plan.guides.add(L.at(-1))
      plan.guides.add(R.at(-1))
    }
  }
  if (loop) {
    L[m - 1] = L[0]
    R[m - 1] = R[0]
    const a = Shape.from(rail(L, tolerance, true, plan), true),
      b = Shape.from(rail(R, tolerance, true, plan), true),
      width = (s) => s.bounds.right - s.bounds.left
    return width(a) > width(b) ? a.compound(b.reverse()) : b.compound(a.reverse())
  }
  // Clip one edge at the cut line through the end of the centre line.
  function trim(edge, head, cut) {
    const e = ends[+!head],
      off = offsets[+!head],
      o = [e.p[0] - sin(e.g) * off, e.p[1] + cos(e.g) * off],
      a = cut === undefined ? e.g + PI / 2 : rad(cut),
      u = [cos(a), sin(a)],
      way = sign(cross(u, [cos(e.g), sin(e.g)])) * (head ? -1 : 1),
      f = (p) => way * cross(u, minus(p, o)),
      seq = head ? [...edge].reverse() : edge
    let i = seq.length - 1
    if (f(seq[i]) < 0) {
      const v = minus(seq[i], seq[i - 1]),
        k = -f(seq[i]) / (f([seq[i][0] + v[0], seq[i][1] + v[1]]) - f(seq[i]))
      const longer = [...seq, [seq[i][0] + v[0] * k, seq[i][1] + v[1] * k]]
      return head ? longer.reverse() : longer
    }
    while (i > 1 && f(seq[i - 1]) > 0) i--
    const p = seq[i - 1],
      q = seq[i],
      k = f(p) / (f(p) - f(q)),
      kept = [...seq.slice(0, i), [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]]
    return head ? kept.reverse() : kept
  }
  // Room at a round end for the eased tip to begin.
  // A fixed round tip always uses the same two eased cubics, including
  // across the size where automatic caps switch to a circular arc.
  const ease = (r) => segments || r > EASE
  const pull = (i) => {
    const at = i ? m - 1 : 0,
      r = w[at] / 2
    if (!round[i] || !ease(r)) return 0
    return max(0, min(reach(r) - r, (S[m - 1].s - S[0].s) * 0.4))
  }
  const cutBack = [pull(0), pull(1)]
  let lo = 0,
    hi = m - 1
  while (cutBack[0] && lo < m - 4 && S[lo].s - S[0].s < cutBack[0]) lo++
  while (cutBack[1] && hi > lo + 3 && S[m - 1].s - S[hi].s < cutBack[1]) hi--
  if (lo || hi < m - 1) {
    L = L.slice(lo, hi + 1)
    R = R.slice(lo, hi + 1)
  }
  for (const [i, cut] of [start, end].entries())
    if (!round[i]) {
      let sides = [trim(L, !i, cut), trim(R, !i, cut)]
      // A stroke that bends along its slanted cut never quite meets it, and the edge would run off
      // as a spike. Cut it square instead.
      const last = i ? m - 1 : 0,
        tip = (e) => (i ? e.at(-1) : e[0])
      if (cut !== undefined && sides.some((e) => gap(tip(e), ends[i].p) > w[last] * 2.5))
        sides = [trim(L, !i), trim(R, !i)]
      ;[L, R] = sides
    }
  function cap(i, from, to) {
    if (!round[i]) return [[from, to]]
    const c = C[i ? m - 1 : 0],
      r = w[i ? m - 1 : 0] / 2
    if (ease(r)) {
      const t = T[i ? m - 1 : 0],
        out = i ? t : [-t[0], -t[1]],
        [a, b] = i ? [right_.at(-1), left_[0]] : [left_.at(-1), right_[0]],
        lead = (e, tail) => {
          const v = tangent(e, tail)
          return tail ? v : [-v[0], -v[1]]
        }
      return tip(
        from,
        to,
        [c[0] + out[0] * r, c[1] + out[1] * r],
        out,
        [lead(a, true), lead(b)],
        [a.length === 4 ? curl(a, true) : 0, b.length === 4 ? curl(b) : 0],
      )
    }
    const angle = (p) => atan2(p[1] - c[1], p[0] - c[0]),
      a = angle(from)
    let z = angle(to)
    while (z < a) z += 2 * PI
    const q = arc(c, r, a, z)
    q[0][0] = from
    q.at(-1)[3] = to
    return q
  }
  const right_ = rail(R, tolerance, false, plan),
    left_ = back(rail(L, tolerance, false, plan))
  return Shape.from(
    [
      ...right_,
      ...cap(1, right_.at(-1).at(-1), left_[0][0]),
      ...left_,
      ...cap(0, left_.at(-1).at(-1), right_[0][0]),
    ],
    true,
  )
}

/** A filled polygon, wound the right way for ink. */
export const fill = (...points) => closed(points.map((p, i) => [p, points[(i + 1) % points.length]]))

const part = (e, a, b) => {
  if (a <= 0 && b >= 1) return e
  if (a > 0) {
    e = split(e, a)[1]
    b = (b - a) / (1 - a)
  }
  return b < 1 ? split(e, b)[0] : e
}
const tangent = (e, tail) => {
  const p = tail ? [...e].reverse() : e
  for (let i = 1; i < p.length; i++)
    if (gap(p[0], p[i]) > 1e-6) return unit(tail ? minus(p[0], p[i]) : minus(p[i], p[0]))
  return [1, 0]
}
/** Round the corners. out is the radius of outward corners, web fills crotches.
 *  pick(point, degrees) may return its own radius for a corner. */
export function soften(shape, { out = 0, web = 0, pick, full = 0.58 } = {}) {
  const M = 40
  const table = (e) => {
    const L = [0]
    let p = e[0]
    for (let i = 1; i <= M; i++) {
      const q = at(e, i / M)
      L.push(L[i - 1] + gap(p, q))
      p = q
    }
    return L
  }
  const made = shape.contours.map((c) => {
    const E = c.edges,
      n = E.length,
      T = E.map(table),
      len = T.map((l) => l[M]),
      corners = []
    E.forEach((e, i) => {
      const u = tangent(E[(i + n - 1) % n], true),
        v = tangent(e),
        t = atan2(cross(u, v), u[0] * v[0] + u[1] * v[1])
      if (abs(t) > 0.3) corners.push({ i, t, r: pick?.(e[0], (t * 180) / PI) ?? (t > 0 ? out : web) })
    })
    if (!corners.some((q) => q.r > 0)) return c
    const m = corners.length
    // A radius may run past the small nodes near a crossing.
    const space = corners.map((q, j) => {
      const stop = corners[(j + 1) % m].i
      let L = 0,
        i = q.i
      do {
        L += len[i]
        i = (i + 1) % n
      } while (i !== stop)
      return L
    })
    corners.forEach((q, j) => {
      q.c = min(q.r * min(1.8, tan(abs(q.t) / 2)), space[j] * 0.46, space[(j + m - 1) % m] * 0.46)
      if (q.c < 0.8) q.c = 0
    })
    const inverse = (i, d) => {
      const L = T[i]
      let k = 1
      while (k < M && L[k] < d) k++
      return (k - 1 + (d - L[k - 1]) / (L[k] - L[k - 1] || 1)) / M
    }
    const runs = corners.map((q, j) => {
      const z = corners[(j + 1) % m],
        a = q.c,
        b = space[j] - z.c,
        r = []
      let L = 0,
        i = q.i,
        most = 0,
        crumb
      do {
        const lo = max(a, L),
          hi = min(b, L + len[i]),
          piece = () => [...part(E[i], lo > L ? inverse(i, lo - L) : 0, hi < L + len[i] ? inverse(i, hi - L) : 1)]
        if (hi - lo > (a || b < space[j] ? 1.5 : 0) || (lo === L && hi === L + len[i])) r.push(piece())
        else if (hi - lo > most) {
          most = hi - lo
          crumb = piece()
        }
        L += len[i]
        i = (i + 1) % n
      } while (i !== z.i)
      // Two corners can sit so close that only a crumb of edge is left between them.
      if (!r.length) r.push(crumb)
      for (let k = 1; k < r.length; k++) r[k][0] = r[k - 1].at(-1)
      return r
    })
    const edges = []
    corners.forEach((q, j) => {
      const before = runs[(j + m - 1) % m].at(-1),
        after = runs[j][0]
      if (q.c) {
        const A = before.at(-1),
          B = after[0],
          u = tangent(before, true),
          v = tangent(after),
          z = cross(u, v),
          w = minus(B, A),
          a = cross(w, v) / z,
          b = cross(w, u) / -z,
          d = hypot(...w),
          ka = a > 0 && a < 2 * d ? a * full : d * 0.36,
          kb = b > 0 && b < 2 * d ? b * full : d * 0.36
        // A small corner reads as one turn. A big one has to leave the edge gently.
        const swing =
            q.c < 24
              ? undefined
              : [curl(before, true), curl(after)].map((k) => k + sign(z) * min(entry(q.c), 0.8 / q.c)),
          eased =
            swing &&
            handles(
              A,
              B,
              u,
              v,
              ...swing,
              ka,
              kb,
              (x, y) => x > 0.2 * d && y > 0.2 * d && x < 0.98 * a && y < 0.98 * b,
            ),
          [x, y] = eased ?? [ka, kb]
        edges.push([A, [A[0] + u[0] * x, A[1] + u[1] * x], [B[0] - v[0] * y, B[1] - v[1] * y], B])
      } else after[0] = before.at(-1)
      edges.push(...runs[j])
    })
    return Shape.from(edges, true).contours[0]
  })
  const [first, ...rest] = made.map((c) => Shape.from(c.edges, true))
  let result = first.compound(...rest)
  for (const [name, p] of Object.entries(shape.anchors)) result = result.anchor(name, ...p)
  return result
}
