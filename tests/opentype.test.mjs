import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { family, glyph, rect, contracts } from 'runery-lang'
import { compile, writeFont, shape, proofSVG, ExportError } from 'runery-lang/export'
import { saveFont } from 'runery-lang/web'
import first from '../examples/first.mjs'
import { compile as historical } from '../scripts/export.mjs'
import { python } from '../scripts/compiler.mjs'

// Exact rectangular specimens isolate GSUB and GPOS from contour fitting.
function fixture() {
  const f = family('Runery Épreuve', {})
  for (const [i, key] of ['a', 'a.ss01', 'a.ss02', 'f', 'i', 'i.alt', '🚀', 'by', 'from'].entries())
    f.glyph(key, () => glyph(300 + i * 10, rect(20, 0, 100 + i * 10, 500)).anchor('top', 100 + i * 5, 530))
  f.glyph('f_i', () =>
    glyph(590, rect(20, 0, 400, 550))
      .anchor('top_1', 140, 570)
      .anchor('top_2', 430, 570),
  )
  f.glyph('acutecomb', () =>
    glyph(0, rect(-50, 0, 100, 75))
      .anchor('_top', 0, 0)
      .anchor('top', 0, 105),
  )
  f.glyph('tildecomb', () =>
    glyph(0, rect(-40, 0, 80, 55))
      .anchor('_top', 20, -15)
      .anchor('top', 20, 90),
  )
  f.glyph('space', () => glyph(200))
  f.kern('a', 'a', -20).kern('a.ss01', 'a.ss01', -30).kern('f', 'i', -10).kern('f_i', 'a', -25)
  const opentype = {
    metadata: {
      family: 'Épreuve',
      style: 'Bold Italic',
      italicAngle: -11,
      version: 1.27,
      vendorID: 'RUNY',
      designer: 'Élan',
      license: 'Example only',
      ascender: 800,
      descender: -200,
    },
    glyphs: {
      acutecomb: { unicode: 0x301 },
      tildecomb: { unicode: '\u0303' },
      space: { unicode: [' ', '\u00a0'] },
      '🚀': { name: 'rocket' },
      f_i: { unicode: null },
    },
    features: {
      liga: [{ from: ['f', 'i'], to: 'f_i', ignoreMarks: true }],
      ss01: [{ from: 'a', to: 'a.ss01' }],
      salt: [{ from: 'a', alternates: ['a.ss01', 'a.ss02'] }],
      calt: [{ from: 'i', before: ['a'], to: 'i.alt' }],
      dlig: [{ from: ['a', 'f'], to: 'by' }],
      ccmp: [{ from: 'from', to: ['f', 'a'] }],
    },
    marks: ['top'],
  }
  return { f, opentype }
}

function tables(bytes) {
  const result = spawnSync(
    python,
    [
      '-B',
      '-c',
      `
import io,json,sys
from fontTools.ttLib import TTFont
f=TTFont(io.BytesIO(sys.stdin.buffer.read()), checkChecksums=2)
print(json.dumps(dict(
  names={key:f['name'].getDebugName(key) for key in (1,2,5,6,9,13,16,17)},
  cmap=f.getBestCmap(),glyphs=f.getGlyphOrder(),version=f['head'].fontRevision,
  weight=f['OS/2'].usWeightClass,vendor=f['OS/2'].achVendID,style=f['head'].macStyle,
  angle=f['post'].italicAngle,ascent=f['hhea'].ascent,descent=f['hhea'].descent,
  tables=list(f.keys())
)))
`,
    ],
    { input: bytes, encoding: 'utf8' },
  )
  assert.equal(result.status, 0, result.stderr)
  return JSON.parse(result.stdout)
}

test('public exports preserve the family name while historical builds retain the recorded bytes', () => {
  const old = historical(first.font, { strict: true, policy: first.policy })
  assert.equal(old.verification.sha256, 'c572f153c1281ecc6c448c3d846dc6967527c807dd64b83ae535d92439ad4cc6')
  const result = compile(first.font, { strict: true, policy: first.policy })
  assert.equal(result.verification.opentype.metadata.family, 'First')
  assert.equal(tables(result.bytes).names[1], 'First')
  assert.deepEqual(result.verification.opentype.names, { H: 'H', I: 'I' })
  assert.equal(result.verification.compiled.errors, 0)
  assert.deepEqual(result.bytes, compile(first.font).bytes)
})

