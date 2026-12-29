import { test } from 'node:test'
import assert from 'node:assert/strict'
import { letters } from '../compose/letters.mjs'
import { registry } from '../compose/foundation.mjs'
import { directions } from '../compose/directions.mjs'

test('Woodhouse retains the complete drawing at each control endpoint and foundation preset', () => {
  const endpoints = Object.entries(registry.woodhouse).flatMap(([key, spec]) =>
    [spec.min, spec.max].map(value => ({ [key]: value })),
  )
  for (const patch of [{}, ...endpoints, ...directions.woodhouse.map(([, values]) => values)]) {
    const settings = Object.entries(patch).map(([k, v]) => k + '=' + v).join(' ')
    const face = letters('foundation Woodhouse ' + settings, { unspaced: true })
    assert.deepEqual(face.errors, [], settings)
    assert.equal(face.keys.length, 120)
    assert.deepEqual(face.review().findings, [], settings)
  }
})
