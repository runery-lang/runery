import assert from 'node:assert/strict'
import { test } from 'node:test'
import { spawnSync, spawn } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync, rmSync, existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { inspect, glyph, reviewer, family, rect, stem, area, at, curvature } from '../compose/draw.mjs'
import { letters, pen, fill, soften, tidy } from '../compose/letters.mjs'
import { fitSpacing, weld } from '../compose/index.mjs'
import { ops } from '../scripts/runtime.mjs'

// Test shapes only. None of these is a proposal for a letter.
const flaws = (shape) => inspect('x', glyph(900, shape), { ops }).findings.filter((h) => h.severity !== 'note')
const folder = (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'Runery letters '))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return join(dir, 'face')
}
const run = (args, input) => {
  const r = spawnSync(process.execPath, ['runery.mjs', ...args], { encoding: 'utf8', input })
  return { status: r.status, out: r.stdout, err: r.stderr }
}
const base = `cap 700 x 500 thick 90 thin 60 gap 90
n: post=80,500 80,0; bow=80,330,40@N 250,470@E 390,310@S 390,0
o: ring=240,470@W 60,250@S 240,30@E 420,250@N loop
`

test('pen strokes of any weight pass the strict curve checks', () => {
  const loop = (w, h) =>
    pen(
      [
        [285, 425, h, { d: 180 }],
        [100, 250, w, { d: 270 }],
        [285, 75, h, { d: 0 }],
        [470, 250, w, { d: 90 }],
      ],
      { loop: true },
    )
  for (const s of [
    loop(200, 170),
    loop(110, 20),
    loop(60, 60),
    pen(
      [
        [100, 430, 170],
        [100, 90, 170],
      ],
      { start: 'round', end: 'round' },
    ),
    pen([
      [80, 330, 40, { d: 90 }],
      [250, 480, 60, { d: 0 }],
      [380, 310, 90, { d: 270 }],
      [380, 0, 90, { d: 270 }],
    ]),
    pen([
      [380, 410, 70],
      [240, 490, 50, { d: 180 }],
      [100, 370, 80, { d: 270 }],
      [240, 250, 100],
      [390, 130, 80, { d: 270 }],
      [240, 10, 50, { d: 180 }],
      [80, 100, 70],
    ]),
  ])
    assert.deepEqual(flaws(s), [])
})

test('a stroke may cross itself', () => {
  const L = letters('thick 60 thin 60\na: knot=60,60 420,420 240,520@W 60,420 420,60')
  assert.deepEqual(L.errors, [])
  assert.equal(L.font.get('a').layers[0].contours.length, 2)
  assert.ok(!flaws(L.font.get('a').layers[0]).some((h) => h.rule === 'self_intersection'))
})

test('edge nudges move one side of a stroke by hand', () => {
  const plain = letters('thick 80 thin 80\na: p=100,0 100,250 100,500').font.get('a').bounds
  const moved = letters('thick 80 thin 80\na: p=100,0 100,250|30,0 100,500').font.get('a').bounds
  assert.ok(Math.abs(moved.right - moved.left - (plain.right - plain.left) - 30) < 1)
})

test('soften eases a large corner into its edges and leaves other corners alone', () => {
  const s = soften(rect(0, 0, 400, 400), { out: 90 })
  assert.deepEqual(flaws(s), [])
  assert.ok(area(s.contours[0]) < 160000 && area(s.contours[0]) > 150000)
  const [e] = soften(rect(0, 0, 400, 400), { pick: (p) => (p[0] && p[1] ? 90 : 0) }).contours[0].edges.filter(
    (e) => e.length === 4,
  )
  assert.ok(Math.abs(curvature(e, 0)) < 0.02 && Math.abs(curvature(e, 1)) < 0.02)
})

test('tidy folds away tiny edges within its limit and reports the move', () => {
  const s = fill([0, 0], [200, 0], [200, 199], [200, 200], [0, 200])
  const done = tidy(s)
  assert.equal(done.edges, 1)
  assert.ok(done.moved <= 1.5)
  assert.equal(done.shape.contours[0].edges.length, 4)
  assert.equal(tidy(rect(0, 0, 50, 50)).edges, 0)
  assert.throws(() => tidy(s, { limit: 20 }), /within 4 units/)
})

