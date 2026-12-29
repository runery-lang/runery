import assert from 'node:assert/strict'
import { test } from 'node:test'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync, rmSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { letters } from '../compose/letters.mjs'

const staticDesign = 'examples/opentype.mjs',
  variableDesign = 'examples/variable.mjs'
function temp(t) {
  const dir = mkdtempSync(join(tmpdir(), 'Runery commands '))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return (name) => join(dir, name)
}
function run(status, ...args) {
  const result = spawnSync(process.execPath, ['runery.mjs', ...args, '--json'], { encoding: 'utf8' })
  assert.equal(result.status, status, result.stderr + result.stdout.slice(0, 200))
  return JSON.parse(result.stdout || result.stderr)
}

test('shape CLI reports final OpenType glyphs, clusters and placement with optional SVG', (t) => {
  const out = temp(t)
  const joined = run(0, 'shape', staticDesign, 'office', '--out', out('joined.svg'), '--strict')
  assert.deepEqual(joined.glyphs, ['o', 'f_f_i', 'c', 'e'])
  assert.deepEqual(joined.clusters, [0, 1, 4, 5])
  assert.equal(
    joined.advance,
    joined.advances.reduce((a, b) => a + b),
  )
  const svg = readFileSync(out('joined.svg'), 'utf8')
  assert.match(svg, /data-glyph="f_f_i" data-cluster="1"/)
  const separate = run(
    0,
    'shape',
    staticDesign,
    'office',
    '--features',
    'liga=0',
    '--features',
    'ss01=1',
    '--language',
    'en',
    '--script',
    'Latn',
    '--direction',
    'ltr',
    '--out',
    out('separate.json'),
  )
  assert.deepEqual(separate.glyphs, ['o', 'f', 'f', 'i.ss01', 'c', 'e'])
  assert.deepEqual(JSON.parse(readFileSync(out('separate.json'))), separate)
  assert.deepEqual(run(0, 'shape', staticDesign, 'fée', '--set', 'stem=112').glyphs, [
    'f',
    'e',
    'acutecomb',
    'e',
  ])
  assert.match(
    run(2, 'shape', staticDesign, 'office', '--features', 'xxxx=1', '--out', out('joined.svg')).error,
    /missing feature/,
  )
  assert.equal(readFileSync(out('joined.svg'), 'utf8'), svg)
})

test('shape CLI compiles a variable design and measures the requested location', (t) => {
  const out = temp(t)
  const result = run(0, 'shape', variableDesign, 'HOTO', '--at', 'wght=640,wdth=96', '--out', out('word.svg'))
  assert.deepEqual(result.glyphs, [...'HOTO'])
  assert.match(readFileSync(out('word.svg'), 'utf8'), /Signal \/ HOTO/)
  const wide = run(0, 'shape', variableDesign, 'HOTO', '--at', 'wght=640,wdth=122')
  assert.ok(wide.advance > result.advance)
})

test('shape flags diagnose unknown options and distinguish controls from variable axes', () => {
  for (const [args, why] of [
    [['shape', staticDesign], /sample/],
    [['shape', staticDesign, 'office', '--features', 'liga=0.5'], /feature value/],
    [['shape', staticDesign, 'office', '--features', 'liga=1,liga=0'], /Repeated/],
    [['shape', staticDesign, 'office', '--at', 'wght=420'], /variable design/],
    [['shape', variableDesign, 'HOTO', '--set', 'wght=420'], /--at/],
    [['shape', staticDesign, 'office', '--at', 'wght=oops'], /--at wght/],
    [['svg', staticDesign, 'office', '--features', 'liga=0'], /with shape/],
    [['svg', variableDesign, 'HOTO'], /variable design/],
    [['shape', staticDesign, 'office', '--out', 'test.otf'], /proof.svg/],
  ])
    assert.match(run(2, ...args).error, why)
})

test('a missing CSS or report directory is diagnosed before an old font is replaced', (t) => {
  const out = temp(t)
  writeFileSync(out('old.woff2'), 'old')
  mkdirSync(out('in-use.css'))
  const target = ['--out', out('old.woff2')]
  assert.match(
    run(2, 'font', staticDesign, ...target, '--css', out('missing/styles.css')).error,
    /output directory/,
  )
  assert.match(
    run(2, 'variable', variableDesign, ...target, '--css', out('in-use.css')).error,
    /file destination/,
  )
  assert.match(
    run(2, 'generate', staticDesign, ...target, '--report', out('missing/report.json')).error,
    /output directory/,
  )
  assert.equal(readFileSync(out('old.woff2'), 'utf8'), 'old')
})

test('strict proof distinguishes sample coverage from source review and preserves diagnostics', (t) => {
  const out = temp(t)
  const name = 'examples/portico.mjs'
  const missing = run(1, 'proof', name, '2026', '--out', out('missing.html'), '--strict')
  assert.equal(missing.ok, false)
  assert.equal(missing.reviewOk, true)
  assert.equal(missing.sampleComplete, false)
  assert.deepEqual(missing.missingKeys, ['2', '0', '6'])
  assert.match(readFileSync(out('missing.html'), 'utf8'), /runery-proof/)
  const advisory = run(0, 'proof', name, 'I\u0301', '--out', out('advisory.html'))
  assert.deepEqual(advisory.missingKeys, ['\u0301'])
  assert.equal(advisory.ok, true)
  assert.equal(advisory.sampleComplete, false)
  const blocked = run(1, 'proof', 'examples/neon-before.mjs', 'NÉON', '--strict', '--out', out('failure.html'))
  assert.equal(blocked.reviewOk, false)
  assert.equal(blocked.sampleComplete, true)
  assert.ok(blocked.findings.some((f) => f.key === 'N' && f.rule === 'diagonal_weight'))
  assert.equal(blocked.sources.N.owner, 'sign')
})

