import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { family, glyph, rect } from 'runery-lang'
import { compile, ExportError, shape, writeFont } from 'runery-lang/export'
import { axis, compileVariable, inspectVariable, VariableError } from 'runery-lang/variable'
import { webfont } from 'runery-lang/web'
import { readUFO, writeUFO } from 'runery-lang/ufo'
import { python } from '../scripts/compiler.mjs'

// The same cell carries a narrow I, its wider alternate, a space and a
// precomposed letter. The accent stays attached as stroke weight changes.
function draw({ wght = 400 } = {}) {
  const font = family('Radio Mono', { wght })
  const stick = rect(300 - wght / 8, 0, wght / 4, 680)
  const accent = rect(-55, 0, 110, 55)
  font.glyph('I', () => glyph(600, stick).anchor('top', 300, 730))
  font.glyph('I.alt', () => glyph(600, rect(140, 0, 320, 680)).anchor('top', 300, 730))
  font.glyph('Í', () => glyph(600, stick, accent.translate(300, 730)))
  font.glyph(' ', () => glyph(600))
  font.glyph('acutecomb', () => glyph(0, accent).anchor('_top', 0, 0))
  return font
}
const mono = { metadata: { fixedPitch: 600 } }
const opentype = {
  ...mono,
  glyphs: { acutecomb: { unicode: 0x301 } },
  marks: ['top'],
  features: {
    ss01: [{ from: 'I', to: 'I.alt' }],
    ccmp: [{ from: 'Í', to: ['I', 'acutecomb'] }],
  },
  proofs: [
    { text: 'I Í', glyphs: ['I', ' ', 'I', 'acutecomb'], advances: [600, 600, 600, 0] },
    { text: 'II', features: { ss01: true }, glyphs: ['I.alt', 'I.alt'], advance: 1200 },
  ],
}
const variable = {
  axes: [axis('wght', 100, 400, 900)],
  samples: [{ wght: 641.5 }],
  draw,
  opentype,
  strict: true,
}

// Read the shipped container independently of the compiler's verification.
function tables(bytes) {
  const result = spawnSync(
    python,
    [
      '-B',
      '-c',
      `
from io import BytesIO
import json, sys
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.basePen import NullPen
from fontTools.ttLib import TTFont

font = TTFont(BytesIO(sys.stdin.buffer.read()), checkChecksums=2)
order = font.getGlyphOrder()
glyphs = font.getGlyphSet()
os2 = font["OS/2"]
bounds = BoundsPen(glyphs)
glyphs[".notdef"].draw(bounds)
report = {
    "family": font["name"].getBestFamilyName(),
    "legacyFamily": font["name"].getDebugName(1),
    "flavor": font.flavor or "otf",
    "post": font["post"].isFixedPitch,
    "panose": [os2.panose.bFamilyType, os2.panose.bProportion],
    "average": os2.xAvgCharWidth,
    "maximum": font["hhea"].advanceWidthMax,
    "widths": {name: font["hmtx"][name][0] for name in order},
    "box": bounds.bounds,
}
if "CFF " in font:
    cff = font["CFF "].cff.topDictIndex[0]
    report["cff"] = cff.isFixedPitch
    for name in order:
        char = cff.CharStrings[name]
        char.draw(NullPen())
        assert char.width == report["widths"][name], name
else:
    assert "CFF2" in font and "HVAR" in font
print(json.dumps(report))
`,
    ],
    { input: bytes, encoding: 'utf8', env: { ...process.env, PYTHONOPTIMIZE: '' } },
  )
  assert.equal(result.status, 0, result.stderr)
  return JSON.parse(result.stdout)
}

