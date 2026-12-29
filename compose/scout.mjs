// Dependencies describe information, never starter outlines. Cost estimates are
// planning priors, not actual language or model usage.
import { section } from '../dist/index.js'
import { tokens } from './compact.mjs'
const evidence = {
  n: ['hmuir', 9, 'stem and shoulder'],
  b: ['dpqag', 20, 'bowl and its junction'],
  o: ['ce', 12, 'round pressure'],
  O: ['CGQ', 12, 'cap oval'],
  P: ['RFL', 21, 'bowl and full foot'],
  E: ['FLBDTZ', 34, 'arm, middle bar and half feet'],
  V: ['AWYvwy', 12, 'diagonal contrast'],
  H: ['IMNUKX', 18, 'cap rhythm and crossbar'],
  l: ['hk', 10, 'ascender'],
  i: ['j', 12, 'dot and clearance'],
  f: ['tj', 19, 'hook and bar'],
  C: ['Gc', 17, 'aperture'],
  K: ['kXx', 18, 'branch'],
  S: ['s', 14, 'reversal'],
  Z: ['z', 20, 'slash and arms'],
  r: ['fs', 16, 'free terminal'],
  R: ['Q', 23, 'tail'],
}
const requireFor = {
  d: ['b'],
  p: ['b'],
  q: ['b'],
  m: ['n.s', 'n.a'],
  u: ['n.s', 'n.a'],
  h: ['l', 'n.a'],
  F: ['P.s', 'E.head', 'E.mid'],
  L: ['P.s', 'E.base'],
}
export function planFrom(d) {
  const seen = new Set(d?.keys ?? [])
  const has = (s) => {
    const [k, p] = s.split('.')
    return seen.has(k) && (!p || d.layers(k).some((l) => l.name === p))
  }
  const offers = Object.keys(requireFor).filter((k) => !seen.has(k) && requireFor[k].every(has))
  const candidates = Object.entries(evidence)
    .filter(([k]) => !seen.has(k) && !offers.includes(k))
    .map(([key, [kids, cost, feature]]) => {
      let gain = 0
      for (const k of kids)
        if (!seen.has(k) && !offers.includes(k)) {
          const shared = Object.entries(evidence).filter(([p, [s]]) => seen.has(p) && s.includes(k)).length
          gain += 1 / (1 + shared)
        }
      return { key, feature, cost, gain, priority: +(gain / cost).toFixed(3) }
    })
    .sort((a, b) => b.priority - a.priority)
  const unknown = []
  for (const k of 'ceag') if (!seen.has(k)) unknown.push(k + ' has no authored geometry yet')
  return { candidates, offers, derive: offers.length ? 'derive ' + offers.join('') : null, unknown }
}
export function coverage(d, text, seed, excluded = seed) {
  const rows = text
    .split('\n')
    .filter(
      (l) =>
        (l[1] === ':' && seed.includes(l[0])) ||
        (l.startsWith('derive ') && [...l.split(' ')[1]].some((k) => seed.includes(k))),
    )
  const parts = new Set()
  function include(l) {
    for (const name of l.match(/\b_[A-Za-z]\w*/g) ?? []) {
      if (parts.has(name)) continue
      parts.add(name)
      const part = text.split('\n').find((x) => x.startsWith(name + ':'))
      if (part) {
        rows.push(part)
        include(part)
      }
    }
  }
  rows.slice().forEach(include)
  const ids = new Set([...seed].flatMap((k) => d.layers(k).map((q) => q.from)))
  const rest = d.keys.filter((k) => /^[a-z]$/i.test(k) && !excluded.includes(k))
  const hits = rest.map((k) => d.layers(k).map((q) => ids.has(q.from)))
  return {
    seed,
    tokens: tokens(rows.join('\n') + '\n'),
    remaining: rest.length,
    placements: hits.flat().length,
    matched: hits.flat().filter(Boolean).length,
    complete: rest.filter((_, i) => hits[i].every(Boolean)).join(''),
  }
}
export function structure(d, keys = d.keys) {
  const issues = []
  if (d.settings.slant) return issues
  const note = (key, rule, detail) => issues.push({ key, rule, detail, scope: 'glyph', severity: 'error' })
  for (const key of keys) {
    if (!'EFLTG'.includes(key)) continue
    const g = d.font.get(key),
      { left, right } = g.bounds,
      w = right - left
    const band = (a, b) =>
      Array.from({ length: 19 }, (_, i) =>
        g.layers
          .flatMap((l) => section(l, [0, d.settings.cap * (a + ((i + 0.5) * (b - a)) / 19)]).ink)
          .sort((x, y) => x[0] - y[0]),
      )
    const extent = (r) => (r.length ? (r.at(-1)[1] - r[0][0]) / w : 0)
    if ('EFT'.includes(key) && Math.max(...band(0.87, 1).map(extent)) < 0.45)
      note(
        key,
        'absent_top_arm',
        'Upright profile expects an ink span of at least 45% of the width in the upper 13% of cap height.',
      )
    if ('EL'.includes(key) && Math.max(...band(0, 0.13).map(extent)) < 0.45)
      note(key, 'absent_base_arm', 'Upright profile expects an ink span of at least 45% of the width in the lower 13% of cap height.')
    if ('EF'.includes(key) && Math.max(...band(0.29, 0.71).map(extent)) < 0.38)
      note(key, 'absent_middle_arm', 'Upright profile expects an ink span of at least 38% of the width between 29% and 71% of cap height.')
    if (key === 'T') {
      const stem = band(0.37, 0.55)[9]
      if (stem.length === 1 && Math.abs((stem[0][0] + stem[0][1]) / 2 - (left + right) / 2) > 0.2 * w)
        note(key, 'one_sided_T', 'Mid-height stroke center is more than 20% of the width away from the ink center.')
    }
    if (
      key === 'G' &&
      !band(0.26, 0.56).some((row) => row.some(([a, b]) => a <= left + 0.72 * w && b >= left + 0.85 * w))
    )
      note(key, 'absent_G_bar', 'Upright serif check found no stroke across the expected right-hand region after cuts.')
  }
  return issues
}
