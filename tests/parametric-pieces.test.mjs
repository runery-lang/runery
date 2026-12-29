import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { area, section } from '../dist/index.js'
import { ops } from '../scripts/runtime.mjs'
import { letters, createLetterSession } from '../compose/letters.mjs'
import { inspectKeys } from '../scripts/letters.mjs'
import { foundation } from '../compose/foundation.mjs'
import { stress } from './fixtures/foundation-cases.mjs'

const example='examples/foundations/pieces.letters'
const sketch=readFileSync(example,'utf8')
const draft=s=>letters(s,{unspaced:true})
const shape=(L,key)=>ops.outline(L.font.get(key))
const fingerprint=(L,key)=>shape(L,key).d
const part=(L,key,id)=>L.catalog().drawings.find(q=>q.key===key).parts.find(p=>p.name===id)

test('start without a foundation and add an alphabet using parameterized, shared .letters pieces',()=>{
  const L=draft(sketch)
  assert.deepEqual(L.errors,[])
  assert.deepEqual(inspectKeys(L,L.keys),[])
  assert.equal(L.keys.length,14)
  assert.deepEqual(new Set(L.affected(['_post'])),new Set('npPhmurR'))
  assert.equal(part(L,'p','stem').bounds[1],-210)
  assert.equal(part(L,'n','stem').bounds[1],0)
  const links=L.links()
  assert.ok(links.written<links.spelled/6)
  assert.ok(links.rows.find(r=>r.key==='R').written<36)
  const changed=draft(sketch.replace('width=338','width=287'))
  assert.equal(part(changed,'m','two').bounds[0],287)
  assert.equal(fingerprint(L,'n'),fingerprint(changed,'n'))
  assert.notEqual(fingerprint(L,'m'),fingerprint(changed,'m'))
})

test('nested pieces resolve numeric defaults in their own scope, and memoize by arguments',()=>{
  const src=`cap 703 x 490
_stem: params high=$cap base=0; post=0,$base 0,$high:head
_pair: params size=$x lower=$(size/2); left=_stem(high=$size); right=_stem(high=$lower) +280
H: _pair
I: _pair(size=700,lower=430)
J: _pair(size=$(cap-3)).right
K: _pair(size=700).left
`
  const L=draft(src)
  assert.deepEqual(L.errors,[])
  for(const [k,name,height] of [['H','left',490],['I','right',430],['J','right',350],['K','left',700]])
    assert.equal(part(L,k,name).bounds[3],height)
  assert.equal(part(L,'H','left').from,'_stem.post')
  assert.deepEqual(new Set(L.affected(['_stem'])),new Set(['_pair','H','I','J','K']))
  const draw=createLetterSession()
  draw(src)
  const next=draw(src.replace('x 490','x 510'))
  assert.equal(next.report.reused,3)
  assert.equal(part(next,'H','right').bounds[3],255)
})

test('a leg follows a live shoulder and a moved attachment, including mirrored copies',()=>{
  const L=draft(`thick 80 thin 50
P: bowl=lobe(198,372,275,700)
R: P; leg=path M-40 0 L40 0 L286 -300 L194 -300 Z pin 0,0 at &bowl[waist]
K: copy=P.bowl fx +50,0; leg=&copy[waist] 395,0
X: stem=post(0,600); slash=&stem[end] 440,0`)
  assert.deepEqual(L.errors,[])
  const pt=part(L,'P','bowl').points.find(p=>p.name==='waist')
  assert.deepEqual([pt.x,pt.y],[198,300])
  assert.deepEqual(part(L,'R','leg').bounds,[158,0,484,300])
  assert.deepEqual(part(L,'K','leg').points.map(q=>q.x),[264,395])
  assert.equal(part(L,'X','slash').points[0].y,600)
})

test('source selection keeps original instructions and only the required pieces',async()=>{
  for(const s of [sketch,await foundation('geometric',stress.Counterturn),await foundation('roman'),await foundation('editorial',{cup:8})]){
    const L=draft(s),src=L.extract('Rn')
    const A=draft(src)
    assert.deepEqual(A.errors,[])
    for(const k of 'Rn')assert.equal(fingerprint(A,k),fingerprint(L,k))
    assert.doesNotMatch(src,/^Z: /m)
    assert.equal(src,L.extract('RnnR'))
  }
  const command=spawnSync(process.execPath,['runery.mjs','links',example,'R','source','--json'],{encoding:'utf8'})
  assert.equal(command.status,0,command.stderr)
  const {source,characters}=JSON.parse(command.stdout)
  assert.equal(characters,source.length)
  assert.match(source,/^R: P; leg=&bowl\[waist\]/m)
  assert.ok(source.length<260)
})

test('precise rings use separate pressures, and closed ovals retain editable extrema on expansion',()=>{
  const L=draft(`thick 91 thin 18
O: round=ring(303,350,303,360,k=.54,inner=.62)
Q: O; dot=ellipse(303,350,32,41)
o: bowl=oval(215,250,215,251,k=.581)`)
  assert.deepEqual(L.errors,[])
  const ring=shape(L,'O')
  assert.deepEqual(ring.contours.map(c=>Math.sign(area(c))),[1,-1])
  for(const [a,b] of section(ring,[0,350]).ink) assert.ok(Math.abs(b-a-91)<.001)
  assert.equal(shape(L,'Q').contours.length,3)
  const original=L.write('o')
  assert.match(original,/:top/)
  assert.match(original,/oval=0.581/)
  assert.equal(fingerprint(draft('thick 91 thin 18\n'+original),'o'),fingerprint(L,'o'))
})

test('mistyped measurements cannot execute code, cycle, override twice or silently fall back',()=>{
  const src='_p: params h=$cap; body=0,0 0,$h\n'
  for(const [line,reason] of [
    ['_p(high=570)',/Unknown .* parameter/],
    ['_p(h=570,h=550)',/Duplicate/],
    ['_p(h=$(cap\/0))',/measurement/],
    ['_p(h=$unused)',/Unknown measurement/],
    ['_p(h=Infinity)',/Use _p/],
    ['_p(h=$(globalThis.process.exit()))',/cannot read|measurement/],
    ['post(0,600,reach=42,lip=20,cup=21)',/cup/],
    ['ring(0,0,40,40)',/counter/],
    ['arch(30)',/arch/],
    ['arch(300,wt=70)',/Unknown arch/],
    ['oval(220,250,220,220) fill',/ellipse/],
    ['_p pin 0,0 40,0',/pin/],
  ])assert.match(draft(src+'x: '+line).errors.join(' '),reason)
  assert.match(draft('_p: params h=90; a=_p(h=$(h+1))\nx: _p').errors.join(' '),/circle/)
})
