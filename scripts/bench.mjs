// All times are elapsed milliseconds within one warmed Node process. No images.
import { performance } from 'node:perf_hooks'
import { mkdirSync, writeFileSync } from 'node:fs'
import { arch, cpus, platform } from 'node:os'
import { auditor, reviewer, svg, smoothBracket } from '../dist/index.js'
import { loadDesign } from '../tests/fixtures/geometry.mjs'
import { ops } from './runtime.mjs'
const construct = () => loadDesign('Book')
const { font: f, policy } = construct(),
  keys = f.keys
const samples = []
let consume = 0
function measure(name, fn, { count = 80, batch = 1, warm = 10, affected = null } = {}) {
  for (let i = 0; i < warm; i++) consume += fn(i)
  const t = []
  for (let j = 0; j < count; j++) {
    const start = performance.now()
    for (let k = 0; k < batch; k++) consume += fn(j * batch + k + warm)
    t.push((performance.now() - start) / batch)
  }
  t.sort((a, b) => a - b)
  const sample = {
    name,
    affected,
    count,
    batch,
    warm,
    median_ms: +((t[Math.floor((t.length - 1) / 2)] + t[Math.floor(t.length / 2)]) / 2).toFixed(6),
    p95_ms: +t[Math.ceil(t.length * 0.95) - 1].toFixed(6),
  }
  console.log(name.padEnd(32), sample.median_ms, sample.p95_ms, affected ?? '')
  samples.push(sample)
}
const cold = (arr) => () => construct().font.build(arr).stats.glyphs
console.log('Action                           median ms / p95 ms / rebuilt')
measure('register design', () => construct().font.keys.length, { batch: 5 })
measure('new design, build K', cold(['K']), { affected: 1 })
measure('new design, 26 caps', cold([...'ABCDEFGHIJKLMNOPQRSTUVWXYZ']), { affected: 26 })
measure('new design, 52 letters', cold([...'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz']), {
  affected: 52,
})
measure('new design, full 78', cold(keys), { affected: 78 })
const baseline = f.build()
measure('cached K', () => f.get('K').advance, { batch: 800 })
measure('cached 78', () => f.build().stats.hits, { batch: 40, affected: 0 })
const edits = { accent: 13, shoulder: 0.62, reach: 69, tension: 0.6, stem: 103 }
for (const [k, x] of Object.entries(edits)) {
  const saved = f.values[k],
    affected = f.users(k).length
  measure(
    'edit ' + k + ', rebuild users',
    (i) => {
      const { stats } = f.edit({ [k]: i % 2 ? saved : x })
      if (stats.glyphs !== affected) throw Error('Invalid benchmark count for ' + k)
      return stats.glyphs
    },
    { affected },
  )
}
// Replacing a definition is different from editing a control. Time both.
const kit = construct()
kit.font.build()
const linked = kit.font.users('bracketEdge').length
const profiles = [
  (p, { run }) => smoothBracket(run, p.bracket, p.tension),
  (p, { run }) => smoothBracket(run, p.bracket, p.tension * 0.8),
]
measure(
  'replace bracketEdge recipe',
  (i) => {
    kit.bracket.replace(profiles[i % 2])
    const { stats } = kit.font.build()
    if (stats.glyphs !== linked) throw Error('Lost a bracket dependency')
    return stats.glyphs
  },
  { affected: linked },
)
measure('serialize Kiosk, cached', () => svg(f, 'Kiosk').length, { batch: 20 })
const checkOpts = { count: 15, warm: 3 }
measure('new source lint', () => auditor()(f).checked, checkOpts)
measure(
  'new visible lint, fast',
  () => {
    const { font, policy } = construct()
    return auditor({ ops, expect: policy.expect, deep: false })(font).checked
  },
  checkOpts,
)
measure(
  'new visible lint, deep',
  () => {
    const { font, policy } = construct()
    return auditor({ ops, expect: policy.expect })(font).checked
  },
  checkOpts,
)
measure(
  'new design, full preflight',
  () => {
    const { font, policy } = construct()
    const r = reviewer({ ...policy, ops })(font)
    if (!r.ok) throw Error('Preflight failed')
    return r.summary.pairs
  },
  checkOpts,
)
const audit = auditor({ ops, expect: policy.expect })
audit(f)
measure('cached deep outline audit', () => audit(f).checked, { batch: 5 })
for (const [k, x] of [
  ['shoulder', 0.62],
  ['reach', 69],
]) {
  const saved = f.values[k],
    affected = f.users(k).length
  measure(
    'edit ' + k + ' + deep lint',
    (i) => {
      f.set({ [k]: i % 2 ? saved : x })
      const r = audit(f)
      if (r.checked !== affected) throw Error('Unexpected number of outline checks')
      f.prune()
      return r.checked
    },
    { count: 24, warm: 4, affected },
  )
}
if (!Number.isFinite(consume)) throw Error('Invalid check sum')
const result = {
  environment: { node: process.version, cpu: cpus()[0].model, arch: arch(), os: platform() },
  design: 'Book',
  controls: f.values,
  glyphs: keys.length,
  firstBuild: baseline.stats,
  method:
    'Warm Node process, milliseconds per operation. New design means fresh definitions and empty geometry caches. Excludes process / WebAssembly startup, disk, rendering and author time. Short operations batched. Median averages the two center values for even sample sizes. p95 uses nearest rank.',
  samples,
}
mkdirSync('output', { recursive: true })
writeFileSync('output/benchmark.json', JSON.stringify(result, null, 2) + '\n')
