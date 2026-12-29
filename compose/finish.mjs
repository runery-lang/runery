import { inspect } from '../dist/index.js'
import { ops } from '../scripts/runtime.mjs'
import { balance } from './balance.mjs'
import { finish } from './repair.mjs'
import { bridges } from './align.mjs'
export function repairGlyph(key, g, { expect, link = false, smooth = false } = {}) {
  const initial = inspect(key, g, { ops, expect })
  if (!initial.findings.length) return { glyph: g }
  if (initial.findings.every((v) => v.rule === 'curve_step')) {
    const solved = balance(key, g, expect, initial)
    if (solved) return solved
  }
  const ordinary = finish(key, g, expect, { smooth, initial })
  if (link && ordinary.record && !ordinary.record.accepted) return bridges(key, g, expect) ?? ordinary
  return ordinary
}
