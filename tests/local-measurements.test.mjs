import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { parse, expand } from '../compose/notation.mjs'
import { letters, createLetterSession } from '../compose/letters.mjs'
import { save } from '../scripts/letters.mjs'
import { editField } from '../compose/part-options.mjs'
import { ops } from '../scripts/runtime.mjs'

const draw = (src, values) => letters(src, { unspaced: true, values })
test('simultaneous bounds can follow the smallest or largest of several measures',()=>{
  const L=draw('let p=24 gapMin=10\nlet low=$(min(42,p,30,36)) high=$(max(gapMin,low,32))\nI: post(0,500,weight=$high)')
  assert.deepEqual(L.errors,[])
  assert.equal(L.values.low,24)
  assert.equal(L.values.high,32)
  for(const f of ['min(3)','max(1,2,)','abs(1,2,3)'])assert.ok(draw('let a=$('+f+')\nI: post(0,$a)').errors.length)
})

test('let and settings use one dependency graph with live inherited metrics and portable drawings', () => {
  const source = [
    'cap $height',
    'thick $w thin $(thick * .9)',
    'dot $(round(max(thick * 1.25, thin + 8))) bar $(round(thin*.85))',
    'let w=84 height=$(x + 200) z=$(asc - thin) spare=705',
    'i: body=post(0,$z); tip=dot($dot) pin center at 0,$(asc+80)',
  ].join('\n')
  const session = createLetterSession()
  for (const w of [84, 64, 96, 84]) {
    const L = session(source, { unspaced: true, values: { w } })
    assert.deepEqual(L.errors, [])
    assert.equal(L.settings.thin, +(0.9 * w).toFixed(6))
    assert.equal(L.settings.asc, 700)
    assert.equal(L.values.z, 700 - L.settings.thin)
    assert.equal(L.settings.dot, Math.round(1.25 * w))
    const part = L.extract('i')
    assert.match(part, /thick \$w thin \$\(thick\*\.9\)/)
    assert.doesNotMatch(part, /spare/)
    const again = draw(part)
    assert.deepEqual(again.errors, [])
    assert.equal(L.outline('i'), again.outline('i'))
  }
  const dynamic = parse('thick $w\nlet w=101 inherited=$thin')
  assert.equal(dynamic.values.inherited, 101)
  assert.equal(dynamic.given.thick, 101)
  assert.equal(dynamic.bindings.thick, '$w')
  assert.deepEqual(parse('let size=720\ncap $size cap 705').given, { cap: 705 })
})

