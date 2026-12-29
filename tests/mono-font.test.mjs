import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { compile, shape } from 'runery-lang/export'
import { latin } from '../compose/letters.mjs'
import { mono } from '../compose/mono-foundation.mjs'
import { western } from '../compose/latin.mjs'
import { python } from '../scripts/compiler.mjs'

// Read the shipped file without the compiler's own report.
function tables(bytes) {
  const code = `
from io import BytesIO
import json, sys
from fontTools.ttLib import TTFont
f = TTFont(BytesIO(sys.stdin.buffer.read()))
print(json.dumps({"advances": sorted({w for w, _ in f["hmtx"].metrics.values()}),
  "fixed": f["post"].isFixedPitch, "proportion": f["OS/2"].panose.bProportion, "mapped": len(f.getBestCmap()),
  "features": sorted({r.FeatureTag for r in f["GPOS"].table.FeatureList.FeatureRecord}) if "GPOS" in f else []}))`
  const r = spawnSync(python, ['-B', '-c', code], { input: bytes })
  assert.equal(r.status, 0, r.stderr.toString())
  return JSON.parse(r.stdout)
}
const samples = ['AVAToTy.,', 'if (a[i] !== b) { return "x" }', 'Il1| 0Oo rn m MW @ {} []', 'Ça façade → naïve']

for (const [weight, width] of [[56, 1], [84, 1], [120, 1], [84, 0.92]])
  test('weight ' + weight + ' at width ' + width + ' compiles to one advance without pair adjustments', () => {
    const cell = Math.round(600 * width)
    const L = latin(mono({ weight, width }), { cache: false })
    assert.deepEqual(L.errors, [])
    for (const k of western) assert.equal(L.font.get(k).advance, cell, k)
    const result = compile(L.font, { policy: L.policy, opentype: L.opentype, strict: true })
    assert.equal(result.verification.compiled.errors, 0)
    const font = tables(result.bytes)
    assert.deepEqual(font.advances, [cell])
    assert.ok(font.fixed)
    assert.equal(font.proportion, 9)
    assert.ok(font.mapped >= [...western].length)
    assert.ok(!font.features.includes('kern'))
    for (const text of samples) {
      const run = shape(result, text)
      assert.deepEqual(run.glyphs, [...text])
      assert.ok(run.advances.every((v) => v === cell), text)
      assert.ok(run.offsets.flat().every((v) => v === 0), text)
    }
  })
