import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { program, recipe, renderRecipe } from 'runery-lang/foundation'
import { letters, createLetterSession } from '../compose/letters.mjs'
import { save } from '../scripts/letters.mjs'
import { parse } from '../compose/notation.mjs'
import { ops } from '../scripts/runtime.mjs'
import { bases } from '../compose/latin.mjs'
import { foundationPresets } from './fixtures/foundation-cases.mjs'

const design = readFileSync('examples/foundations/short.letters', 'utf8')
const leg = JSON.parse(readFileSync('examples/foundations/custom-leg.json', 'utf8'))
const d = (L, k) => ops.outline(L.raw.get(k)).d
const plain = (text, values) => letters(text, { unspaced: true, values })

test('one-line foundations and every foundation preset expand to the exact authored sources', async () => {
  for (const [name, rows] of Object.entries(foundationPresets(leg))) {
    assert.equal(program({ name }), 'foundation ' + name + '\n')
    const design = plain('foundation ' + name)
    assert.deepEqual(design.errors, [])
    assert.deepEqual(design.missing(bases), [])
    assert.equal(design.keys.length, name === 'woodhouse' ? 120 : name === 'script' ? 146 : name === 'mono' ? 138 : name === 'humanist' ? bases.length + 1 : bases.length)
    for (const [label, values, parts] of rows) {
      const chosen = { name, values, parts }
      const short = program(chosen)
      assert.ok(!short.includes('path M'), label)
      assert.equal(program(recipe(chosen)), short)
      const actual = parse(short),
        expected = parse(await renderRecipe(chosen))
      assert.deepEqual(actual.errors, [], label)
      assert.deepEqual(actual.source, expected.source, label)
      for (const field of ['head', 'given', 'values', 'sides', 'rules', 'intents', 'styles'])
        assert.deepEqual(actual[field], expected[field], label + ' · ' + field)
    }
  }
})

test('short programs reproduce actual spacing and retain explicit ascenders differing from the cap default', async () => {
  for (const rec of [
    leg,
    { name: 'roman', values: { hair: 32, stem: 82, width: 0.89 } },
    { name: 'editorial', values: { width: 0.88, cup: 8, fourForm: 'open' } },
  ]) {
    const a = letters(program(rec)),
      b = letters(await renderRecipe(rec))
    assert.deepEqual(a.errors, [])
    for (const k of bases) {
      assert.equal(a.font.get(k).advance, b.font.get(k).advance, k)
      assert.equal(d(a, k), d(b, k), k)
    }
    assert.deepEqual([...a.font.pairs], [...b.font.pairs])
  }
  for (const ascender of [739, 740, 754]) {
    const short = program({ name: 'geometric', values: { capHeight: 714, ascender } })
    assert.equal(plain(short).settings.asc, ascender)
    assert.equal(short.includes('ascender='), ascender !== 754)
  }
})

test('independent values drive a design and its custom part, with a local glyph or shared let taking precedence', () => {
  const draw = createLetterSession()
  const a = draw(design, { unspaced: true })
  const b = draw(design, { values: { w: 1.09 }, unspaced: true })
  assert.deepEqual([...a.errors, ...b.errors], [])
  for (const k of 'PRo') assert.notEqual(d(a, k), d(b, k))
  assert.equal(d(b, 'R'), d(plain(b.extract('R')), 'R'))
  assert.equal(d(b, 'P'), d(plain('foundation geometric width=1.09 serif=48 cup=8'), 'P'))
  const override = plain(
    'let pBar=342\nR: P\nfoundation geometric width=$(span/100) serif=48 cup=8\nlet span=90\n',
  )
  assert.deepEqual(override.errors, [])
  assert.equal(override.values.pBar, 342)
  assert.equal(d(override, 'R'), d(override, 'P'))
  assert.notEqual(d(a, 'P'), d(override, 'P'))
  assert.equal(d(a, 'o'), d(override, 'o'))
})

test('retune a compact folder without freezing its generated controls, pieces or local source', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'runery-short-'))
  t.after(() => rmSync(dir, { force: true, recursive: true }))
  await save(dir, 'source', design)
  const before = plain(dir)
  await save(dir, 'retune', 'let w=1.09\ngap 85')
  const after = plain(dir)
  assert.equal(after.settings.gap, 85)
  assert.notEqual(d(before, 'R'), d(after, 'R'))
  assert.match(readFileSync(join(dir, 'source.letters'), 'utf8'), /^foundation geometric width=\$w/m)
  await assert.rejects(save(dir, 'retune', 'let w=4'), /width/)
  assert.equal(d(plain(dir), 'R'), d(after, 'R'))
  await save(dir, 'family', 'foundation geometric width=$w weight=92')
  const last = plain(dir)
  assert.equal(last.settings.thick, 92)
  assert.equal(last.extract('R.leg'), after.extract('R.leg'))
  assert.equal(last.settings.gap, 85)
  assert.deepEqual(last.errors, [])
})

test('malformed declarations never load a module or fill in a partial design', () => {
  for (const [src, msg] of [
    ['foundation ./unknown', /Choose/],
    ['foundation geometric\nfoundation editorial', /one foundation/],
    ['foundation roman width=.9 width=.8', /Duplicate/],
    ['foundation geometric width=NaN', /number/],
    ['foundation editorial width=$x', /measurement/],
    ['foundation roman constructor=5', /Unknown/],
    ['foundation geometric width=.5', /between/],
    ['foundation roman aForm=quad', /single/],
    ['foundation geometric width=$(1/0)', /measurement/],
    ['foundation roman broken', /name|width/],
  ]) {
    const result = parse(src + '\nZ: 0,0 0,420\n')
    assert.match(result.errors.join(' '), msg, src)
    assert.deepEqual([...result.source.keys()], ['Z'])
  }
})