test('a borrowed piece follows its source, bends where asked and can be cut loose', () => {
  const linked = base + 'h: n; post 500>740\nm: n; bow to 330; bow2=bow +270\n'
  const L = letters(linked)
  assert.deepEqual(L.errors, [])
  assert.equal(Math.round(L.font.get('h').bounds.top), 740)
  assert.equal(L.links().using, 2)
  const narrow = L.font.get('m').bounds
  // Redraw the source. Both borrowers follow and keep their own adjustments.
  const after = letters(linked.replace('250,470@E', '250,440@E').replace('390,310@S 390,0', '430,310@S 430,0'))
  assert.equal(Math.round(after.font.get('h').bounds.top), 740)
  assert.ok(
    after.font.get('h').bounds.right - after.font.get('h').bounds.left >
      L.font.get('h').bounds.right - L.font.get('h').bounds.left,
  )
  assert.equal(
    Math.round(after.font.get('m').bounds.right - after.font.get('m').bounds.left),
    Math.round(narrow.right - narrow.left),
  )
  // Spelled out, the letter is the same shape with no link left.
  const loose = letters(base + L.write('m'))
  assert.equal(loose.links().using, 0)
  assert.ok(
    Math.abs(area(loose.font.get('m').layers[0].contours[0]) - area(L.font.get('m').layers[0].contours[0])) <
      60,
  )
})

test('any stretch of a stroke can be lifted without changing its curve', () => {
  const L = letters(base + 'c: o.ring[0:2]')
  assert.deepEqual(L.errors, [])
  const whole = L.font.get('o').bounds,
    half = L.font.get('c').bounds
  assert.ok(Math.abs(whole.top - whole.bottom - (half.top - half.bottom)) < 1)
})

test('a problem is traced to the piece that causes it, in the coordinates it was drawn in', () => {
  const L = letters(base + 'h: n; post 500>740'),
    shift = L.font.get('h').bounds.left - 35
  const hit = L.origin('h', [390 + 45 + shift, 200])
  assert.deepEqual([hit.from, hit.part, hit.linked], ['n.bow', 'bow', true])
  assert.ok(Math.abs(hit.at[0] - 435) < 1)
})

test('typing mistakes name the line, the word and the likely fix', () => {
  const errors = (line) => letters(base + line).errors
  const cases = [
    ['gap wide', /gap needs a number, not `wide`/],
    ['thikc 80', /unknown setting `thikc`, did you mean `thick`/],
    ['h: n.bwo', /^h: n has no part called `bwo`, did you mean `bow`/],
    ['h: n; psot 500>740', /^h: .*did you mean `post`/],
    ['h: n 510>740', /no point sits at height 510. Heights here/],
    ['h: z', /^h: uses z, which is not drawn yet/],
    ['h: a=fill 0,0,40 50,0 50,50', /weights do nothing on a fill/],
    ['h: a=0,0 0,500 lopo', /did you mean `loop`/],
    ['h: a=0,0,0 0,500', /must be more than 0/],
    ['h: a=0,0 0,500 s=rond', /did you mean `round`/],
    ['h: k; \nk: h', /links go in a circle/],
    ['h:a=0,0 0,500', /space after the colon/],
    ['rule horizntal w=.9', /did you mean `horizontal`/],
    ['rule round x=.9', /doesn’t know `x=.9`/],
  ]
  for (const [line, expected] of cases)
    assert.ok(
      errors(line).some((e) => expected.test(e)),
      line + '\n' + errors(line).join('\n'),
    )
  // One mistake never hides the other letters.
  assert.deepEqual(letters(base + 'h: n.bwo').keys, ['n', 'o'])
})

test('the JavaScript tools reject options they do not know', () => {
  const cap = { reach: 40, lip: 20, rise: 40 }
  assert.throws(
    () => stem([0, 0], [0, 500], 80, { topp: cap }),
    /unknown option `topp` for stem\(\), did you mean `top`/,
  )
  assert.throws(() => stem([0, 0], [0, 500], 80, { top: { ...cap, tensoin: 0.5 } }), /did you mean `tension`/)
  assert.throws(() => fitSpacing(letters(base).raw, { minimun: 20 }), /did you mean `minimum`/)
  assert.throws(() => letters(base, { stile: 'Bold' }), /did you mean `style`/)
  const f = family('Slip')
  f.glyph('n', () => glyph(300, rect(0, {}.width, 10, 10)))
  assert.throws(() => f.get('n'), /^Error: n → .*missing or misspelled/)
})

test('optical rules act where they match, and stated weights stay as written', () => {
  const L = (extra) =>
    letters(`thick 100 thin 100\n${extra}\na: p=50,0 50,500\nb: p=50,0,80 50,500,80\nc: p=0,50 400,50`).font
  const width = (f, k) => Math.round(f.get(k).bounds.right - f.get(k).bounds.left)
  assert.equal(width(L('rule vertical w=.9'), 'a'), 90)
  assert.equal(width(L('rule vertical w=.9'), 'b'), 80)
  assert.equal(width(L('rule vertical w=.9 letters=c'), 'a'), 100)
  const tall = L('rule horizontal w=.8').get('c').bounds
  assert.equal(Math.round(tall.top - tall.bottom), 80)
  const own = letters('thick 100 thin 100\na: p=50,0 50,500', { adjust: ({ y }) => 1 - y / 5000 }).font.get('a')
    .layers[0]
  const spread = (y) => own.bounds.right - own.bounds.left - y
  assert.ok(spread(0) > 95)
})

