// A practical extension pass. Reuse authored shapes, compute the spacing for base
// letters once, project those pairs to their composites and guard actual ink.
import { family,glyph,Glyph,inspect,reviewer } from '../dist/index.js'
import {ops} from '../scripts/runtime.mjs'
import {fitSpacing} from './spacing.mjs'
import {spacingRules} from './rhythm.mjs'
import {diskClearance} from './clearance.mjs'
import {repairGlyph} from './finish.mjs'
import {signs} from './signs.mjs'
import {vocabulary,decorate,blanks,accents,bases,western,unclutter} from './latin.mjs'
export {western,accents,bases} from './latin.mjs'

// Refit only generated symbols in a fixed cell. Authored glyphs and their
// anchors keep their exact positions. Apply compression in the unslanted
// frame so that horizontal fitting does not change the writing angle.
export function cell(g,advance,minimum,kit){
 if(!g.layers.length)return glyph(advance)
 const layers=g.layers.map(kit.upright)
 const {left,right}=glyph(0,...layers).bounds
 const room=advance-Math.ceil(minimum*Math.hypot(1,kit.slant))-4
 if(room<=0)throw Error('Leave more room inside the fixed cell')
 const scale=Math.min(1,room/(right-left)),dx=(advance-scale*(right+left))/2
 return glyph(advance,...layers.map(s=>kit.skew(s.scale(scale,1).translate(dx,0))))
}