test('an incremental save retains the other authored settings, even across files', async (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'runery-settings-'))
  t.after(() => rmSync(folder, { recursive: true, force: true }))
  await save(folder, 'pen', 'thick $w thin $(thick * .9) dot $(round(thin * 1.2))')
  await save(folder, 'drawing', 'let w=86\nI: ink=post(0,$cap)')
  assert.equal(draw(folder).settings.thin, 77.4)
  await save(folder, 'size', 'thick $(w + 4)')
  const original = readFileSync(join(folder, 'pen.letters'), 'utf8')
  assert.equal(original.trim(), 'thin $(thick*.9) dot $(round(thin*1.2))')
  await save(folder, 'weight', 'let w=96')
  const L = draw(folder)
  assert.deepEqual(L.errors, [])
  assert.equal(L.settings.thick, 100)
  assert.equal(L.settings.thin, 90)
  assert.equal(L.settings.dot, 108)
})
test('partial edits to nested pieces expose choices and hide their private calculations', () => {
  const src = [
    '_mark: params d=70 form=round|square|diamond; let radius=$(d / 2); tip=dot($d,form=$form) pin center at 0,$radius',
    '_stem: params w=80; let top=$(cap - w); params tip=round|diamond; let d=$(w * 1.1); body=post(0,$top,weight=$w); head=_mark(d=$d,form=$tip) +0,$(top + 10)',
    'i: ink=_stem(w=90)',
    'j: ink=_stem(w=78,tip=diamond)',
  ].join('\n')
  const L = draw(src)
  assert.deepEqual(L.errors, [])
  assert.deepEqual(L.fields('i.ink').fields, {
    w: { value: 90, source: '90' },
    tip: { value: 'round', choices: ['round', 'diamond'] },
  })
  const next = draw(src + '\nreplace i.ink: with(tip=diamond,w=$(max(88, thin + 2)))')
  assert.deepEqual(next.errors, [])
  assert.equal(next.fields('i.ink').fields.w.value, 92)
  assert.notEqual(L.outline('i'), next.outline('i'))
  assert.equal(L.outline('j'), next.outline('j'))
  assert.equal(next.outline('i'), draw(next.extract('i')).outline('i'))
  for (const patch of ['d=60', 'top=40', 'tip=square', 'w=diamond', 'tip=5']) {
    assert.match(
      draw(src + '\nreplace i.ink: with(' + patch + ')').errors.join(' '),
      /parameter|must be|Use _stem/,
    )
  }
  assert.equal(editField('with(w=5)', 'k', '$(max( .1, .5 ))'), 'with(w=5,k=$(max(.1,.5)))')
})
test('degree math and sign work inside direct drawings and a foundation line', () => {
  const src =
    'let a=$(atan2(1, -1)) u=$(sin(a)) v=$(cos(a)) dx=$(sign(v)) zero=$(sign(0)) slope=$(tan(45)) q=$(round(hypot(3,4)))'
  const p = parse(src)
  assert.deepEqual(p.errors, [])
  assert.deepEqual(p.values, { a: 135, u: 0.7071068, v: -0.7071068, dx: -1, zero: 0, slope: 1, q: 5 })
  assert.deepEqual(
    draw('let delta=4\nfoundation geometric width=$(1 - delta / 100) slant=$(atan2(0,1))').errors,
    [],
  )
  assert.equal(expand('I', parse('I: 0,0@$(atan2(1, 0)) 0,500')).items[0].k[0][3].d, 90)
})
test('cycles, mistyped values, token injection and singularities fail at the input', () => {
  for (const [s, code] of [
    ['thick $w\nlet w=$thin', /circle/],
    ['cap $(asc+20)', /circle/],
    ['thin $unknown', /Unknown measurement/],
    ['thin $w\nlet w=0', /more than 0/],
    ['let v=$(tan(270))', /tangent/],
    ['let v=$(1 2)', /Invalid measurement/],
    ['let v=$(a b)', /Invalid measurement/],
    ['let v=$(thick * 2', /Unclosed/],
    ['let v=$(sign(2,3))', /measurement/],
    ['_m: params form=round|square; foo=$form\nI: _m', /named option/],
    ['_m: params form=a|a; part=post(0,$cap)\nI: _m', /distinct choices/],
    ['_m: params form=round|square; part=dot($(form + 1))\nI: _m', /measurement/],
    ['_m: params b=81; let b=41; stem=post(0,$b)\nI: _m', /Duplicate/],
    ['_m: let t=50; stem=post(0,$t)\nI: _m(t=70)', /Unknown/],
  ])
    assert.match(draw(s + '\n').errors.join(' '), code, s)
})
test('authored cell positions replace per-letter advance declarations while centering remains available', () => {
  const body = 'I: fill 200,0 280,0 280,700 200,700'
  const regular = draw('mono 600\n' + body)
  const fixed = draw('mono 600 cell authored\n' + body)
  assert.deepEqual(fixed.errors, [])
  assert.equal(ops.outline(regular.font.get('I')).bounds.left, 260)
  assert.equal(ops.outline(fixed.font.get('I')).bounds.left, 200)
  assert.equal(fixed.outline('I'), draw('mono 600\n' + body + '; adv $mono').outline('I'))
  assert.equal(fixed.font.get('I').advance, 600)
  assert.match(draw('cell authored\n' + body).errors.join(' '), /mono width/)
})
test('Mono exports its design relationships as ordinary editable .letters', () => {
  const L = draw('foundation mono dotForm=square weight=108 contrast=.15')
  assert.deepEqual(L.errors, [])
  assert.equal(L.settings.thin, 91.8)
  assert.equal(L.settings.dot, 125)
  assert.equal(L.values.ball, 124.8)
  assert.equal(L.fields('_dot.dot').fields.form.value, 'square')
  assert.equal(L.fields('n.arch').fields.lift, undefined)
  const src = L.extract('m')
  assert.match(src, /one=_narrowArch; two=_narrowArch\(at=\$mid\)/)
  assert.doesNotMatch(src, /adv \$mono/)
  assert.equal(draw(src).outline('m'), L.outline('m'))
})

test('the self-contained measurements example works in a separate pen', () => {
  const doc = readFileSync('docs/start.md', 'utf8').split('### Reusable measurements and choices')[1]
  const example = doc.split('\x60\x60\x60')[1].slice(4) + '\ni: _short\nj: _longPost\n'
  const L = draw(example)
  const next = draw(example + 'replace _short.top: with(gap=58)\n')
  assert.deepEqual(L.errors, [])
  assert.deepEqual(next.errors, [])
  assert.notEqual(L.outline('i'), next.outline('i'))
  assert.equal(L.outline('j'), next.outline('j'))
})

test('a private variable can measure an earlier part and keeps its dependency on reuse', () => {
  const src = [
    'let width=80',
    'H: let h=$cap; upright=post(0,$h,weight=$width)',
    '_stamp: params lift=8; rail=H.upright; let size=$(&rail[row30%].thickness) rise=$(&rail[end].y + lift); dot=dot($size) pin center at 0,$(rise+size/2)',
    'i: top=_stamp(lift=14)',
    'j: rail=H.upright; let w=$(&rail[row40%].thickness); tip=dot($w) pin center at 0,$(cap+w)'
  ].join('\n')
  const session=createLetterSession()
  const a=session(src,{unspaced:true})
  const b=session(src,{unspaced:true,values:{width:90}})
  for (const L of [a,b]) {
    assert.deepEqual(L.errors,[])
    assert.deepEqual(L.fields('i.top').fields,{lift:{value:14,source:'14'}})
    assert.equal(L.fields('_stamp.dot').fields.diameter.value,L.values.width)
    for (const key of 'ij') {
      assert.equal(draw(L.extract(key)).outline(key),L.outline(key))
      assert.notEqual(b.outline(key),a.outline(key))
    }
  }
  assert.equal(b.report.reused,0)
  assert.match(draw('i: post(0,80); let actual=$(&later[row70%].x); later=post(0,200)\n').errors.join(' '),/later/)
})