function verifyFormats(compiled, varying) {
  assert.equal(compiled.verification.opentype.metadata.fixedPitch, 600)
  for (const format of ['otf', 'woff2', 'woff']) {
    const { bytes, web } = format === 'otf' ? compiled : webfont(compiled, format)
    const file = tables(bytes)
    assert.equal(file.flavor, format)
    assert.equal(file.family, 'Radio Mono')
    assert.equal(file.post, 1)
    assert.deepEqual(file.panose, [2, 9])
    assert.equal(file.average, 600)
    assert.equal(file.maximum, 600)
    assert.equal(file.cff, varying ? undefined : 1)
    assert.deepEqual(file.widths, {
      '.notdef': 600,
      I: 600,
      'I.alt': 600,
      Iacute: 600,
      space: 600,
      acutecomb: 0,
    })
    const saved = { bytes, verification: { ...compiled.verification, web } }
    for (const variations of varying ? [{ wght: 100 }, { wght: 641.5 }, { wght: 900 }] : [undefined]) {
      const options = variations ? { variations } : {}
      const line = shape(saved, 'I Í', options)
      assert.deepEqual(line.glyphs, ['I', ' ', 'I', 'acutecomb'])
      assert.deepEqual(line.advances, [600, 600, 600, 0])
      assert.deepEqual(line.offsets.at(-1), [-300, 730])
      assert.equal(line.advance, 1800)
    }
  }
}

test('fixed pitch survives CFF, both web wrappers, alternates and zero-advance mark attachment', () => {
  const compiled = compile(draw(), { opentype, strict: true })
  verifyFormats(compiled, false)
  assert.equal(compiled.verification.opentype.markChecks, 2)
  assert.equal(compiled.verification.opentype.substitutions, 2)
})

test('CFF2 preserves a constant cell at masters, named axes and intermediate locations', () => {
  const result = compileVariable(variable)
  verifyFormats(result, true)
  assert.ok(result.verification.readback.some(({ location }) => location.wght === 641.5))
  for (const sample of result.verification.readback)
    assert.deepEqual(
      sample.proofs.map((p) => p.advance),
      [1800, 1200],
    )
})

