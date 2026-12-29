import { test } from 'node:test'
import { runInNewContext } from 'node:vm'
import { build } from 'esbuild'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { section } from '../dist/index.js'
import { createLetterSession, letters } from '../compose/letters.mjs'
import { humanist, humanistParameters, humanistRecipe, humanistRegistry, renderHumanist } from '../compose/humanist-foundation.mjs'
import { humanistDirections } from '../compose/humanist-directions.mjs'
import { reviewHumanist } from '../compose/humanist-review.mjs'
import { bases } from '../compose/latin.mjs'
import { ops } from '../scripts/runtime.mjs'

const folder = 'examples/foundations/humanist/'
const draw = createLetterSession()
const design = (values, unspaced = true) => {
  const L = draw(humanist(values), { cache: false, unspaced })
  assert.deepEqual(L.errors, [])
  return L
}
// Outlines from their own left edge, so a new side bearing does not count as a new drawing.
const ink = (L, key) => {
  const o = ops.outline(L.font.get(key))
  return o.contours.map((c) => c.edges.map((e) => e.map(([x, y]) => [Math.round((x - o.bounds.left) * 10), Math.round(y * 10)].join()).join(' ')).join('|')).join('/')
}
const table = (L) => new Map(L.keys.map((k) => [k, ink(L, k)]))
const regular = table(design())
const changed = (values) => {
  const now = table(design(values))
  return [...regular.keys()].filter((k) => now.get(k) !== regular.get(k))
}
const box = (L, key) => ops.outline(L.font.get(key)).bounds

test('the browser bundle draws the same humanist studies without Node globals', async () => {
  const { outputFiles } = await build({
    stdin: {
      resolveDir: process.cwd(),
      contents: `
        import { humanist } from './compose/humanist-foundation.mjs'
        import { humanistDirections } from './compose/humanist-directions.mjs'
        export const studies = humanistDirections.map(([, values]) => humanist(values))
      `,
    },
    bundle: true,
    platform: 'browser',
    globalName: 'lab',
    write: false,
  })
  const studies = runInNewContext(outputFiles[0].text + '\nlab.studies')
  assert.ok(studies.length > 0)
  assert.deepEqual([...studies], humanistDirections.map(([, values]) => humanist(values)))
})

test('the source is pure and complete values reproduce the default', () => {
  assert.equal(typeof humanist(), 'string')
  const values = humanistParameters()
  const copy = structuredClone(values)
  assert.equal(humanist(values), humanist())
  assert.deepEqual(values, copy)
  assert.doesNotMatch(humanist(), /undefined|NaN/)
})

test('all 72 bases are drawn and keep their anatomy', () => {
  assert.equal([...bases].length, 72)
  const L = design()
  for (const key of bases) assert.ok(L.keys.includes(key), key)
  const report = reviewHumanist(L, humanistParameters())
  assert.deepEqual(report.findings, [])
  assert.ok(report.ok)
  assert.ok(report.measurements.o.stress > 1.1)
  assert.ok(report.measurements.O.overE > 1.4)
})

test('the review notices a closed mouth, a crowded dot and an upright pen', () => {
  const values = humanistParameters()
  const rules = (edit, given = values) => {
    const source = edit(humanist())
    const L = letters(source, { cache: false, unspaced: true })
    assert.deepEqual(L.errors, [])
    return reviewHumanist(L, given).findings.map((f) => f.key + ' ' + f.rule)
  }
  const once = (a, b) => (s) => (assert.ok(s.includes(a), a), s.replace(a, b))
  assert.ok(rules(once('c: _open(a=$(oa*.965))', 'c: _oval')).includes('c closed_aperture'))
  assert.ok(rules(once('dotLift=0', 'dotLift=-70')).some((r) => /^[ij] dot_/.test(r)))
  assert.ok(rules(once('tilt=0.15', 'tilt=0')).includes('o pen_angle'))
})

test('each choice redraws only its own letter', () => {
  const owner = { aForm: 'a', gForm: 'g', yForm: 'y', uForm: 'u', lForm: 'l', legForm: 'R', zeroForm: '0', fourForm: '4', sevenBar: '7' }
  const choices = Object.keys(humanistRegistry).filter((k) => humanistRegistry[k].choices && k !== 'dotForm')
  assert.deepEqual(choices.sort(), Object.keys(owner).sort())
  for (const key of choices)
    for (const v of humanistRegistry[key].choices)
      if (v !== humanistRegistry[key].default) assert.deepEqual(changed({ [key]: v }), [owner[key]], key + ' ' + v)
  for (const v of ['square', 'diamond']) assert.deepEqual(changed({ dotForm: v }).sort(), ['i', 'j'], v)
})

