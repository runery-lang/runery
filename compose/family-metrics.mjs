// Common coordinate system for local canvas controls and final Runery ink.
// Rows are horizontal intervals relative to the advance origin, baseline y=0.
import { section } from '../dist/index.js'
export const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'
export const probes = [
  'minimum',
  'Hamburgevons',
  'HHOHOH',
  'nnonno',
  'AVATAR',
  'WAVE',
  'Toffee',
  'Quick',
  'jazz',
  'Typography',
]
export const importance = {
  terminals: 20,
  weight: 20,
  proportions: 15,
  anatomy: 15,
  curves: 10,
  color: 10,
  spacing: 5,
  identity: 5,
}
const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length
const median = (a) => [...a].sort((a, b) => a - b)[Math.floor(a.length / 2)]
const sd = (a) => Math.sqrt(mean(a.map((x) => (x - mean(a)) ** 2)))
const width = (a) => (a ? a[1] - a[0] : NaN)
const row = (g, y) => g.rows[Math.round(y) + 80] ?? []
const extent = (a) => (a.length ? a.at(-1)[1] - a[0][0] : 0)
const seq = (n, f) => Array.from({ length: n }, (_, i) => f(i))
export function sampleFamily(d) {
  const glyphs = {},
    pairs = {}
  for (const k of alphabet)
    if (!d.font.keys.includes(k)) throw Error('Missing ' + k + ' in the 52-letter review')
  const scale = 160 / d.settings.cap
  for (const k of alphabet) {
    const g = d.font.get(k)
    glyphs[k] = {
      advance: g.advance * scale,
      rows: seq(300, (i) =>
        g.layers
          .flatMap((s) => section(s, [0, (i - 80 + 0.5) / scale]).ink)
          .map((p) => p.map((v) => Math.round(v * scale)))
          .filter((a) => width(a) > 0)
          .sort((a, b) => a[0] - b[0]),
      ),
    }
    for (const j of alphabet) pairs[k + j] = d.font.pair(k, j) * scale
  }
  return { glyphs, pairs }
}
function bounds(g) {
  const nonempty = g.rows.flatMap((v, i) => (v.length ? [i - 80] : []))
  const left = Math.min(...g.rows.flat().map((a) => a[0])),
    right = Math.max(...g.rows.flat().map((a) => a[1]))
  const bottom = nonempty[0],
    top = nonempty.at(-1) + 1
  return { left, right, bottom, top, w: right - left, h: top - bottom }
}
// Sweep connected intervals of black and white. Ignore tiny raster specks.
function components(g, b, white) {
  let last = [],
    id = 0
  const links = [],
    runs = []
  function root(i) {
    while (links[i] !== i) i = links[i]
    return i
  }
  for (let y = b.bottom; y < b.top; y++) {
    let a = row(g, y)
    if (white)
      a = [b.left - 2, ...a.flat(), b.right + 2].reduce((out, v, i, s) => {
        if (i % 2 && v > s[i - 1]) out.push([s[i - 1], v])
        return out
      }, [])
    last = a.map(([l, r]) => {
      const n = id++
      links.push(n)
      for (const p of last) if (p.r > l && p.l < r) links[root(p.n)] = n
      const run = { n, l, r, y }
      runs.push(run)
      return run
    })
  }
  const parts = new Map()
  for (const { n, l, r, y } of runs) {
    const k = root(n),
      p = parts.get(k) ?? { left: l, right: r, bottom: y, top: y, size: 0 }
    p.left = Math.min(p.left, l)
    p.right = Math.max(p.right, r)
    p.top = y
    p.size += r - l
    parts.set(k, p)
  }
  return [...parts.values()]
    .filter(
      (p) =>
        p.size >= 6 &&
        (!white || (p.left >= b.left && p.right <= b.right && p.bottom > b.bottom && p.top < b.top - 1)),
    )
    .sort((a, b) => a.bottom - b.bottom)
}
function signature(g, b) {
  const out = []
  for (let i = 0; i < 48; i++) {
    const a = row(g, b.bottom + ((i + 0.5) * b.h) / 48)
    for (let j = 0; j < 40; j++) {
      const x = b.left + ((j + 0.5) * b.w) / 40
      out.push(+a.some(([l, r]) => l <= x && x < r))
    }
  }
  return out
}
const diff = (a, b) => mean(a.map((v, i) => Math.abs(v - b[i])))
function localWidth(g, y, index, count) {
  const pick = (t) => (row(g, t).length === count ? row(g, t).at(index) : null)
  const mid = (p) => (p ? (p[0] + p[1]) / 2 : NaN)
  return width(pick(y)) / Math.hypot(1, (mid(pick(y + 2)) - mid(pick(y - 2))) / 4)
}
function boxBlur(a, r) {
  return a.map((_, i) => mean(a.slice(Math.max(0, i - r), i + r + 1)))
}
export function metrics({ glyphs: g, pairs }) {
  const out = []
  function add(group, key, rule, value, min, max, critical = false) {
    out.push({
      group,
      key,
      rule,
      value: Number.isFinite(value) ? +value.toFixed(5) : null,
      min,
      max,
      critical,
    })
  }
  const b = Object.fromEntries([...alphabet].map((k) => [k, bounds(g[k])]))
  const C = 160,
    x = b.x.top
  const stem = (k, t) => median(seq(5, (i) => width(row(g[k], t + i - 2)[0])))
  const T = stem('H', C * 0.26),
    t = stem('n', x * 0.36)
  const edge = (k, y) => row(g[k], y)[0]?.[0]
  const bodies = {}
  for (const k of alphabet) {
    const z = b[k],
      a = g[k],
      upper = k === k.toUpperCase(),
      h = upper ? C : x
    const solids = components(a, z, false),
      holes = components(a, z, true)
    add(
      'anatomy',
      k,
      'components',
      solids.length,
      'ij'.includes(k) ? 2 : 1,
      'ij'.includes(k) ? 2 : 1,
      !'Kk'.includes(k),
    )
    const min = 'B'.includes(k) ? 2 : 'ADOPQRabdegopq'.includes(k) ? 1 : 0
    add('anatomy', k, 'enclosed', holes.length, min, 'g'.includes(k) ? 2 : min, !'PRW'.includes(k))
    if (min)
      for (let i = 0; i < min; i++) {
        const p = holes[i]
        add('proportions', k, 'counter' + i, p ? (p.right - p.left) / (p.top - p.bottom + 1) : NaN, 0.16, 2)
        add('anatomy', k, 'whiteArea' + i, p ? p.size / (z.w * z.h) : NaN, 0.018, 0.78)
      }
    add('proportions', k, 'width', z.w / h, 0.08, 2.6)
    add('proportions', k, 'top', z.top / h, 0.5, 2)
    add('proportions', k, 'baseline', z.bottom / h, -0.95, 0.2)
    // Box-filtered optical colour over the complete glyph, at two spatial scales.
    for (const cells of [6, 12]) {
      const tiles = Array(cells * cells).fill(0)
      for (let y = z.bottom; y < z.top; y++)
        for (const [l, r] of row(a, y)) {
          const j = Math.floor(((y - z.bottom) * cells) / z.h)
          for (let i = 0; i < cells; i++)
            tiles[j * cells + i] += Math.max(
              0,
              Math.min(r, z.left + ((i + 1) * z.w) / cells) - Math.max(l, z.left + (i * z.w) / cells),
            )
        }
      add('color', k, 'texture' + cells, sd(tiles) / mean(tiles), 0, 4)
    }
    const horizontal = a.rows.map((r) => r.reduce((s, p) => s + width(p), 0))
    const density = horizontal.reduce((s, v) => s + v, 0) / (z.h * z.w)
    bodies[k] = density
    const vertical = seq(32, (j) =>
      mean(
        a.rows.map(
          (r) =>
            +r.some(([l, u]) => l <= z.left + (z.w * (j + 0.5)) / 32 && u > z.left + (z.w * (j + 0.5)) / 32),
        ),
      ),
    )
    add('color', k, 'coverage', density, 0.06, 0.98)
    add('color', k, 'verticalTexture', sd(vertical) / mean(vertical), 0, 3)
    for (const r of [2, 9]) {
      const smoothed = boxBlur(horizontal.slice(z.bottom + 80, z.top + 80), r)
      add('color', k, 'bandPeak' + r, Math.max(...smoothed) / mean(smoothed), 1, 7)
    }
  }
  for (const [caseKeys, thick, h] of [
    ['HIKLMNBDEFRP', T, C],
    ['bhkl', t, x],
  ]) {
    for (const k of caseKeys) {
      const upper = k === k.toUpperCase()
      const H = upper ? C : b[k].top
      const y = h * 0.27
      if ('HIKLMNBDPRFhkl'.includes(k)) add('weight', k, 'rail', stem(k, y) / thick, 0.5, 1.5)
      for (const high of [false, true]) {
        if (!high && k === 'b') continue
        const at = (u) => edge(k, high ? H - u : u)
        const rail = at(0.22 * H)
        const profile = [0.015, 0.035, 0.06, 0.09, 0.12, 0.15].map((v) => (rail - at(H * v)) / thick)
        const ref = [0.015, 0.035, 0.06, 0.09, 0.12, 0.15].map(
          (v) => (edge('H', 0.22 * C) - edge('H', C * v)) / T,
        )
        add('terminals', k, (high ? 'head' : 'foot') + 'Reach', Math.max(...profile), 0.1, 2)
        add('terminals', k, (high ? 'head' : 'foot') + 'Profile', diff(profile, ref), 0, 0.65)
      }
    }
  }
  for (const k of 'AVWXYKkvwxy') {
    const H = k === k.toUpperCase() ? C : x
    for (const top of k === 'A' ? [false] : 'XxKk'.includes(k) ? [false, true] : [true]) {
      const scan = (v) => row(g[k], top ? H * (1 - v) : H * v)
      for (const i of 'Kk'.includes(k) ? [-1] : [0, -1]) {
        const tip = [0.01, 0.025, 0.04, 0.06, 0.08].map((q) =>
          scan(q).length >= 2 ? width(scan(q).at(i)) : 0,
        )
        const body = median([0.16, 0.18, 0.2].map((q) => width(scan(q).at(i))))
        const id = (top ? 'head' : 'foot') + (i ? 'R' : 'L')
        add('terminals', k, id + 'Flare', Math.max(...tip) / body, 1.06, 8)
        add('terminals', k, id + 'Decay', mean(tip.slice(0, 2)) / mean(tip.slice(-2)), 0.65, 6)
      }
    }
  }
  // Compare vertical relief of the bottom silhouette of A and H on each foot.
  function relief(k, i) {
    const slice = row(g[k], C * 0.025).at(i)
    if (!slice) return [NaN]
    return seq(13, (j) => {
      const p = slice[0] + width(slice) * (0.1 + (j * 0.8) / 12)
      const y = g[k].rows.findIndex((s) => s.some(([l, r]) => p >= l && p < r))
      return y < 0 ? NaN : (y - 80) / T
    })
  }
  for (const i of [0, -1])
    add('terminals', 'AH', 'footRelief' + i, diff(relief('A', i), relief('H', i)), 0, 0.3)
  for (const [key, frac, count] of [
    ['k', 0.25, 2],
    ['k', 0.75, 2],
    ['w', 0.5, 4],
    ['v', 0.5, 2],
    ['x', 0.23, 2],
    ['z', 0.5, 1],
    ['X', 0.23, 2],
    ['Z', 0.5, 1],
    ['W', 0.5, 4],
    ['V', 0.5, 2],
    ['A', 0.16, 2],
    ['Y', 0.8, 2],
  ]) {
    const u = key === key.toUpperCase(),
      H = u ? C : x
    const offsets = [0, -2, 2, -4, 4, -6, 6, -9, 9, -12, 12, -15, 15]
    const strokes = seq(count, (i) =>
      median(
        offsets
          .map((j) => localWidth(g[key], H * frac + j, i, count))
          .filter(Number.isFinite)
          .slice(0, 3),
      ),
    )
    if (key === 'k') strokes.shift()
    add('weight', key, 'normal' + frac, Math.max(...strokes) / (u ? T : t), 0.4, 1.6)
    if (strokes.length > 1)
      add('weight', key, 'contrast' + frac, Math.min(...strokes) / Math.max(...strokes), 0.05, 1.05)
  }
  for (const k of 'Oo') {
    const H = k === 'o' ? x : C,
      rail = k === 'o' ? t : T
    const y = seq(Math.round(H), (i) => i).filter((i) => row(g[k], i).length === 2)
    add('weight', k, 'round', width(row(g[k], H / 2)[0]) / rail, 0.6, 1.8)
    add('weight', k, 'hair', (b[k].top - 1 - y.at(-1)) / rail, 0.05, 1.3)
  }
  for (const k of [
    'mw',
    'kn',
    'vw',
    'WH',
    'OH',
    'BP',
    'PR',
    'bd',
    'mn',
    'XS',
    'CG',
    'ce',
    'ft',
    'UV',
    'il',
    'nh',
  ]) {
    const [i, j] = k
    add('proportions', k, 'relative', b[i].w / b[j].w, 0.25, 2.6)
    add('color', k, 'relativeInk', bodies[i] / bodies[j], 0.3, 3)
  }
  for (const k of [
    'H',
    'E',
    'F',
    'T',
    'Y',
    'M',
    'N',
    'U',
    'V',
    'A',
    'K',
    'R',
    'G',
    'L',
    'B',
    'D',
    'P',
    'S',
    'C',
    'X',
    'Q',
    'J',
    'Z',
    'O',
    'W',
    'I',
    'h',
    'n',
    'm',
    't',
    'f',
    'r',
    'i',
    'j',
    'k',
    'u',
    'v',
    'w',
    'x',
    'y',
    'z',
    'b',
    'd',
    'p',
    'q',
    'e',
    'c',
    'l',
    's',
    'o',
    'a',
    'g',
  ]) {
    const H = k === k.toUpperCase() ? C : x
    const widths = seq(20, (i) => extent(row(g[k], ((i + 0.5) * H) / 20)) / b[k].w)
    for (const j of [0, 1, 2, 3]) add('anatomy', k, 'zone' + j, mean(widths.slice(j * 5, j * 5 + 5)), 0, 1)
  }
  for (const [k, u, n] of [
    ['H', 0.25, 2],
    ['H', 0.75, 2],
    ['Y', 0.22, 1],
    ['Y', 0.8, 2],
    ['m', 0.3, 3],
    ['n', 0.3, 2],
    ['U', 0.65, 2],
    ['A', 0.15, 2],
    ['V', 0.8, 2],
    ['X', 0.2, 2],
    ['K', 0.22, 2],
    ['N', 0.5, 3],
  ]) {
    add(
      'anatomy',
      k,
      'strokes' + u,
      row(g[k], (k === k.toUpperCase() ? C : x) * u).length,
      n,
      n,
      'HYmn'.includes(k),
    )
  }
  for (const [k, lo, hi] of [
    ['E', 0.9, 1],
    ['E', 0, 0.1],
    ['E', 0.35, 0.65],
    ['F', 0.9, 1],
    ['F', 0.35, 0.65],
  ]) {
    add(
      'anatomy',
      k,
      'arm' + lo,
      Math.max(...seq(14, (i) => extent(row(g[k], C * (lo + ((hi - lo) * i) / 14))))) / b[k].w,
      0.52,
      1,
      true,
    )
  }
  for (const [k, count] of [
    ['M', 4],
    ['W', 4],
    ['w', 4],
  ]) {
    add(
      'anatomy',
      k,
      'maxStrokes',
      Math.max(...seq(20, (i) => row(g[k], (0.18 + i * 0.032) * (k === 'w' ? x : C)).length)),
      count,
      count,
    )
  }
  const bar = seq(Math.round(C * 0.28), (i) =>
    row(g.G, C * 0.27 + i).some(([l, r]) => l <= b.G.left + 0.7 * b.G.w && r >= b.G.left + 0.87 * b.G.w),
  )
  add('anatomy', 'G', 'bar', bar.filter(Boolean).length / T, 0.1, 2)
  const cross = seq(Math.round(x * 0.28), (i) => row(g.t, x * 0.74 + i)[0]).sort(
    (a, b) => width(b) - width(a),
  )[0]
  const shaft = row(g.t, 0.58 * x)[0]
  add('anatomy', 't', 'barBalance', (shaft?.[0] - cross?.[0]) / (cross?.[1] - shaft?.[1]), 0.15, 2.5)
  add('terminals', 't', 'headChange', width(row(g.t, b.t.top - 4)[0]) / t, 0, 1.9)
  for (const k of 'OCGQSBDPRacegosbdpqu') {
    const H = k === k.toUpperCase() ? C : x
    const left = seq(49, (i) => edge(k, H * (0.14 + i * 0.015)))
    const slopes = left.slice(1).map((v, i) => v - left[i])
    const bends = slopes.slice(1).map((v, i) => Math.abs(v - slopes[i]))
    add('curves', k, 'bendPeak', Math.max(...bends) / H, 0, 1)
    add('curves', k, 'bendVariation', mean(bends) / H, 0, 1)
  }
  for (const pair of ['Il', 'Ii', 'li', 'OQ', 'CG', 'PR', 'EF', 'nh', 'uv', 'bd', 'pq', 'ce', 'ft', 'rn']) {
    const [i, j] = pair
    add('identity', pair, 'shapeDistance', diff(signature(g[i], b[i]), signature(g[j], b[j])), 0.012, 1)
  }
  for (const word of probes) {
    const gaps = [],
      rails = []
    for (let i = 1; i < word.length; i++) {
      const a = word[i - 1],
        k = word[i],
        step = g[a].advance + pairs[a + k]
      const gap = seq(
        21,
        (j) => step + edge(k, x * (0.15 + 0.035 * j)) - row(g[a], x * (0.15 + 0.035 * j)).at(-1)?.[1],
      )
      gaps.push(mean(gap) / x)
      rails.push(
        median(
          seq(9, (j) => step + edge(k, x * (0.25 + 0.03 * j)) - row(g[a], x * (0.25 + 0.03 * j)).at(-1)?.[1]),
        ) / x,
      )
    }
    add('spacing', word, 'rhythm', sd(gaps), 0, 0.3)
    add('spacing', word, 'space', mean(gaps), 0.005, 0.65)
    if (word === 'minimum') add('spacing', 'mu', 'stemResidual', Math.abs(rails[4] - median(rails)), 0, 0.06)
    if (word === 'minimum') add('spacing', 'mu', 'gapResidual', Math.abs(gaps[4] - median(gaps)), 0, 0.075)
  }
  return out
}
