import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, writeFileSync, existsSync, rmSync, mkdirSync, readdirSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { family, rect, oval, glyph, punch, range } from 'runery-lang'
import { compile, writeFont, shape } from 'runery-lang/export'
import { writeUFO, readUFO } from 'runery-lang/ufo'
import { webfont, fontFace, saveFont } from 'runery-lang/web'
import { compileVariable, axis } from 'runery-lang/variable'
import { python } from '../scripts/compiler.mjs'

const fixture = () => {
  const font = family('Studio Works', {})
    .letter('O', () =>
      glyph(600, punch(oval(300, 350, 260, 360), oval(300, 350, 180, 300))).anchor('top', 300, 730),
    )
    .letter('I', () => rect(40, 0, 80, 700), 40)
    .letter('I.alt', () => [rect(0, 0, 100, 700), rect(-35, 0, 170, 24)], 40)
    .letter(' ', () => glyph(217))
    .kern('I', 'O', -7.5)
    .kern('O', 'I.alt', -9)
  return {
    font,
    options: {
      strict: true,
      opentype: {
        metadata: {
          family: 'Studio Works',
          style: 'Book',
          weight: 450,
          designer: 'A. Designer',
          capHeight: 700,
        },
        glyphs: { O: { unicode: ['O', 'Ο'] }, 'I.alt': { name: 'I.ss01' } },
        features: { ss01: [{ from: 'I', to: 'I.alt' }] },
      },
    },
  }
}
const scratch = (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'runery-exchange-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return dir
}
test('UFO reopens with exact cubic contours, glyph names, Unicode aliases, blank, anchors, features and fractional pairs', (t) => {
  const path = join(scratch(t), 'Studio.ufo')
  const { font, options } = fixture()
  const saved = writeUFO(path, font, options)
  assert.equal(saved.maxPointChange, 0)
  assert.match(readFileSync(join(path, 'metainfo.plist'), 'utf8'), /<integer>3<\/integer>/)
  assert.match(readFileSync(join(path, 'features.fea'), 'utf8'), /feature ss01/)
  const imported = readUFO(path)
  assert.deepEqual(imported.warnings, [])
  assert.deepEqual(imported.font.keys, font.keys)
  assert.deepEqual(imported.font.get('O').get('top'), [300, 730])
  assert.equal(imported.font.get('O').layers[0].contours.length, 2)
  assert.equal(imported.font.get(' ').advance, 217)
  assert.equal(imported.font.pair('I', 'O'), -7.5)
  assert.equal(imported.opentype.metadata.designer, 'A. Designer')
  assert.equal(imported.opentype.glyphs['I.alt'].name, 'I.ss01')
  const compiled = compile(imported.font, { opentype: imported.opentype, strict: true })
  assert.deepEqual(shape(compiled, 'ΟI', { features: { ss01: true } }).glyphs, ['O', 'I.alt'])
  assert.throws(() => writeUFO(path, font), /already exists/)
  assert.equal(readUFO(path).font.pair('I', 'O'), -7.5)
  writeFileSync(join(path, 'features.fea'), '# Edited in the GUI\n')
  const edited = readUFO(path)
  assert.equal(edited.opentype.features, undefined)
  assert.match(edited.features, /Edited/)
  assert.match(edited.warnings.join(' '), /External feature/)
})
test('editor round trip incorporates actual changed contours instead of restoring a cached design', (t) => {
  const path = join(scratch(t), 'Proof.ufo')
  const { font, options } = fixture()
  writeUFO(path, font, options)
  const run = spawnSync(
    python,
    [
      '-c',
      `from fontTools.ufoLib import UFOReader, UFOWriter
from types import SimpleNamespace
import sys
path=sys.argv[1]
with UFOReader(path) as reader:
    data=SimpleNamespace()
    reader.getGlyphSet().readGlyph("I",data)
data.width=301
def draw(pen):
    pen.beginPath()
    for pt in [(11,0),(11,500),(91,500),(91,0)]:
        pen.addPoint(pt,segmentType="line")
    pen.endPath()
with UFOWriter(path,formatVersion=3) as writer:
    glyphs=writer.getGlyphSet()
    glyphs.writeGlyph("I", data, draw)
    glyphs.writeContents()
    writer.writeLayerContents()
`,
      path,
    ],
    { encoding: 'utf8' },
  )
  assert.equal(run.status, 0, run.stderr)
  const imported = readUFO(path).font
  assert.equal(imported.get('I').advance, 301)
  assert.equal(imported.get('I').bounds.top, 500)
  assert.equal(imported.get('I').bounds.left, 11)
})
test('UFO output remains absent after rejected mappings, intent or invalid features', (t) => {
  const dir = scratch(t)
  const path = join(dir, 'Bad.ufo')
  const { font } = fixture()
  assert.throws(() => writeUFO(path, font, { opentype: { glyphs: { O: { unicode: 'I' } } } }), /Duplicate/)
  assert.throws(() => writeUFO(path, font, { policy: { expect: { O: { counters: 7 } } } }), /counter_count/)
  assert.throws(
    () => writeUFO(path, font, { opentype: { features: { liga: [{ from: ['O', 'I'], to: 'missing' }] } } }),
    /missing/,
  )
  assert.equal(existsSync(path), false)
  assert.deepEqual(readdirSync(dir), [])
})
test('web output is deterministic, decoded GSUB, GPOS and CFF tables are unchanged and CSS strings are escaped', (t) => {
  const { font, options } = fixture()
  const compiled = compile(font, options)
  const dir = scratch(t)
  for (const format of ['woff', 'woff2']) {
    const out = join(dir, 'Play #1.' + format)
    const { bytes, web } = webfont(compiled, format)
    assert.equal(bytes.toString('ascii', 0, 4), format === 'woff2' ? 'wOF2' : 'wOFF')
    assert.ok(web.tables.includes('GSUB') && web.tables.includes('GPOS') && web.tables.includes('CFF '))
    assert.equal(web.originalBytes, compiled.bytes.length)
    assert.equal(web.bytes, bytes.length)
    const report = writeFont(out, font, options)
    assert.deepEqual(bytes, readFileSync(out))
    assert.match(report.web.css, /Play%20%231/)
    assert.match(report.web.css, /font-weight: 450;/)
    assert.doesNotMatch(fontFace(web, '</style>\n', { family: '\"</style>' }), /<\/style>/)
    assert.throws(() => fontFace(web, 'a', { display: 'x' }), /display/)
    assert.throws(() => writeFont(out, font, { opentype: { metadata: { weight: 1234 } } }), /weight/)
    assert.deepEqual(bytes, readFileSync(out))
  }
  assert.throws(() => webfont(compiled, 'woff3'), /woff2/)
  const wrong = { ...compiled, bytes: Buffer.from(compiled.bytes) }
  wrong.bytes[wrong.bytes.length - 1] ^= 1
  for (const ext of ['otf', 'woff2', 'woff']) {
    const path = join(dir, 'old.' + ext)
    writeFileSync(path, 'original')
    assert.throws(() => saveFont(path, wrong), /verification report/)
    assert.equal(readFileSync(path, 'utf8'), 'original')
  }
  assert.throws(
    () => fontFace({ format: 'woff2', family: 'Face' }, 'x.woff2', { falback: 'x.woff' }),
    /falback/,
  )
  assert.throws(() => webfont({ bytes: Buffer.from('nope') }), /Web font verification failed/)
})
test('web compression preserves variable data and exposes CSS weight and width ranges', () => {
  const source = compileVariable({
    axes: [axis('wght', 200, 400, 800), axis('wdth', 80, 100, 130)],
    draw: ({ wght, wdth }) => family('Web', {}).letter('I', () => rect(0, 0, wght * 0.1, 700), wdth / 2),
  })
  const { web } = webfont(source)
  assert.ok(web.tables.includes('CFF2') && web.tables.includes('fvar'))
  const css = fontFace(web, 'web.woff2', { fallback: 'web.woff' })
  assert.match(css, /font-weight: 200 800;/)
  assert.match(css, /font-stretch: 80% 130%;/)
  assert.match(css, /format\("woff"\)/)
})
test('CLI computes a stylesheet-relative URL and rejects unsupported combinations', (t) => {
  const dir = scratch(t)
  mkdirSync(join(dir, 'fonts'))
  const dest = join(dir, 'fonts', 'Source #1.woff2')
  const style = join(dir, 'index.css')
  const call = (...args) =>
    spawnSync(
      process.execPath,
      ['runery.mjs', 'font', 'examples/portico.mjs', '--strict', '--css', style, '--out', ...args],
      { encoding: 'utf8' },
    )
  assert.equal(call(dest).status, 0)
  assert.match(readFileSync(style, 'utf8'), /fonts\/Source%20%231\.woff2/)
  assert.equal(call(join(dir, 'other.otf')).status, 2)
  assert.equal(existsSync(join(dir, 'other.otf')), false)
})