test('each measurement moves the letters it names', () => {
  const reach = {
    width: 'nHm8', capHeight: 'HO8', xHeight: 'nox', ascender: 'bdl', descender: 'gpy', classic: 'OEBS', weight: 'nO8', contrast: 'nOe',
    capWeight: 'HOE', stress: 'ocbO', roundness: 'no8', aperture: 'acesCGS', branch: 'nhbr', shoulder: 'nhmu', penCut: 'nbdp', terminalCut: 'acest',
    flare: 'nHl', crossbar: 'EHBA', eSlope: 'eœ', mSplay: 'M', mVertex: 'M', legLength: 'R', tailLength: 'Qg', dotScale: 'ij', dotLift: 'ij', slant: 'nHo',
  }
  const continuous = Object.keys(humanistRegistry).filter((k) => !humanistRegistry[k].choices)
  assert.deepEqual(continuous.sort(), [...Object.keys(reach), 'earLength', 'spacing', 'wordSpace'].sort())
  for (const [key, keys] of Object.entries(reach)) {
    const list = changed({ [key]: humanistRegistry[key].max })
    for (const letter of keys) assert.ok(list.includes(letter), key + ' should change ' + letter)
  }
  assert.deepEqual(changed({ mSplay: 1 }), ['M'])
  assert.deepEqual(changed({ legLength: 1.1 }), ['R'])
  assert.deepEqual(changed({ dotLift: 20 }), ['i', 'j'])
  assert.deepEqual(changed({ earLength: 1.4 }), [], 'an ear needs the double g')
  assert.notEqual(ink(design({ gForm: 'double', earLength: 1.4 }), 'g'), ink(design({ gForm: 'double' }), 'g'))
})

test('spacing is optical, proportional and separate from the drawings', () => {
  assert.deepEqual(changed({ spacing: 1.3 }), [])
  assert.deepEqual(changed({ wordSpace: 1.5 }), [])
  const L = design({}, false)
  const kern = new Map(L.font.pairs.map(([a, b, v]) => [a + b, v]))
  const slices = Array.from({ length: 24 }, (_, i) => -200 + i * 41)
  // The narrowest white between two neighbours, read at 24 heights.
  const gap = (a, b) => {
    const [p, q] = [a, b].map((k) => ops.outline(L.font.get(k)))
    const shift = L.font.get(a).advance + (kern.get(a + b) ?? 0)
    const across = slices.flatMap((y) => {
      const [u, v] = [section(p, [0, y]).ink, section(q, [0, y]).ink]
      return u.length && v.length ? [v[0][0] + shift - u.at(-1)[1]] : []
    })
    return Math.min(...across)
  }
  assert.ok(gap('n', 'n') > gap('n', 'o') && gap('n', 'o') > gap('o', 'o'), 'straight sides need more air than round ones')
  assert.ok(gap('H', 'H') > gap('O', 'O'))
  for (const pair of ['nn', 'no', 'oo', 'rn', 'ev', 'gy', 'ff', 'fi', 'ty', 'ra', 'ka', 'HO', 'RA', 'To', 'LT', 'Ty', '10', '47'])
    assert.ok(gap(...pair) > 8, pair + ' ' + gap(...pair))
  assert.ok((kern.get('AV') ?? 0) < -20 && (kern.get('To') ?? 0) < -20)
  const advances = [...'iljtfrnomwIEHOMW'].map((k) => L.font.get(k).advance)
  assert.ok(Math.max(...advances) > Math.min(...advances) * 3)
  assert.ok(L.font.get('O').advance > L.font.get('E').advance * 1.25)
})

test('named parts can be replaced through a recipe', () => {
  const saved = { version: 2, name: 'humanist', values: { weight: 90 }, parts: { 'F.arm': '_bar(l=0,r=$(cE-90),y=$waist,h=$ch)' } }
  const L = letters(renderHumanist(saved), { cache: false, unspaced: true })
  assert.deepEqual(L.errors, [])
  const before = table(design({ weight: 90 }))
  assert.deepEqual(L.keys.filter((k) => ink(L, k) !== before.get(k)), ['F'])
  assert.deepEqual(humanistRecipe(JSON.parse(JSON.stringify(humanistRecipe(saved)))), humanistRecipe(saved))
  assert.throws(() => renderHumanist({ ...saved, parts: { 'F.arm': 'x; y' } }), /one drawing expression/)
})

test('controls are validated, and presets and studies are distinct', () => {
  assert.throws(() => humanist({ serif: 2 }), /Unknown humanist control serif/)
  assert.throws(() => humanist({ weight: 200 }), /between 50 and 124/)
  assert.throws(() => humanist({ weight: '84' }), /between/)
  assert.throws(() => humanist({ aForm: 'triple' }), /double or single/)
  assert.throws(() => humanist([]), /control object/)
  assert.ok(Object.keys(humanistRegistry).length >= 30)
  for (const [key, f] of Object.entries(humanistRegistry)) {
    assert.ok(f.label && f.group && f.description, key)
    if (f.choices) assert.ok(f.choices.includes(f.default), key)
    else assert.ok(f.min <= f.default && f.default <= f.max && f.min < f.max && f.step > 0, key)
    assert.equal(humanistParameters()[key], f.default)
  }
  const presets = readdirSync(folder + 'presets').map((f) => renderHumanist(JSON.parse(readFileSync(folder + 'presets/' + f, 'utf8'))))
  assert.ok(presets.length >= 6)
  assert.equal(new Set(presets).size, presets.length)
  const studies = humanistDirections.map(([name, values]) => (assert.equal(typeof name, 'string'), humanist(values)))
  assert.equal(new Set([...studies, ...presets]).size, studies.length + presets.length)
})

test('the ring accent stays an accent', () => {
  // _ring is the reserved name of the accent on å. A shared piece may not use it.
  assert.doesNotMatch(humanist(), /^_(grave|acute|hat|tilde|macron|breve|dotabove|dots|ring|doubleacute|caron|cedilla|ogonek):/m)
  const { top, bottom } = box(design(), 'o')
  assert.ok(top - bottom > 400)
})
