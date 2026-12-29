import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { letters, createLetterSession } from '../compose/letters.mjs'

function folder(t) {
  const dir = mkdtempSync(join(tmpdir(), 'runery-parts-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return dir
}
function cli(args, input) {
  const r = spawnSync(process.execPath, ['runery.mjs', ...args, '--json'], { input, encoding: 'utf8' })
  assert.equal(r.status, 0, r.stderr + r.stdout)
  return JSON.parse(r.stdout)
}

const src = `_post: body=0,0 0,500
n: left=_post; right=_post +210,0
m: n; third=_post +420,0
i: stem=n.left
x: side=10,0 10,320
`

test('intermediate reads survive expansion and the CLI reviews borrowers', (t) => {
  const a = letters(src),
    row = a.links().rows.find((r) => r.key === 'm')
  assert.deepEqual(row.from, ['_post.body'])
  assert.deepEqual(row.reads, ['n', '_post'])
  assert.deepEqual(a.affected(['n.right']), ['m'])
  assert.deepEqual(new Set(a.affected(['_post'])), new Set(['n', 'm', 'i']))
  const dir = folder(t)
  cli(['draw', dir, 'keys'], src)
  const result = cli(['draw', dir, 'keys'], 'n: left=_post; right=_post +220,0')
  assert.ok(result.changed.includes('m'))
  assert.ok(!result.changed.includes('x'))
  assert.equal(result.reused, 2)
  const out = join(dir, 'proof.svg')
  const report = cli(['inspect', dir, 'n.right', '--out', out])
  assert.deepEqual(report.drawings[0].users, ['m'])
  const svg = readFileSync(out, 'utf8')
  assert.match(svg, /right ← _post.body/)
  assert.match(svg, /Construction/)
  assert.match(svg, /Finished/)
})

test('relative placement follows width and height, including a negative gap', () => {
  const a = letters(
    'n: arch=0,0 100,200 200,0\nm: n; second=arch after arch gap=-10; third=second above arch gap=25',
  )
  assert.deepEqual(a.errors, [])
  assert.deepEqual(
    a.catalog().drawings[1].parts.map((p) => p.bounds),
    [
      [0, 0, 200, 200],
      [190, 0, 390, 200],
      [190, 225, 390, 425],
    ],
  )
  const b = letters('n: arch=0,0 100,200 260,0\nm: n; second=arch after arch gap=-10')
  assert.equal(b.catalog().drawings[1].parts[1].bounds[0], 250)
  assert.match(letters(src + 'a: n after n.left gap=bad').errors.join(' '), /numeric gap/)
})

test('named points, a tangent by length and attachment to the center of a box', () => {
  const a = letters(`n: stem=100,0 100,500:peak
r: post=0,0 0,100 at &n.stem[peak]; arm=&post[end] 380,600
t: bar=&n.stem[25%],80@tangent 100,320
v: post=&n.stem[center] 410,0
`)
  assert.deepEqual(a.errors, [])
  assert.match(a.write('r'), /arm=100,600 380,600/)
  assert.match(a.write('t'), /100,125,80@90/)
  assert.match(a.write('v'), /100,250/)
  assert.deepEqual(a.affected(['n.stem']), ['r', 't', 'v'])
  assert.match(letters(src + 'a: &n.left[101%] 400,200').errors.join(' '), /0% to 100%/)
  assert.match(letters('a: x=&b.x[start] 10,50\nb: x=&a.x[end] 90,0').errors.join(' '), /circle/)
})

test('duplicate cutouts retain polarity and mirrored strokes are recognized', () => {
  const a =
    letters(`n: body=fill 0,0 600,0 600,600 0,600; slit=cut path M205,100 L267,100 L267,170 C267,255 235,325 175,365 Z
m: n.body; hole=cut path M200,100 L262,100 L262,170 C262,255 230,325 170,365 Z
l: positive=path M200,100 L262,100 L262,170 C262,255 230,325 170,365 Z
v: slash=0,0 100,400
w: other=200,0 100,400
`)
  assert.deepEqual(a.errors, [])
  const hits = a.catalog().duplicates
  assert.deepEqual(
    hits.find((h) => h.part === 'm.hole'),
    { part: 'm.hole', source: 'n.slit', transform: '', offset: [-5, 0] },
  )
  assert.ok(!hits.some((h) => h.part === 'l.positive'))
  assert.equal(hits.find((h) => h.part === 'w.other').transform, 'fx')
})

test('a change inside a named ending invalidates warm ink and retains unrelated profiles', (t) => {
  const dir = folder(t),
    session = createLetterSession()
  const source = `_base: slab=fill -90,0 90,0 90,24 -90,24
_foot: _base
I: stem=0,0 0,700 s=_foot
l: bar=0,0 0,740
`
  const file = join(dir, 'keys.letters')
  writeFileSync(file, source)
  const first = session(dir)
  assert.deepEqual(first.affected(['_base']), ['_foot', 'I'])
  writeFileSync(file, source.replaceAll('90,', '110,'))
  const warm = session(dir),
    cold = letters(dir, { cache: false }),
    disk = letters(dir)
  assert.deepEqual(warm.errors, [])
  assert.equal(warm.report.reused, 1)
  assert.equal(warm.spacing.profilesReused, 1)
  assert.notEqual(first.outline('I'), warm.outline('I'))
  for (const L of [warm, disk])
    for (const k of cold.keys) {
      assert.equal(L.outline(k), cold.outline(k))
      assert.equal(L.font.get(k).advance, cold.font.get(k).advance)
    }
})

test('references survive a broken intermediate edit and standalone pieces have readers', () => {
  const a = letters('_base: body=0,0 0,100\n_only: _base\nn: arch=0,0 100,500\nh: n.arch\nm: h')
  assert.deepEqual(a.affected(['_base']), ['_only'])
  const bad = letters('n: renamed=0,0 100,500\nh: n.arch\nm: h')
  assert.deepEqual(bad.affected(['n']), ['h', 'm'])
  assert.ok(bad.errors.some((e) => e.startsWith('m:')))
})

test('a leg follows its own bowl and the tangent of a curved stroke is measured along its length', () => {
  const src =
    'R: bowl=0,700 200,700@E 350,550@S:side 200,400@W:waist 0,400; leg=&bowl[waist] 410,0\nP: down=&R.bowl[50%]@tangent 350,50'
  const a = letters(src)
  assert.deepEqual(a.errors, [])
  assert.match(a.write('R'), /leg=200,400/)
  assert.match(a.write('P'), /350,550@-90/)
  const b = letters(src.replace('200,400', '215,370'))
  assert.match(b.write('R'), /leg=215,370/)
})
