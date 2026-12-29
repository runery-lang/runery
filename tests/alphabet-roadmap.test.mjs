import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { assemble } from '../compose/assemble.mjs'

function roadmap(folder, status = 0) {
  const args = ['runery.mjs', 'agent', 'alphabet']
  if (folder) args.push(folder)
  const r = spawnSync(process.execPath, [...args, '--json'], { encoding: 'utf8' })
  assert.equal(r.status, status, r.stderr + r.stdout)
  return JSON.parse(r.stdout)
}
test('roadmap covers each Latin letter once and proofs use only available letters', () => {
  const { batches } = roadmap()
  let seen = ''
  for (const { add, words } of batches) {
    seen += add
    for (const k of words.join('')) assert.ok(seen.includes(k), k)
    for (const k of add) assert.ok(words.join('').includes(k), k)
  }
  assert.equal([...seen].sort().join(''), 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz')
})
test('roadmap resumes through the documented handoff and catches structural failures', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'runery-roadmap-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const source = assemble('Hamburgevons', 'split', { thick: 135, thin: 68 })
  const file = join(dir, 'design.letters')
  writeFileSync(file, source)
  assert.equal(roadmap(dir).next.add, 'ilh')
  const rows = readFileSync(new URL('../docs/assembly-example.md', import.meta.url), 'utf8')
    .split("<<'END'\n")[1]
    .split('\nEND')[0]
  writeFileSync(join(dir, 'rhythm.letters'), rows + '\n')
  const ready = roadmap(dir)
  assert.equal(ready.count, 15)
  assert.equal(ready.next.add, 'OPRS')
  writeFileSync(file, source.replace(/^H:.*$/m, 'H: beam(450,350)'))
  const blocked = roadmap(dir, 1)
  assert.ok(blocked.blocked && !blocked.next)
  assert.ok(blocked.groups.some((g) => g.rule === 'missing_uprights'))
})

test('scratch guidance leads with manual drawing and isolates the generated starter', () => {
  const r = spawnSync(process.execPath, ['runery.mjs', 'agent', 'alphabet'], { encoding: 'utf8' })
  assert.equal(r.status, 0)
  const scratch = r.stdout
  const assembly = readFileSync(new URL('../docs/assembly-example.md', import.meta.url), 'utf8')
  assert.match(scratch, /runery draw study design/)
  assert.doesNotMatch(scratch, /runery (?:plan|make) /)
  assert.match(assembly, /runery make study Hamburgevons/)
})
