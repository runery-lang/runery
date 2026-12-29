import { test } from 'node:test'
import assert from 'node:assert/strict'
import { letters } from '../compose/letters.mjs'
import { inspectKeys } from '../compose/inspect-keys.mjs'
import { foundationPresets } from './fixtures/foundation-cases.mjs'
import { program } from '../compose/foundation.mjs'
import { oldstyle, oldstyleRegistry } from '../compose/oldstyle-foundation.mjs'

// Preserve the first proof after the fork was trimmed. Each tail was
// connected and tangent at its knots. The trouble was between knots.
const draft = `
g: upper=_bowl(cx=$(rx*.9),cy=$(x*.655),a=$(rx*.9),b=$(x*.345+past),w=$(w*.94),h=$(arc*.86)); ear=$(rx*1.45),$(x*.86),$(h*.9)@38 $(rx*2.02),$(x-tw*.18),$(tw*.62)@8 s=0 e=round; link=$(rx*.46),$(x*.41),$(h*1.05)@235 $(rx*.3),$(x*.17),$(w*.5)@S $(rx*.86),$(x*.02),$(w*.86)@-4 $(rx*1.78),$(x*-.2),$(w*.8)@S $(rx*.92),$(desc+arc*.44),$(arc*.88)@W $(rx*.1),$(x*-.235),$(w*.62)@N $(rx*.52),$(x*.03),$(h*.86)@28 s=0 e=0
j: stem=_post(low=$(x*.2),high=$(x-fd-lip)); head=_flag; tail=0,$(x*.22),$w@S 0,$(x*.05),$w@S $(-118*wd),$(desc+arc*.45),$(h*.9) s=0 e=62; dot=_dot(cx=$(0-s*.2),cy=$(x+ball/2+92+dotLift))
y: right=$(368*wd),$(x-lip) $(186*wd),0 t=$dh s=0 e=0; left=_onto(a=0,lo=$x,bx=$(186*wd+182*wd*.09),by=$((x-lip)*.09),ag=$(182*wd/(x-lip)),w=$dw,tr=$(0-lip)); tail=&right[76%],$dh@tangent &right[96%],$dh@tangent $(26*wd),$(desc+tw*.5),$(tw*.88)@186 s=cut e=round; head=_dhead(a=$(202*wd),b=0,lo=$((x-lip)*.09),w=$dw); head2=_dhead(a=$(186*wd),b=$(368*wd+lip*.41*wd),w=$dh,l=$rr,r=$lr)
`.trim()
const rules = new Set(['tail_hinge', 'tail_reversal', 'flat_loop_floor'])
function check(source) {
  const L = letters(source, { cache: false, only: 'jyg', unspaced: true })
  assert.deepEqual(L.errors, [])
  return inspectKeys(L, [...'jyg']).filter((f) => rules.has(f.rule))
}

test('tail rails and loop chords expose defects between smooth knots', () => {
  for (const slant of [-8, 0, 12]) {
    let source = oldstyle({ slant })
    for (const line of draft.split('\n')) source = source.replace(new RegExp('^' + line[0] + ': .*', 'm'), () => line)
    const hits = check(source)
    assert.deepEqual(hits.map((f) => f.key + '.' + f.rule).sort(), [
      'g.flat_loop_floor',
      'j.tail_reversal',
      'y.tail_reversal',
    ])
    for (const f of hits) {
      assert.ok(f.at.every(Number.isFinite))
      assert.ok(f.severity === 'warning')
      if (f.key === 'g') assert.ok(f.evidence.ratio > 0.39 && f.other[0] > f.at[0])
      else assert.ok(f.evidence.reversedSlope < f.evidence.incomingSlope)
    }
  }
})

test('smooth tails, straight descenders and deliberate squared loops stay clean', () => {
  for (const [name, rows] of Object.entries(foundationPresets({ values: {} }))) {
    for (const [label, values] of rows) assert.deepEqual(check(program({ name, values })), [], name + ' ' + label)
  }
  assert.deepEqual(check('foundation mono gForm=square'), [])
})

test('a tail grafted at an angle reports the hinge on the finished outline', () => {
  const L = letters('j: fill 0,430 0,0 -170,-220 -86,-220 84,0 84,430', { cache: false })
  assert.deepEqual(L.errors, [])
  const hits = inspectKeys(L, ['j']).filter((f) => f.rule === 'tail_hinge')
  assert.equal(hits.length, 1)
  assert.ok(hits[0].evidence.degrees > 30)
  assert.equal(hits[0].at[1], 0)
})

test('Old Style keeps both rails and the closed loop smooth at control limits', () => {
  for (const [key, field] of Object.entries(oldstyleRegistry)) {
    for (const value of field.choices ?? [field.min, field.max]) {
      const L = letters(oldstyle({ [key]: value }), { cache: false, only: 'gjyrst', unspaced: true })
      assert.deepEqual(L.errors, [])
      const issues = inspectKeys(L, [...'gjyrst']).filter((f) => f.severity !== 'note')
      assert.deepEqual(issues, [], key + '=' + value)
    }
  }
})

test('the y exit stays inside the projected diagonal on a deep, wide oblique', () => {
  const v = { width: 1.1, xHeight: 419, descender: 251, stem: 80, hair: 27, lip: 27, slant: 8 }
  const L = letters(oldstyle(v), { cache: false, only: 'y', unspaced: true })
  assert.deepEqual(L.errors, [])
  assert.deepEqual(inspectKeys(L, ['y']).filter(f => f.severity !== 'note'), [])
})
