import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { letters, characters } from '../compose/letters.mjs'
import { inspectKeys, causes, causeLines } from '../scripts/letters.mjs'

const samples = [
  ['foundation geometric', 'replace n.arch: post(0,450) +400', 'body_count', 'hn'],
  ['foundation roman', 'replace _romanLowerN.head: with(lip=9)', 'flag_weight_ratio', 'n'],
  ['foundation editorial cup=8', 'replace _lowerPost.ink: with(cup=0)', 'serif_depth', 'hilmn'],
  ['foundation editorial', 'replace _fineArch.bend: with(weight=70)', 'body_count', 'hmn'],
]
const matches = (findings, rule) =>
  [...new Set(findings.filter((h) => h.rule === rule).map((h) => h.key))].sort().join('')

test('editing through a short program catches anatomy failures that generic checks miss', () => {
  for (const [base, edit, rule, lettersAffected] of samples) {
    const L = letters(base + '\n' + edit)
    assert.deepEqual(L.errors, [])
    assert.equal(matches(inspectKeys(L, L.keys, { anatomy: false }), rule), '')
    const findings = inspectKeys(L, L.keys)
    assert.equal(matches(findings, rule), lettersAffected, edit)
    for (const f of findings) {
      assert.equal(f.at.length, 2)
      assert.ok(f.at.every(Number.isFinite))
      assert.ok(f.detail)
    }
    const lines = causeLines(causes(L, findings)).join('\n')
    assert.match(lines, new RegExp(rule))
    assert.doesNotMatch(lines, /undefined|NaN/)
    const report = L.review()
    assert.ok(!report.ok)
    assert.equal(report.summary.errors, report.findings.filter((h) => h.severity === 'error').length)
    assert.equal(matches(report.findings, rule), lettersAffected)
    assert.equal(matches(characters(L, 'n').review().findings, rule), 'n')
    assert.deepEqual(inspectKeys(L, ['t']), [])
  }
})

test('custom glyphs and independent projects keep their own construction decisions', () => {
  const body = 'n: left=post(0,$x); right=post(0,$x) +400'
  for (const program of [body, 'foundation geometric\n' + body, 'foundation editorial cup=8\n' + body]) {
    const L = letters(program, { unspaced: true, only: 'n' })
    assert.deepEqual(L.errors, [])
    assert.ok(!L.source.foundation?.managed.has('n'))
    assert.deepEqual(inspectKeys(L, ['n']), [])
  }
})

test('draw and sheet protect the same managed parts, through a compact declaration or a retunable folder', (t) => {
  for (const managed of [true, false]) {
    const folder = mkdtempSync(join(tmpdir(), 'runery-edited-review-'))
    t.after(() => rmSync(folder, { recursive: true, force: true }))
    function cli(cmd, rest, input) {
      const result = spawnSync(process.execPath, ['runery.mjs', cmd, folder, ...rest, '--json'], {
        encoding: 'utf8',
        input,
      })
      assert.ok(result.stdout.trim().startsWith('{'), result.stderr + result.stdout)
      return JSON.parse(result.stdout)
    }
    if (managed) assert.ok(cli('foundation', ['editorial', '--set', 'cup=8']).ok)
    else assert.ok(cli('draw', ['base'], 'foundation editorial cup=8').ok)
    const bad = cli('draw', ['test', 'human'], 'replace _lowerPost.ink: with(cup=0)')
    const sheet = cli('sheet', ['human'])
    for (const report of [bad, sheet]) {
      assert.equal(report.ok, false)
      assert.equal(
        matches(
          report.groups.flatMap((g) => g.hits),
          'serif_depth',
        ),
        'hilmn',
      )
    }
    const clear = cli('draw', ['test', 'human'], 'replace _lowerPost.ink: default')
    assert.ok(clear.ok)
    assert.deepEqual(clear.groups, [])
    const ordinary = cli('draw', ['own'], 'n: left=post(0,$x); right=post(0,$x) +400')
    assert.ok(!ordinary.groups.some((g) => g.rule === 'body_count' && g.keys.includes('n')))
  }
})
