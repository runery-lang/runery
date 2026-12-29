import { test } from 'node:test'
import assert from 'node:assert/strict'
import { humanistDirections } from '../compose/humanist-directions.mjs'
import { edges, presets, random, sweep } from '../examples/foundations/humanist/sweep.mjs'

const say = (f) => f.key + ' ' + f.rule + ' ' + (f.at ?? []).map(Math.round)
const label = (v) => [JSON.stringify(v), v]
const clean = async (sets) => {
  for (const { label, errors, findings } of await sweep(sets)) assert.deepEqual([...errors, ...findings.map(say)], [], label)
}

test('light, regular and bold pass every drawing check', () => clean([50, 60, 70, 84, 96, 110, 124].map((weight) => label({ weight }))))

test('presets and studies pass every drawing check', () => clean([...presets(), ...humanistDirections]))

test('every control passes at both ends of its range', () => clean(edges().map(label)))

test('unusual combinations keep their counters, mouths, dots and joins', async () => {
  // Curvature advice is allowed here. Broken anatomy is not.
  for (const { label: name, errors, findings } of await sweep([...random(60, 77), ...random(40, 1234)].map(label)))
    assert.deepEqual([...errors, ...findings.filter((f) => f.severity === 'error').map(say)], [], name)
})

test('a bold e keeps its eye where three level strokes are most crowded', () =>
  sweep([label({ weight: 124, contrast: 0.06, xHeight: 440 }), label({ weight: 124, contrast: 0.06, xHeight: 440, eSlope: 0.2, aperture: -24 })]).then((all) => {
    for (const { errors, findings } of all) assert.deepEqual([...errors, ...findings.filter((f) => f.severity === 'error').map(say)], [])
  }))
