// Check the drawings over the control ranges. Prints one line per finding.
//   node examples/foundations/mono/sweep.mjs weights      the weight range at default settings
//   node examples/foundations/mono/sweep.mjs edges        every control at each end, every alternate
//   node examples/foundations/mono/sweep.mjs corners 124  the same at one weight. Omit it for 48, 84 and 124
//   node examples/foundations/mono/sweep.mjs random 20 3  20 combinations across all ranges, from seed 3
// Run several in parallel. Each uses one core.
import { mono, monoRegistry, monoParameters } from '../../../compose/mono-foundation.mjs'
import { reviewMono } from '../../../compose/mono-review.mjs'
import { createLetterSession } from '../../../compose/letters.mjs'
import { inspectKeys } from '../../../compose/inspect-keys.mjs'
import { fileURLToPath } from 'node:url'

const { min, max, round } = Math
export function edges(base = {}) {
  return Object.entries(monoRegistry).flatMap(([key, f]) =>
    (f.choices ?? [f.min, f.max]).filter((v) => v !== f.default).map((v) => ({ ...base, [key]: v })),
  )
}
export function random(count, seed = 1) {
  let s = seed >>> 0
  const next = () => {
    s = (s + 0x6d2b79f5) >>> 0
    let v = Math.imul(s ^ (s >>> 15), s | 1)
    v ^= v + Math.imul(v ^ (v >>> 7), v | 61)
    return ((v ^ (v >>> 14)) >>> 0) / 4294967296
  }
  return Array.from({ length: count }, () =>
    Object.fromEntries(
      Object.entries(monoRegistry).map(([key, f]) => [
        key,
        f.choices
          ? f.choices[Math.floor(next() * f.choices.length)]
          : +max(f.min, min(f.max, f.min + round((next() * (f.max - f.min)) / f.step) * f.step)).toFixed(4),
      ]),
    ),
  )
}
export function check(settings, draw = createLetterSession()) {
  const L = draw(mono(settings), { cache: false })
  return {
    L,
    errors: L.errors,
    findings: L.errors.length
      ? []
      : [
          ...reviewMono(L, monoParameters(settings)).findings,
          ...inspectKeys(L, L.keys).filter((f) => f.severity !== 'note'),
        ],
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [mode = 'weights', arg, seed = 1] = process.argv.slice(2)
  const list =
    mode === 'weights'
      ? [48, 56, 64, 72, 84, 94, 104, 114, 124].map((weight) => ({ weight }))
      : mode === 'edges'
        ? edges()
        : mode === 'corners'
          ? (arg ? [+arg] : [48, 84, 124]).flatMap((weight) => [{ weight }, ...edges({ weight })])
          : random(+(arg ?? 20), +seed)
  const draw = createLetterSession(),
    groups = new Map()
  let clean = 0
  for (const settings of list) {
    const { errors, findings } = check(settings, draw)
    if (!errors.length && !findings.length) clean++
    const brief = mode === 'random' ? 'w' + settings.weight + ' k' + settings.squareness + ' x' + settings.xHeight + ' W' + settings.width : JSON.stringify(settings).replace(/["{}]/g, '')
    for (const e of errors) groups.set(e + brief, { id: 'ERROR ' + e, where: [brief] })
    for (const f of findings) {
      const id = f.severity + ' ' + f.key + ' ' + f.rule,
        g = groups.get(id) ?? { id, where: [], hits: [] }
      g.where.push(brief)
      g.hits.push((f.at ?? []).map((v) => Math.round(v)).join(',') + ' ' + JSON.stringify(f.evidence))
      groups.set(id, g)
    }
  }
  for (const g of [...groups.values()].sort((a, b) => b.where.length - a.where.length))
    console.log(g.id + ' ×' + g.where.length + '  ' + [...new Set(g.where)].slice(0, 4).join(' | ') + '\n    ' + (g.hits?.[0] ?? '') + (g.hits?.length > 1 ? '  …  ' + g.hits.at(-1) : ''))
  console.log(clean + ' of ' + list.length + ' settings clean')
}
