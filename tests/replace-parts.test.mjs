import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { letters, createLetterSession } from '../compose/letters.mjs'
import { foundation } from '../compose/foundation.mjs'
import { parse } from '../compose/notation.mjs'
import { save } from '../scripts/letters.mjs'
import { ops } from '../scripts/runtime.mjs'

const body = readFileSync('examples/foundations/pieces.letters', 'utf8')
const ink = (L, k) => ops.outline(L.raw.get(k)).d
function folder(t) {
  const dir = mkdtempSync(join(tmpdir(), 'runery-clauses-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return dir
}
function cli(args, input) {
  const result = spawnSync(process.execPath, ['runery.mjs', ...args], { encoding: 'utf8', input })
  assert.equal(result.status, 0, result.stdout + result.stderr)
  return result.stdout.trimEnd()
}

test('replace edits a named expression in an ordinary drawing independently of row order', () => {
  const edit = 'replace R.leg: &bowl[waist] 510,0 e=flat'
  const draw = createLetterSession()
  const before = draw(body, { unspaced: true })
  const current = draw(edit + '\n' + body, { unspaced: true })
  assert.deepEqual(current.errors, [])
  assert.equal(current.report.reused, before.keys.length - 1)
  assert.equal(current.extract('R.leg'), edit + '\n')
  const replay = draw(body + edit + ' # angle\n', { unspaced: true })
  const small = letters(current.extract('R'), { unspaced: true })
  assert.equal(ink(replay, 'R'), ink(current, 'R'))
  assert.equal(ink(small, 'R'), ink(current, 'R'))
  assert.notEqual(ink(before, 'R'), ink(current, 'R'))
  assert.equal(ink(before, 'P'), ink(current, 'P'))
})

test('change a shared piece once, reuse its local values, and update its dependents', async (t) => {
  const dir = folder(t)
  await save(dir, 'study', body)
  const draw = createLetterSession()
  const before = draw(dir, { unspaced: true })
  const original = before.extract('_bow.arch')
  const replacement = 'replace _bow.arch: arch($width,join=.49,fullness=.04)'
  assert.deepEqual(await save(dir, 'tune', replacement), ['_bow'])
  const after = draw(dir, { unspaced: true })
  assert.deepEqual(after.errors, [])
  // r borrows only n.stem. The dependency graph reviews it as a
  // possible user, while the resolved drawing cache correctly reuses it.
  const users = before.keys.filter((k) => ink(before, k) !== ink(after, k)).sort()
  assert.deepEqual(users, ['h', 'm', 'n', 'u'])
  assert.ok(users.every((k) => before.affected(['_bow']).includes(k)))
  assert.equal(ink(before, 'r'), ink(after, 'r'))
  assert.equal(after.report.reused, before.keys.length - users.length)
  assert.equal(after.extract('_bow.arch').trimEnd(), replacement)
  await save(dir, 'another', 'replace _bow.arch: arch($width,join=.43)')
  assert.ok(!readFileSync(join(dir, 'tune.letters'), 'utf8').includes('replace'))
  await save(dir, 'edits', 'replace _bow.arch: default')
  assert.equal(draw(dir, { unspaced: true }).extract('_bow.arch'), original)
  assert.equal(readFileSync(join(dir, 'study.letters'), 'utf8'), body)
})

test('a malformed edit cannot replace a working expression or introduce a second clause', async (t) => {
  const dir = folder(t)
  await save(dir, 'original', body)
  const leg = 'replace R.leg: &bowl[waist] 510,0 e=flat'
  await save(dir, 'valid', leg)
  for (const [input, match] of [
    ['replace R.leg: R', /circle/],
    ['replace R.lge: 0,0 20,20', /No named clause/],
    ['replace R.leg: P; -bowl', /one drawing/],
    ['replace R.leg: ', /one drawing/],
    ['replace R.leg: &bowl[missing] 500,0', /missing/],
    ['replace R.leg: invalid', /unknown word/],
    ['replace R: P', /Write replace/],
    [leg + '\n' + leg, /once per edit/],
    [leg + '\nreplace _bow.missing: arch(120)', /No named clause/],
    ['replace P.stem: _post(lw=108)', /Unknown/],
  ]) {
    await assert.rejects(save(dir, 'revision', input), match, input)
    assert.equal(readFileSync(join(dir, 'valid.letters'), 'utf8'), leg + '\n')
  }
  const invalid = parse('replace R.leg: P\nreplace R.leg: D\n' + body)
  assert.match(invalid.errors.join(' '), /Duplicate replacement/)
})

test('alternate and styled glyphs still have their own source rows', () => {
  const text =
    'R: leg=0,0 100,320\nR.alt: leg=0,0 200,320\nR/Bold: leg=0,0 300,320\nreplace R.alt.leg: 0,0 140,320\nreplace R/Bold.leg: 0,0 210,320\nreplace R.leg: 0,0 120,320\n'
  const { errors, source } = parse(text)
  assert.deepEqual(errors, [])
  assert.equal(source.get('R'), 'leg=0,0 120,320')
  assert.equal(source.get('R.alt'), 'leg=0,0 140,320')
  assert.equal(source.get('R/Bold'), 'leg=0,0 210,320')
  assert.match(letters(text).extract('R.alt'), /R\.alt: leg=0,0 140,320/)
})

test('a small override in its own file survives retuning and can be removed to follow the generator', async (t) => {
  const dir = folder(t)
  cli(['foundation', dir, 'geometric', '--set', 'serif=48,cup=8'])
  const generator = join(dir, 'foundation.letters')
  const original = readFileSync(generator, 'utf8')
  const get = () => cli(['links', dir, 'R.leg', 'source'])
  assert.match(get(), /^replace R\.leg: _tail/)
  const line = 'replace R.leg: bend(214,$pBar,overlap=14) pin 0,0 at &bowl[waist]'
  const result = JSON.parse(cli(['draw', dir, 'trims', 'Runery', '--json'], line))
  assert.deepEqual(result.drawn, ['R'])
  assert.equal(result.reused, 71)
  assert.equal(readFileSync(generator, 'utf8'), original)
  const old = ink(letters(dir, { unspaced: true }), 'R')
  cli(['foundation', dir, '--set', 'width=.89,capHeight=726'])
  assert.equal(get(), line)
  const now = letters(dir, { unspaced: true })
  assert.notEqual(ink(now, 'R'), old)
  const auto = letters(await foundation('geometric', { width: 0.89, capHeight: 726, serif: 48, cup: 8 }), {
    unspaced: true,
  })
  assert.equal(ink(now, 'P'), ink(auto, 'P'))
  assert.notEqual(ink(now, 'R'), ink(auto, 'R'))
  cli(['draw', dir, 'trims', '--json'], 'replace R.leg: default')
  assert.equal(ink(letters(dir, { unspaced: true }), 'R'), ink(auto, 'R'))
})