test('a rule can push round shapes past the line they rest on', () => {
  const b = letters(
    'x 500 thick 60 thin 60\nrule round past=9\na: r=240,470@W 60,250@S 240,30@E 420,250@N loop',
  ).font.get('a').bounds
  assert.ok(Math.abs(b.top - 509) < 1 && Math.abs(b.bottom + 9) < 1)
})

test('intended quirks stay visible, need a reason and never excuse an error', () => {
  const kink = 'M0 0 L200 0 L400 55 L400 300 L0 300 Z'
  const src = (line) => `${line}\na: s=path ${kink}\nb: s=path ${kink}`
  const list = (line) => letters(src(line)).review()
  assert.equal(list('').findings.filter((h) => h.severity === 'warning').length, 2)
  const some = list('intend tangent_break a: the foot is bent on purpose')
  assert.equal(some.ok, false)
  assert.equal(some.findings.find((h) => h.key === 'a').severity, 'note')
  assert.match(some.findings.find((h) => h.key === 'a').detail, /bent on purpose/)
  assert.equal(list('intend tangent_break ab: the foot is bent on purpose').ok, true)
  assert.ok(list('intend curve_step a: not here at all').findings.some((h) => h.rule === 'unused_intent'))
  const f = family('E')
  f.glyph('a', () => glyph(0.0001 + 300, weld(rect(0, 0, 100, 100)), rect(150, 0, 100, 0.005)))
  assert.throws(
    () => reviewer({ ops, strict: true, intended: [{ rule: 'x', keys: 'a', reason: '' }] }),
    /Give the reason/,
  )
  const issue = reviewer({
    ops,
    strict: true,
    intended: [{ rule: 'zero_segment', keys: 'a', reason: 'trying to hide it' }],
  })(f)
  assert.equal(issue.ok, false)
})

test('only changed letters are drawn again, and a cached face is identical', (t) => {
  const dir = folder(t),
    src = base + 'h: n; post 500>740\nk: p=40,0 40,700\n'
  run(['draw', dir, 'main'], src)
  const first = letters(dir),
    again = letters(dir)
  assert.equal(again.report.reused, 4)
  const lines = (f) =>
    f.keys.map((k) =>
      f
        .get(k)
        .layers.map((s) => s.d)
        .join(),
    )
  assert.deepEqual(lines(first.font), lines(letters(src).font))
  assert.deepEqual(lines(again.font), lines(first.font))
  writeFileSync(join(dir, 'main.letters'), src.replace('390,0', '395,0'))
  assert.equal(letters(dir).report.reused, 2)
})

test('several people can draw one face, and the newest drawing of a letter wins', async (t) => {
  const dir = folder(t)
  assert.equal(run(['draw', dir, 'main', 'non'], base).status, 0)
  const go = (part, text) =>
    new Promise((done) => {
      const p = spawn(process.execPath, ['runery.mjs', 'draw', dir, part])
      p.on('exit', done)
      p.stdin.end(text)
    })
  await Promise.all([
    go('one', 'h: n; post 500>740\n'),
    go('two', 'l: n.post 500>740\n'),
    go('three', 'i: n.post\n'),
  ])
  assert.deepEqual(letters(dir).keys.toSorted(), ['h', 'i', 'l', 'n', 'o'])
  run(['draw', dir, 'fixes'], 'l: n.post 500>720\ngap 70\n')
  assert.equal(Math.round(letters(dir).font.get('l').bounds.top), 720)
  assert.ok(!readFileSync(join(dir, 'two.letters'), 'utf8').includes('l:'))
  assert.equal(letters(dir).settings.gap, 70)
  assert.equal(letters(dir).settings.thick, 90)
  assert.ok(!existsSync(join(dir, '.lock')))
  assert.match(run(['wait', dir, 'no']).out, /post=/)
  const sheet = run(['sheet', dir, 'hill'])
  // Letters outside the words asked for aren't missing. The whole sheet still lists them.
  assert.doesNotMatch(sheet.out, /Not drawn|Still to draw/)
  assert.match(run(['sheet', dir]).out, /Not drawn yet, if you want them: A B/)
  assert.ok(readdirSync(dir).includes('sheet.png'))
})