test('UFO honors standard embedding bit positions and edits before private round-trip metadata', (t) => {
  const { font } = fixture()
  const path = join(scratch(t), 'Editor.ufo')
  writeUFO(path, font, { opentype: { metadata: { embedding: 'restricted' } } })
  const update = (old, bits) => {
    const r = spawnSync(
      python,
      [
        '-c',
        `import json,plistlib,sys
p=sys.argv[1]
with open(p,'rb') as f:
    m=plistlib.load(f)
assert m['openTypeOS2Type']==json.loads(sys.argv[2])
m['openTypeOS2Type']=json.loads(sys.argv[3])
with open(p,'wb') as f:
    plistlib.dump(m,f)
`,
        join(path, 'fontinfo.plist'),
        JSON.stringify(old),
        JSON.stringify(bits),
      ],
      { encoding: 'utf8' },
    )
    assert.equal(r.status, 0, r.stderr)
  }
  const embedding = () => readUFO(path).opentype.metadata.embedding
  assert.equal(embedding(), 'restricted')
  update([1], [2])
  assert.equal(embedding(), 'preview')
  update([2], [3])
  assert.equal(embedding(), 'editable')
  update([3], [])
  assert.equal(embedding(), 'installable')
  update([], [2, 8])
  assert.throws(embedding, /openTypeOS2Type/)
})
