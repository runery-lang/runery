import assert from 'node:assert/strict'
import { test } from 'node:test'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'
import { characters, fill, latin, letters, logo, outline, soften, tidy } from '../compose/letters.mjs'
import { compile } from '../scripts/opentype.mjs'
import { blocks } from './blocks.mjs'

const cli = fileURLToPath(new URL('../runery.mjs', import.meta.url))
const real = (L) => L.review().findings.filter((h) => h.severity !== 'note')
const some =
  'thick 90\nthin 60\nH: a=0,0 0,700; b=300,0 300,700; c=0,350 300,350\nE: H.a; t=0,665 300,665; m=0,350 260,350; b=0,35 300,35\n'
const folder = () => mkdtempSync(join(tmpdir(), 'runery-out-'))
const run = (dir, args, input) =>
  spawnSync(process.execPath, [cli, ...args], { cwd: dir, input, encoding: 'utf8' })

test('a logo needs only its own letters and is one path cropped to the ink', () => {
  const r = logo(some, 'HE', { fill: '#c00', title: 'H & E' })
  assert.deepEqual([r.ok, r.errors, r.undrawn], [true, [], []])
  assert.equal(r.svg.match(/<path/g).length, 1)
  assert.match(r.svg, /<title>H &amp; E<\/title><path fill="#c00"/)
  const [, w, h] = r.svg.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/).map(Number)
  const n = r.svg
    .match(/ d="([^"]+)"/)[1]
    .match(/-?[\d.]+/g)
    .map(Number)
  const xs = n.filter((_, i) => i % 2 === 0),
    ys = n.filter((_, i) => i % 2)
  assert.deepEqual([Math.min(...xs), Math.min(...ys)], [0, 0])
  assert.ok(Math.abs(Math.max(...xs) - w) < 0.02 && Math.abs(Math.max(...ys) - h) < 0.02)
  // The same spacing the font would have.
  const F = letters(some).font
  assert.ok(
    Math.abs(w - (F.get('H').advance + F.pair('H', 'E') + F.get('E').bounds.right - F.get('H').bounds.left)) <
      1.1,
  )
  const short = logo(some, 'HEX')
  assert.deepEqual([short.ok, short.undrawn, short.svg], [false, ['X'], undefined])
})

test('a font can hold only some characters, and names the ones it lacks', () => {
  const C = characters(some, 'HÉ. €')
  assert.deepEqual(C.undrawn, ['€'])
  assert.deepEqual([...C.font.keys].sort(), [' ', '.', 'H', 'É'])
  assert.deepEqual(real(C), [])
  const made = compile(C.font, { policy: C.policy, opentype: C.opentype, strict: true })
  assert.equal(made.verification.glyphs, 4)
})

test('chosen characters keep their drawing and spacing from the full font', () => {
  const source = blocks(),
    full = latin(source),
    C = characters(source, 'Hamburg, “café” €')
  assert.deepEqual(C.undrawn, [])
  for (const k of C.font.keys) if (k !== ' ') assert.equal(C.font.get(k).layers.length > 0, true, k)
  const L = letters(source),
    only = characters(L, 'Hamburg')
  for (const a of 'Hamburg') for (const b of 'Hamburg') assert.equal(only.font.pair(a, b), L.font.pair(a, b))
  assert.ok(full.font.keys.length > C.font.keys.length)
})

