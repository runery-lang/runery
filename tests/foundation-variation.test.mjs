import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { recipe, registry, renderRecipe, varyRecipe } from 'runery-lang/foundation'
import { createFoundationSession } from 'runery-lang/foundation-session'
import { letters } from '../compose/letters.mjs'
import { inspectKeys } from '../compose/inspect-keys.mjs'
import { reviewFoundation } from '../compose/base-review.mjs'

const custom = JSON.parse(readFileSync('examples/foundations/custom-leg.json', 'utf8'))

test('replaying a seed starts from the same locked values and preserves the complete chosen design', async () => {
  for (const name of Object.keys(registry)) {
    const tilt = registry[name].slant ? { slant: 2 } : {}
    const pinned = name === 'script' ? {pitch:212, dotScale:1}
      : name === 'woodhouse' ? {window:148, lean:12} : {width:0.92,aForm:'double'}
    const initial = recipe({ name, values: { ...pinned, ...tilt } })
    const options = { seed: 7, locks: Object.keys(pinned) }
    const result = await varyRecipe(initial, options)
    assert.deepEqual(result, await varyRecipe(initial, options))
    for(const [key,value] of Object.entries(pinned))assert.equal(result.values[key],value)
    assert.equal(initial.values.slant, tilt.slant)
    const src = await renderRecipe(result)
    const L = letters(src, { unspaced: true })
    assert.deepEqual(L.errors, [])
    assert.deepEqual(reviewFoundation(name, L, result.values).findings, [])
    assert.deepEqual(
      inspectKeys(L, L.keys).filter((f) => f.severity !== 'note'),
      [],
    )
    assert.notEqual(await renderRecipe(await varyRecipe(initial, { ...options, seed: 17 })), src)
  }
})

test('vary keeps substitutions, locked values, custom clauses and session history', async () => {
  const s = createFoundationSession(custom)
  const first = s.snapshot()
  s.lock('width')
  assert.ok(await s.vary(2))
  const changed = s.snapshot()
  assert.deepEqual(changed.parts, custom.parts)
  for (const [key, field] of Object.entries(registry.geometric)) {
    if (field.choices || key === 'width') assert.equal(changed.values[key], first.values[key], key)
  }
  assert.notEqual(
    changed.values.weight + ',' + changed.values.slant,
    first.values.weight + ',' + first.values.slant,
  )
  assert.ok(s.undo())
  assert.deepEqual(s.snapshot(), first)
  assert.ok(s.redo())
  assert.deepEqual(s.snapshot(), changed)
  const pending = s.vary(3, 'randomize')
  s.set({ xHeight: 490 })
  await assert.rejects(pending, /drawing changed/)
  assert.equal(s.snapshot().values.xHeight, 490)
})

test('a single active control can still move, including at its upper limit', async () => {
  const fields = registry.geometric
  const only = (key) => Object.keys(fields).filter((k) => k !== key)
  const start = recipe({ name: 'geometric', values: { forkHeight: fields.forkHeight.max } })
  const changed = await varyRecipe(start, { mode: 'vary', seed: 0, locks: only('forkHeight') })
  assert.ok(changed.values.forkHeight < start.values.forkHeight)
  for (const key of only('forkHeight')) assert.equal(changed.values[key], start.values[key])
  for (const key of ['aForm', 'cup'])
    await assert.rejects(
      varyRecipe(start, { mode: 'vary', locks: only(key) }),
      /Unlock an active numeric control/,
    )
  await assert.rejects(varyRecipe(start, { locks: Object.keys(fields) }), /Unlock a control/)
  for (const seed of [-1, 4294967296, 0.32, Infinity, 'one'])
    await assert.rejects(varyRecipe(start, { seed }), /whole-number seed/)
  await assert.rejects(varyRecipe(start, { mode: 'other' }), /Choose randomize/)
  await assert.rejects(varyRecipe(start, { locks: 'width' }), /List the control/)
  await assert.rejects(varyRecipe(start, { locks: ['missing'] }), /Unknown geometric lock/)
})
