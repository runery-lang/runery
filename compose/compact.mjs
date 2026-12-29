import { encode } from 'gpt-tokenizer/encoding/o200k_base'
import { settings } from './notation.mjs'
import { letters } from './letters.mjs'
export const tokens = (s) => encode(s).length

// Compare final positioned geometry, including spaces, not merely source paths.
export function equivalent(a, b) {
  if (a.errors.length || b.errors.length || a.styles.length || b.styles.length) return false
  const keys = a.font.keys
  if (keys.length !== b.font.keys.length || !keys.every((k) => b.font.keys.includes(k))) return false
  if (JSON.stringify([...a.source.counters].sort()) !== JSON.stringify([...b.source.counters].sort()))
    return false
  for (const k of keys) {
    const p = a.font.get(k),
      q = b.font.get(k)
    if (
      p.advance !== q.advance ||
      p.layers.length !== q.layers.length ||
      p.layers.some((s, i) => s.d !== q.layers[i].d)
    )
      return false
    if (keys.some((j) => a.font.pair(k, j) !== b.font.pair(k, j))) return false
  }
  return true
}
export function compact(text, d = letters(text)) {
  if (d.styles.length || d.errors.length) throw Error('Pack only a clean static drawing')
  const original = tokens(text)
  let source = text,
    best = original
  const trySource = (t) => {
    const cost = tokens(t)
    if (cost >= best) return
    let b
    try {
      b = letters(t, { cache: false })
    } catch {
      return
    }
    if (equivalent(d, b)) {
      source = t
      best = cost
    }
  }
  const edits = [
    // Only discard leading argument labels in declaration order. Keep the
    // reference itself live, even if its value currently equals a default.
    (s) =>
      s.replace(/(_[a-zA-Z]\w*)\(([^()]*)\)/g, (whole, id, terms) => {
        const header = d.source.source.get(id)?.match(/^params\s+([^;]+)/)?.[1]
        if (!header) return whole
        const fields = header.split(/\s+/).map((x) => x.split('=')[0])
        const args = terms.split(',')
        for (let i = 0; i < args.length; i++) {
          const [key, n] = args[i].split('=')
          if (fields[i] !== key || !n || !Number.isFinite(+n)) break
          args[i] = n
        }
        return id + '(' + args.join(',') + ')'
      }),
    (s) => {
      if (!d.source.counters.size) return s
      const counts = new Map()
      for (const [k, n] of d.source.counters) counts.set(n, (counts.get(n) ?? '') + k)
      return (
        s.replace(/^counters .+\n/gm, '') +
        [...counts].map(([n, keys]) => 'counters ' + keys + (n === 1 ? '' : ' ' + n) + '\n').join('')
      )
    },
    (s) =>
      s
        .split('\n')
        .map((line) => {
          const args = line.split(' ')
          if (!Object.hasOwn(settings, args[0]) || args.length % 2) return line
          const result = []
          for (let j = 0; j < args.length; j += 2) {
            if (!Object.hasOwn(settings, args[j])) return line
            if (String(settings[args[j]][0]) !== args[j + 1]) result.push(args[j], args[j + 1])
          }
          return result.join(' ')
        })
        .join('\n'),
    (s) => s.replace(/\+(-?\d+|\$\w+),0(?=\s|;|$)/gm, '+$1'),
    (s) =>
      s
        .split('\n')
        .map((line) => {
          const v = line.replace(/; +/g, ';')
          return tokens(v) < tokens(line) ? v : line
        })
        .join('\n'),
    (s) => s.replace(/^(?:[ \t]*#[^:\n].*|[ \t]*)\n/gm, ''),
  ]
  for (const edit of edits) trySource(edit(source))
  // An independent duplicate is a candidate, never an automatic shared origin.
  // Preserve named rows so future edits do not accidentally lose an anchor.
  if (!d.source.foundation) {
    const lines = source.split('\n')
    for (const copy of d.discoverReuse()) {
      const k = copy.part.split('.')[0]
      const i = lines.findIndex((l) => l.startsWith(k + ': '))
      if (i < 0 || copy.halfTurn) continue
      const parts = lines[i].slice(k.length + 2).split(';')
      if (parts.length !== d.layers(k).length || !parts[copy.index] || /^\s*\w+=/.test(parts[copy.index]))
        continue
      const [x, y] = copy.offset
      const clause = copy.source + (x || y ? ' +' + x + (y ? ',' + y : '') : '')
      if (tokens(clause) >= tokens(parts[copy.index])) continue
      parts[copy.index] = clause
      lines[i] = k + ': ' + parts.join(';')
    }
    trySource(lines.join('\n'))
  }
  return {
    source,
    original,
    tokens: best,
    saved: original - best,
    advances: d.font.keys.length,
    pairs: d.font.keys.length ** 2,
  }
}
