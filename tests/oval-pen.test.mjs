import assert from 'node:assert/strict'
import {test} from 'node:test'
import {area,section,inspect,rect,glyph} from '../dist/index.js'
import {ops} from '../scripts/runtime.mjs'
import {letters} from '../compose/letters.mjs'
import {renderRecipe,parameters} from '../compose/foundation.mjs'
import {reviewFoundation,baseTopology} from '../compose/base-review.mjs'
import {bases} from '../compose/latin.mjs'
import {inspectKeys} from '../scripts/letters.mjs'

const stroke='loop 200,480@E:top 400,250@S:right 200,20@W:bottom 0,250@N:left oval=0.56'
const raw=(source)=>letters(source,{unspaced:true})
test('oval quadrants retain editable extreme knots, width and opposite winding',()=>{
  for(const slant of [0,12,-10]){
    const L=raw('thick 80 thin 60 slant '+slant+'\no: bowl='+stroke+'\np: o.bowl; stem=&bowl[right] 400,-200\nq: o.bowl[top:bottom]\nb: o.bowl fx\nc: o.bowl sx=1.12')
    assert.deepEqual(L.errors,[])
    const shape=ops.outline(L.font.get('o'))
    assert.deepEqual(shape.contours.map(c=>Math.sign(area(c))),[1,-1])
    assert.equal(shape.bounds.top,510)
    assert.equal(shape.bounds.bottom,-10)
    assert.ok(shape.contours.every(c=>c.edges.length===4))
    const expected=60+20*Math.cos(slant*Math.PI/180)**1.4
    for (const k of 'obc') {
      const ink=section(ops.outline(L.font.get(k)),[0,250]).ink
      assert.equal(ink.length,2)
      for (const [l,r] of ink)assert.ok(Math.abs((r-l)*Math.cos(slant*Math.PI/180)-expected)<.005)
    }
    assert.equal(L.font.get('p').bounds.bottom,-200)
    assert.ok(L.font.get('q').bounds.right-L.font.get('q').bounds.left < shape.bounds.right-shape.bounds.left)
  }
})
test('a malformed oval reports the failing stroke, while normal loops stay available',()=>{
  for(const [source,reason] of [[stroke.replace('loop ',''),/four-knot/],[stroke.replace('0.56','1.5'),/handle fraction/],
    [stroke.replace('400,250','400,270'),/tangent|extrema/],[stroke.replace('@S','@W'),/tangent/],[stroke.replace('400,250','70,250'),/extrema/]]){
    assert.match(raw('o: '+source).errors.join(' '),reason)
  }
  assert.match(raw('thick 460 thin 30\no: '+stroke).errors.join(' '),/closes its counter/)
  assert.deepEqual(raw('o: '+stroke.split(' oval')[0]).errors,[])
})

test('translated e keeps the whole right lobe in the merged ligatures',async()=>{
  // In this old pen plan a rounding-sensitive path union silently lost
  // one third of the right curve. Keep the original reproducer frozen.
  const values={width:1.02,capHeight:689,xHeight:511,weight:91,contrast:.05,roundness:1.02,aperture:7,bar:310,serifWeight:.48,serif:48,serifBracket:.58,serifTension:.58,cup:2,slant:0}
  const s=await renderRecipe({name:'geometric',values})
  const old=`cap 689 x 511 asc 729 desc -210
thick 91 thin 86 slant 0
_round: bowl=loop 224.4,478@E:top 383.704,413.454 448.8,255.5@S:right 383.704,97.546 224.4,33@W:bottom 65.096,97.546 0,255.5@N:left 65.096,413.454
o: _round
e: bowl=440.64,215.822@N 224.4,478@W 0,255.5@S 224.4,33@E 412.539,114.618@58 e=-23; bar=0,253.322 440.64,253.322 t=75
æ: bowl=o.bowl; e.bowl +448.8,0; e.bar +448.8,0; stem=448.8,0 448.8,511
œ: o.bowl; e.bowl +448.8,0; e.bar +448.8,0`
  for(const source of [old,s]){
    const L=raw(source)
    assert.deepEqual(L.errors,[])
    for(const key of 'æœ'){
      const ink=ops.outline(L.font.get(key))
      assert.equal(inspect(key,L.font.get(key),{ops}).counters,2)
      assert.ok(ink.bounds.right - ink.bounds.left > 970)
      assert.ok(section(ink,[0,476]).ink.length>=2)
    }
  }
})
test('all managed drawings have explicit topology checks, including disconnected dots and ligatures',async()=>{
  const values=parameters('geometric')
  const L=raw(await renderRecipe({name:'geometric',values}))
  assert.deepEqual(reviewFoundation('geometric',L,values).findings,[])
  for(const key of bases)assert.ok(baseTopology('geometric',key))
  const replacement={œ:L.font.get('o'),i:L.font.get('l'),Z:glyph(610,rect(40,0,90,700),rect(400,0,90,700))}
  const font={keys:L.font.keys,get:k=>replacement[k]??L.font.get(k)}
  const hits=reviewFoundation('geometric',{...L,font},values).findings
  for(const [key,rule] of [['œ','counter_count'],['i','body_count'],['Z','body_count']])assert.ok(hits.some(f=>f.key===key&&f.rule===rule))
})
test('eth reserves air above the bowl, and the hook and cross-stroke agree at low contrast',async()=>{
  for(const values of [{capHeight:667,xHeight:510,contrast:.2,slant:-10,width:1.15,weight:91},{width:.8,capHeight:674,xHeight:466,weight:66,contrast:.22,serif:8,slant:-8},{capHeight:660,weight:104,xHeight:540,width:.78,slant:14,contrast:0}]){
    const source=await renderRecipe({name:'geometric',values})
    const L=letters(source,{unspaced:true,only:'fð&ß'})
    assert.deepEqual(L.errors,[])
    assert.deepEqual(reviewFoundation('geometric',L,values).findings,[])
    assert.deepEqual(inspectKeys(L,L.keys),[])
  }
})
