import { letters } from './letters.mjs'
import { connectorTurns, uniformConnector, approachBends } from '../dist/section.js'
import { ops } from '../scripts/runtime.mjs'

// Fit a shared set of outline ports. Keep symbolic handles, width and all
// other geometry intact. Refuse ambiguous contracts and never edit the file.
export function smoothJoins(source) {
  const original = letters(source, { cache: false })
  if (original.errors.length) throw Error(original.errors.join('\n'))
  const specs = original.policy.connections?.() ?? []
  if (specs.length !== 1) throw Error('Expected one shared join contract')
  const spec = specs[0],
    width = spec.geometry.width
  const pairs = []
  for (const a of spec.left) for (const b of spec.right) pairs.push([a, b])
  if (!pairs.length) throw Error('No connected pairs')
  if (original.source.join?.sweep) {
    const check = original.review()
    if (check.summary.errors || check.summary.warnings)
      throw Error('Inspect the shared sweep control points before smoothing.')
    return { source, changed: false, connected: check.summary.connected }
  }
  const edits = []
  const kinds = new Set()
  const pattern =
    /^\s*join\s+(-?[\d.]+)@(-?[\d.]+),[\d.]+\s*$|(?:entry\((?:top|bottom),|exit\((?:top|bottom),[^,()]+,)([\d.]+)\)/g
  let offset = 0
  for (const line of source.split('\n')) {
    const code = line.split('#')[0]
    for (const m of code.matchAll(pattern)) {
      const at = offset + m.index
      if (m[1]) {
        kinds.add('join')
        edits.push({ at: at + m[0].indexOf(m[1]), text: m[1], range: width * 0.5 })
        edits.push({ at: at + m[0].indexOf('@') + 1, text: m[2], range: 8 })
      } else if (+m[3] > 0 && code.includes('path ')) {
        kinds.add(m[0].split('(')[0])
        edits.push({
          at: at + m[0].length - m[3].length - 1,
          text: m[3],
          range: Math.min(+m[3] * 0.4, width * 1.5),
        })
      }
    }
    offset += line.length + 1
  }
  if (kinds.size !== 3 || edits.length < 4 || edits.length > 12)
    throw Error('Expected a numeric join and shared entry and exit handle lengths')
  const render = (values) =>
    edits.reduceRight(
      (text, e, i) => text.slice(0, e.at) + values[i] + text.slice(e.at + e.text.length),
      source,
    )
  const start = edits.map((e) => Number(e.text))
  // Search on representative failing pairs and recheck every combination
  // before returning a proposal. Never trade smoothness for narrower ink.
  const baseline = original.review()
  const keys = new Set(
    baseline.findings
      .filter((h) =>
        ['join_curvature_step', 'join_inflection', 'join_curvature_spike', 'join_approach_bend'].includes(
          h.rule,
        ),
      )
      .map((h) => h.key),
  )
  if (!keys.size) return { source, changed: false }
  const probes = pairs.filter(([a, b]) => keys.has(a + b)).slice(0, 4)
  function score(values) {
    const d = letters(render(values), { cache: false })
    if (d.errors.length) return Infinity
    const { geometry } = d.policy.connections()[0]
    let loss = 0
    for (const [a, b] of probes) {
      const g = d.font.get(a),
        r = d.font.get(b)
      const shape = ops.union(ops.outline(g), ops.outline(r).translate(g.advance + d.font.pair(a, b), 0))
      const sides = connectorTurns(shape, g.get(geometry.leftAnchor ?? 'exit'), geometry.direction, width)
      if (!uniformConnector(sides)) return Infinity
      loss +=
        0.01 * approachBends(shape, g.get(geometry.leftAnchor ?? 'exit'), geometry.direction, width).length
      for (const { turns } of sides) {
        loss += 0.05 * (Math.max(...turns) - Math.min(...turns)) ** 2
        loss += turns.slice(1).reduce((n, t, i) => n + (t - turns[i]) ** 2, 0)
        loss += Math.min(Math.max(0, ...turns), Math.max(0, ...turns.map((t) => -t))) ** 2
      }
    }
    return (
      loss / probes.length +
      values.reduce((sum, v, i) => sum + 0.00002 * ((v - start[i]) / edits[i].range) ** 2, 0)
    )
  }
  let best = start,
    cost = score(start)
  for (const step of [0.5, 0.25, 0.125, 0.0625, 0.03125, 0.015625]) {
    for (let pass = 0; pass < 3; pass++) {
      const prev = cost
      for (const [i, e] of edits.entries()) {
        const base = best[i]
        for (const sign of [-1, 1]) {
          const next = best.slice()
          next[i] = +(base + sign * step * e.range).toFixed(3)
          if (Math.abs(next[i] - start[i]) > e.range) continue
          const candidate = score(next)
          if (candidate < cost) {
            best = next
            cost = candidate
          }
        }
      }
      if (prev === cost) break
    }
  }
  const proposal = render(best)
  const final = letters(proposal, { cache: false })
  if (final.errors.length) throw Error(final.errors.join('\n'))
  const result = final.review()

  if (
    !Number.isFinite(cost) ||
    result.summary.errors ||
    result.summary.warnings ||
    result.summary.connected !== baseline.summary.connected
  )
    throw Error('No clean shared repair found. Inspect the connector handles.')
  return { source: proposal, changed: true, connected: result.summary.connected }
}
