import assert from 'node:assert/strict'
import { test } from 'node:test'
import { expand, parse } from '../compose/notation.mjs'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { letters } from '../compose/letters.mjs'
import { save } from '../scripts/letters.mjs'

const points = (L, key) => [...L.outline(key).matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map((m) => [+m[1], +m[2]])

test('a loop may end on the point it began with', () => {
  const ring = (more) => {
    const L = letters('o: bowl=230,424,66@W 48,226,104@S 220,42,64@E 398,240,98@N ' + more + 'loop\n')
    assert.deepEqual(L.errors, [])
    return L.write('o')
  }
  assert.equal(ring('230,424,66@W '), ring(''))
})

test('a flat cut on a stroke that bends along it leaves no spike', () => {
  const L = letters('cap 700\nx 500\nslant 9\nk: leg=150,262,56@-20 236,140,96@S 326,22,64@E 414,112,24@46 s=flat e=round soft=60\n', { cache: false }),
    left = Math.min(...points(L, 'k').map(([x]) => x))
  assert.deepEqual(L.errors, [])
  assert.ok(left > 50, `the ink starts at ${left}`)
})

test('a flat bar that ends in a curve stays level when round shapes are lifted', () => {
  const L = letters('cap 700\nx 500\nrule round past=10\nB: bar=0,666,68@E 262,666,68@E 362,566,77@S 362,460,77@S s=flat e=flat\n', { cache: false }),
    top = Math.max(...points(L, 'B').filter(([x]) => x < 200).map(([, y]) => y))
  assert.ok(top < 701, `the bar rises to ${top}`)
})

const knots = (line) => expand('b', parse('a: s=100,0,80@N 100,400,60@N 300,600,70@E\n' + line)).items.at(-1).k
test('one point can be moved, thickened or turned, and a link can be shifted without a plus', () => {
  assert.deepEqual(knots('b: a.s [1]-6,0')[1].slice(0, 3), [94, 400, 60])
  assert.deepEqual(knots('b: a.s [1]+4,-2,3')[1].slice(0, 3), [104, 398, 63])
  assert.equal(Math.round(knots('b: a.s [1]@120')[1][3].d), 120)
  assert.deepEqual(knots('b: a.s -8,5')[0].slice(0, 2), [92, 5])
})

test('a rule or reason that cannot be read never gets into a file', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'runery-save-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  await save(dir, 'keys', 'thick 90\nintend curve_reversal N M: letters with a space\nrule caps\nrule caps w=1.1\nn: stem=0,0 0,500\n')
  assert.equal(readFileSync(join(dir, 'keys.letters'), 'utf8'), 'thick 90\nrule caps w=1.1\nn: stem=0,0 0,500\n')
})
