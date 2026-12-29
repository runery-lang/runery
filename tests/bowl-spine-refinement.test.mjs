import assert from 'node:assert/strict'
import { test } from 'node:test'
import { curvature, section } from '../dist/index.js'
import { parameters } from '../compose/foundation.mjs'
import { geometric } from '../compose/geometric.mjs'
import { shear } from '../compose/latin.mjs'
import { characters, letters, outline } from '../compose/letters.mjs'
import { expand, parse } from '../compose/notation.mjs'
import { stress } from './fixtures/foundation-cases.mjs'
import { inspectKeys } from '../scripts/letters.mjs'
import { ops } from '../scripts/runtime.mjs'

const italic = { width: 0.9, weight: 91, slant: 12 }
const soft = { weight: 74, bar: 310, serif: 42, cup: 6, slant: 8 }
const wide = { width: 1.14, weight: 68, bar: 315 }
const cuts = [
  {},
  italic,
  soft,
  wide,
  ...Object.values(stress),
  { width: 0.78, weight: 104, capHeight: 660, xHeight: 460, slant: 14, contrast: 0.24 },
  { width: 1.15, weight: 66, capHeight: 750, xHeight: 540, slant: -10, contrast: 0.24 },
]

function proof(cut, beforeRefinement = false) {
  const p = parameters('geometric', cut)
  const source = geometric(p, { beforeRefinement })
  const L = letters(source, { only: 'PRÞSs', unspaced: true })
  assert.deepEqual(L.errors, [])
  const findings = inspectKeys(L, [...'PRÞSs'])
  const shape = (k) => shear(ops.outline(L.raw.get(k)), -Math.tan((p.slant * Math.PI) / 180))
  return { source, p, findings, shape }
}

test('the shared P turn keeps both arm edges flat through the shoulder', () => {
  for (const old of [italic, soft]) {
    const { findings } = proof(old, true)
    for (const k of 'PRÞ') assert.ok(findings.some((f) => f.key === k && f.rule === 'curve_flat_spot'))
  }
  for (const cut of cuts) {
    const { source, p, findings, shape } = proof(cut)
    assert.deepEqual(findings, [])
    const P = shape('P')
    const parts = expand('P', parse(source), { outline }).items
    const bowl = parts.find((part) => part.name === 'bowl')
    const [shoulder] = bowl.k.find((k) => k[3]?.name === 'shoulder')
    const [left, right] = section(P, [0, p.capHeight * 0.18]).ink[0]
    const x = (left + right) / 2 + shoulder - 0.5
    const [low, high] = section(P, [x, 0], [0, 1]).ink.at(-1)
    const h = Math.round(p.weight * (1 - p.contrast))
    assert.ok(Math.abs(high - p.capHeight) < 0.25)
    assert.ok(Math.abs(low - p.capHeight + h) < 0.25)
    for (const k of 'PRÞ') assert.equal(shape(k).contours.length, 2)
  }
})

test('the named waist locates a custom R leg as the bowl moves', () => {
  const positions = new Set()
  for (const patch of [{}, { width: 0.82, capHeight: 670 }, { width: 1.12, capHeight: 745 }]) {
    const source = geometric(parameters('geometric', patch)).replace(/^R: .*$/m, 'R: P; leg=&bowl[waist] 475,0 e=flat')
    const parts = expand('R', parse(source), { outline }).items
    const bowl = parts.find((part) => part.name === 'bowl')
    const leg = parts.find((part) => part.name === 'leg')
    const waist = bowl.k.find((k) => k[3]?.name === 'waist').slice(0, 2)
    assert.deepEqual(leg.k[0].slice(0, 2), waist)
    assert.deepEqual(leg.k[1].slice(0, 2), [475, 0])
    positions.add(waist.join(','))
  }
  assert.equal(positions.size, 3)
})

test('each side of S and s changes curvature sign once between its terminals', () => {
  const before = proof(wide, true)
  assert.ok(before.findings.some((f) => f.key === 'S' && f.rule === 'curve_reversal'))
  for (const cut of cuts) {
    const { shape } = proof(cut)
    for (const key of 'Ss') {
      const contours = shape(key).contours
      assert.equal(contours.length, 1)
      const edges = contours[0].edges
      const tip = edges.findIndex((e) => e.length === 2)
      const changes = []
      let sign = 0
      for (let j = 0; j < edges.length; j++) {
        const e = edges[(j + tip) % edges.length]
        if (e.length === 2) {
          changes.push(0)
          sign = 0
          continue
        }
        for (const t of [0.05, 0.25, 0.5, 0.75, 0.95]) {
          const next = Math.sign(curvature(e, t))
          if (next && sign && sign !== next) changes[changes.length - 1]++
          if (next) sign = next
        }
      }
      assert.deepEqual(changes, [1, 1])
    }
  }
})

test('accented R and S inherit the corrected turns', () => {
  for (const patch of [italic, soft, wide]) {
    const keys = 'ŘŠŞŚ'
    const source = geometric(parameters('geometric', patch))
    const L = characters(source, keys, { unspaced: true })
    assert.deepEqual(L.errors, [])
    assert.deepEqual(inspectKeys(L, [...keys]), [])
  }
})