test('the view shows letters before they are finished, and never goes back in time', () => {
  const dir = folder()
  try {
    assert.equal(run(dir, ['show', 'f', 'HE', '--no-open']).status, 0)
    assert.ok(existsSync(join(dir, 'f/view.html')) && !existsSync(join(dir, 'f/.runery/view.js')))
    // X is broken and Y has a stray crumb. The view still has everything that draws.
    const text = some + 'X: a=nope\nY: a=0,0 0,700; b=200,300 203,300 t=3\n'
    run(dir, ['draw', 'f', 'keys'], text)
    const view = () => {
      let got
      vm.runInNewContext(readFileSync(join(dir, 'f/.runery/view.js'), 'utf8'), { runery: (d) => (got = d) })
      return got
    }
    const first = view()
    assert.deepEqual([[...first.keys], first.word], [['E', 'H', 'Y'], 'HE'])
    run(dir, ['draw', 'f', 'more'], 'I: H.a\n')
    assert.ok(view().keys.includes('I') && view().at > first.at)
    const page = run(dir, ['show', 'f', '--out', 'send.html'])
    assert.equal(page.status, 0)
    assert.match(readFileSync(join(dir, 'send.html'), 'utf8'), /runery\(\{"at"/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('a letter is missing only when the outcome needs it', () => {
  const dir = folder()
  try {
    run(dir, ['draw', 'f', 'keys'], some)
    assert.equal(run(dir, ['sheet', 'f']).status, 0)
    assert.equal(run(dir, ['sheet', 'f', 'HE']).status, 0)
    const more = run(dir, ['sheet', 'f', 'HEX'])
    assert.equal(more.status, 1)
    assert.match(more.stdout, /Still to draw for this: X/)
    assert.equal(run(dir, ['logo', 'f', 'HE', '--out', 'a.svg']).status, 0)
    assert.ok(existsSync(join(dir, 'a.svg')))
    assert.equal(run(dir, ['family', 'f', '--chars', 'HEZ', '--out', 'o']).status, 1)
    assert.equal(run(dir, ['family', 'f', '--chars', 'HÉ', '--out', 'o']).status, 0)
    assert.notEqual(run(dir, ['family', 'f', '--chars', 'H', '--latin', '--out', 'o']).status, 0)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('softening two very close corners still leaves an edge between them', () => {
  const step = soften(fill([0, 0], [200, 0], [200, 100], [100, 100], [100, 110], [0, 110]), {
    out: 20,
    web: 20,
  })
  assert.ok(step.contours[0].edges.length > 8)
})

test('a point in the middle of a straight line is dropped, and a corner is kept', () => {
  const plain = tidy(outline('M0 0L90 0L200 0L200 60L200 100L0 100Z')).shape
  assert.equal(plain.contours[0].edges.length, 4)
  assert.deepEqual(plain.bounds, outline('M0 0L200 0L200 100L0 100Z').bounds)
  assert.equal(tidy(outline('M0 0L90 1L200 0L200 100L0 100Z')).shape.contours[0].edges.length, 5)
})

test('edges that meet at one point are named while drawing, not first by the compiler', () => {
  const L = letters(
    'H: a=fill 0,0 100,0 100,100 0,100; b=fill 100,100 200,100 200,200 100,200\nI: a=fill 0,0 100,0 100,120 0,120; b=fill 90,100 200,100 200,200 90,200\n',
  )
  assert.deepEqual(
    [
      ...new Set(
        real(L)
          .filter((h) => h.rule === 'pinched_point')
          .map((h) => h.key),
      ),
    ],
    ['H'],
  )
})

test('the underscore can be drawn, linked and told apart from a shared piece', () => {
  const L = letters('_: bar=0,-100 500,-100 t=40\n_dash: bar=0,300 200,300 t=40\n-: _dash\nH: _.bar +0,400\n')
  assert.deepEqual(L.errors, [])
  assert.deepEqual(
    ['-', 'H', '_'].filter((k) => L.font.get(k)?.layers.length),
    ['-', 'H', '_'],
  )
})

test('drawing an underscore from the command line reports it', () => {
  const dir = mkdtempSync(join(tmpdir(), 'runery-'))
  const r = spawnSync(process.execPath, [cli, 'draw', dir, 'a'], {
    input: '_: bar=0,-100 500,-100 t=40\n',
    encoding: 'utf8',
  })
  assert.match(r.stdout, /All checks pass on _/)
})
