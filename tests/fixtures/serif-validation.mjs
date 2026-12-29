import { sampleFamily, metrics } from '../../compose/family-metrics.mjs'
import { scoreMeasurements } from '../../compose/family-score.mjs'
const score = (s) => scoreMeasurements(metrics(s))
const effects = {
  terminals: ({ glyphs: g }) => {
    for (const k of 'HIKLMBPDRN')
      for (const y of [0, 160])
        for (let j = -5; j < 11; j++) {
          const r = g[k].rows[y + 80 + (y ? -j : j)]
          if (r.length) r[0][0] = Math.min(r[0][1] - 1, g[k].rows[113][0][0])
        }
  },
  weight: ({ glyphs: g }) => {
    for (const k of 'wvxkz')
      for (const r of g[k].rows)
        for (const a of r) a[1] = a[0] + Math.max(1, Math.round((a[1] - a[0]) * 0.52))
  },
  proportions: ({ glyphs: g }) => {
    for (const k of 'BPRo')
      for (const r of g[k].rows)
        for (const a of r) {
          a[0] *= 1.65
          a[1] *= 1.65
        }
  },
  anatomy: ({ glyphs: g }) => {
    for (let i = 85; i < 146; i++) g.Y.rows[i] = []
  },
  curves: ({ glyphs: g }) => {
    for (const k of 'CGOSeo')
      for (const [i, r] of g[k].rows.entries()) if (r.length && i % 6 < 3) r[0][0] -= 9
  },
  color: ({ glyphs: g }) => {
    for (const k of 'nosuDH')
      for (const r of g[k].rows) if (r.length > 1) r.splice(0, r.length, [r[0][0], r.at(-1)[1]])
  },
  spacing: ({ pairs }) => {
    pairs.mu += 50
    pairs.AV -= 35
    pairs.HO += 35
  },
  identity: ({ glyphs: g }) => {
    g.I = g.l
    g.G = g.C
  },
}
export function damageTrial(d) {
  const base = sampleFamily(d),
    original = score(base)
  return Object.entries(effects).map(([group, damage]) => {
    const copy = structuredClone(base)
    damage(copy)
    const q = score(copy)
    return {
      group,
      original: original.categories[group].score,
      damaged: q.categories[group].score,
      overall: [original.score, q.score],
      detected: q.categories[group].score < original.categories[group].score && q.score < original.score,
    }
  })
}
