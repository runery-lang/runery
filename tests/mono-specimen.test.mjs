import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { western } from '../compose/latin.mjs'
import { monoRegistry } from '../compose/mono-foundation.mjs'
import { buildSpecimen, styles } from '../examples/foundations/mono/specimen.mjs'
import { python } from '../scripts/compiler.mjs'

let dir, list, html
before(() => {
  dir = mkdtempSync(join(tmpdir(), 'runery-mono-specimen-'))
  list = buildSpecimen(dir)
  html = readFileSync(join(dir, 'index.html'), 'utf8')
})
after(() => dir && rmSync(dir, { recursive: true, force: true }))

// Read the saved files on their own, without the compiler's report.
function inspect(files) {
  const r = spawnSync(
    python,
    [
      '-B',
      '-c',
      `
import json, sys
from fontTools.ttLib import TTFont
out = []
for path in sys.argv[1:]:
    font = TTFont(path)
    cmap = font.getBestCmap()
    name = font["name"]
    out.append({
        "names": [name.getDebugName(i) for i in (1, 2, 4, 6, 16, 17)],
        "cff": font["CFF "].cff.fontNames[0],
        "weight": font["OS/2"].usWeightClass,
        "fixed": font["post"].isFixedPitch,
        "chars": sorted(cmap),
        "widths": sorted({font["hmtx"][g][0] for g in font.getGlyphOrder()}),
    })
print(json.dumps(out))
`,
      ...files,
    ],
    { encoding: 'utf8' },
  )
  assert.equal(r.status, 0, r.stderr)
  return JSON.parse(r.stdout)
}

test('every style passes strict export', () => {
  const open = list.flatMap((s) => s.warnings.map((f) => s.style + ' ' + f.key + ' ' + f.rule + ' @ ' + f.at.join()))
  assert.deepEqual(open, [])
})

test('the page labels exactly the styles that did not pass', () => {
  const articles = html.match(/<article>[\s\S]+?<\/article>/g)
  assert.deepEqual(
    articles.map((a) => a.includes('class="draft"')),
    list.map((s) => s.warnings.length > 0),
  )
})

test('six distinct fonts carry every character on one cell', () => {
  const names = styles.map(([, style]) => 'RuneryMono-' + style)
  assert.deepEqual(names.map((n) => n.slice(11)), ['Light', 'Regular', 'Bold', 'Terminal', 'Typewriter', 'Plain'])
  assert.deepEqual(readdirSync(join(dir, 'fonts')).sort(), names.flatMap((n) => [n + '.otf', n + '.woff2']).sort())
  const chars = [...western].map((c) => c.codePointAt(0)).sort((a, b) => a - b)
  assert.equal(chars.length, 271)
  for (const format of ['.otf', '.woff2']) {
    const fonts = inspect(names.map((n) => join(dir, 'fonts', n + format)))
    fonts.forEach((f, i) => {
      const [, style, weight] = styles[i],
        [family, linked, full, ps, group = family, face = linked] = f.names.map((v) => v ?? undefined)
      assert.equal(ps, names[i])
      assert.equal(f.cff, names[i])
      assert.equal(full, 'Runery Mono ' + style)
      assert.deepEqual([group, face], ['Runery Mono', style])
      assert.equal(f.weight, weight)
      assert.equal(f.fixed, 1)
      assert.deepEqual(f.chars, chars)
      assert.deepEqual(f.widths, [list[i].cell])
    })
    // Older apps list fonts by these two names, so each pair must be unique as well.
    assert.equal(new Set(fonts.map((f) => f.names.slice(0, 2).join('/'))).size, 6)
  }
})

test('the page embeds the exact compiled fonts and cannot reach the network', () => {
  const embedded = [...html.matchAll(/url\("data:font\/woff2;base64,([^"]+)"\)/g)].map((m) => Buffer.from(m[1], 'base64'))
  assert.equal(embedded.length, 6)
  embedded.forEach((bytes, i) => assert.ok(bytes.equals(readFileSync(join(dir, 'fonts', list[i].psName + '.woff2')))))
  assert.doesNotMatch(html, /(?:src|href)="(?!data:)[^"#]|@import|url\((?!"data:)|\bfetch\(/)
  assert.ok(!html.includes(process.cwd()))
  const [, script] = html.match(/<script>([\s\S]+?)<\/script>/)
  assert.ok(html.includes("default-src 'none'"))
  assert.ok(html.includes("script-src 'sha256-" + createHash('sha256').update(script).digest('base64') + "'"))
  assert.doesNotThrow(() => new Function(script))
})

test('the page offers every style, control and character', () => {
  for (const [id, style] of styles) {
    assert.ok(html.includes('name="style" value="' + id + '"'))
    assert.ok(html.includes('<h3>' + style + '</h3>'))
  }
  assert.match(html, /<textarea [^>]*class="live"|<textarea class="live"/)
  assert.match(html, /<input id="size" type="range"/)
  const keys = [...html.matchAll(/data-control="(\w+)"/g)].map((m) => m[1])
  assert.deepEqual(keys.sort(), Object.keys(monoRegistry).sort())
  const [, set] = html.match(/<div class="set live">\n([^\n]+)\n/)
  assert.equal(set.match(/<span>/g).length, 271)
})
