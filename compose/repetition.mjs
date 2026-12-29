import { layout } from '../dist/index.js'
import { curvature } from '../dist/geometry.js'

// Signed one-sided curvature, including joins excluded from bend windows.
export function joinJumps(shape) {
  const rows = []
  for (const { edges, closed } of shape.contours)
    for (const [j, b] of edges.entries()) {
      if (!j && !closed) continue
      const a = edges.at(j - 1)
      if (a.length === 2 && b.length === 2) continue
      const [x, y] = a.at(-1).map((v, i) => v - a.at(-2)[i]),
        [u, v] = b[1].map((n, i) => n - b[0][i])
      if (!Math.hypot(x, y) || !Math.hypot(u, v) || Math.abs(Math.atan2(x * v - y * u, x * u + y * v)) > 0.01)
        continue
      rows.push({
        at: b[0],
        straight: a.length === 2 || b.length === 2,
        delta: 1000 * Math.abs(curvature(a, 1) - curvature(b, 0)),
      })
    }
  return rows
}

// Compare sustained rails across the writing band. A missing rail breaks
// the sequence: never measure through a round letter or a space.
export function stemRhythm(font, text, height, weight, tolerance = 0.03 * height) {
  if (!(Number.isFinite(tolerance) && tolerance >= 0)) throw Error('Use a nonnegative stem tolerance')
  const gaps = []
  let prev,
    stems = 0
  for (const { key, glyph, x } of layout(font, text).items) {
    const rails = stemRails(glyph, height, weight).map((r) => r + x)
    if (!rails.length) {
      prev = null
      continue
    }
    for (let i = 0; i < rails.length; i += 2) {
      if (prev)
        gaps.push({
          pair: prev.key + key,
          internal: i > 0,
          gap: rails[i] - prev.right,
        })
      prev = { key, right: rails[i + 1] }
      stems++
    }
  }
  // Compare capital counters with capital counters when cases are mixed.
  const capital = (g) => /^\p{Lu}/u.test(g.pair)
  const inside = gaps.filter((g) => g.internal)
  const split = inside.some(capital) && inside.some((g) => !capital(g))
  const groups = (split ? ['between', 'lower', 'capital'] : ['between', 'inside']).map((kind) => {
    const internal = kind !== 'between'
    const rows = gaps.filter(
        (g) => g.internal === internal && (!internal || !split || capital(g) === (kind === 'capital')),
      ),
      sorted = rows.map((r) => r.gap).sort((a, b) => a - b)
    const n = sorted.length,
      median = n ? (sorted[Math.floor((n - 1) / 2)] + sorted[Math.floor(n / 2)]) / 2 : null
    return {
      internal,
      ...(split && { kind }),
      median,
      rows,
      spread: n ? sorted[n - 1] - sorted[0] : null,
      outliers: rows.filter((r) => Math.abs(r.gap - median) > tolerance),
    }
  })
  return { text, stems, tolerance, groups }
}

// Match whole layers up to translation and half-turn, preserving edge
// order, cut polarity and topology. Never rewrite independently drawn ink.
export function discover(parts, outline) {
  const known = new Map(),
    matches = []
  for (const [key, layers] of parts)
    for (const [index, q] of layers.entries()) {
      const contours = outline(q.path).contours
      if (!contours.length) continue
      const [x, y] = contours[0].edges[0][0]
      const signature = (sign) =>
        JSON.stringify([
          q.cut,
          contours.map((c) =>
            c.edges.map((e) =>
              e.map(([a, b]) => [Math.round(sign * 1000 * (a - x)), Math.round(sign * 1000 * (b - y))]),
            ),
          ),
        ])
      const id = signature(1),
        original = known.get(id),
        other = original ?? known.get(signature(-1))
      const name = key + '.' + q.name
      if (!other) {
        known.set(id, { name, from: q.from, x, y })
        continue
      }
      if (other.from === q.from && other.from) continue
      const sign = original ? 1 : -1
      matches.push({
        part: name,
        index,
        source: other.name,
        halfTurn: sign < 0,
        offset: [x - sign * other.x, y - sign * other.y],
      })
    }
  return matches
}

