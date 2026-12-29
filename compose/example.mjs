// A small type system that exercises the group tools.
// Run "node compose/example.mjs" to compile it and check a grid of edits.
import { fileURLToPath } from 'node:url'
import { project, evaluate } from './index.mjs'
import { compile } from '../scripts/export.mjs'

import design from '../examples/print-room/design.mjs'
import straight from '../examples/print-room/straight.mjs'
import round from '../examples/print-room/round.mjs'

export function workshop() {
  return { rig: project(design), modules: { straight, round } }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { rig, modules } = workshop()
  const first = rig.render(modules)
  const grid = [{}]
  for (const reach of [48, 76])
    for (const stem of [72, 104])
      for (const hair of [22, 42]) for (const bowl of [250, 310]) grid.push({ reach, stem, hair, bowl })
  const result = evaluate(rig, modules, grid)
  console.log(
    result.passed + '/' + result.samples + ' settings passed. Groups reading reach',
    first.users('reach'),
  )
  if (!result.ok) {
    console.log(result.rows.filter((r) => !r.ok).slice(0, 3))
    process.exitCode = 1
  } else {
    console.log(compile(first.font, { policy: first.policy, strict: true }).verification.compiled)
  }
}
