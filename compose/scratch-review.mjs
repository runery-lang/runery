import { area, section } from '../dist/index.js'
import { ampFairness } from './amp-fair.mjs'
import { alphabet } from './family-metrics.mjs'
import { bands } from './construction-bands.mjs'
import { structure } from './scout.mjs'
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length
const median = (a) => a.toSorted((x, y) => x - y)[Math.floor(a.length / 2)]
const round = (x) => (Number.isFinite(x) ? +x.toFixed(4) : null)

// Evaluate actual exposed contours, in arc length, with straight segments
// and intentional corners separating runs. A missing scale is never zero.
export function contourQuality(g) {
  const contours = g.layers.flatMap((s) => s.contours)
  const largest = contours.toSorted((a, b) => Math.abs(area(b)) - Math.abs(area(a)))[0]
  return contours.map((c, index) => {
    const q = ampFairness({ contours: [c] })
    const runs = q.runs.map((r) => {
      const m = r.scales[1]
      if (!m) return { length: r.length, loss: null, coverage: r.variation.map((x) => x !== null) }
      const valley = Math.max(
        0,
        ...r.extrema.filter((t) => t.kind === 'valley' && t.support >= 2).map((t) => t.drop),
      )
      const excess = m.excess / (m.variation + 1)
      const rate = Math.log1p(m.normalizedEnergy)
      const loss = valley * 0.4 + excess * 0.2 + 0.15 * rate
      return {
        length: r.length,
        at: r.start,
        loss: round(loss),
        valley: round(valley),
        excess: round(excess),
        energy: round(m.normalizedEnergy),
        inflections: m.inflections,
        coverage: r.variation.map((x) => x !== null),
      }
    })
    const used = runs.filter((r) => r.loss !== null)
    return {
      index,
      role: area(c) * area(largest) < 0 ? 'counter' : 'outside',
      runs,
      coverage: q.coverage,
      score: used.length
        ? round(
            100 /
              (1 + used.reduce((a, r) => a + r.length * r.loss, 0) / used.reduce((a, r) => a + r.length, 0)),
          )
        : null,
    }
  })
}
function ink(d, k, y) {
  return d.font
    .get(k)
    .layers.flatMap((s) => section(s, [0, y]).ink)
    .sort((a, b) => a[0] - b[0])
}
export function spacingSet(d, keys = alphabet) {
  const h = d.settings.x,
    letters = [...keys]
  const rows = Object.fromEntries(
    letters.map((k) => [k, Array.from({ length: 19 }, (_, i) => ink(d, k, h * (0.15 + (0.7 * i) / 18)))]),
  )
  const pairs = []
  for (const a of letters)
    for (const b of letters) {
      const step = d.font.get(a).advance + d.font.pair(a, b)
      const gaps = rows[a].flatMap((s, i) =>
        s.length && rows[b][i].length ? [(step + rows[b][i][0][0] - s.at(-1)[1]) / h] : [],
      )
      if (gaps.length >= 12) pairs.push({ a, b, gap: mean(gaps) })
    }
  if (!pairs.length) return { measured: 0, missing: letters.length ** 2 }
  const center = median(pairs.map((p) => p.gap))
  // Fit additive side effects robustly. Remaining outliers are pair candidates.
  const by = (side, k) => pairs.filter((p) => p[side] === k)
  const effects = Object.fromEntries(letters.map((k) => [k, { right: 0, left: 0 }]))
  for (let j = 0; j < 3; j++) {
    for (const k of letters)
      effects[k].right = median(by('a', k).map((p) => p.gap - center - effects[p.b].left)) ?? 0
    for (const k of letters)
      effects[k].left = median(by('b', k).map((p) => p.gap - center - effects[p.a].right)) ?? 0
  }
  const residual = (p) => p.gap - center - effects[p.a].right - effects[p.b].left
  const scale = median(pairs.map((p) => Math.abs(residual(p))))
  const exceptions = pairs
    .filter((p) => Math.abs(residual(p)) > Math.max(0.08, 4 * scale))
    .map((p) => ({ key: p.a + p.b, residual: round(residual(p)) }))
    .sort((a, b) => Math.abs(b.residual) - Math.abs(a.residual))
  const sides = letters.flatMap((k) =>
    ['left', 'right'].flatMap((side) =>
      Math.abs(effects[k][side]) > 0.09 ? [{ key: k, side, delta: round(effects[k][side]) }] : [],
    ),
  )
  return {
    measured: pairs.length,
    missing: letters.length ** 2 - pairs.length,
    center: round(center),
    mad: round(scale),
    sides,
    exceptions,
  }
}
export function constructionReview(d, checks) {
  const selected = {}
  for (const k of 'ag') {
    const get = (rule) => checks.find((q) => q.key === k && q.rule === rule)?.value
    const linked = d.layers(k).some((l) => /^[bdpq]\./.test(l.from))
    const name = k === 'g' ? (get('enclosed') === 2 ? 'gClosed' : 'gOpen') : linked ? 'aBowlProxy' : 'aRoman'
    const { ranges, n } = bands[name]
    selected[k] = {
      name,
      n,
      evidence: k === 'g' ? 'counter count' : linked ? 'linked bowl' : 'assumed',
      probes: Object.entries(ranges).map(([rule, [lo, hi]]) => {
        const value = get(rule)
        return { rule, lo, hi, value, inside: value != null && value >= lo && value <= hi }
      }),
    }
  }
  return selected
}
function balance(d, keys) {
  const values = [...keys]
    .map((k) => {
      const h = k === k.toUpperCase() ? d.settings.cap : d.settings.x
      const rows = Array.from({ length: 41 }, (_, i) => ink(d, k, (h * (i + 0.5)) / 41))
      const bands = rows.flat()
      if (!bands.length) return null
      const width = Math.max(...bands.map((s) => s[1])) - Math.min(...bands.map((s) => s[0]))
      const white = rows.filter((r) => r.length === 2).map((r) => r[1][0] - r[0][1])
      return {
        k,
        width: width / h,
        color: mean(rows.map((r) => r.reduce((sum, [a, b]) => sum + b - a, 0))) / width,
        counter: white.length ? median(white) / h : null,
      }
    })
    .filter(Boolean)
  const result = {}
  for (const field of ['width', 'color', 'counter']) {
    const valid = values.filter((x) => x[field] != null)
    if (valid.length < 2) continue
    const mid = median(valid.map((x) => x[field]))
    result[field] = valid.map((x) => ({ key: x.k, value: round(x[field]), relative: round(x[field] / mid) }))
  }
  return { keys, ...result }
}
export function supplement(d, result) {
  const curves = {},
    sources = new Map()
  for (const k of alphabet) {
    curves[k] = contourQuality(d.font.get(k))
    for (const l of d.layers(k)) {
      if (!sources.has(l.from)) sources.set(l.from, [])
      sources.get(l.from).push(k)
    }
  }
  const repeat = [...sources]
    .filter(([, ks]) => new Set(ks).size >= 2)
    .map(([origin, ks]) => ({ origin, letters: [...new Set(ks)].join(''), placements: ks.length }))
  const style = result.checks.filter((q) => ['terminals', 'weight'].includes(q.group) && q.penalty > 0)
  const terminalGroups = ['HEFILP', 'AVWXY', 'kvwxy', 'bhkl'].map((keys) => {
    const tests = result.checks.filter(
      (q) => keys.includes(q.key) && /Reach|Flare|Decay|Profile/.test(q.rule),
    )
    return {
      keys,
      count: tests.length,
      misses: tests.filter((q) => q.penalty > 0).map((q) => q.key + '.' + q.rule),
    }
  })
  return {
    version: 'scratch-advisory-1',
    structure: structure(d),
    curves,
    spacing: spacingSet(d),
    construction: constructionReview(d, result.checks),
    balance: ['bdpq', 'nvux', 'HNU', 'OQCG', 'BPR', 'EF', 'vwxy'].map((keys) => balance(d, keys)),
    repeat,
    style,
    terminalGroups,
  }
}