test('a strict SVG export checks the entire design before replacing a file', (t) => {
  const out = temp(t)
  const file = out('stroke.svg')
  writeFileSync(file, 'original')
  const fail = run(1, 'svg', 'examples/neon-before.mjs', 'O', '--out', file, '--strict')
  assert.equal(fail.ok, false)
  assert.equal(fail.findings[0].rule, 'diagonal_weight')
  assert.equal(readFileSync(file, 'utf8'), 'original')
  assert.ok(run(0, 'svg', 'examples/neon.mjs', 'NÉON', '--out', file, '--strict').ok)
  assert.match(readFileSync(file, 'utf8'), /^<svg /)
  assert.match(run(0, 'svg', 'examples/neon.mjs', 'NÉON').svg, /^<svg /)
})

test('compare source modules before a second import mutates the original instance', (t) => {
  const out = temp(t)
  writeFileSync(
    out('a.mjs'),
    'export { default } from ' + JSON.stringify(new URL('../examples/portico.mjs', import.meta.url).href),
  )
  writeFileSync(
    out('b.mjs'),
    "import design from './a.mjs'\nimport {glyph,rect} from " +
      JSON.stringify(import.meta.resolve('runery-lang')) +
      "\ndesign.font.redraw('I',()=>glyph(262,rect(81,0,100,700)))\nexport default design",
  )
  const change = run(0, 'diff', out('b.mjs'), '--against', out('a.mjs'))
  assert.deepEqual(
    change.glyphs.map((d) => d.key),
    ['I'],
  )
  assert.deepEqual(change.before, change.after)
  const mixed = run(0, 'diff', out('b.mjs'), '--against', out('a.mjs'), '--set', 'reach=78')
  assert.deepEqual(
    mixed.glyphs.map((d) => d.key),
    ['H', 'I'],
  )
  const proof = run(0, 'proof', out('b.mjs'), 'OHIO', '--against', out('a.mjs'), '--out', out('proof.html'))
  assert.ok(proof.ok)
  const data = JSON.parse(
    readFileSync(out('proof.html'), 'utf8').match(/<script[^>]+id="drawing-data"[^>]*>(.*?)<\/script>/s)[1],
  )
  const i = (side) => side.drawings.find((d) => d.key === 'I')
  assert.notDeepEqual(i(data.before).layers, i(data.after).layers)
  assert.deepEqual(data.before.preset.values, data.after.preset.values)
  const delta = run(0, 'diff', 'examples/neon.mjs', '--against', 'examples/neon-before.mjs')
  assert.deepEqual(
    delta.glyphs.map((d) => d.key),
    ['N'],
  )
  assert.deepEqual(delta.pairs, [])
  assert.match(run(2, 'check', out('b.mjs'), '--against', out('a.mjs')).error, /proof or diff/)
})

test('a model can discover commands and accepted options without opening a program', () => {
  const catalog = run(0, '--help')
  assert.ok(Object.keys(catalog.commands).length >= 24)
  for (const cmd of Object.values(catalog.commands)) {
    for (const opt of cmd.options) assert.ok(catalog.options[opt], opt)
    assert.ok(cmd.examples.length)
  }
  const shape = run(0, 'shape', '/unopened.mjs', '--help')
  assert.deepEqual(shape, run(0, 'help', 'shape'))
  assert.deepEqual(Object.keys(shape.commands), ['shape'])
  assert.equal(shape.options.features.value, 'liga=0,ss01=1')
  assert.equal(shape.options.proposals, undefined)
  assert.equal(run(0, '--version').version, catalog.version)
  assert.match(run(2, 'help', 'shappe').error, /Unknown command/)
  assert.match(run(2, 'info', '/unopened.mjs', 'typo').error, /Unexpected argument typo/)
  assert.match(run(2, 'brief', '/unopened.mjs', '--lock', 'stem').error, /--schema/)
  assert.match(run(2, 'info', 'examples/portico.mjs', '--strict').error, /Unexpected --strict/)
})

test('init still starts blank without selecting a foundation', (t) => {
  const out = temp(t)
  const made = run(0, 'init', out('mine'))
  assert.equal(made.letters, 0)
  assert.deepEqual(letters(readFileSync(join(out('mine'), 'settings.letters'), 'utf8')).keys, [])
  assert.match(run(2, 'init', out('mine')).error, /already exists/)
  run(0, 'init', out('type.mjs'))
  const program = readFileSync(out('type.mjs'), 'utf8')
  assert.doesNotMatch(program, /^\s*font\.(letter|glyph|group)/m)
  assert.match(run(2, 'init', out('type.mjs')).error, /already exists/)
  assert.equal(readFileSync(out('type.mjs'), 'utf8'), program)
  assert.match(run(2, 'init', out('x'), '--template', 'latin').error, /--template/)
  for (const guide of [
    'README.md',
    'llms.txt',
    'docs/start.md',
    'docs/author.md',
    'docs/agents.md',
    'docs/latin.md',
    'apps/workshop/agent.md',
    'apps/workshop/readme.md',
  ])
    assert.doesNotMatch(readFileSync(guide, 'utf8'), /--template|starter\.mjs/, guide)
})