test('fixed pitch is opt-in and public defaults keep the authored family name', () => {
  const plain = family('Unbranded Mono', {}).glyph('I', () => glyph(600, rect(230, 0, 140, 700)))
  const before = compile(plain)
  const file = tables(before.bytes)
  assert.equal(file.family, plain.name)
  assert.equal(file.legacyFamily, plain.name)
  assert.equal(before.verification.opentype.metadata.fixedPitch, undefined)
  assert.equal(file.post, 0)
  assert.equal(file.cff, 0)
  assert.notEqual(file.panose[1], 9)
  assert.equal(file.widths['.notdef'], 590)
  const dir = mkdtempSync(join(tmpdir(), 'runery-mono-'))
  try {
    const dest = join(dir, 'proof.woff2')
    const report = writeFont(dest, plain)
    assert.equal(report.web.family, plain.name)
    const bytes = readFileSync(dest)
    assert.equal(tables(bytes).family, plain.name)
    plain.kern('I', 'I', 0.01)
    assert.throws(() => writeFont(dest, plain, { opentype: mono }), /fixedPitch.*Kerning/)
    assert.deepEqual(readFileSync(dest), bytes)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('the missing glyph fits narrow and wide cells, including the two integer limits', () => {
  for (const cell of [1, 270, 600, 32767]) {
    const font = family('Cells', {}).glyph(' ', () => glyph(cell))
    const file = tables(compile(font, { opentype: { metadata: { fixedPitch: cell } } }).bytes)
    assert.deepEqual(file.widths, { '.notdef': cell, space: cell })
    assert.ok(file.box[0] >= 0 && file.box[2] <= cell && file.box[0] < file.box[2])
  }
  for (const fixedPitch of [true, false, 0, -1, 0.5, 600.5, 32768, '600', null, NaN, Infinity])
    assert.throws(() => compile(draw(), { opentype: { metadata: { fixedPitch } } }), /fixedPitch.*integer/)
})

test('a fixed-pitch export rejects fractional drift, blanks, unencoded forms and generated kerning', () => {
  for (const [key, advance] of [
    [' ', 0],
    ['I', 600.1],
    ['wide.alt', 1200],
    ['lost', 0],
  ]) {
    const f = family('Widths', {}).glyph('O', () => glyph(600, rect(160, 0, 280, 700)))
    f.glyph(key, () => glyph(advance))
    assert.throws(
      () => compile(f, { opentype: mono }),
      (e) => {
        assert.ok(e instanceof ExportError)
        assert.equal(e.stage, 'source')
        const issue = e.findings.find((f) => f.rule === 'fixedPitch')
        assert.equal(issue.key, key)
        assert.equal(issue.evidence.actual, advance)
        assert.ok(Object.hasOwn(e.origins, key))
        return true
      },
    )
  }
  const f = draw()
  f.spacing(() => ({ required: 0.1 }))
  assert.throws(() => compile(f, { opentype }), /fixedPitch.*Kerning.*0.1/)
})

test('Unicode nonspacing marks can stand alone, but an arbitrary zero-width glyph cannot', () => {
  const base = () => family('Mark', {}).glyph('I', () => glyph(600, rect(200, 0, 200, 500)))
  const mark = base().glyph('acute', () => glyph(0, rect(-35, 550, 70, 55)))
  const built = compile(mark, { opentype: { ...mono, glyphs: { acute: { unicode: '\u0301' } } } })
  assert.deepEqual(shape(built, 'I\u0301').advances, [600, 0])
  assert.throws(() => compile(mark, { opentype: mono }), /fixedPitch/)
  assert.throws(
    () => compile(mark, { opentype: { ...mono, glyphs: { acute: { unicode: [0x301, 'A'] } } } }),
    /fixedPitch/,
  )
  const bad = base().glyph('\u0301', () => glyph(600, rect(100, 0, 100, 50)))
  assert.throws(() => compile(bad, { opentype: mono }), /nonspacing mark/)
})

test('ligatures, expansions and alternate sets must preserve the source advance', () => {
  const f = draw().glyph('I_I', () => glyph(600, rect(75, 0, 450, 680)))
  for (const [tag, rule] of [
    ['liga', { from: ['I', 'I'], to: 'I_I' }],
    ['ccmp', { from: 'I_I', to: ['I', 'I'] }],
    ['salt', { from: 'I', alternates: ['I.alt', 'acutecomb'] }],
  ])
    assert.throws(
      () => compile(f, { opentype: { ...opentype, proofs: [], features: { [tag]: [rule] } } }),
      (e) => e.stage === 'compiler' && e.message.includes('features.' + tag + '[0] changes fixedPitch advance'),
    )
})

test('variable source inspection catches changed cell sizes and sub-unit kerning before pair unification', () => {
  for (const edit of ['advance', 'pair']) {
    const design = {
      ...variable,
      draw(location) {
        const f = draw(location)
        if (edit === 'advance') f.glyph('x', () => glyph(location.wght === 900 ? 601 : 600))
        if (edit === 'pair' && location.wght === 900) f.kern('I', 'I', -0.1)
        return f
      },
    }
    const report = inspectVariable(design)
    assert.equal(report.ok, false)
    assert.ok(report.findings.some((f) => f.location.wght === 900 && f.rule === 'fixedPitch'))
    assert.throws(
      () => compileVariable(design),
      (e) => e instanceof VariableError && /fixedPitch/.test(e.message),
    )
  }
})

test('source and reopened geometry errors precede long warning lists in messages and findings', () => {
  const font = family('Order', {}).glyph('I', () => glyph(600.25, rect(220, 0, 160, 700)))
  for (const stage of ['source', 'compiled']) {
    const rules = [
      ({ check, get }) => {
        for (let i = 0; i < 12; i++) check('I', 'notice ' + i, 0, 1, { severity: 'warning' })
        check('I', 'wrong advance', get('I').advance, stage === 'source' ? 400 : 600.25)
      },
    ]
    assert.throws(
      () => compile(font, { policy: { rules } }),
      (e) => {
        assert.ok(e instanceof ExportError)
        assert.equal(e.stage, stage)
        assert.match(e.message, /checks failed\. I wrong advance/)
        assert.equal(e.findings[0].rule, 'wrong advance')
        assert.equal(e.findings.filter((f) => f.severity === 'warning').length, 12)
        assert.equal(e.findings[1].rule, 'notice 0')
        return true
      },
    )
  }
})

function editUFO(path, script) {
  const result = spawnSync(
    python,
    [
      '-B',
      '-c',
      `
from pathlib import Path
import plistlib, sys
from xml.etree import ElementTree as ET
root = Path(sys.argv[1])
info = plistlib.loads((root/'fontinfo.plist').read_bytes())
lib = plistlib.loads((root/'lib.plist').read_bytes())
${script}
(root/'fontinfo.plist').write_bytes(plistlib.dumps(info))
(root/'lib.plist').write_bytes(plistlib.dumps(lib))
`,
      path,
    ],
    { encoding: 'utf8', env: { ...process.env, PYTHONOPTIMIZE: '' } },
  )
  assert.equal(result.status, 0, result.stderr)
}

test('UFO carries the fixed-pitch flag and exact cell, validates edits and honors an editor opt-out', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'runery-pitch-ufo-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const path = join(dir, 'Radio.ufo')
  writeUFO(path, draw(), { opentype, strict: true })
  const saved = readUFO(path)
  assert.deepEqual(saved.warnings, [])
  assert.equal(saved.opentype.metadata.fixedPitch, 600)
  const compiled = compile(saved.font, { opentype: saved.opentype, strict: true })
  assert.equal(tables(compiled.bytes).post, 1)
  assert.equal(shape(compiled, 'I Í').advance, 1800)
  editUFO(
    path,
    `
assert info['postscriptIsFixedPitch'] is True
assert info['openTypeOS2Panose'][0:4] == [2, 0, 0, 9]
del info['postscriptIsFixedPitch']
`,
  )
  assert.equal(readUFO(path).opentype.metadata.fixedPitch, 600)
  editUFO(
    path,
    `
info['postscriptIsFixedPitch'] = True
contents = plistlib.loads((root/'glyphs/contents.plist').read_bytes())
glyph = root/'glyphs'/contents['space']
tree = ET.parse(glyph)
tree.find('advance').set('width', '599.99')
tree.write(glyph, encoding='utf8', xml_declaration=True)
`,
  )
  assert.throws(() => readUFO(path), /fixedPitch expected 600 for ' ', got 599.99/)
  editUFO(path, "info['postscriptIsFixedPitch'] = False")
  const changed = readUFO(path)
  assert.equal(changed.opentype.metadata.fixedPitch, undefined)
  assert.equal(changed.font.get(' ').advance, 599.99)
})

test('external UFOs use the actual scaled cell and reject incompatible widths and kerning', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'runery-pitch-external-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const path = join(dir, 'External.ufo')
  const f = family('External', {})
    .glyph('I', () => glyph(600, rect(250, 0, 100, 700)))
    .glyph(' ', () => glyph(600))
  writeUFO(path, f)
  assert.equal(readUFO(path).opentype.metadata.fixedPitch, undefined)
  editUFO(
    path,
    `
del lib['org.runery.layout']
info['postscriptIsFixedPitch'] = True
info['unitsPerEm'] = 2000
`,
  )
  const external = readUFO(path)
  assert.equal(external.opentype.metadata.fixedPitch, 300)
  assert.equal(external.font.get('I').advance, 300)
  editUFO(path, "info['unitsPerEm'] = 2048")
  assert.throws(() => readUFO(path), /fixedPitch.*integer/)
  editUFO(
    path,
    `
info['unitsPerEm'] = 1000
(root/'kerning.plist').write_bytes(plistlib.dumps({'I': {'I': 3}}))
`,
  )
  assert.throws(() => readUFO(path), /fixedPitch forbids kerning/)
})

test('variable failures put a late width error before strict curve warnings', () => {
  const design = {
    ...variable,
    draw(location) {
      const f = draw(location)
      if (location.wght === 900) f.kern('I', 'I', -2)
      return f
    },
    policy: {
      rules: [
        ({ check }) => {
          for (let i = 0; i < 12; i++) check('I', 'early warning ' + i, 0, 1, { severity: 'warning' })
        },
      ],
    },
  }
  const report = inspectVariable(design)
  assert.equal(report.findings[0].rule, 'fixedPitch')
  assert.throws(
    () => compileVariable(design),
    (e) => {
      assert.ok(e instanceof VariableError)
      assert.equal(e.findings[0].rule, 'fixedPitch')
      assert.match(e.message.split('\n')[1], /wght=900.*fixedPitch/)
      return true
    },
  )
})
