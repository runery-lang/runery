// Check a range of settings in memory. Up to four workers share the settings.
//   node examples/foundations/humanist/sweep.mjs weights
//   node examples/foundations/humanist/sweep.mjs edges             both ends of every control
//   node examples/foundations/humanist/sweep.mjs studies           presets and directions
//   node examples/foundations/humanist/sweep.mjs random 60 7       settings, seed
// Add --verbose to list every finding with its place and settings, or --jobs 1 for one worker.
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { fileURLToPath } from 'node:url'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { createLetterSession } from '../../../compose/letters.mjs'
import { humanistParameters, humanistRecipe, humanistRegistry, renderHumanist } from '../../../compose/humanist-foundation.mjs'
import { humanistDirections } from '../../../compose/humanist-directions.mjs'
import { reviewHumanist } from '../../../compose/humanist-review.mjs'
import { inspectKeys } from '../../../compose/inspect-keys.mjs'

const here = fileURLToPath(new URL('.', import.meta.url))

/** Every finding above a note, from the ordinary glyph checks and the humanist anatomy. */
export function check(values, draw = createLetterSession()) {
  const full = humanistParameters(values)
  const L = draw(renderHumanist({ values: full }), { cache: false, unspaced: true })
  const findings = [
    ...reviewHumanist(L, full).findings,
    ...inspectKeys(L, L.keys).filter((f) => f.severity !== 'note'),
  ]
  return { errors: L.errors, findings, L }
}
export function edges() {
  return Object.entries(humanistRegistry).flatMap(([key, f]) => {
    const base = f.dependsOn && f.when !== undefined ? { [f.dependsOn]: f.when } : {}
    return (f.choices ?? [f.min, f.max]).map((v) => ({ ...base, [key]: v }))
  })
}
/** Independent uniform settings. A small seeded generator keeps runs repeatable. */
export function random(count, seed = 1) {
  let state = seed >>> 0
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  return Array.from({ length: count }, () =>
    Object.fromEntries(
      Object.entries(humanistRegistry).map(([key, f]) => {
        if (f.choices) return [key, f.choices[Math.floor(next() * f.choices.length)]]
        const steps = Math.round((f.max - f.min) / f.step)
        return [key, +(f.min + Math.round(next() * steps) * f.step).toFixed(4)]
      }),
    ),
  )
}
export const presets = () =>
  (existsSync(here + 'presets') ? readdirSync(here + 'presets') : [])
    .filter((f) => f.endsWith('.json'))
    .map((f) => [f.slice(0, -5), humanistRecipe(JSON.parse(readFileSync(here + 'presets/' + f, 'utf8'))).values])

/** Check [label, values] pairs in parallel. Results keep the order of the pairs. */
export async function sweep(sets, jobs = Math.min(4, Math.ceil(availableParallelism() / 2))) {
  const results = Array(sets.length)
  let next = 0
  const run = () =>
    new Promise((resolve, reject) => {
      const worker = new Worker(new URL(import.meta.url), { workerData: 'humanist-sweep' })
      const feed = () => (next < sets.length ? worker.postMessage([next, sets[next++][1]]) : worker.postMessage(null))
      worker.on('message', ([i, result]) => {
        results[i] = { label: sets[i][0], values: sets[i][1], ...result }
        feed()
      })
      worker.on('error', reject)
      worker.on('exit', (code) => (code ? reject(Error('Sweep worker stopped with ' + code)) : resolve()))
      feed()
    })
  await Promise.all(Array.from({ length: Math.max(1, Math.min(jobs, sets.length)) }, run))
  if (results.filter(Boolean).length !== sets.length) throw Error('The sweep lost some settings')
  return results
}

if (!isMainThread && workerData === 'humanist-sweep') {
  const draw = createLetterSession()
  parentPort.on('message', (job) => {
    if (!job) return parentPort.close()
    const { errors, findings } = check(job[1], draw)
    parentPort.postMessage([job[0], { errors: errors.map(String), findings: JSON.parse(JSON.stringify(findings)) }])
  })
} else if (isMainThread && process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2)
  const verbose = args.includes('--verbose')
  if (verbose) args.splice(args.indexOf('--verbose'), 1)
  const j = args.indexOf('--jobs')
  const jobs = j < 0 ? undefined : +args.splice(j, 2)[1]
  const [mode = 'weights', count = 40, seed = 1] = args
  const sets = {
    weights: () => [50, 60, 70, 84, 96, 110, 124].map((weight) => ['weight ' + weight, { weight }]),
    edges: () => edges().map((v) => [JSON.stringify(v), v]),
    studies: () => [...presets(), ...humanistDirections],
    random: () => random(+count, +seed).map((v, i) => ['random ' + i, v]),
  }[mode]
  if (!sets) throw Error('Choose weights, edges, studies or random')
  const tally = new Map()
  let clean = 0, broken = 0, total = 0
  for (const { label, values, errors, findings } of await sweep(sets(), jobs)) {
    total++
    if (!errors.length && !findings.length) clean++
    if (errors.length || findings.some((f) => f.severity === 'error')) broken++
    for (const e of errors) console.log(label + '  DRAWING ' + e)
    for (const f of findings) {
      const id = f.severity + ' ' + f.key + ' ' + f.rule
      tally.set(id, (tally.get(id) ?? 0) + 1)
      if (verbose) console.log(label + '  ' + id + '  ' + (f.at ?? []).map(Math.round) + '  ' + JSON.stringify(f.evidence))
    }
    if (verbose && findings.length && mode === 'random') console.log('   ' + JSON.stringify(values))
  }
  for (const [id, times] of [...tally].sort((a, b) => b[1] - a[1])) console.log(String(times).padStart(4) + '  ' + id)
  console.log(clean + ' of ' + total + ' clean, ' + broken + ' with errors')
  if (broken) process.exitCode = 1
}
