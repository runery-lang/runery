import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { family, rect, range, layout } from 'runery-lang'
import { trialsFor } from '../scripts/generate.mjs'
import { createSheet } from '../scripts/sheet.mjs'
import portico from '../examples/portico.mjs'

const data = (html) =>
  JSON.parse(html.split('id="drawing-data" type="application/json">')[1].split('</script>')[0])

test('the comparison sheet captures each passing drawing once, with numeric order, spacing and exclusions', () => {
  const { font, policy } = portico
  const start = font.preset()
  const sheet = createSheet(font, 'OHIO')
  const batch = [{ stem: 90 }, { reach: 42 }, { reach: 42 }, { reach: 83 }, { reach: 78 }]
  const r = trialsFor(font, policy, batch, { locked: ['stem'], onAccepted: sheet.record })
  const html = sheet.finish(r, true)
  const d = data(html)
  assert.equal(html.includes(process.cwd()), false)
  assert.deepEqual(
    d.choices.map((c) => c.index),
    [1, 4],
  )
  assert.deepEqual(
    d.choices.map((c) => c.preset),
    r.accepted,
  )
  assert.deepEqual(
    d.choices.map((c) => c.glyphs),
    [['H'], ['H']],
  )
  assert.deepEqual(
    d.rejected.map((c) => c.index),
    [0, 2, 3],
  )
  assert.match(d.rejected[0].reason, /locked control/)
  assert.match(d.rejected[1].reason, /proposal 2/)
  assert.deepEqual(font.preset(), start)
  try {
    for (const entry of [d.base, ...d.choices]) {
      font.load(entry.preset)
      assert.deepEqual(font.pairs, entry.pairs)
      for (const [i, key] of d.keys.entries()) {
        const saved = entry.drawings[i],
          g = font.get(key)
        assert.deepEqual(
          saved.layers.map((n) => d.paths[n]),
          g.layers.map((l) => l.d),
        )
        assert.equal(saved.advance, g.advance)
      }
      const total = entry.drawings.reduce(
        (n, g, i) => n + g.advance * d.sample.filter((k) => k === d.keys[i]).length,
        0,
      )
      assert.equal(total, layout(font, d.sample).advance)
    }
  } finally {
    font.load(start)
  }
  assert.throws(
    () =>
      trialsFor(font, policy, batch, {
        onAccepted: () => {
          throw Error('viewer failed')
        },
      }),
    /viewer failed/,
  )
  assert.deepEqual(font.preset(), start)
})

test('sheet payloads are inert, retain named glyphs and explain a batch with no pass', () => {
  const name = '</script><script>window.fromName=1</script>%%DATA%%'
  const f = family(name, { w: range(80, 50, 100) }).letter('A.alt', (p) => rect(0, 0, p.w, 700))
  const sheet = createSheet(f, ['A.alt'])
  const r = trialsFor(f, { expect: { 'A.alt': { bodies: 2 } } }, [{ w: 90 }], { onAccepted: sheet.record })
  assert.equal(r.ok, false)
  const html = sheet.finish(r, true)
  assert.equal(html.includes(name), false)
  const d = data(html)
  assert.equal(d.name, name)
  assert.deepEqual(d.sample, ['A.alt'])
  assert.deepEqual(d.choices, [])
  assert.match(d.rejected[0].reason, /A\.alt/)
  assert.throws(() => createSheet(f, 'S'), /Missing comparison keys/)
  assert.throws(() => createSheet(f, ''), /nonempty/)
  assert.throws(() => createSheet(f, 1), /iterable/)
})

test('the CLI keeps the report and review independent and preserves existing outputs on invalid input', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'runery sheet '))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const choices = join(dir, 'choices.json'),
    html = join(dir, 'review.html')
  const run = (code, ...args) => {
    const r = spawnSync(
      process.execPath,
      ['runery.mjs', 'explore', 'examples/portico.mjs', ...args, '--json'],
      { encoding: 'utf8' },
    )
    assert.equal(r.status, code, r.stderr || r.stdout.slice(0, 150))
    return JSON.parse(r.stdout || r.stderr)
  }
  writeFileSync(choices, '[{"reach":52},{"reach":71}]')
  const report = run(0, 'HI', '--proposals', choices, '--sheet', html, '--fair')
  const text = readFileSync(html, 'utf8')
  assert.equal(report.sheet, html)
  assert.deepEqual(
    data(text).choices.map((c) => c.preset),
    report.accepted,
  )
  assert.ok(data(text).choices[0].preset.finish)
  assert.match(run(2, 'MISS', '--sheet', html).error, /Missing comparison keys/)
  assert.match(run(2, '--sheet', choices).error, /\.html/)
  assert.match(run(2, '--sheet', html, '--out', html).error, /separate/)
  assert.match(run(2, '--sheet', html, '--out', join(dir, 'no', 'file.json')).error, /directory/)
  assert.equal(readFileSync(html, 'utf8'), text)
  writeFileSync(choices, '[{"reach":95}]')
  const failed = run(1, '--proposals', choices, '--sheet', html)
  assert.equal(failed.ok, false)
  assert.match(data(readFileSync(html, 'utf8')).rejected[0].reason, /95/)
})
