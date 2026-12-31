import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync } from 'node:fs'
import { levelFor, testsFor, workers } from '../scripts/test.mjs'

test('a change runs the tests it can affect, and unknown files run everything', () => {
  const cases = {
    quick: [['docs/checks.md'], ['README.md', 'apps/home/index.html'], ['compose/AUTHOR.md']],
    language: [['scripts/look.mjs'], ['runery.mjs', 'docs/cli.md'], ['tests/weld.test.mjs'], ['compose/catalog.mjs'], ['package.json']],
    all: [
      ['src/boolean.ts'],
      ['compose/weld.mjs'],
      ['compose/musgrove.mjs', 'docs/checks.md'],
      ['compose/something-new.mjs'],
      ['scripts/foundation-review.mjs'],
      ['tests/musgrove.test.mjs'],
      ['tests/fixtures/geometry.mjs'],
      ['package.json', 'package-lock.json'],
      [],
    ],
  }
  for (const [level, changes] of Object.entries(cases))
    for (const files of changes) assert.equal(levelFor(files), level, files.join(', ') || 'no files')
})

test('each level includes the one below it and the full level leaves nothing out', () => {
  const [quick, language, all] = ['quick', 'language', 'all'].map((level) => testsFor(level))
  assert.equal(all.length, readdirSync(new URL('.', import.meta.url)).filter((f) => f.endsWith('.test.mjs')).length)
  assert.ok(quick.length && quick.every((file) => language.includes(file)))
  assert.ok(language.length < all.length && language.every((file) => all.includes(file)))
  for (const name of ['weld-coverage', 'stroke', 'letters', 'some-new-check'])
    assert.equal(testsFor('language', [name + '.test.mjs']).length, 1, name)
  assert.equal(testsFor('language', ['musgrove.test.mjs']).length, 0)
  assert.throws(() => testsFor('fast'), /Unknown test level/)
})

test('small machines use every core', () => {
  assert.deepEqual([1, 2, 4, 14].map(workers), [1, 2, 4, 13])
})
