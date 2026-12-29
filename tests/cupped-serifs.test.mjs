import assert from 'node:assert/strict'
import { test } from 'node:test'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { area, at, curvature, visible } from '../dist/index.js'
import { clippedRims } from '../dist/serif-rim.js'
import { renderRecipe } from '../compose/foundation.mjs'
import { fitSerifRims } from '../compose/serif-rim.mjs'
import { reviewEditorial } from '../compose/editorial-review.mjs'
import { letters } from '../compose/letters.mjs'
import { bases } from '../compose/latin.mjs'
import { ops } from '../scripts/runtime.mjs'

const affected = 'BDEFLPRÆŒÐ'
const recipe = {name:'editorial',values:{cup:8}}
const earlier = await renderRecipe(recipe,{beforeRefinement:true})
const old = letters(earlier,{unspaced:true})
const ink = (L,key) => ops.outline(L.font.get(key))
test('the generic visible check reports the actual cut edges, not the number of ink islands',()=>{
  const cuts=[]
  for(const key of bases) {
    const shape=ink(old,key)
    const report=visible(key,shape)
    const steps=report.findings.filter(f=>f.rule==='serif_step')
    if(affected.includes(key))assert.equal(report.bodies,1,key)
    for(const finding of steps){
      assert.equal(finding.severity,'error')
      assert.ok(finding.evidence.height>=6 && finding.evidence.height<=8)
      cuts.push(key)
    }
    const reversed=shape.reverse().contours.flatMap(c=>clippedRims(c))
    assert.equal(reversed.reduce((n,r)=>n+Number(r.before)+Number(r.after),0),steps.length,key)
  }
  // Æ has two walls surrounding a slot, a cut at its foot, and a sloping cut.
  assert.equal(cuts.join(''),'BBDDEEFLPRÆÆÆÆŒŒŒŒÐÐ')
  assert.equal(reviewEditorial(old,recipe.values).findings.filter(f=>f.rule==='serif_step').length,20)
})
test('refitting is idempotent, preserves counters and anchors and leaves complete cupped ends alone',()=>{
  for(const k of bases){
    const source=ink(old,k).anchor('origin',47,15)
    const fixed=fitSerifRims(source,8)
    if(!affected.includes(k))assert.equal(fixed,source,k)
    else {
      assert.notEqual(fixed,source,k)
      assert.equal(fitSerifRims(fixed,8),fixed,k)
      assert.deepEqual(fixed.anchors,source.anchors)
      assert.deepEqual(fixed.bounds,source.bounds)
      assert.deepEqual(fixed.contours.filter(c=>area(c)<0),source.contours.filter(c=>area(c)<0),k)
      assert.ok(!visible(k,fixed).findings.some(f=>f.rule==='serif_step'),k)
    }
  }
})
test('all editorial cup depths survive width, shear and outline cleanup, including one-unit dishes',async()=>{
  for(let cup=0;cup<=10;cup++){
    const values={cup,width:cup%2?1.12:.85,slant:cup%3?-10:14}
    const L=letters(await renderRecipe({name:'editorial',values}),{unspaced:true})
    assert.deepEqual(L.errors,[])
    const report=reviewEditorial(L,values)
    assert.deepEqual(report.findings,[],JSON.stringify(values))
    if(!cup){
      assert.ok(reviewEditorial(L,{cup:8}).findings.some(f=>f.key==='D'&&f.rule==='serif_depth'))
      continue
    }
    assert.deepEqual(report.measurements.D,{0:[cup],700:[cup]})
    assert.deepEqual(report.measurements.H,{0:[cup,cup],700:[cup,cup]})
    const d=ink(L,'D')
    const dish=d.contours.flatMap(c=>c.edges.flatMap((a,i,edges)=>{
      const b=edges[(i+1)%edges.length]
      return a.length===4 && b.length===4 && a[0][1]===0 && b[3][1]===0 ? [[a,b]]:[]
    }))
    assert.equal(dish.length,1)
    const [[a,b]]=dish
    assert.equal(a[2][1],cup)
    assert.equal(b[1][1],cup)
    assert.equal(b[2][1],0)
    assert.ok(Math.abs(curvature(a,1)-curvature(b,0))<.00001)
    // The end buried behind two flat arms must remain flush.
    for(const e of ink(L,'Œ').contours.flatMap(c=>c.edges)){
      if(e.length===4&&e[0][1]===e[3][1]&&[0,700].includes(e[0][1]))
        assert.equal(at(e,.5)[1],e[0][1])
    }
  }
})
test('regenerating a v5 Editorial drawing fixes every managed rim while retaining the edited row',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'runery-cup-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const file=join(dir,'foundation.letters')
  const oldText=earlier.replace(/^Z:.*$/m,'Z: H')
  writeFileSync(file,'# Runery foundation v1 '+JSON.stringify({...recipe,version:2,generator:5})+'\n'+oldText)
  const r=spawnSync(process.execPath,['runery.mjs','foundation',dir,'--json'],{encoding:'utf8'})
  assert.equal(r.status,0,(r.stderr+r.stdout).slice(0,400))
  const s=readFileSync(file,'utf8')
  assert.match(s,/^Z: H$/m)
  assert.match(s,/"generator":6/)
  const current=await renderRecipe(recipe)
  for(const k of affected)assert.equal(s.split('\n').find(l=>l.startsWith(k+': ')),current.split('\n').find(l=>l.startsWith(k+': ')))
  assert.deepEqual(reviewEditorial(letters(s,{unspaced:true}),recipe.values).findings,[])
})
