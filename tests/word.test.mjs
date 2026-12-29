import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { letters, createLetterSession } from '../compose/letters.mjs'
import { plan } from '../compose/derive.mjs'
import { wordReview } from '../compose/word-review.mjs'
import { layout } from '../dist/index.js'
import { save } from '../scripts/letters.mjs'

const short = 'serif book\nn: bay(334)\nderive mui\n'
const reference = `thick 94 thin 36 gap 78 reach 48 lip 22 rise 38 profile smooth stemGap 174
n: bay(334)
m: chain(n,2)
u: invert(n)
i: n.s; tittle(114,92)
`
function folder(t) {
  const d = mkdtempSync(join(tmpdir(), 'word-review-'))
  t.after(() => rmSync(d, { recursive: true, force: true }))
  return d
}
function cli(args, input = '', status = 0) {
  const r = spawnSync(process.execPath, ['runery.mjs', ...args, '--json'], { input, encoding: 'utf8' })
  assert.equal(r.status, status, r.stdout + r.stderr)
  return JSON.parse(r.stdout || r.stderr)
}
const draw = (s) => {
  const d = letters(s, { cache: false })
  assert.deepEqual(d.errors, [])
  assert.deepEqual(d.review().findings, [])
  return d
}
test('plan restricts derivation to supported keys and respects authored child drawings', () => {
  const p = plan('minimum')
  assert.equal('serif book\n' + p.source + '\n', short)
  assert.deepEqual(plan('minute').manual, ['t', 'e'])
  const d = draw(short + 'i: n.s; tittle(108,100)\n')
  assert.equal(d.layers('i')[1].bounds.bottom, 600)
  assert.ok(letters(short + 'derive j\n').errors.length)
})
test('book defaults preserve all placed curves and the optically adjusted mu', () => {
  const d = draw(short),
    r = draw(reference)
  const placed = (d) =>
    layout(d.font, 'minimum').items.map(({ x, glyph }) => [x, glyph.advance, glyph.layers[0].d])
  assert.deepEqual(placed(d), placed(r))
  assert.equal(d.links().linked, 6)
  const q = wordReview(d, 'minimum')
  assert.deepEqual(q.observations, [])
  assert.ok(Math.abs(q.gaps[4].mean - 174) < 1)
  assert.deepEqual(
    q.rhythm.groups[0].outliers.map((g) => g.pair),
    ['mu'],
  )
  assert.ok(
    wordReview(draw(reference.replace('profile smooth', '')), 'minimum').observations.some(
      (o) => o.rule === 'curvature_jump',
    ),
  )
})
test('editable proportional serifs, span offsets and component links stay live', async (t) => {
  const dir = folder(t)
  await save(dir, 'design', short)
  await save(dir, 'design', 'derive mui m=-12 dot=100 clearance=86\n')
  await save(dir, 'tune', 'thick 110\nx 540\nreplace n.a: with(span=360)\n')
  const d = draw(dir)
  assert.equal(d.settings.reach, 56)
  assert.equal(d.settings.lip, 26)
  assert.equal(d.settings.rise, 44)
  assert.equal(d.layers('i')[1].bounds.bottom, 626)
  assert.equal(d.layers('i')[1].bounds.right, 50)
  assert.equal(d.layers('m')[2].bounds.right, 2 * 348 + 55 + 56)
  assert.equal(d.layers('u')[0].bounds.top, 540)
  assert.equal(d.layers('n')[1].bounds.right, 360 + 55 + 56)
  const session = createLetterSession()
  session(short)
  const next = session(short + 'reach 52\n')
  assert.equal(next.settings.stemGap, 182)
  assert.notEqual(next.settings.tension, 0.72)
  assert.deepEqual(next.errors, [])
})
test('make runs all checks once per design, returns exceptions and preserves existing work', (t) => {
  const dir = folder(t)
  cli(['plan', 'minimum', '--out', dir])
  const r = cli(['make', dir, 'minimum'], short)
  assert.equal(r.tokens, 13)
  assert.equal(r.pairs, 25)
  assert.equal(r.linked, 6)
  assert.ok(r.planToProofMs >= 0 && r.ok && existsSync(r.proof))
  assert.ok(!('quality' in r))
  const detail = JSON.parse(readFileSync(join(dir, 'report.json')))
  assert.equal(detail.quality.gaps.length, 6)
  assert.ok(detail.strict.ok && detail.sheet.ok)
  cli(['make', dir, 'minimum'], reference, 2)
  assert.equal(readFileSync(join(dir, 'design.letters'), 'utf8'), short)
})
test('blocked input produces no proof, and clean duplicates suggest shorter linked rows', (t) => {
  const dir = folder(t)
  const r = cli(['make', dir, 'minimum'], short.replace('334', '12'), 1)
  assert.ok(!r.ok && r.errors.length)
  assert.ok(!existsSync(join(dir, 'sheet.png')))
  const warn = cli(['make', dir, 'n'], 'n: arch(334)\n', 1)
  assert.equal(warn.groups[0].severity, 'warning')
  assert.ok(!existsSync(join(dir, 'sheet.png')))
  const clean = cli(
    ['make', dir, 'nu'],
    'n: bay(334)\nu: post(0,500,head=left) fx=167 fy=250; arch(334,smooth=on) fx=167 fy=250\n',
  )
  assert.deepEqual(clean.shorter, ['u: invert(n)'])
})
test('short forms and directives have individual CLI help', () => {
  for (const name of ['serif', 'derive', 'chain', 'bay', 'tittle', 'invert'])
    assert.ok(cli(['agent', name]).guide.includes(name))
})

test('style assembly counts all emitted source and runs the full proof workflow', (t) => {
  const dir = folder(t)
  const word = 'Hamburgevons'
  cli(['plan', word, '--style', 'split', '--out', dir])
  const result = cli(['make', dir, word, '--style', 'split', '--set', 'thick=148,thin=62'])
  assert.ok(result.ok && result.planToProofMs > 0)
  const source = readFileSync(join(dir, 'design.letters'), 'utf8')
  assert.match(source, /^thick 148 thin 62/)
  assert.doesNotMatch(source, /foundation/)
  assert.equal(result.pairs, 169)
  assert.equal(result.tokens, 208)
  const r = JSON.parse(readFileSync(join(dir, 'report.json')))
  assert.deepEqual(r.groups, [])
  assert.ok(r.strict.ok && r.sheet.ok)
})