// A decorative cusp interrupts a rail. Recover its common tangent only
// when the two symmetric cubics return to the same vertical line.
function railSegments(edges,weight){
  const result=[...edges]
  for(let i=0;i<edges.length;i++){
    const a=edges[i],b=edges[(i+1)%edges.length]
    if(a.length!==4||b.length!==4)continue
    const [x,y]=a[3]
    if(Math.abs(a[0][0]-x)>weight||Math.abs(a[0][0]-x)<1)continue
    if(Math.abs(a[1][0]-a[0][0])>.01||Math.abs(b[2][0]-a[0][0])>.01)continue
    if(!a.every(([u,v],j)=>Math.abs(u-b[3-j][0])<.01&&Math.abs(v+b[3-j][1]-2*y)<.01))continue
    if(Math.abs(a[2][0]-x)<.55*Math.abs(a[0][0]-x))continue
    result.push([a[0],b[3]])
  }
  return result
}
export function stemRails(glyph, height, weight) {
  const rails = glyph.layers
    .flatMap((l) =>
      l.contours.flatMap((c) =>
        railSegments(c.edges,weight)
          .filter(
            (e) =>
              e.length === 2 &&
              Math.abs(e[0][0] - e[1][0]) < 0.01 &&
              Math.min(e[0][1], e[1][1]) <= 0.49 * height &&
              Math.max(e[0][1], e[1][1]) >= 0.51 * height &&
              Math.abs(e[1][1] - e[0][1]) > 0.18 * height,
          )
          .map((e) => e[0][0]),
      ),
    )
    .sort((a, b) => a - b)
  if (
    !rails.length ||
    rails.length % 2 ||
    rails.some((r, i) => i % 2 && Math.abs(r - rails[i - 1] - weight) > 0.25 * weight)
  )
    return []
  return rails
}

// Compare the outline independently of its bounding box. Match control
// polygons across the eight symmetries of a rectangle. Keep approximate
// matches separate from exact reuse, even when the residual is zero.
export function related(parts, outline) {
  const buckets = new Map(),
    matches = [],
    seen = new Set()
  for (const [key, layers] of parts)
    for (const [index, q] of layers.entries()) {
      if (q.from && seen.has(q.from)) continue
      const s = outline(q.path),
        { left, right, bottom, top } = s.bounds
      const w = right - left,
        h = top - bottom
      if (w < 1 || h < 1) continue
      const points = s.contours.flatMap((c) => c.edges.flatMap((e) => e.slice(0, -1)))
      const normalized = points.map(([x, y]) => [(x - left) / w - 0.5, (y - bottom) / h - 0.5])
      const id = JSON.stringify([q.cut, s.contours.map((c) => c.edges.map((e) => e.length))])
      const group = buckets.get(id) ?? []
      let best
      for (const a of group) {
        if (a.key === key || (q.from && a.from === q.from)) continue
        for (const swap of [0, 1])
          for (const xs of [1, -1])
            for (const ys of [1, -1]) {
              const flip = (swap ? -1 : 1) * xs * ys < 0
              let sum = 0
              const n = points.length
              for (let i = 0; i < n; i++) {
                const p = a.normalized[flip ? (n - i) % n : i],
                  b = normalized[i]
                sum += (xs * p[swap] - b[0]) ** 2 + (ys * p[1 - swap] - b[1]) ** 2
                if (sum > 0.0025 * n) break
              }
              const rms = Math.sqrt(sum / n)
              if (rms > 0.05 || (best && rms >= best.rms)) continue
              const sx = w / (swap ? a.h : a.w),
                sy = h / (swap ? a.w : a.h)
              best = {
                part: key + '.' + q.name,
                index,
                source: a.name,
                rms,
                sx,
                sy,
                swap: !!swap,
                reflectX: xs < 0,
                reflectY: ys < 0,
                dx: left - a.left,
                dy: bottom - a.bottom,
              }
            }
      }
      if (
        best &&
        !(
          best.rms < 1e-6 &&
          Math.abs(best.sx - 1) < 1e-6 &&
          Math.abs(best.sy - 1) < 1e-6 &&
          !best.swap &&
          best.reflectX === best.reflectY
        )
      )
        matches.push(best)
      group.push({ key, name: key + '.' + q.name, from: q.from, left, bottom, w, h, normalized })
      buckets.set(id, group)
      if (q.from) seen.add(q.from)
    }
  return matches
}
