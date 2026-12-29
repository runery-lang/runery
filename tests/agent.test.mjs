import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { spawnSync } from 'node:child_process'
import { family, range, rect, glyph } from 'runery-lang'
import { designBrief, proposalSchema, compareProposals, selectFont } from 'runery-lang/agent'
import { writeFont } from 'runery-lang/export'
import portico from '../examples/portico.mjs'

function temporary(t) {
  const dir = mkdtempSync(join(tmpdir(), 'runery candidate '))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return (name) => join(dir, name)
}

test('the authoring brief reports dependencies at this setting and local overrides', () => {
  const { font } = portico
  const b = designBrief(font)
  assert.deepEqual(b.controls.reach.users, ['H'])
  assert.deepEqual(b.parts.post, ['H', 'I'])
  assert.deepEqual(b.groups.straight, ['H', 'I'])
  assert.equal(b.pinned[0].bindings.reach, 48)
  assert.equal(b.pinned[0].glyph, 'I')
  assert.deepEqual(b, JSON.parse(JSON.stringify(b)))
})

test('the proposal schema reflects the active baseline, numeric bounds and locks', () => {
  const font = family('Bar', { post: range(74, 48, 102, 2), cap: 700 }).set({ post: 75.5 })
  const schema = proposalSchema(font, { locked: ['cap'] })
  assert.deepEqual(schema, JSON.parse(JSON.stringify(schema)))
  assert.equal(schema.type, 'array')
  assert.equal(schema.minItems, 1)
  assert.equal(schema.maxItems, 10000)
  assert.equal(schema.items.additionalProperties, false)
  assert.deepEqual(schema.items.properties, {
    post: { type: 'number', minimum: 48, maximum: 102, default: 75.5 },
    cap: { type: 'number', const: 700 },
  })
  assert.throws(() => proposalSchema(font, { locked: ['unknown'] }), /Unknown locked control/)
  assert.throws(() => proposalSchema(font, { locked: 'post' }), /array/)
  assert.throws(() => proposalSchema(font, { locks: [] }), /Unknown proposal schema option/)
  assert.equal(proposalSchema(font.set({ cap: 702 }), { locked: ['cap'] }).items.properties.cap.const, 702)
  assert.equal(schema.items.properties.cap.const, 700)
})

test('proposal review is independent, deterministic and points to the rule and declaration', () => {
  const font = family('Bar', { stem: range(68, 40, 120), cap: 700 })
  font.group('uprights', 'I', (letter) =>
    letter('I', (p) => {
      if (p.stem === 59) throw Error('No such cut')
      return rect(0, 0, p.stem, p.cap)
    }),
  )
  const opts = { locked: ['cap'], policy: { expect: { I: { minInk: 49000 } } } }
  const result = compareProposals(
    font,
    [{ cap: 704 }, { stem: 39 }, { stem: 59 }, {}, { stem: 68 }, { stem: 90 }, { stem: 98 }],
    opts,
  )
  assert.match(result.trials[0].error, /locked control cap/)
  assert.match(result.trials[1].error, /\[40, 120\]/)
  assert.match(result.trials[2].error, /No such cut/)
  const failure = result.trials[3]
  assert.equal(failure.findings[0].rule, 'ink_area')
  assert.equal(failure.sources.I.owner, 'uprights')
  assert.match(failure.sources.I.source.file, /agent.test.mjs/)
  assert.equal(result.trials[4].duplicateOf, 3)
  assert.deepEqual(
    result.accepted.map((p) => p.values.stem),
    [90, 98],
  )
  assert.deepEqual(font.values, { stem: 68, cap: 700 })
  assert.throws(() => compareProposals(font, []), /ordered JSON/)
  assert.throws(() => compareProposals(font, [{}], { locked: ['stems'] }), /Unknown locked/)
  assert.throws(() => compareProposals(font, [{}], { policy: { strict: null } }), /strict/)
  assert.equal(compareProposals(font, [new Map()]).ok, false)
})

