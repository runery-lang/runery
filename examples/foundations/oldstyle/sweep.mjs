// Check the drawings over the control ranges. Prints one line per kind of finding.
//   node examples/foundations/oldstyle/sweep.mjs weights        stem and hairline together
//   node examples/foundations/oldstyle/sweep.mjs edges          every control at each end, every alternate
//   node examples/foundations/oldstyle/sweep.mjs corners 108    the same at one stem weight
//   node examples/foundations/oldstyle/sweep.mjs directions     the named studies and presets
//   node examples/foundations/oldstyle/sweep.mjs random 20 3    20 combinations across all ranges, from seed 3
// The settings are shared out over at most six worker threads, and two cores stay free.
// Add keys=mnt to look at a few letters while drawing. A release check leaves it out.
import { readFileSync, readdirSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { fileURLToPath } from 'node:url'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { oldstyle, oldstyleParameters, oldstyleRegistry } from '../../../compose/oldstyle-foundation.mjs'
import { oldstyleDirections } from '../../../compose/oldstyle-directions.mjs'
import { reviewOldstyle } from '../../../compose/oldstyle-review.mjs'
import { reviewUprights } from '../../../compose/stem-review.mjs'
import { createLetterSession } from '../../../compose/letters.mjs'
import { inspectKeys } from '../../../compose/inspect-keys.mjs'

const { min, max, round, floor } = Math
export const weights = [
  [66, 24], [66, 46], [75, 30], [84, 24], [84, 33], [84, 46], [94, 28], [104, 40], [112, 24], [112, 46],
].map(([stem, hair]) => ({ stem, hair }))
export function edges(base = {}) {
  return Object.entries(oldstyleRegistry).flatMap(([key, f]) =>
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
  const pick = (f) =>
    f.choices
      ? f.choices[floor(next() * f.choices.length)]
      : +max(f.min, min(f.max, f.min + round((next() * (f.max - f.min)) / f.step) * f.step)).toFixed(4)
  return Array.from({ length: count }, () =>
    Object.fromEntries(Object.entries(oldstyleRegistry).map(([key, f]) => [key, pick(f)])),
  )
}
export function presets() {
  const folder = fileURLToPath(new URL('presets/', import.meta.url))
  return readdirSync(folder).map((f) => [f.replace('.json', ''), JSON.parse(readFileSync(folder + f, 'utf8')).values])
}

/** One design with every single-letter check on it. Pair fitting is checked by build.mjs. */
export function check(settings, draw = createLetterSession(), keys) {
  const L = draw(oldstyle(settings), { cache: false }),
    values = oldstyleParameters(settings)
  if (L.errors.length) return { errors: L.errors.map(String), findings: [] }
  const uprights = []
  reviewUprights(L, values, uprights, {})
  const findings = [
    ...reviewOldstyle(L, values).findings,
    ...uprights,
    ...inspectKeys(L, keys ?? L.keys).filter((f) => f.severity !== 'note'),
  ]
  return {
    errors: [],
    findings: findings
      .filter((f) => !keys || keys.includes(f.key))
      .map(({ key, rule, severity, at, evidence }) => ({ key, rule, severity, at, evidence })),
  }
}

/** Check many designs on worker threads. Results keep the order of the list. */
export async function checkAll(list, keys) {
  const results = Array(list.length)
  let next = 0
  const lanes = max(1, min(6, availableParallelism() - 2, list.length))
  const lane = () =>
    new Promise((done, fail) => {
      const worker = new Worker(new URL(import.meta.url), { workerData: 'oldstyle-sweep' })
      const give = () => {
        if (next >= list.length) return worker.terminate().then(done)
        const i = next++
        worker.postMessage([i, list[i], keys])
      }
      worker.on('message', ([i, result]) => {
        results[i] = result
        give()
      })
      worker.on('error', fail)
      give()
    })
  await Promise.all(Array.from({ length: lanes }, lane))
  return results
}

if (!isMainThread && workerData === 'oldstyle-sweep') {
  const draw = createLetterSession()
  parentPort.on('message', ([i, settings, keys]) => parentPort.postMessage([i, check(settings, draw, keys)]))
}

if (isMainThread && process.argv[1] === fileURLToPath(import.meta.url)) {
  const only = process.argv.find((a) => a.startsWith('keys='))
  const [mode = 'weights', arg, seed = 1] = process.argv.slice(2).filter((a) => a !== only)
  const lists = {
    weights: () => weights,
    edges: () => [{}, ...edges()],
    corners: () => [{ stem: +arg }, ...edges({ stem: +arg })],
    directions: () => [...oldstyleDirections, ...presets()].map(([, v]) => v),
    random: () => random(+(arg ?? 20), +seed),
  }
  const list = lists[mode](),
    started = Date.now(),
    results = await checkAll(list, only && [...only.slice(5)]),
    groups = new Map()
  let clean = 0
  const brief = (v) => {
    const { stem, hair, xHeight, width, slant } = v
    return JSON.stringify(mode === 'random' ? { stem, hair, xHeight, width, slant } : v).replace(/["{}]/g, '').slice(0, 90)
  }
  const add = (id, where, hit) => {
    const g = groups.get(id) ?? { id, where: [], hits: [] }
    g.where.push(where)
    g.hits.push(hit)
    groups.set(id, g)
  }
  results.forEach(({ errors, findings }, i) => {
    if (!errors.length && !findings.length) clean++
    for (const e of errors) add('ERROR ' + e, brief(list[i]), '')
    for (const f of findings)
      add(
        (f.severity === 'error' ? '!! ' : '') + f.key + ' ' + f.rule,
        brief(list[i]),
        (f.at ?? []).map(round).join(',') + ' ' + JSON.stringify(f.evidence).slice(0, 90),
      )
  })
  for (const g of [...groups.values()].sort((a, b) => b.where.length - a.where.length))
    console.log(g.id + ' ×' + g.where.length + '  ' + [...new Set(g.where)].slice(0, 4).join(' | ') + '\n    ' + g.hits[0])
  console.log(clean + ' of ' + list.length + ' settings clean in ' + round((Date.now() - started) / 1000) + 's')
}