export function completeLatin(core,theme,{spacing={},overrides={},supplements={},placement={},policy={},allowance=110,fixedPitch}={},kit=vocabulary(theme)){
 const at=performance.now()
 for(const k of bases)if(!core.keys.includes(k))throw Error('Missing base '+k)
 for(const k of Object.keys(overrides))if([...k].length!==1||!western.includes(k)||bases.includes(k)||blanks.includes(k)||!(overrides[k] instanceof Glyph)||!overrides[k].layers.length)throw Error('Supply a visible sign or composite override for '+k)
 // Keep extra characters in the same fit and clearance pass as the Latin set.
 // A swash can sit under a neighbor or reach beyond an intervening mark.
 const extra=Object.keys(supplements)
 for(const k of extra){
   const scalar=[...k].length===1&&!/[\ud800-\udfff\p{Cc}\s]/u.test(k)&&!western.includes(k)
   const named=/^[a-zA-Z][a-zA-Z0-9._]{1,62}$/.test(k)&&!Object.hasOwn(Object.prototype,k)
   if(!(scalar||named)||!(supplements[k] instanceof Glyph)||!supplements[k].layers.length)
     throw Error('Supply a distinct, visible character or named alternate for '+k)
 }
 const characters=[...western,...extra]
 const drawn=signs(core,kit,overrides,spacing.bearingFrame==='writing'),input=family(core.name,{}),repairs=[]
 const minimum=spacing.minimum??(fixedPitch?8:26)
 if(fixedPitch)for(const [key,g] of [...core.keys.map(k=>[k,core.get(k)]),...Object.entries(overrides),...Object.entries(supplements)]){
   if(g.advance!==fixedPitch)throw Error('Expected fixedPitch '+fixedPitch+' for '+key+', got '+g.advance)
 }
 for(const k of characters){
   if(accents.has(k))continue
   const native=Object.hasOwn(supplements,k)||bases.includes(k)
   const g=supplements[k]??(native?core.get(k):drawn.get(k))
   if(!g)throw Error('Missing sign '+k)
   const auto=fixedPitch&&!native&&!Object.hasOwn(overrides,k)&&k!=='ı'
   const res=native?{glyph:g}:repairGlyph(k,auto?cell(g,fixedPitch,minimum,kit):g)
   if(res.record?.accepted)repairs.push(k)
   input.glyph(k,()=>res.glyph)
 }
 const variant=performance.now()
 const settings={mode:'fit',slant:theme.slant,xHeight:theme.x,capHeight:theme.cap,isUpper:k=>/[\p{Lu}\p{Nd}]/u.test(k),deadband:12,...spacing,minimum}
 if (!fixedPitch) {
   // Preserve supplied pair distances as explicit constraints. Refitting
   // may move some of the distance from kerning into sidebearings.
   const supplied=core.pairs.filter(([, ,amount])=>amount!==0)
   if (supplied.length) settings.exceptions=[...supplied,...(spacing.exceptions??[])]
   // The final pass below measures every triple, including composites.
   if(input.keys.length-blanks.length>200)settings.triples=false
 }
 const spaced=fixedPitch?null:fitSpacing(input,settings)
 const table=new Map()
 const b=spaced?.font??input
 const width=fixedPitch??Math.max(kit.word,spaced.report.word.floor)
 for(const k of characters){
   if(blanks.includes(k)){table.set(k,glyph(width));continue}
   if(!accents.has(k)){table.set(k,b.get(k));continue}
   const [name]=accents.get(k),base=name==='i'?'ı':name
   const g=overrides[k]??decorate(k,b.get(base),kit,placement[k])
   table.set(k,g)
 }
 const spacedAt=performance.now()
 const keys=characters.filter(k=>!blanks.includes(k)),n=keys.length,gs=keys.map(k=>table.get(k))
 const root=keys.map(k=>accents.get(k)?.[0]==='i'?'ı':unclutter(k))
 const safe=diskClearance(minimum),off=diskClearance(2)
 const kern=new Int32Array(n*n),floor=new Float64Array(n*n)
 const pads=keys.map(()=>[0,0])
 let changes=0
 for(let i=0;i<n;i++)for(let j=0;j<n;j++){
   const idx=i*n+j,base=b.pair(root[i],root[j])
   const need=(safe(gs[i],gs[j])?.required??-Infinity)
   if(fixedPitch && need>0)throw Error('Fixed cell '+keys[i]+' / '+keys[j]+' needs '+need+' more units of clearance. Adjust the ink or reduce spacing.minimum.')
   const extra=fixedPitch?0:(off(gs[i],gs[j])?.required??0)-pads[i][1]-pads[j][0]
   if(extra>0){
     const delta=accents.has(keys[i])&&!accents.has(keys[j])?extra:(!accents.has(keys[i])&&accents.has(keys[j]))?0:Math.floor(extra/2)
     pads[i][1]+=delta; pads[j][0]+=extra-delta
   }
   floor[idx]=need
   kern[idx]=Math.max(base,need)
   if(kern[idx]!==base)changes++
 }
 // The middle glyph can sit entirely below or above its neighbors. Check the
 // outer distance for every ordered triple. A monotone correction cannot
 // cause an already protected triple to fail.
 const advance=gs.map(g=>g.advance)
 let tripleRepairs=0,maxGrowth=0
 function project(fix){
   for(let i=0;i<n;i++)for(let j=0;j<n;j++){
     const ij=i*n+j,a=advance[j]+kern[ij]
     for(let k=0;k<n;k++){
       const deficit=floor[i*n+k]-a-kern[j*n+k]
       if(deficit<=0)continue
       const short=floor[i*n+k]-advance[j]-kern[ij]-kern[j*n+k]
       if(short<=0)continue
       if(!fix||short>allowance)throw Error('Triple '+keys[i]+keys[j]+keys[k]+' needs '+short+' units')
       const bump=Math.floor(short/2)
       kern[ij]+=bump;kern[j*n+k]+=short-bump
       tripleRepairs++;maxGrowth=Math.max(maxGrowth,short)
     }
   }
 }
 project(true);if(tripleRepairs)project(false)
 const face=family(core.name,{})
 for(const [i,k] of keys.entries()){
   const g=gs[i],[l,r]=pads[i]
   if(l||r)table.set(k,new Glyph(g.advance+l+r,g.layers.map(s=>s.translate(l,0)),Object.fromEntries(Object.entries(g.anchors).map(([name,[x,y]])=>[name,[x+l,y]]))))
 }
 let positive=0
 for(let i=0;i<n;i++)for(let j=0;j<n;j++){
   const at=i*n+j,delta=pads[i][1]+pads[j][0]
   kern[at]-=delta
   if(kern[at]+delta<floor[at]||kern[at]+table.get(keys[i]).advance<=0)throw Error('Unsafe pair '+keys[i]+keys[j])
   positive=Math.max(positive,kern[at])
 }
 const word=fixedPitch??Math.max(width,positive+Math.ceil(.21*kit.x))
 for(const k of characters){
   const g=blanks.includes(k)?glyph(word):table.get(k)
   face.glyph(k,()=>g)
 }
 for(let i=0;i<n;i++)for(let j=0;j<n;j++)if(kern[i*n+j])face.kern(keys[i],keys[j],kern[i*n+j])
 const reference=typeof policy.expect==='function'?policy.expect():policy.expect
 const expect={...reference}
 for(const k of characters){
   if(blanks.includes(k))expect[k]={bodies:0,maxInk:0,...expect[k]}
   else if(accents.has(k)){
      const [a,sign]=accents.get(k),base=a==='i'?'ı':a
      const ink=inspect(base,b.get(base),{ops,deep:false})
      const marks=placement[k]?.overlap?0:(sign==='\u0308'||sign==='\u030b'?2:1)
      expect[k]={bodies:ink.bodies+marks,counters:ink.counters+(sign==='\u030a'?1:0),minInk:1000,...expect[k]}
   }else if(!expect[k])expect[k]={minInk:400}
 }
 const checks={...policy,separated:true,required:characters,expect,rules:[
   ...(policy.rules??[]).map(rule=>ctx=>rule({...ctx,keys:[...bases]})),
   ...(fixedPitch?[]:spacingRules(settings)),
   ({keys,get,check})=>{
     for(const key of keys) {
       const g=get(key)
       check(key,fixedPitch?'fixed advance':'positive advance',g.advance,fixedPitch??[1,3000])
       if(!blanks.includes(key))check(key,'visible ink',g.ink,[400,2000000])
       if(accents.has(key)){
         const a=accents.get(key)[0],base=a==='i'?'ı':a
         check(key,'base plus mark',g.ink-get(base).ink,[280,200000])
       }
     }
     check(' ','word space',get(' ').advance,fixedPitch??[Math.ceil(kit.x*.3),Math.ceil(kit.x*1.1)])
     check('\u00a0','nonbreaking space',get('\u00a0').advance,get(' ').advance)
   }
 ]}
 const report={characters:characters.length,base:bases.length,accents:accents.size,word,minimum,changes,triples:n**3,tripleRepairs,maxGrowth,repairs,targets:spaced?.report.targets??null,signsMs:Math.round(variant-at),baseSpacingMs:Math.round(spacedAt-variant),extendedSpacingMs:Math.round(performance.now()-spacedAt)}
 return {font:face,policy:checks,report,...(fixedPitch?{opentype:{metadata:{fixedPitch}}}:{}),review:()=>reviewer({...checks,ops,strict:true})(face)}
}
