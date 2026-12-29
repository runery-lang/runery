// CLI and compiler integration. Uses only local data. No browser or display.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { spawnSync } from 'node:child_process'
import assert from 'node:assert/strict'
import { selectFont } from './generate.mjs'
import { family, glyph, path, range, rect } from '../dist/index.js'
import { writeFont } from './export.mjs'

const dir = mkdtempSync(join(tmpdir(), 'runery-cli-'))
function cli(status, ...args) {
  const r = spawnSync(process.execPath, ['runery.mjs', ...args], {
    encoding: 'utf8',
    timeout: 60000,
    maxBuffer: 10e6,
  })
  if (r.error) throw r.error
  assert.equal(r.status, status, r.stderr || r.stdout.slice(0, 600))
  return r.stdout
}
try {
  const file = join(dir, 'reviewed.otf'),
    report = join(dir, 'design.json'),
    replay = join(dir, 'replay.otf')
  const book = JSON.parse(cli(0, 'check', 'tests/fixtures/geometry.mjs', '--strict', '--json'))
  assert.equal(book.summary.pairs, 6084)
  assert.equal(book.summary.measurements, 443)
  assert.equal(JSON.parse(cli(0, 'users', 'tests/fixtures/geometry.mjs', 'reach')).length, 42)
  assert.ok(JSON.parse(cli(0, 'explain', 'tests/fixtures/geometry.mjs', 'k')).controls.includes('reach'))
  assert.match(cli(0, 'svg', './examples/first.mjs', 'HI'), /<path/)
  const fail = JSON.parse(cli(1, 'check', 'tests/fixtures/geometry.mjs', '--set', 'tension=.22', '--strict', '--json'))
  assert.ok(!fail.ok && fail.findings.some((h) => h.rule === 'curve_sweep'))
  const corrected = JSON.parse(cli(0, 'check', 'tests/fixtures/geometry.mjs', '--fair', '--strict', '--json', '--set', 'tension=.22'))
  assert.equal(corrected.preset.values.tension, 0.22)
  assert.ok(corrected.edits.G.changes.length)
  const generated = JSON.parse(
    cli(
      0,
      'generate',
      'tests/fixtures/geometry.mjs',
      '--set',
      'stem=104',
      '--lock',
      'hair',
      '--amount',
      '.5',
      '--count',
      '12',
      '--seed',
      '27',
      '--fair',
      '--out',
      file,
      '--report',
      report,
      '--json',
    ),
  )
  const saved = JSON.parse(readFileSync(report, 'utf8'))
  assert.deepEqual(generated, saved)
  assert.equal(saved.values.stem, 104)
  assert.equal(saved.values.hair, 28)
  assert.ok(saved.verification.compiled.errors === 0 && saved.verification.compiled.warnings === 0)
  cli(0, 'font', 'tests/fixtures/geometry.mjs', '--preset', report, '--out', replay, '--strict')
  assert.deepEqual(readFileSync(file), readFileSync(replay))
  const previous = readFileSync(file)
  cli(2, 'font', 'tests/fixtures/geometry.mjs', '--set', 'stem=900', '--out', file)
  cli(2, 'font', 'tests/fixtures/geometry.mjs', '--set', 'tension=.22', '--strict', '--out', file)
  cli(1, 'generate', 'tests/fixtures/geometry.mjs', '--amount', '0', '--set', 'tension=.22', '--out', file)
  assert.deepEqual(readFileSync(file), previous)
  const custom = family('A check', { stem: range(45, 20, 100) })
  custom.glyph('I', (p) => glyph(220, rect(50, 0, p.stem, 700)))
  const checks = {
    expect: { I: { bodies: 1 } },
    rules: [({ get, check }) => check('I', 'dark', get('I').ink, 35000)],
  }
  const picked = selectFont(custom, checks, [{ stem: 45 }, { stem: 50 }, { stem: 55 }], file)
  assert.equal(picked.selected, 1)
  assert.equal(custom.values.stem, 45)
  assert.equal(picked.trials[0].findings[0].rule, 'dark')
  const locked = selectFont(custom, checks, [{ stem: 50 }], file, { locked: ['stem'] })
  assert.equal(locked.ok, false)
  assert.match(locked.trials[0].error, /locked/)
  writeFileSync(file, previous)
  const broken = family('Failure', {}).glyph('X', () =>
    glyph(345, path(10, 0).line(305, 700).line(10, 700).line(305, 0).close()),
  )
  assert.throws(() => writeFont(file, broken, { strict: true }), /self_intersection/)
  // A perfectly valid source drawing can lose a fractional advance in the OTF.
  const fractional = family('Fraction', {}).glyph('I', () => glyph(220.2, rect(50, 0, 67, 700)))
  assert.throws(
    () =>
      writeFont(file, fractional, {
        policy: { rules: [({ get, check }) => check('I', 'exact_advance', get('I').advance, 220.2)] },
      }),
    /Compiled checks failed.*exact_advance/,
  )
  // Half units distinguish Python nearest-even metrics from JavaScript's Math.round.
  // A compiled review must inspect values read from the file in either case.
  const ties = family('Metric ties', {}).glyph('I', () => glyph(220.5, rect(50, 0, 63, 700)))
  ties.kern('I', 'I', -1.5)
  const checkTies = (rule, read, min, max) =>
    assert.throws(
      () =>
        writeFont(file, ties, {
          policy: { rules: [(ctx) => ctx.check('I', rule, read(ctx), [min, max])] },
        }),
      new RegExp('Compiled checks failed.*' + rule),
    )
  checkTies('fractional_advance', ({ get }) => get('I').advance, 220.5, 221)
  checkTies('fractional_pair', ({ pair }) => pair('I', 'I'), -1.5, -1)
  assert.deepEqual(readFileSync(file), previous)
  console.log(
    'Verified generation, direct selection, locked controls, byte-identical replay, rejection at source and after CFF compilation, and preservation of an existing output.',
  )
} finally {
  rmSync(dir, { force: true, recursive: true })
}