test('selection records emitted-font failures, stops on the first compiled pass and replays', (t) => {
  const out = temporary(t)
  const font = family('Bar', { advance: range(230, 210, 250) })
  font.glyph('I', (p) => glyph(p.advance, rect(50, 0, 80, 700)))
  const policy = { rules: [({ get, check }) => check('I', 'advance', get('I').advance, font.values.advance)] }
  const report = selectFont(out('bar.woff2'), font, [{ advance: 220.5 }, { advance: 211 }, { advance: 212 }], {
    policy,
  })
  assert.equal(report.ok, true)
  assert.equal(report.trials.length, 2)
  assert.equal(report.trials[0].stage, 'compiled')
  assert.equal(report.trials[0].findings[0].rule, 'advance')
  assert.equal(report.selected, 1)
  assert.equal(report.verification.web.format, 'woff2')
  assert.equal(font.values.advance, 230)
  const bytes = readFileSync(out('bar.woff2'))
  assert.equal(selectFont(out('bar.woff2'), font, [{ advance: 1 }, { advance: 240.5 }], { policy }).ok, false)
  assert.deepEqual(bytes, readFileSync(out('bar.woff2')))
  writeFont(out('replay.woff2'), font.load(report), { policy })
  assert.deepEqual(bytes, readFileSync(out('replay.woff2')))
})

test('an agent can discover, propose, review, select, and replay through the installed CLI contract', (t) => {
  const out = temporary(t)
  const run = (status, ...args) => {
    const r = spawnSync(process.execPath, ['runery.mjs', ...args, '--json'], { encoding: 'utf8' })
    assert.equal(r.status, status, r.stderr + ' ' + r.stdout.slice(0, 300))
    return JSON.parse(r.stdout || r.stderr)
  }
  const name = 'examples/portico.mjs'
  assert.deepEqual(run(0, 'brief', name).controls.reach.users, ['H'])
  const path = out('choices.json')
  writeFileSync(path, JSON.stringify([{ stem: 90 }, { reach: 200 }, { reach: 70 }]))
  const params = ['--set', 'stem=86', '--lock', 'hair', '--proposals', path]
  const schema = run(0, 'brief', name, '--schema', '--set', 'stem=93', '--lock', 'hair')
  assert.equal(schema.items.properties.stem.const, 93)
  assert.equal(schema.items.properties.hair.const, 32)
  assert.equal(schema.items.properties.reach.minimum, 42)
  assert.match(run(2, 'brief', name, '--schema', '--lock', 'reachh').error, /Unknown locked control/)
  assert.match(run(2, 'info', name, '--schema').error, /with brief/)
  const result = run(0, 'explore', name, ...params)
  assert.equal(result.accepted.length, 1)
  assert.match(result.trials[0].error, /locked control stem/)
  assert.equal(result.trials[2].preset.values.reach, 70)
  const generated = run(
    0,
    'generate',
    name,
    ...params,
    '--out',
    out('hi.woff2'),
    '--css',
    out('hi.css'),
    '--report',
    out('pass.json'),
  )
  assert.equal(generated.selected, 2)
  run(0, 'font', name, '--preset', out('pass.json'), '--out', out('again.woff2'))
  assert.deepEqual(readFileSync(out('hi.woff2')), readFileSync(out('again.woff2')))
  assert.match(run(2, 'explore', name, ...params, '--count', '1').error, /without/)
  assert.match(run(2, 'explore', name, ...params, '--out', path).error, /separate/)
  assert.deepEqual(run(0, 'users', name, 'post', '--kind', 'part'), ['H', 'I'])
})

test('Portico can vary its serif at every integer setting and reach all control corners', () => {
  const { font, policy } = portico
  const settings = [62, 86, 98, 122].flatMap((stem) =>
    Array.from({ length: 41 }, (_, i) => ({ reach: 42 + i, stem })),
  )
  for (const stem of [62, 122])
    for (const hair of [24, 48])
      for (const reach of [42, 82]) for (const bowl of [260, 328]) settings.push({ stem, hair, reach, bowl })
  const r = compareProposals(font, settings, { policy })
  assert.deepEqual(
    r.trials.filter((t) => !t.ok).map((t) => [t.proposal, t.findings.map((f) => f.rule)]),
    [],
  )
})
