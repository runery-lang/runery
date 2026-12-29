// A reusable Western Latin repertoire. Character coverage is specified by code point.
// No outline data or font tables are read from the host.
import { glyph, Glyph, Shape, inspect, area, oval as O, rect } from '../dist/index.js'
import {ops} from '../scripts/runtime.mjs'
import {outline as D,punch as C,horizontal as H,vertical as V} from './paths.mjs'
export const rangeString=(lo,hi)=>Array.from({length:hi-lo+1},(_,i)=>String.fromCodePoint(i+lo)).join('')
export const plain=rangeString(32,126)
export const latin1=rangeString(160,255).replace('\u00ad','')
export const letters='ŒœŸŠšŽžŁłıİĞğŞşĀāĒēĪīŌōŪūČčŘřŇňĚěĹĺŃńŚśŹźŻżĆćŐőŰűŮůĄąĘę'
export const symbols='–—‘’‚“”„†‡•…‰‹›€™−≠≤≥←↑→↓↔'
export const western=plain+latin1+letters+symbols
export const bases='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789&ÆæŒœßÐðÞþ'
export const accents=new Map([...western].filter(k=>k!=='≠'&&k.normalize('NFD').length===2).map(k=>[k,[...k.normalize('NFD')]]))
export const blanks=' \u00a0'
export const unclutter=k=>accents.get(k)?.[0]??k
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
export const shear=(s,k)=>k?s.transform([1,0,k,1,0,0]):s
export const identity=s=>s
export const layers=a=>[a].flat(3)
export function extent(ink){
 const {left:l,right:r,bottom:b,top:t}=glyph(0,...layers(ink)).bounds
 return {l,r,b,t,w:r-l,h:t-b,cx:(l+r)/2,cy:(b+t)/2}
}
export function sized(ink,w,h,x=0,y=0){
 const a=extent(ink)
 return layers(ink).map(s=>s.translate(-a.l,-a.b).scale(w/a.w,h/a.h).translate(x,y))
}
export function fitted(ink,bearing=42,right=bearing){
 const a=extent(ink)
 return glyph(Math.round(a.w+bearing+right),...layers(ink).map(s=>s.translate(bearing-a.l,0)))
}
export function vocabulary({stem,hair,slant,cap,x,mark,word,bar:barWidth,dot:dotSize,symbolStem}){
 if(![stem,hair,slant,cap,x,word].every(Number.isFinite)||Math.min(stem,hair,word,x,cap)<=0||x>=cap||Math.abs(slant)>.8||!['round','soft','square','diamond'].includes(mark))throw Error('Choose a valid Latin mark theme')
 const angular=mark==='diamond',square=mark==='square',soft=mark==='soft'
 // Guard small apertures, but let the optical floor fall with a fine pen.
 const light=Math.min(1,stem/68)
 const bar=barWidth??clamp(Math.round(hair*.59+stem*.16),Math.round(37*light),89)
 const d=dotSize??clamp(Math.round(stem*.95),Math.round(86*light),142)
 const weight=symbolStem??clamp(Math.round(stem*.60+hair*.16),Math.round(58*light),105)
 for(const [key,value] of Object.entries({bar,dot:d,symbolStem:weight}))if(!Number.isFinite(value)||value<=0)throw Error('Expected a positive Latin '+key)
 const dot=(a,b,r=d/2)=>angular?D([a,b+r*1.21],[a+r*1.12,b],[a,b-r*1.21],[a-r*1.12,b]):square?rect(a-r,b-r*.90,2*r,1.8*r):O(a,b,r,r,soft?.574:.55228475)
 const loop=(a,b,r,t=bar*.72)=>C(O(a,b,r,r,square?.75:.55228475),O(a,b,r-t,r-t,square?.69:.55228475))
 const seg=(a,b,c,e,t=bar)=>{
   const n=Math.hypot(c-a,e-b),i=(e-b)*t*.5/n,j=(a-c)*t*.5/n
   return D([a-i,b-j],[c-i,e-j],[c+i,e+j],[a+i,b+j])
 }
 const dash=(a,b,width,t=bar)=>soft&&width>t?D([a+t/2,b+t/2],[a+width-t/2,b+t/2],H(a+width,b),V(a+width-t/2,b-t/2),[a+t/2,b-t/2],H(a,b),V(a+t/2,b+t/2)):rect(a,b-t/2,width,t)
 const tilde=D([-153,24],[-87,173,52,-18,129,121],[157,105],[91,-50,-48,135,-124,8])
 const m=clamp(Math.round(weight*.86),Math.round(49*light),84)
 const acute=angular?D([-61,0],[-99,23],[42,144],[99,94]):D([-76,0],[8,130],[42+m,130],[-28,0])
 const hat=D([-158,0],[-m/2,126],[m/2,126],[158,0],[158-m,0],[0,69],[m-158,0])
 const marks={
  '\u0300':acute.scale(-1,1),'\u0301':acute,'\u0302':hat,'\u0303':tilde,
  '\u0304':dash(-140,35,280,bar*.82),'\u0306':D([-153,115],[-119,-41,119,-41,153,115],[109,115],[76,35,-76,35,-109,115]),
  '\u0307':dot(0,52,Math.min(57,d*.47)),'\u0308':[dot(-93,50,Math.min(51,d*.445)),dot(93,50,Math.min(51,d*.445))],
  '\u030a':loop(0,70,82,clamp(bar*.66,32*light,52)),
  '\u030b':[-76,76].map(z=>acute.scale(.69,1).translate(z,0)),'\u030c':hat.scale(1,-1),
  '\u0327':D([-8,0],[-51,-78],[8,-78],[66,-78,55,-146,-65,-123],[-73,-158],[106,-201,167,-43,19,-40],[39,0]),
  '\u0328':D([24,0],[-63,-117,-32,-236,106,-135],[93,-112],[-23,-183,-24,-98,82,0])
 }
 return {stem,hair,slant,cap,x,mark,word,angular,square,soft,bar,d,weight,dot,loop,seg,dash,tilde,marks,skew:s=>shear(s,slant),upright:s=>shear(s,-slant)}
}
// Find the separate dot from the exposed outline. Keep the original stem layers
// when possible so that recomposition never introduces a second boolean union.
export function undot(g){
 const pieces=ops.outline(g).contours.map(c=>Shape.from(c.edges,true)).sort((a,b)=>b.bounds.top-a.bounds.top)
 if(pieces.length<2||pieces[0].bounds.bottom<Math.max(...pieces.slice(1).map(s=>s.bounds.top))+1)throw Error('Expected an isolated dot above the stem of i. Supply a dotless i.')
 // Compare source layers at the middle of the clear gap. PathKit works
 // in float coordinates, so its dot boundary can differ by a few ulps.
 const cut=(pieces[0].bounds.bottom+Math.max(...pieces.slice(1).map(s=>s.bounds.top)))/2
 const stem=g.layers.filter(s=>s.bounds.top<cut)
 // If the dot and stem share a compound layer, keep every exposed
 // contour below the dot. Always carry through the source anchors.
 const combined=g.layers.some(s=>s.bounds.bottom<cut && s.bounds.top>=cut)
 const ink=combined?[pieces[1].compound(...pieces.slice(2))]:stem
 return new Glyph(g.advance,ink,g.anchors)
}
export function decorate(k,g,v,{shift=0,raise=0,custom,anchor,overlap}={}){
 const [base,sign]=accents.get(k)??[]
 if(!base)throw Error('No diacritic recipe for '+k)
 const {marks,slant,upright,skew}=v
 const lower=sign==='\u0327'||sign==='\u0328',ogonek=sign==='\u0328'
 const n=extent(g.layers.map(upright)),small=base===base.toLowerCase()
 const scale=base==='i'?.82:small?1:.91
 const a=layers(custom??marks[sign]).map(s=>s.scale(scale,small?1:.88))
 const b=extent(a)
 const gap=lower?(overlap==null?17:-overlap):sign==='\u030a'?25:small?lowerGap(v):36
 const offset=sign==='\u0301'?32:sign==='\u0300'?-32:sign==='\u030b'?26:0
 let x=(ogonek?n.l+n.w*.70:n.cx)-b.cx+offset
 let y=lower?n.b-gap-b.t:n.t+gap-b.b
 if(anchor!==undefined){
   const [ax,ay]=g.get(anchor)
   x=ax-slant*ay-b.cx
   y=ay-(lower?b.t:b.b)
 }
 return new Glyph(g.advance,[...g.layers,...a.map(s=>skew(s.translate(x+shift,y+raise)))],g.anchors)
}
const lowerGap=({stem})=>clamp(Math.round(stem*.37),44,60)
export function allInk(g){
 const outline=ops.outline(g)
 return outline?.contours.filter(c=>area(c)>0).length??0
}
// Alternatives must independently pass the same strict geometry review.
// This is for small changes in the siting of cross strokes, never for dropping a part.
export function choose(k,alternatives,expect){
 let first
 for(const g of alternatives){
  first??=g
  if(!inspect(k,g,{ops,expect}).findings.some(f=>f.severity!=='note'))return g
 }
 if(!first)throw Error('No candidates for '+k)
 return first
}
