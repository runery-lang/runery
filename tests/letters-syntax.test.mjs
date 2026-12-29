import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { spawnSync } from 'node:child_process'
import { letters } from '../compose/letters.mjs'
import { formatLetters } from '../compose/language.mjs'
import { studioModel } from '../compose/studio.mjs'
import { save } from '../scripts/letters.mjs'
import { read } from '../compose/sources.mjs'

function folder(t) {
  const dir = mkdtempSync(join(tmpdir(), 'runery-language-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return dir
}
const build = (source) => letters(source, { cache: false })
const clean = (source) => {
  const d = build(source)
  assert.deepEqual(d.errors, [])
  return d
}

test('first-draft benchmark matches compact geometry, metrics, controls and spacing', () => {
  const run = spawnSync(process.execPath, ['scripts/language-bench.mjs'], { encoding: 'utf8' })
  assert.equal(run.status, 0, run.stdout + run.stderr)
})

test('report one error at the source of a shared typo, across files and CRLF', (t) => {
  const dir = folder(t)
  writeFileSync(join(dir, 'a.letters'), 'I: stick()\r\nJ: stick()\r\n')
  writeFileSync(
    join(dir, 'b.letters'),
    '# Shared post\r\npiece stick(height=cap) {\r\n  post(0, heigth)\r\n}\r\n',
  )
  const d = build(dir)
  assert.equal(d.errors.length, 1)
  assert.match(d.errors[0], /height.*b.letters:3:11.*I, J/)
  assert.deepEqual(d.diagnostics[0].paths, [
    ['I', '_stick'],
    ['J', '_stick'],
  ])
})

test('a half-written block or call leaves neighboring letters available and fails validation', (t) => {
  for (const incomplete of ['J: post(0,', 'J {\n post(0,400)', 'J: post(0, 500deg)']) {
    const d = build('I: post(0,700)\n' + incomplete + '\nL: post(0,500)')
    assert.equal(d.errors.length, 1)
    assert.deepEqual(d.keys, ['I', 'L'])
    assert.equal(d.diagnostics[0].line, 2)
  }
  const dir = folder(t)
  writeFileSync(join(dir, 'a.letters'), 'I: post(0,')
  writeFileSync(join(dir, 'b.letters'), 'let high=550\nL: post(0,high)')
  const d = build(dir)
  assert.deepEqual(d.keys, ['L'])
  assert.match(d.errors[0], /a.letters:1/)
})

test('malformed dimensions, choices, expressions and units remain errors', () => {
  for (const [bad, why] of [
    ['n: arch(spna=350)', /spna.*span/],
    ['n: arch(height=500)', /Missing arch dimension span/],
    ['n: arch(360,span=350)', /Duplicate arch dimension/],
    ['I: post(y1=700,0)', /options/],
    ['I: post(0, 7 00)', /Invalid measurement/],
    ['I: post(0, cap \/ 0)', /Invalid measurement/],
    ['I: post(0, Math.random())', /Unknown measurement/],
    ['join 120@35u,20\nI: post(0,700)', /degrees/],
    ['I: post(0,700,weight=14deg)', /font units/],
    ['piece post() { post(0,700) }\nI: post()', /Reserved/],
    ['control span = 500 range(10,300)\nI: post(0,span)', /span/],
    ['let a = b\nlet b = a\nI: post(0,a)', /circle/],
  ])
    assert.match(build(bad).errors.join('\n'), why, bad)
})

test('warnings distinguish same-source collisions from intentional foundation overrides', () => {
  const d = clean('I: post(0,700)\nU+0049: stem=post(0,600); stem=post(0,500)')
  assert.equal(d.font.get('I').bounds.top, 500)
  assert.deepEqual(
    d.diagnostics.map((d) => d.rule),
    ['duplicate_drawing', 'duplicate_part'],
  )
  const override = clean('foundation geometric\nI: post(0,700)')
  assert.ok(!override.diagnostics.some((d) => d.key === 'I'))
})

test('Studio exposes only declared controls, including decimal steps and live dependencies', () => {
  const text =
    'control size = 600 range(540,710,0.5)\n# let hidden=12\nlet height = size - 20\nI {post(0,height)}'
  const model = studioModel({ text })
  assert.deepEqual(Object.keys(model.schema), ['size'])
  assert.equal(model.schema.size.step, 0.5)
  for (const size of [540, 600.5, 710])
    assert.equal(clean(model.source({ size })).font.get('I').bounds.top, size - 20)
  assert.throws(() => model.preview({ values: { size: 711 } }))
})

test('editing one part preserves its live dimensions and neighboring blocks', async (t) => {
  const dir = folder(t)
  const other = 'J {\n  # leave me alone\n  post(0, cap)\n}'
  writeFileSync(join(dir, 'caps.letters'), 'I {\n  post(0, x)\n}\n' + other + '\n')
  await save(dir, 'new', 'piece stick(high=cap) {\n  ink = post(0, high)\n}\nI {\n stick()\n}')
  assert.equal(readFileSync(join(dir, 'caps.letters'), 'utf8'), other + '\n')
  assert.equal(clean(dir).font.get('I').bounds.top, 700)
  await save(dir, 'new', 'I: stick(high=630)')
  assert.equal(clean(dir).font.get('I').bounds.top, 630)
  await save(dir, 'lower', 'let width = 360\nn {\n stem = post(0, x)\n bow = arch(height=x, span=width)\n}')
  await save(dir, 'edits', 'replace n.bow: with(height = 490)')
  const d = clean(dir)
  assert.equal(d.fields('n.bow').fields.span.source, '$width')
  assert.equal(d.fields('n.bow').fields.height.value, 490)
})

test('formatting is stable and preserves comments, geometry, dependencies and kerning', () => {
  for (const name of ['mono', 'humanist', 'oldstyle']) {
    const original = read('examples/foundations/' + name).text
    const formatted = formatLetters(original)
    assert.equal(formatLetters(formatted), formatted)
    assert.deepEqual(formatted.match(/#.*/g), original.match(/#.*/g))
    const a = clean(original),
      b = clean(formatted)
    assert.deepEqual(a.keys, b.keys)
    for (const key of a.keys) {
      assert.equal(a.outline(key), b.outline(key))
      assert.deepEqual(a.affected([key]), b.affected([key]))
      assert.equal(a.font.get(key).advance, b.font.get(key).advance)
    }
    assert.deepEqual(a.font.pairs, b.font.pairs)
  }
})

test('named references stay attached when unrelated parts move and disappear loudly on rename', () => {
  const src = 'n {\n stem = post(0, x)\n bow = arch(340)\n}\nh: stem=post(0,cap); n.bow'
  const a = clean(src)
  const b = clean(src.replace('stem = post(0, x)\n bow = arch(340)', 'bow = arch(340)\n stem = post(0, x)'))
  assert.equal(a.outline('h'), b.outline('h'))
  const broken = build(src.replace('bow =', 'arc ='))
  assert.match(broken.errors.join(' '), /no part called `bow`/)
  assert.deepEqual(broken.affected(['n']), ['h'])
})

test('editing another glyph does not rewrite controls or comment blocks', async (t) => {
  const dir = folder(t)
  const original =
    'control size = 620 range(500, 700, 0.5) # Main slider\n# private\nlet high = size - 10\nI: post(0,high)\n'
  const file = join(dir, 'a.letters')
  writeFileSync(file, original)
  await save(dir, 'more', 'J: post(0,cap)')
  assert.equal(readFileSync(file, 'utf8'), original)
  assert.equal(clean(dir).font.get('I').bounds.top, 610)
})

test('CLI exposes legal dimension lists and formats without changing the input', (t) => {
  const dir = folder(t)
  const file = join(dir, 'new.letters')
  const src = 'I: post(\n  0,\n  cap\n)\n'
  writeFileSync(file, src)
  function cli(...args) {
    const r = spawnSync(process.execPath, ['runery.mjs', ...args, '--json'], { encoding: 'utf8' })
    assert.equal(r.status, 0, r.stderr)
    return JSON.parse(r.stdout)
  }
  assert.deepEqual(cli('agent', 'post').signatures, [
    ['y0', 'y1'],
    ['x0', 'y0', 'x1', 'y1'],
  ])
  assert.deepEqual(cli('agent', 'parts').signatures.arch, [['span'], ['span', 'height']])
  const result = cli('fmt', file)
  assert.equal(formatLetters(result.formatted), result.formatted)
  assert.equal(clean(result.formatted).outline('I'), clean(src).outline('I'))
  assert.equal(readFileSync(file, 'utf8'), src)
})

test('repeat and explicit pivots follow shared measurements and survive saving', async (t) => {
  const dir = folder(t)
  const src = `let pitch=220
_stem: path M0 0 H(thick) Vx H0 Z
m {
 repeat 2 step pitch { _stem }
 _stem +2*pitch,0
}
u: m rot around pitch,x/2
i: _stem fx=pitch`
  await save(dir, 'demo', src)
  assert.match(read(dir).text, /repeat 2 step pitch/)
  for (const pitch of [220, 260]) {
    const a = clean(src.replace('220', String(pitch)))
    const b = clean(`_stem: path M0 0 H$thick V$x H0 Z
m: _stem; _stem +${pitch},0; _stem +${2 * pitch},0
u: m rot around ${pitch},$(x/2)
i: _stem fx=${pitch}`)
    for (const key of 'mui') assert.equal(a.outline(key), b.outline(key))
  }
  assert.match(build(src.replace('repeat 2', 'repeat 65')).errors.join(' '), /1 to 64/)
})

test('pair corrections replace earlier values and respect clearance', async (t) => {
  const dir = folder(t)
  const src = 'm: post(0,x)\nu: post(0,x)\n'
  await save(dir, 'demo', src + 'kern mu +10')
  await save(dir, 'demo', 'kern mu +20')
  assert.deepEqual(clean(dir).font.pairs, [['m', 'u', 20]])
  assert.throws(() => clean(src + 'kern mu -500').font.pairs, /clearance/)
})

test('outline ports account for slant and draw blocks broken connections', (t) => {
  const d = clean(
    'slant 17\njoin 110@0,44\nI: adv=450; ports both; path Mentry(bottom) Lexit(bottom,450) Lexit(top,450) Lentry(top) Z',
  )
  assert.equal(d.review().summary.connected, 1)
  assert.equal(d.review().summary.errors, 0)
  const run = spawnSync(
    process.execPath,
    ['runery.mjs', 'draw', folder(t), 'demo', '--scratch', '--replace', '--json'],
    { encoding: 'utf8', input: 'join 110@0,44\na: adv=450; ports both; path M-3 88 H453 V148 H-3 Z\n' },
  )
  const result = JSON.parse(run.stdout)
  assert.notEqual(run.status, 0)
  assert.equal(result.saved, false)
  assert.ok(result.groups.some((g) => g.rule === 'section_width' && g.keys.includes('aa')))
})
