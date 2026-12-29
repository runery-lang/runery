// Approximate the actual outlines within 0.01 design units each. Compare
// the nearest two ink edges at the GPOS positions from the exported font.
function near([x, y], [u, v], [s, t]) {
  const dx = s - u,
    dy = t - v
  const m = Math.min(1, Math.max(0, ((x - u) * dx + (y - v) * dy) / (dx * dx + dy * dy || 1)))
  const a = u + m * dx,
    b = v + m * dy
  return [(x - a) ** 2 + (y - b) ** 2, a, b]
}
const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
const line = (a, b) => ({
  x: Math.min(a[0], b[0]),
  y: Math.min(a[1], b[1]),
  r: Math.max(a[0], b[0]),
  t: Math.max(a[1], b[1]),
  a,
  b,
})
function split(edge, segs) {
  const [a, b, c, d] = edge
  if (!d) {
    segs.push(line(a, b))
    return
  }
  if (Math.max(near(b, a, d)[0], near(c, a, d)[0]) <= 0.01 ** 2) {
    segs.push(line(a, d))
    return
  }
  const i = mid(a, b),
    j = mid(b, c),
    k = mid(c, d),
    h = mid(i, j),
    l = mid(j, k),
    m = mid(h, l)
  split([a, i, h, m], segs)
  split([m, l, k, d], segs)
}
function make(segs) {
  if (segs.length === 1) return segs[0]
  const box = { x: Infinity, r: -Infinity, y: Infinity, t: -Infinity }
  for (const { x, r, y, t } of segs) {
    box.x = Math.min(x, box.x)
    box.r = Math.max(r, box.r)
    box.y = Math.min(y, box.y)
    box.t = Math.max(t, box.t)
  }
  const n = segs.length >> 1
  segs.sort(box.r - box.x > box.t - box.y ? (a, b) => a.x + a.r - b.x - b.r : (a, b) => a.y + a.t - b.y - b.t)
  return { ...box, n: segs.length, h: make(segs.slice(0, n)), l: make(segs.slice(n)) }
}
function dist(A, B, off) {
  let best = Infinity,
    points = null
  function limit(l, r) {
    return Math.max(l.x - r.r - off, r.x + off - l.r, 0) ** 2 + Math.max(l.y - r.t, r.y - l.t, 0) ** 2
  }
  function pair(l, r) {
    if (limit(l, r) >= best) return
    if (l.h || r.h) {
      const left = l.h && (!r.h || l.n >= r.n)
      const a = left ? l.h : l,
        b = left ? r : r.h,
        c = left ? l.l : l,
        d = left ? r : r.l
      if (limit(a, b) < limit(c, d)) {
        pair(a, b)
        pair(c, d)
      } else {
        pair(c, d)
        pair(a, b)
      }
      return
    }
    const p = [r.a[0] + off, r.a[1]],
      q = [r.b[0] + off, r.b[1]]
    for (const a of [l.a, l.b]) {
      const [dd, x, y] = near(a, p, q)
      if (dd < best) {
        best = dd
        points = [a[0], a[1], x, y]
      }
    }
    for (const a of [p, q]) {
      const [dd, x, y] = near(a, l.a, l.b)
      if (dd < best) {
        best = dd
        points = [x, y, a[0], a[1]]
      }
    }
  }
  pair(A, B)
  return [Math.sqrt(best), ...points].map((x) => Math.round(x * 1000) / 1000)
}
export function distances({ glyphs, chars: keys, kern }) {
  const trees = {}
  for (const k of keys) {
    const segs = []
    for (const e of glyphs[k].paths.flat()) split(e, segs)
    trees[k] = make(segs)
  }
  const data = {}
  for (const a of keys)
    for (const b of keys) {
      const off = glyphs[a].a + (kern[a + b] || 0)
      data[a + b] = dist(trees[a], trees[b], off)
    }
  return data
}
