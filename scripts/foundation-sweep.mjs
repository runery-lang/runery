// Replayable drawing checks for the full control range. Every sample goes
// through the language. No font build, model call or third-party drawings.
import { parameters, registry, renderRecipe } from '../compose/foundation.mjs'
import { reviewFoundation } from '../compose/base-review.mjs'
import { bases } from '../compose/latin.mjs'
import { letters } from '../compose/letters.mjs'
import { inspectKeys } from './letters.mjs'

const [name='geometric', countText='32', seedText='1234', requested=bases] = process.argv.slice(2)
const count=Number(countText)
let state=Number(seedText)
if(!Object.hasOwn(registry,name) || !Number.isSafeInteger(count) || count<0 || !Number.isSafeInteger(state)) throw Error('Use foundation-sweep.mjs family count seed [letters]')
const random=()=>((state=(Math.imul(1664525,state)+1013904223)>>>0)/4294967296)
function sample(i){
  const values={}
  for(const [key,axis] of Object.entries(registry[name])){
    const fraction=i===0?0:i===1?1:random()
    if(axis.choices) values[key]=axis.choices[Math.min(axis.choices.length-1,Math.floor(axis.choices.length*fraction))]
    else {
      const steps=Math.round((axis.max-axis.min)/axis.step)
      values[key]=Math.min(axis.max,+(axis.min+Math.min(steps,Math.floor((steps+1)*fraction))*axis.step).toFixed(6))
    }
  }
  if(name==='geometric' && (i%4===0 || values.serif===0)) Object.assign(values,{serif:0,cup:0})
  return parameters(name,values)
}
let failures=0
const counts={}
for(let i=0;i<count;i++){
  const values=sample(i)
  let issues=[]
  try{
    const source=await renderRecipe({name,values})
    const L=letters(source,{unspaced:true,only:requested,cache:false})
    for(const detail of L.errors) issues.push({key:'*',rule:'drawing',detail})
    for(const key of L.missing(requested)) issues.push({key,rule:'missing'})
    if(!issues.length) issues.push(...inspectKeys(L,L.keys),...reviewFoundation(name,L,values).findings)
  }catch(e){ issues.push({key:'*',rule:'exception',detail:e.message}) }
  if (issues.length){
    failures++
    for(const {key,rule} of issues){
      const id=key+':'+rule
      counts[id]=(counts[id]??0)+1
    }
    console.log(JSON.stringify({i,values,issues}))
  }
}
console.log(JSON.stringify({name,count,seed:+seedText,failures,counts}))
if (failures) process.exitCode=1