test('metadata, cmap aliases, unencoded names and GSUB/GPOS survive serialization', () => {
  const { f, opentype } = fixture()
  const { bytes, verification } = compile(f, { opentype, strict: true })
  const result = verification.opentype
  const file = tables(bytes)
  assert.deepEqual(file.names, {
    1: 'Épreuve',
    2: 'Bold Italic',
    5: 'Version 1.270',
    6: 'Epreuve-BoldItalic',
    9: 'Élan',
    13: 'Example only',
    16: 'Épreuve',
    17: 'Bold Italic',
  })
  assert.ok(Math.abs(file.version - 1.27) < 1 / 65536)
  assert.deepEqual(
    [file.weight, file.vendor, file.style, file.angle, file.ascent, file.descent],
    [700, 'RUNY', 3, -11, 800, -200],
  )
  assert.equal(file.cmap[32], 'space')
  assert.equal(file.cmap[160], 'space')
  assert.equal(file.cmap[0x1f680], 'rocket')
  assert.equal(file.cmap[0x301], 'acutecomb')
  assert.ok(file.glyphs.includes('f_i') && !Object.values(file.cmap).includes('f_i'))
  assert.deepEqual(result.unicode['a.ss01'], [])
  assert.deepEqual(result.unicode.space, [32, 160])
  for (const table of ['GSUB', 'GPOS', 'GDEF', 'CFF ']) assert.ok(file.tables.includes(table))
  assert.equal(verification.pairs, 4)
  assert.equal(result.substitutions, 7)
  assert.equal(result.markChecks, 13)
  assert.deepEqual(result.features, ['liga', 'ss01', 'salt', 'calt', 'dlig', 'ccmp', 'mark', 'mkmk', 'kern'])
})

test('real shaping proofs check ligatures, alternates, context, pairs, combining marks and aliases', () => {
  const { f, opentype } = fixture()
  const original = compile(f, { opentype })
  const proofs = [
    { text: 'fi', glyphs: ['f_i'], advance: 590 },
    { text: 'fi', glyphs: ['f', 'i'], features: { liga: false }, advances: [320, 340] },
    { text: 'fia', glyphs: ['f_i', 'a'], advance: 865 },
    { text: 'aa', glyphs: ['a', 'a'], advance: 580 },
    { text: 'aa', glyphs: ['a.ss01', 'a.ss01'], features: { ss01: true }, advance: 590 },
    { text: 'aa', glyphs: ['a.ss02', 'a.ss02'], features: { salt: 2 }, advance: 640 },
    { text: 'ai', glyphs: ['a', 'i.alt'], script: 'Latn', language: 'en' },
    {
      text: 'a\u0301',
      glyphs: ['a', 'acutecomb'],
      offsets: [
        [0, 0],
        [-200, 530],
      ],
    },
    {
      text: 'a\u0301\u0303',
      glyphs: ['a', 'acutecomb', 'tildecomb'],
      offsets: [
        [0, 0],
        [-200, 530],
        [-220, 650],
      ],
    },
    {
      text: 'fi\u0301',
      glyphs: ['f_i', 'acutecomb'],
      offsets: [
        [0, 0],
        [-160, 570],
      ],
    },
    {
      text: 'f\u0301i',
      glyphs: ['f_i', 'acutecomb'],
      offsets: [
        [0, 0],
        [-450, 570],
      ],
    },
    { text: '🚀\u00a0', glyphs: ['🚀', 'space'] },
  ]
  const result = compile(f, { opentype: { ...opentype, proofs }, strict: true })
  assert.deepEqual(result.bytes, original.bytes, 'proof edits alone must preserve the shipped file')
  const runs = result.verification.opentype.proofs
  assert.deepEqual(runs.at(-1).clusters, [0, 1])
  assert.deepEqual(runs[8].clusters, [0, 0, 0])
  assert.deepEqual(runs[7].advances, [300, 0])
  assert.equal(runs.length, proofs.length)
})

test('shaped runs and SVG proofs read the saved outlines, including mark offsets, without redrawing', () => {
  const { f, opentype } = fixture()
  const checked = compile(f, { opentype })
  f.redraw('a', () => {
    throw Error('Source should not be consulted')
  })
  assert.equal(shape(checked, 'aa', { features: { kern: false } }).advance, 600)
  assert.deepEqual(shape(checked, 'fi').glyphs, ['f_i'])
  const svg = proofSVG(checked, 'a\u0301', { paper: 'white', fill: '#abc', padding: 10, title: '<a>&"b"' })
  assert.match(svg, /viewBox="0 0 320 625"/)
  assert.match(svg, /<title>&lt;a&gt;&amp;&quot;b&quot;<\/title>/)
  assert.match(svg, /<path transform="translate\(100 530\)"/)
  assert.equal(svg.match(/<path /g).length, 2)
  assert.match(svg, /data-glyph="acutecomb" data-cluster="0"/)
  assert.doesNotMatch(svg, /<text|script|font-family/)
  assert.throws(() => proofSVG(checked, 'a', { fill: 'red" onload="alert(1)' }), /SVG color/)
  assert.throws(() => shape(checked, 'f', { variations: { wght: 800 } }), /Unknown variation axis/)
  assert.throws(() => shape(checked, 'v'), /\.notdef/)
  const other = { ...checked, bytes: checked.bytes.slice(1) }
  assert.throws(() => shape(other, 'f'), /do not match this verification report/)
})

