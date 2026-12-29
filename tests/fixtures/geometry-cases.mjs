import { Shape, at, tangent, distance, portion, section, rect, split } from '../../dist/index.js'
import { ops } from '../../scripts/runtime.mjs'
export function shapeOf(rows) {
  const [first, ...rest] = rows.map((es) => Shape.from(es, true))
  return rest.length ? first.compound(...rest) : first
}
export const rowsOf = (s) => s.contours.map((c) => c.edges)
const shift = (p, n, d) => p.map((x, i) => x + n[i] * d)
const chord = (e) => distance(e[0], e.at(-1))
export function* mutations({ rows, font, key }, seed = 17) {
  let state = seed
  for (const c of font + key) state = (Math.imul(31, state) + c.charCodeAt(0)) | 0
  const rand = () => (state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296
  const edges = rows.flatMap((es, c) => es.map((e, i) => ({ c, i, e })))
  for (const curved of [false, true]) {
    const pool = edges
      .filter(({ e }) => e.length === (curved ? 4 : 2) && chord(e) >= (curved ? 70 : 105))
      .sort((a, b) => chord(b.e) - chord(a.e))
    if (!pool.length) continue
    const names = curved
      ? ['dent', 'bulge', 'flat', 'hinge', 'wave', 'short handle', 'long handle']
      : ['pinch', 'shelf', 'elbow', 'bow', 'wobble']
    for (const name of names) {
      const { c, i, e } = pool[Math.floor(rand() * Math.min(pool.length, 4))]
      const t = 0.36 + rand() * 0.28
      const [dx, dy] = tangent(e, t),
        n = [-dy, dx]
      const level = Math.floor(rand() * 3),
        d = Math.min(chord(e) * 0.14, [4, 9, 17][level])
      const atT = at(e, t)
      const [a, b] = split(e, t)
      let es
      if (name === 'flat') {
        const l = t - 0.2,
          r = t + 0.2
        es = [portion(e, 0, l), [at(e, l), at(e, r)], portion(e, r, 1)]
      } else if (name === 'hinge') {
        es = [a, b.with(1, shift(b[1], n, d))]
      } else if (name.endsWith('handle')) {
        const f = (name === 'short handle' ? -1 : 1) * [0.42, 0.65, 0.85][level]
        const q = e.slice()
        q[1] = shift(q[1], tangent(e, 0), f * distance(e[0], e[1]))
        es = [q]
      } else if (name === 'elbow') {
        const m = shift(atT, n, d)
        es = [
          [e[0], m],
          [m, e[1]],
        ]
      } else if (name === 'shelf') {
        const p = at(e, t - 0.08),
          q = at(e, t + 0.08)
        const pts = [e[0], p, shift(p, n, d), shift(q, n, d), q, e[1]]
        es = pts.slice(1).map((x, j) => [pts[j], x])
      } else {
        const wave = ['wave', 'wobble'].includes(name)
        const ts = wave ? [0, t - 0.16, t + 0.16, 1] : [0, t, 1]
        const offsets = wave ? [0, d, -d, 0] : [0, ['dent', 'pinch'].includes(name) ? -d : d, 0]
        es = ts.slice(1).map((v, j) => {
          const u = ts[j],
            q = curved ? portion(e, u, v) : [0, 1, 2, 3].map((k) => at(e, u + (k * (v - u)) / 3))
          return q.map((p, k) => shift(p, n, offsets[j + (k >= 2 ? 1 : 0)]))
        })
      }
      const replace = (parts) =>
        shapeOf(rows.map((row, k) => (c === k ? [...row.slice(0, i), ...parts, ...row.slice(i + 1)] : row)))
      yield {
        name,
        level,
        bad: replace(es),
        control: replace(split(e, t)),
        point: atT,
        radius: Math.max(32, chord(e) * 0.7),
      }
    }
  }
  const good = shapeOf(rows)
  if ('KYkyXHA'.includes(key)) {
    const { bottom, top } = good.bounds
    const y = bottom + (top - bottom) * ('Yy'.includes(key) ? 0.39 : 0.62)
    const pair = section(good, [0, y]).ink.at(-1)
    if (pair) {
      const [l, r] = pair,
        level = Math.floor(rand() * 3),
        w = [2, 5, 11][level]
      const bad = ops.subtract(good, rect(l - 12, y - w / 2, r - l + 24, w))
      if (bad) yield { name: 'broken join', level, bad, point: [(l + r) / 2, y], radius: r - l + 22 }
    }
  }
  if ('aobdBOPQ0689'.includes(key) && rows.length > 1) {
    const i = rows
      .map((es) => Shape.from(es, true).bounds)
      .map((b, i) => ({ i, w: b.right - b.left }))
      .sort((a, b) => a.w - b.w)[0].i
    const hole = Shape.from(rows[i], true),
      { left, right, top, bottom } = hole.bounds
    const point = [(left + right) / 2, (bottom + top) / 2]
    const level = Math.floor(rand() * 3)
    const moved = hole.rotate([4, 9, 16][level], point).translate(0, [5, 12, 23][level])
    yield {
      name: 'tilted counter',
      level,
      bad: shapeOf(rows.map((es, k) => (k === i ? moved.contours[0].edges : es))),
      point,
      radius: Math.hypot(right - left, top - bottom) * 0.6,
    }
  }
}
