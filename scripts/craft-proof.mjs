import { readFileSync } from 'node:fs'
import { alphabet } from '../compose/family-metrics.mjs'
import { section } from '../dist/index.js'
export function specimen(studies) {
  const data = studies.map(({ d, report, name, source }) => {
    const glyphs = {},
      pairs = {}
    for (const k of alphabet + ' ') {
      const g = d.font.get(k)
      const rows = Array.from({ length: 21 }, (_, i) => {
        const y = Math.round(((i + 0.5) / 21) * d.settings.cap)
        return [y, ...g.layers.flatMap((s) => section(s, [0, y]).ink)]
      })
      glyphs[k] = {
        advance: g.advance,
        shift: k === ' ' ? 0 : -(d.origin(k, [0, 0])?.at[0] ?? 0),
        paths: g.layers.map((s) => s.d),
        rows,
        bounds: g.bounds,
        jumps: report.curves[k]?.jumps ?? [],
      }
      for (const r of alphabet + ' ') if (d.font.pair(k, r)) pairs[k + r] = d.font.pair(k, r)
    }
    const { score, raw, categories, technical, issues, gates, coverage, total, profile, version, ms, reuse } =
      report
    return {
      name,
      source,
      glyphs,
      pairs,
      cap: d.settings.cap,
      x: d.settings.x,
      score,
      raw,
      categories,
      technical,
      issues,
      gates,
      coverage,
      total,
      profile,
      version,
      ms,
      tokens: report.tokens,
      expanded: report.run?.expandedTokens,
      reuse,
    }
  })
  return readFileSync(new URL('./craft-proof.html', import.meta.url), 'utf8').replace('/*DATA*/null', () =>
    JSON.stringify(data).replaceAll('<', '\\u003c'),
  )
}
