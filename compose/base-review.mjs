import { reviewMono, monoTopology } from './mono-review.mjs'
import { reviewHumanist } from './humanist-review.mjs'
import { reviewOldstyle } from './oldstyle-review.mjs'
import { area, Shape } from '../dist/index.js'
import { ops } from '../scripts/runtime.mjs'
import { bases } from './latin.mjs'
import { reviewEditorial } from './editorial-review.mjs'
import { reviewGeometric } from './foundation-review.mjs'
import { reviewUprights } from './stem-review.mjs'
import { reviewRoman } from './roman-review.mjs'

// These counts describe our managed alphabets. Intentional stencil
// letters, open fours and alternate constructions remain valid in custom work.
// In particular, a valid standalone e doesn't prove its eye survived in æ.
export function baseTopology(family,key,{gForm,zeroForm,fourForm}={}) {
  if(family==='script') {
    const pair = key.match(/^([A-Za-z])\.with_([a-z])(?:_high)?$/)
    if (pair) {
      const left = baseTopology(family, pair[1])
      const right = baseTopology(family, pair[2])
      return { bodies: left.bodies + right.bodies - 1, counters: left.counters + right.counters }
    }
    const letter=key.split('.')[0]
    if(!bases.includes(letter)||letter.length!==1)return
    // Counter shapes include the return loops and crossings of the swashes.
    const counters='Af'.includes(letter)?3:'DEFHJLZbdgq8&æœÆŒÐ'.includes(letter)?2:
      'BCGIQTYaehjkloprsvwyz0469ðþÞ'.includes(letter)&&!/^s\.(high|raised)$/.test(key)?1:0
    return {bodies:'ij'.includes(letter)?2:1,counters}
  }
  if(key.length!==1 || !bases.includes(key)) return
  if (family === 'mono') return monoTopology(key, {gForm,zeroForm,fourForm})
  if(key==='0' && zeroForm==='slashed') return {bodies:1,counters:2}
  if(key==='0' && zeroForm==='dotted') return {bodies:2,counters:1}
  if(key==='4' && fourForm==='open') return {bodies:1,counters:0}
  const bodies='ij'.includes(key) ? 2 : 1
  const counters = key==='g' ? ((gForm??(family==='geometric'?'single':'double'))==='single'?1:2) :
    'B8&æœ'.includes(key) ? 2 : 'ADOPQRabdeopq0469ÆŒÐðÞþ'.includes(key) ? 1 : 0
  return {bodies,counters}
}

export function reviewFoundation(name,L,values) {
  if (name === 'mono') return reviewMono(L,values)
  const {findings,measurements}=name==='woodhouse'?reviewWoodhouse(L,values)
    : name==='script'?reviewScript(L,values):['humanist','harville'].includes(name)?reviewHumanist(L,values)
    : name==='oldstyle'?reviewOldstyle(L,values)
    : name==='geometric'?reviewGeometric(L,values)
    : (name==='roman'||name==='octavo')?reviewRoman(L,values):reviewEditorial(L,values)
  if (values.uForm) reviewUprights(L,values,findings,measurements)
  for(const key of L.font.keys) {
    const expected=baseTopology(name,key,values)
    if(!expected)continue
    const ink=ops.outline(L.font.get(key))
    const areas=ink?.contours.map(area)??[]
    const counters=areas.filter(a=>a<0).length
    if('ij'.includes(key)&&areas.length===2&&counters===0){
      const [dot,post]=ink.contours.map(c=>Shape.from(c.edges,true).bounds).sort((a,b)=>b.top-a.top)
      const gap=+(dot.bottom-post.top).toFixed(2)
      measurements[key]={...measurements[key],dotGap:gap}
      if(gap<24)findings.push({key,rule:'dot_gap',severity:'error',evidence:{gap,min:24}})
    }
    for(const [rule,wanted,actual] of [
      ['counter_count',expected.counters,counters],
      ['body_count',expected.bodies,areas.length-counters],
    ]){
      if(actual!==wanted&&!findings.some(f=>f.rule===rule&&f.key===key))
        findings.push({key,rule,severity:'error',evidence:{expected:wanted,actual}})
    }
  }
  return {ok:findings.length===0,findings,measurements}
}

function reviewScript(L,values){
 const measurements={},findings=[]
 for(const [key,count] of Object.entries({m:3,i:1,n:2,u:2})){
   if(!L.font.keys.includes(key))continue
   const advance=L.font.get(key).advance,expected=values.pitch*count
   measurements[key]={advance,stemIntervals:count}
   if(advance!==expected)findings.push({key,rule:'script_pitch',severity:'error',evidence:{advance,expected}})
 }
 return {measurements,findings}
}

// Check the full slab span, including both projections beyond the stem.
function reviewWoodhouse(L, {weight, toe, window}) {
  const measurements = {}, findings = []
  for (const [key, expected] of [['l', weight + 2 * toe], ['n', 2 * (weight + toe) + window + 6]]) {
    if (!L.font.keys.includes(key)) continue
    const {left, right} = ops.outline(L.font.get(key)).bounds
    const span = right - left
    measurements[key] = {span}
    if (Math.abs(span - expected) > .5)
      findings.push({key, rule: 'slab_span', severity: 'error', evidence: {span, expected}})
  }
  return {measurements, findings}
}
