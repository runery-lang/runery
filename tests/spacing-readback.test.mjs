import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { family, Shape, glyph } from '../dist/index.js'
import { measureRhythm } from '../compose/index.mjs'
import { completeLatin } from '../compose/alphabet.mjs'
import { foundation } from '../compose/foundation.mjs'
import { letters } from '../compose/letters.mjs'
import { python } from '../scripts/compiler.mjs'
import { compile } from '../scripts/export.mjs'
import { distances } from './distance.mjs'

const theme = { cap: 700, x: 500, stem: 86, hair: 79, slant: 0, mark: 'round', word: 236 }
const probe = (...args) =>
  JSON.parse(execFileSync(python, ['tests/spacing_probe.py', ...args], { maxBuffer: 64e6 }))
function read(file) {
  const data = probe('--probe', file)
  const drawings = new Map()
  for (const k of data.chars) {
    const g = data.glyphs[k]
    const [outer, ...rest] = g.paths.map((c) => Shape.from(c, true))
    const mark = glyph(g.a, outer.compound(...rest))
    drawings.set(k, { glyph: mark, bounds: mark.bounds })
  }
  const rows = measureRhythm(
    { keys: [...data.chars], get: (k) => drawings.get(k), pair: (a, b) => data.kern[a + b] },
    { slant: theme.slant, xHeight: theme.x, capHeight: theme.cap },
  )
  const loose = Object.keys(rows).filter((k) => rows[k].median > rows[k].limit)
  return { rows, loose, dist: distances(data), info: data.info }
}

test('compiled fonts distinguish a loose fit from the corrected spacing across the alphabet', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'runery-readback-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const drawn = letters(await foundation('geometric'), { cache: false }).font
  const { font: fitted } = completeLatin(drawn, theme)
  // The same ink with too much room after every capital.
  const wide = family('Loose', {})
  for (const k of fitted.keys) {
    const g = fitted.get(k)
    wide.glyph(k, () => g)
  }
  const caps = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ']
  const following = [...caps, ...'abcdefghijklmnopqrstuvwxyz']
  for (const [a, b, amount] of fitted.pairs) wide.kern(a, b, amount)
  for (const a of caps) for (const b of following) wide.kern(a, b, fitted.pair(a, b) + 150)
  const files = [wide, fitted].map((font, i) => {
    const file = join(dir, i + '.otf')
    writeFileSync(file, compile(font).bytes)
    return file
  })
  const [before, corrected] = files.map(read)
  assert.deepEqual(before.loose, ['CC', 'Cl'])
  assert.deepEqual(corrected.loose, [])
  for (const row of Object.values(corrected.rows)) assert.equal(row.count, 676)
  assert.equal(before.info.wordSpace, corrected.info.wordSpace)
  assert.ok(corrected.info.on < before.info.on)
  for (const k of ['Go', 'Ol', 'Co']) assert.ok(corrected.dist[k][0] < before.dist[k][0] * 0.55, k)
  assert.ok(Object.values(corrected.dist).every((v) => v[0] >= 20.97))
  const info = probe(...files)
  assert.equal(info.characters, 271)
  assert.ok(info.maxPointDrift < 0.001)
})
