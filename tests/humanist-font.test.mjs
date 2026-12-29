import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { compile, shape } from 'runery-lang/export'
import { latin } from '../compose/letters.mjs'
import { humanist } from '../compose/humanist-foundation.mjs'
import { western } from '../compose/latin.mjs'
import { python } from '../scripts/compiler.mjs'
import { ops } from '../scripts/runtime.mjs'

// Read the shipped file without the compiler's own report.
function tables(bytes) {
  const code = `
from io import BytesIO
import json, sys
from fontTools.ttLib import TTFont
f = TTFont(BytesIO(sys.stdin.buffer.read()))
cmap = f.getBestCmap()
print(json.dumps({"advances": {chr(c): f["hmtx"].metrics[n][0] for c, n in cmap.items()}, "fixed": f["post"].isFixedPitch,
  "features": sorted({r.FeatureTag for r in f["GPOS"].table.FeatureList.FeatureRecord}) if "GPOS" in f else []}))`
  const r = spawnSync(python, ['-B', '-c', code], { input: bytes })
  assert.equal(r.status, 0, r.stderr.toString())
  return JSON.parse(r.stdout)
}

export const checkCut = (values) => {
  const L = latin(humanist(values), { cache: false })
  assert.deepEqual(L.errors, [])
  const result = compile(L.font, { policy: L.policy, opentype: L.opentype, strict: true })
  assert.equal(result.verification.compiled.errors, 0)
  const font = tables(result.bytes)
  for (const k of western) assert.ok(font.advances[k] > 0, 'no ' + k)
  assert.ok(!font.fixed)
  assert.ok(font.features.includes('kern'))
  assert.ok(font.advances.i * 2 < font.advances.m)
  // Accents stay in proportion to their letters.
  const height = (k) => ops.outline(L.font.get(k)).bounds.top
  assert.ok(height('å') - height('a') < 280, 'ring ' + (height('å') - height('a')))
  for (const text of ['Handgloves', 'Ça façade, naïve Ærø', 'Łódź 1984']) assert.deepEqual(shape(result, text).glyphs, [...text])
  const bare = [...'AVATo'].reduce((s, k) => s + font.advances[k], 0)
  assert.ok(shape(result, 'AVATo').advances.reduce((s, v) => s + v, 0) < bare - 60)
}

for (const [name, values] of [
  ['regular', {}],
  ['bold', { weight: 124 }],
]) test(name + ' compiles strictly with the western set and kerning', () => checkCut(values))
