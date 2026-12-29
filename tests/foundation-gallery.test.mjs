import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { gallery } from '../scripts/foundation-gallery.mjs'
import { renderRecipe, varyRecipe, program, registry } from '../compose/foundation.mjs'
import { letters } from '../compose/letters.mjs'

function folder(t) {
  const dir = mkdtempSync(join(tmpdir(), 'runery-gallery-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return join(dir, 'choices.html')
}
function contents(path) {
  const html = readFileSync(path, 'utf8')
  const settings = html.match(/const \{cards,text,alphabet,high,studio,replay,foundationNames\}=(.*)\n/)
  const payload = JSON.parse(settings[1])
  assert.equal(payload.foundationNames.octavo, 'Annesley')
  return payload
}

test('the CLI renders ordered proofs with shorter replay commands, fitted pairs and exact live source', async (t) => {
  const sheet = folder(t)
  const child = spawnSync(
    process.execPath,
    [
      'runery.mjs',
      'foundation',
      'Runery',
      '--sheet',
      sheet,
      '--count',
      '6',
      '--randomize',
      '0',
      '--set',
      'width=.95',
      '--lock',
      'slant',
      '--json',
    ],
    { encoding: 'utf8' },
  )
  assert.equal(child.status, 0, child.stderr + child.stdout)
  assert.equal(JSON.parse(child.stdout).count, 6)
  const { cards, replay } = contents(sheet)
  assert.equal(contents(sheet).studio, false)
  assert.deepEqual(replay, { mode: 'randomize', flags: ' --set width=0.95 --lock slant' })
  const supported = Object.keys(registry).filter((name) => registry[name].slant && registry[name].width)
  assert.ok(!supported.includes('mono'))
  assert.deepEqual(
    cards.map((c) => c.seed),
    cards.map((_, i) => Math.floor(i / supported.length)),
  )
  assert.deepEqual(
    cards.map((c) => c.recipe.name),
    cards.map((_, i) => supported[i % supported.length]),
  )
  const words = new Set()
  for (const c of cards) {
    assert.equal(c.recipe.values.width, 0.95)
    assert.equal(c.recipe.values.slant, 0)
    assert.equal(c.program, program(c.recipe))
    assert.equal(await renderRecipe(c.recipe), c.source)
    words.add([...'Runery'].map((k) => c.glyphs[k][1]).join(' '))
  }
  assert.equal(words.size, cards.length)
  const chosen = cards[0]
  const recipe = await varyRecipe(
    { name: chosen.recipe.name, values: { width: 0.95 } },
    { seed: chosen.seed, locks: ['width', 'slant'] },
  )
  assert.deepEqual(recipe, chosen.recipe)
  const live = letters(chosen.source)
  for (const key of 'Runery') {
    const g = live.font.get(key)
    assert.deepEqual(chosen.glyphs[key].slice(0, 2), [g.advance, g.layers.map((s) => s.d).join(' ')])
  }
  assert.deepEqual(
    chosen.pairs,
    Object.fromEntries(live.font.pairs.filter(([, , value]) => value).map(([a, b, v]) => [a + b, v])),
  )
})

test('a custom preset replays accents and spaces and the proof never treats sample text as markup', async (t) => {
  const sheet = folder(t)
  writeFileSync(join(sheet, '..', 'Runery.html'), 'Studio')
  const options = {
    sheet,
    pos: ['foundation', 'Café </script>'],
    count: 1,
    vary: '2',
    preset: 'examples/foundations/custom-leg.json',
  }
  await gallery(options)
  const first = contents(sheet)
  const c = first.cards[0]
  assert.equal(first.studio, true)
  assert.equal(first.replay, null)
  assert.equal(first.text, options.pos[1])
  assert.ok(c.glyphs['é'][1])
  assert.ok(c.glyphs[' '][0] > 0)
  assert.match(c.recipe.parts['R.leg'], /waist/)
  assert.equal((readFileSync(sheet, 'utf8').match(/<\/script>/g) ?? []).length, 1)
  await gallery(options)
  assert.deepEqual(contents(sheet), first)
})

test('invalid sheet options and foreign files are rejected before any drawing', async (t) => {
  const sheet = folder(t)
  const pos = ['foundation', 'Runery']
  for (const [more, message] of [
    [{ count: -1 }, /whole number/],
    [{ count: NaN }, /whole number/],
    [{ count: 1.3 }, /whole number/],
    [{ count: 2 ** 32 }, /whole number/],
    [{ sheet: 'choices.txt' }, /html/],
    [{ pos: ['foundation', ' '] }, /your text/],
    [{ pos: ['foundation', '字'] }, /repertoire/],
    [{ randomize: 0, vary: 2 }, /Choose/],
    [{ pos: [...pos, 'roman'], preset: 'examples/foundations/custom-leg.json' }, /match/],
    [{ randomize: -1 }, /seed/],
    [{ count: 6, lock: 'missing' }, /Unknown/],
  ])
    await assert.rejects(gallery({ pos, sheet, ...more }), message)
  writeFileSync(sheet, 'a personal page\n')
  await assert.rejects(gallery({ pos, sheet }), /existing HTML/)
  assert.equal(readFileSync(sheet, 'utf8'), 'a personal page\n')
})