test('source keys may coincide with JavaScript object properties', () => {
  const f = family('Names', {})
  const keys = ['constructor', 'toString', '__proto__']
  const glyphs = Object.fromEntries(keys.map((key, i) => [key, { unicode: 'ABC'[i] }]))
  for (const key of keys) f.letter(key, () => rect(0, 0, 60, 700), 30)
  const result = compile(f, { strict: true, opentype: { glyphs } })
  assert.deepEqual(shape(result, 'ABC').glyphs, keys)
})

test('a web file and its report produce the same shaped run and ink as the verified desktop font', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'runery-web-proof-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const { f, opentype } = fixture()
  const original = compile(f, { opentype })
  const text = 'afi\u0301a'
  const run = shape(original, text)
  const svg = proofSVG(original, text)
  for (const format of ['woff', 'woff2']) {
    const path = join(dir, 'Study.' + format)
    const verification = saveFont(path, original)
    const web = { bytes: readFileSync(path), verification }
    assert.deepEqual(shape(web, text), run)
    assert.equal(proofSVG(web, text), svg)
    web.bytes[web.bytes.length - 1] ^= 1
    assert.throws(() => shape(web, text), /do not match this verification report/)
  }
})

test('invalid mapping and layout data fail with a field path or offending key', () => {
  const f = family('Test', {})
    .glyph('a', () => glyph(250, rect(10, 0, 100, 500)))
    .glyph('b', () => glyph(250, rect(10, 0, 150, 500)))
  for (const [opentype, error] of [
    [{ metadata: { version: 'one' } }, /metadata.version/],
    [{ metadata: { weight: 1010 } }, /metadata.weight/],
    [{ metadata: { license: '\u0001bogus' } }, /metadata.license/],
    [{ metadata: { vendorId: 'TEST' } }, /vendorId/],
    [{ glyphs: { a: { unicode: 'b' } } }, /Duplicate U\+0062/],
    [{ glyphs: { a: { unicode: '\ud800' } } }, /Unicode scalar/],
    [{ glyphs: { a: { unicode: NaN } } }, /finite numbers/],
    [{ glyphs: { a: { unicode: null }, b: { unicode: null } } }, /No encoded/],
    [{ glyphs: { b: { name: 'a' } } }, /Duplicate glyph name/],
    [{ glyphs: { b: { name: 'a; include(b)' } } }, /must start/],
    [{ glyphs: { c: {} } }, /Unknown glyph key 'c'/],
    [{ marks: ['top'] }, /_top/],
    [{ features: { ligature: [{ from: 'a', to: 'b' }] } }, /four-character/],
    [{ features: { size: [{ from: 'a', to: 'b' }] } }, /optical size/],
    [{ features: { liga: [{ from: 'ab', to: 'b' }] } }, /unknown glyph 'ab'/],
    [
      {
        features: {
          ss01: [
            { from: 'a', to: 'b' },
            { from: 'a', to: 'b' },
          ],
        },
      },
      /duplicates/,
    ],
    [{ proofs: [{ text: 'ab', features: { slat: true } }] }, /missing feature 'slat'/],
    [{ proofs: [{ text: 'ab', advance: 5 }] }, /proofs\[0\].*expected advance 5, got 500/],
  ])
    assert.throws(() => compile(f, { opentype }), error)
  assert.throws(() => compile(f, { policy: false }), /policy object/)
  assert.throws(() => compile(f, { policy: contracts({ defaults: { bodies: 1 } }) }), /font.keys/)
  assert.throws(() => compile(f, { strict: 'true' }), /strict must/)
  assert.throws(() => compile(f, { policy: { strict: null } }), /strict must/)
  assert.throws(() => compile(f, { features: {} }), /Unknown export option.*features/)
  const wide = family('Wide', {}).glyph('A', () => glyph(65535, rect(0, 0, 120, 700)))
  assert.throws(() => compile(wide), /Advance for 'A'.*65535/)
})

