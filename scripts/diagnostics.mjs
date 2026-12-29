import { relative } from 'node:path'
import { fileURLToPath } from 'node:url'

import { groupFindings } from '../compose/findings.mjs'

// Keep severity ordering stable, including the order of glyphs within a severity.
export function errorsFirst(findings) {
  const priority = { error: 0, warning: 1, note: 2 }
  return [...findings].sort((a, b) => priority[a.severity] - priority[b.severity])
}

// Point to declarations. Several parts may contribute to a unioned boundary.
// Never guess which one is responsible merely because it was called.
export function origins(font, findings) {
  const known = new Set(font.keys)
  const keys = new Set(findings.flatMap((f) => (f.left && f.right ? [f.left, f.right] : [f.key])))
  return Object.fromEntries(
    [...keys]
      .filter((k) => known.has(k))
      .map((k) => {
        const { nodes } = font.trace(k)
        const glyphs = nodes.filter((n) => n.kind === 'glyph')
        const parts = new Map()
        for (const n of nodes) if (n.kind === 'part' && !parts.has(n.name)) parts.set(n.name, n.source)
        const controls = nodes.filter((n) => n.kind === 'param').map((n) => n.name)
        return [
          k,
          {
            source: nodes[0].source,
            owner: nodes[0].owner,
            controls,
            parts: Object.fromEntries(parts),
            bases: glyphs.slice(1).map((n) => n.name),
          },
        ]
      }),
  )
}
export function location(site) {
  if (!site) return ''
  const file = site.file.startsWith('file:') ? relative(process.cwd(), fileURLToPath(site.file)) : site.file
  return file + ':' + site.line + ':' + site.column
}

// The same measurement can occur on unrelated drawings. Report only the
// dependencies shared by all affected recipes. The full traces stay available.
export function diagnosticGroups(font, report, sources) {
  return groupFindings(report, { font, owner: (key) => sources[key]?.owner }).map((group) => {
    const keys = [...new Set(group.hits.map((h) => h.key))]
    const common = (get) =>
      keys.slice(1).reduce((list, key) => {
        const present = new Set(get(sources[key]))
        return list.filter((name) => present.has(name))
      }, get(sources[keys[0]]))
    return {
      ...group,
      keys,
      parts: common((s) => Object.keys(s?.parts ?? {})),
      controls: common((s) => s?.controls ?? []),
    }
  })
}

export function groupSummary(groups, sources) {
  const seen = new Set()
  return groups.flatMap((g) => {
    const hit = g.hits[0]
    const site = location(sources[hit.key]?.source)
    const place = hit.layer === undefined ? '' : ' · layer ' + hit.layer
    const count = g.hits.length + ' × ' + g.rule
    const keys = g.keys.slice(0, 12).join(' ') + (g.keys.length > 12 ? ' +' + (g.keys.length - 12) : '')
    const line = g.level + '  ' + count + '  ' + keys + (g.owner ? ' · ' + g.owner : '')
    const details = [
      '  ' + hit.key + ' (' + hit.at.join(', ') + ')' + place + '  ' + g.detail + (site ? '  ' + site : ''),
    ]
    if (g.parts.length || g.controls.length) {
      const part = g.parts.map((n) => n + '()')
      details.push('  Uses ' + [...part, ...g.controls].join(', '))
    }
    if (!seen.has(g.tip) && g.tip !== g.detail) details.push('  ' + g.tip)
    seen.add(g.tip)
    return [line, ...details]
  })
}
