import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { oval, rect, path, reviewer, area } from '../dist/index.js'
import { ops } from '../scripts/runtime.mjs'
import { checkOutline } from '../scripts/readback.mjs'

// The trusted, complete examples in these guides are part of the API.
async function runExample(file, folder = '..', extra = '') {
  const doc = readFileSync(new URL('../' + file, import.meta.url), 'utf8')
  const block = /\x60{3}js\n([\s\S]*?)\n\x60{3}/.exec(doc)
  assert.ok(block, 'No JavaScript example in ' + file)
  const code = block[1].replace(
    /from '((?:\.|runery-lang)[^']*)'/g,
    (_, name) =>
      'from ' +
      JSON.stringify(
        name.startsWith('.') ? new URL(folder + '/' + name, import.meta.url).href : import.meta.resolve(name),
      ),
  )
  return import('data:text/javascript;base64,' + Buffer.from(code + '\n' + extra).toString('base64'))
}

test('the opening example keeps the local override and the live foot distinct', async () => {
  const { default: font } = await runExample('README.md')
  assert.equal(font.values.reach, 74)
  assert.deepEqual(font.users('reach'), ['H'])
  assert.equal(font.edit({ reach: 69 }).stats.glyphs, 1)
  assert.equal(font.get('I').bounds.left, 38)
  assert.equal(font.get('H').bounds.left, 38)
  assert.equal(font.get('I').advance, 250)
  assert.equal(font.get('H').advance, 718)
  assert.equal(reviewer({ ops, strict: true })(font).ok, true)
})
test('the author card works as a complete design and brief', async () => {
  const {
    default: { font, policy },
  } = await runExample('docs/author.md', '../examples')
  const check = reviewer({ ...policy, ops, strict: true })
  assert.ok(check(font).ok)
  assert.ok(check.edit(font, { weight: 120 }).committed)
  assert.deepEqual(font.users('reach'), ['I', 'Í'])
})
test('the custom policy in the checks guide accepts its guarded edit', async () => {
  const { report, edit } = await runExample('docs/checks.md', '..', 'export {report,edit}')
  assert.equal(report.ok, true)
  assert.equal(edit.committed, true)
})
test('equal area cannot hide movement, a missing contour or an altered control on export', () => {
  const s = oval(0, 50, 70, 90)
  const shifted = s.translate(0.003, 0)
  assert.ok(Math.abs(area(s.contours[0]) - area(shifted.contours[0])) < 1e-6)
  assert.throws(() => checkOutline('O', s, shifted), /Point/)
  assert.throws(() => checkOutline('O', s, null), /Contour count/)
  assert.throws(() => checkOutline('O', s, rect(0, 0, 140, 180)), /Segment kind/)
  assert.equal(checkOutline(' ', null, null), 0)
  assert.ok(checkOutline('O', s, s.translate(0.0001, 0)) < 0.00011)
  const curve = (x) => path(0, 0).cubic(x, 90, 90, 90, 90, 0).close()
  assert.throws(() => checkOutline('A', curve(0), curve(1)), /0\/0\/1/)
})

test('the Latin guide keeps a live base and a top-anchored accent', async () => {
  const { default: font } = await runExample('docs/latin.md')
  assert.equal(font.get('ó').layers.at(-1).bounds.bottom, 537)
  const before = font.get('ó')
  font.set({ weight: 108 })
  const after = font.get('ó')
  assert.notEqual(before, after)
  assert.equal(after.layers[0], font.get('o').layers[0])
  assert.deepEqual(after.get('top'), [306, 537])
})