test('failed checks preserve prior output and expose machine-readable failures', () => {
  const dir = mkdtempSync(join(tmpdir(), 'runery-otf-'))
  try {
    const path = join(dir, 'immutable.otf')
    writeFileSync(path, 'prior good font')
    assert.throws(
      () => writeFont(path, first.font, { policy: { required: ['missing'] } }),
      (e) =>
        e instanceof ExportError && e.stage === 'source' && e.findings.some((f) => f.rule === 'missing_glyph'),
    )
    assert.throws(
      () => writeFont(path, first.font, { opentype: { proofs: [{ text: 'HI', glyphs: ['H'] }] } }),
      (e) => e instanceof ExportError && e.stage === 'compiler' && e.message.includes('expected glyphs'),
    )
    assert.throws(
      () => writeFont(path, first.font, { policy: { expect: { H: { counters: 2 } } } }),
      (e) =>
        e instanceof ExportError &&
        /first.mjs$/.test(e.origins.H.source.file) &&
        e.origins.H.controls.includes('reach') &&
        Object.hasOwn(e.origins.H.parts, 'post'),
    )
    assert.equal(readFileSync(path, 'utf8'), 'prior good font')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('Arabic joining features are selected by HarfBuzz in a right-to-left run', () => {
  // Deliberately simple test silhouettes. The text engine decides which
  // joining form to use, including visual order and source clusters.
  const f = family('اتصال', {})
  const tags = ['init', 'medi', 'fina', 'isol']
  for (const [i, key] of ['ب', ...tags].entries())
    f.glyph(key, () => glyph(300 + i * 50, rect(10, 0, 50 + i * 5, 700)))
  const features = Object.fromEntries(tags.map((tag) => [tag, [{ from: 'ب', to: tag }]]))
  const proofs = [
    { text: 'ببب', script: 'Arab', direction: 'rtl', language: 'ar', glyphs: ['fina', 'medi', 'init'] },
    { text: 'ب', glyphs: ['isol'] },
  ]
  const built = compile(f, { opentype: { features, proofs } })
  const rtl = built.verification.opentype.proofs[0]
  assert.deepEqual(rtl.clusters, [2, 1, 0])
  assert.deepEqual(rtl.advances, [450, 400, 350])
  assert.equal(tables(built.bytes).names[16], 'اتصال')
})

test('Floe checks all three ffi attachment points and its four design corners', async () => {
  const {
    default: { font, policy, opentype },
  } = await import('../examples/opentype.mjs')
  try {
    const built = compile(font, { policy, strict: true, opentype })
    // Font fallback can happen before a shaper's Unicode normalization.
    assert.equal(tables(built.bytes).cmap[0xe9], 'eacute')
    const composed = shape(built, 'fée')
    const decomposed = shape(built, 'fe\u0301e')
    const plain = shape(built, 'fée', { features: { ccmp: false } })
    assert.deepEqual(plain.glyphs, ['f', 'é', 'e'])
    assert.equal(plain.advance, composed.advance)
    assert.deepEqual(decomposed.glyphs, composed.glyphs)
    assert.deepEqual(decomposed.offsets, composed.offsets)
    assert.equal(decomposed.advance, composed.advance)
    const offsets = ['f\u0301fi', 'ff\u0301i', 'ffi\u0301'].map((text) => shape(built, text).offsets[1])
    assert.deepEqual(offsets, [
      [-539, 737],
      [-259, 775],
      [-49, 775],
    ])
    assert.equal(shape(built, 'life').advance, shape(built, 'life', { features: { ss01: true } }).advance)
    for (const stem of [90, 112])
      for (const lean of [0.08, 0.19]) {
        const { verification } = compile(font.set({ stem, lean }), { policy, strict: true, opentype })
        assert.equal(verification.warnings.length, 0)
        assert.deepEqual(verification.opentype.proofs[0].glyphs, ['o', 'f_f_i', 'c', 'e'])
      }
  } finally {
    font.set({ stem: 102, lean: 0.14 })
  }
})

test('a contextual class matches one neighbor while a flat list matches a sequence', () => {
  const { f } = fixture()
  const built = compile(f, {
    strict: true,
    opentype: {
      features: {
        calt: [
          { from: 'i', before: [['a', 'f']], after: [['a', 'f']], to: 'i.alt' },
          { from: 'a', after: ['f', 'f'], to: 'a.ss01' },
        ],
      },
    },
  })
  for (const word of ['aia', 'aif', 'fia', 'fif'])
    assert.deepEqual(shape(built, word).glyphs, [word[0], 'i.alt', word[2]])
  assert.deepEqual(shape(built, 'aff').glyphs, ['a.ss01', 'f', 'f'])
  assert.deepEqual(shape(built, 'af').glyphs, ['a', 'f'])
})