test('drawing the same lines again changes nothing', (t) => {
  const dir = folder(t),
    file = join(dir, 'main.letters'),
    read = () => readFileSync(file, 'utf8'),
    ink = (style) => JSON.stringify(letters(dir, { style }).raw.get('o').layers[0].contours),
    source = `# Pen
${base}rule round vertical w=1.05 past=10
rule horizontal letters=no w=.92
intend tangent_break n: the arch leaves the post
style Bold thick=150 thin=70
`
  run(['draw', dir, 'main'], source)
  const first = read(),
    outline = ink(),
    bold = ink('Bold')
  assert.ok(outline)
  for (let i = 0; i < 2; i++) run(['draw', dir, 'main'], source)
  assert.equal(read(), first)
  assert.equal(ink(), outline)

  // A new value replaces the old one, from any file and in any word order.
  run(['draw', dir, 'fixes'], 'rule vertical round w=1.1\nstyle Bold thick=160 thin=80\n')
  assert.match(read(), /^rule round vertical past=10$/m)
  assert.doesNotMatch(read(), /1\.05|style Bold/)
  assert.match(read(), /^rule horizontal letters=no w=\.92$/m)
  assert.match(read(), /^intend tangent_break n:/m)
  assert.notEqual(ink('Bold'), bold)
  // Rules that match other strokes, and two sent together, are all kept.
  run(['draw', dir, 'fixes'], 'rule round w=1.02\nrule round w=1.03\n')
  assert.equal(readFileSync(join(dir, 'fixes.letters'), 'utf8').match(/^rule /gm).length, 3)
})

test('one cause is reported once, with every letter it touches', (t) => {
  const dir = folder(t)
  const { out } = run(['draw', dir, 'main'], 'n: foot=path M0 0 L200 0 L400 55 L400 300 L0 300 Z\nh: n\nm: n\n')
  assert.equal(out.match(/tangent_break/g).length, 1)
  assert.match(out, /n\.foot .*also h m/)
  assert.match(out, /rerun checks before screenshots/)
  const sheet = JSON.parse(run(['sheet', dir, '--json']).out)
  assert.equal(sheet.ok, false)
  assert.match(sheet.guidance, /rerun checks before screenshots/)
  const clean = JSON.parse(run(['draw', dir, 'main', '--json'], 'n: post(0,$x)\n').out)
  assert.equal(clean.ok, true)
  assert.deepEqual(clean.groups, [])
  assert.equal(clean.guidance, undefined)
})

test('letter folders work with the ordinary commands', (t) => {
  const dir = folder(t)
  run(['draw', dir, 'main'], base)
  assert.match(run(['check', dir]).out, /PASS|BLOCKED/)
  assert.equal(run(['look', dir, 'noon', '--out', dir + '.png']).status, 0)
  writeFileSync(join(dir, 'bad.letters'), 'h: n.bwo\n')
  const r = run(['check', dir])
  assert.equal(r.status, 1)
  assert.match(r.out, /did you mean `bow`[\s\S]*BLOCKED/)
  assert.match(run(['font', dir, '--out', dir + '.otf']).err, /Fix these first/)
})

test('a stray crumb of ink is reported with the piece that left it', () => {
  const L = letters(
    'thick 90\nx.a: stem=100,0 100,700; crumb=fill 300,300 304,300 304,304 300,304\nx.b: stem=100,0 100,700; dot=fill 300,300 340,300 340,340 300,340\n',
  )
  const hits = L.review().findings.filter((h) => h.rule === 'stray_piece')
  assert.deepEqual(
    hits.map((h) => h.key),
    ['x.a'],
  )
  assert.equal(L.origin('x.a', hits[0].at).from, 'x.a.crumb')
})

test('an ending drawn once fits every stroke, at any angle and weight', () => {
  const L = letters(`thick 90 thin 60
_foot: slab=fill -90,0 90,0 90,24 -90,24
ends _foot
x.a: stem=100,0 100,700
x.b: arm=0,100 500,400 t=60
x.c: stem=100,0 100,700; bare=300,0 300,700 s=cut e=cut
`)
  assert.deepEqual(L.errors, [])
  const [a, b, c] = ['x.a', 'x.b', 'x.c'].map((k) => L.raw.get(k).layers[0])
  // The slab is twice the stem, and scales with a lighter stroke.
  assert.ok(Math.abs(a.bounds.right - a.bounds.left - 180) < 1)
  assert.ok(Math.abs(a.bounds.bottom) < 1 && Math.abs(a.bounds.top - 700) < 1)
  assert.equal(b.contours.length, 1)
  assert.ok(area(b.contours[0]) !== 0 && c.contours.length === 2)
  const redrawn = letters(
    'thick 90\n_foot: slab=fill -120,0 120,0 120,24 -120,24\nends _foot\nx.a: stem=100,0 100,700\n',
  )
  const wide = redrawn.raw.get('x.a').layers[0].bounds
  assert.ok(Math.abs(wide.right - wide.left - 240) < 1)
})
