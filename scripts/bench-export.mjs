// Independent cold CLI measurements, including both runtimes, file I/O,
// source review, CFF, shaping and checking every emitted point.
import { spawnSync } from 'node:child_process'
import { readFileSync, mkdirSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir, arch, cpus, platform } from 'node:os'
import { join } from 'node:path'
import { performance } from 'node:perf_hooks'
import assert from 'node:assert/strict'

const folder = mkdtempSync(join(tmpdir(), 'runery-times-'))
const cases = [
  ['font', 'tests/fixtures/geometry.mjs', '--strict'],
  [
    'generate',
    'tests/fixtures/geometry.mjs',
    '--set',
    'stem=104',
    '--lock',
    'hair',
    '--seed',
    '27',
    '--amount',
    '.5',
    '--count',
    '12',
    '--fair',
  ],
]
const results = []
try {
  for (const args of cases) {
    let first,
      count = 0
    const times = []
    for (let i = 0; i < 21; i++) {
      const file = join(folder, 'test.otf')
      const t = performance.now()
      const r = spawnSync(process.execPath, ['runery.mjs', ...args, '--json', '--out', file], {
        timeout: 60000,
        encoding: 'utf8',
        maxBuffer: 10e6,
      })
      const dt = performance.now() - t
      if (r.error) throw r.error
      assert.equal(r.status, 0, r.stderr)
      const report = JSON.parse(r.stdout)
      const v = report.verification ?? report
      assert.equal(v.compiled.glyphs, 78)
      assert.equal(v.compiled.warnings + v.compiled.errors, 0)
      assert.equal(v.compiled.pairs, 6084)
      const data = readFileSync(file)
      if (!i) {
        first = data
        count = report.trials?.length ?? 1
      } else assert.deepEqual(data, first)
      times.push(+dt.toFixed(3))
    }
    const t = [...times].sort((a, b) => a - b)
    const row = {
      args,
      proposals: count,
      repetitions: t.length,
      median_ms: t[10],
      p95_ms: t[19],
      times_ms: times,
    }
    results.push(row)
    console.log(args[0], count, 'proposals', row.median_ms, row.p95_ms)
  }
  const out = {
    environment: { node: process.version, cpu: cpus()[0].model, arch: arch(), os: platform() },
    method:
      'Each command starts a fresh Node process and Python compiler, writes a font, and prints JSON. Warm OS file cache possible. Times in milliseconds. Includes the first sample. Nearest rank p95. Every repeat matched the first font byte for byte.',
    results,
  }
  mkdirSync('output', { recursive: true })
  writeFileSync('output/benchmark-export.json', JSON.stringify(out, null, 2) + '\n')
} finally {
  rmSync(folder, { recursive: true, force: true })
}
