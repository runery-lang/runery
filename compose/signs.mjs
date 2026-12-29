// The punctuation program operates in a local upright frame. Slant once after
// composition. Quotation, dashes and accent marks reuse the same instruments.
import { glyph, oval as O, rect, Shape, withBearings } from '../dist/index.js'
import { outline as D, horizontal as H, vertical as V,punch as C } from './paths.mjs'
import { layers, sized, extent, fitted, choose, undot, blanks } from './latin.mjs'
const borrowed = { 'Ø':'O', 'ø':'o', 'Ł':'L', 'ł':'l', '$':'S', '¢':'c', '¥':'Y', '€':'C' }

// Include the pieces a sign can borrow even if they are not in the proof text.
export function signInputs(key) {
 return borrowed[key] ?? ({ 'ı':'i', 'µ':'u', 'ª':'a', 'º':'o', '¹':'1', '²':'2', '³':'3', '¼':'14', '½':'12', '¾':'34' })[key] ?? ''
}
// along measures the space beside a leaning sign along the lean, not around its box.
export function signs(source,v,substitutions={},along=false,only){
 const wants=k=>!only||only.has(k)
 const out=new Map()
 const {stem,cap,x,angular,square,soft,d,bar:t,weight:w,slant,dot,loop,seg,dash,tilde,skew,upright,marks}=v

 const frame=(parts,left,right=left)=>{
  if(!along||!slant)return fitted(layers(parts).map(skew),left,right)
  return withBearings(layers(parts).map(skew),{left:left-slant*x/2,right:right+slant*x/2,slant})
 }
 const convert=(s,a=0,b=0)=>layers(s).map(i=>i.translate(a,b))
 const reflect=(s)=>layers(s).map(i=>i.scale(-1,1))
 const turn=(s,y=cap/2)=>layers(s).map(i=>i.scale(-1,-1,[0,y]))
 const ink=(k)=>source.get(k).layers.map(upright)
 const letter=(k,W,h,a=0,b=0)=>sized(ink(k),W,h,a,b)
 const put=(k,parts,left=49,right=left)=>{
  if(!wants(k))return
  if(out.has(k))throw Error('Duplicate drawing '+k)
  const g=frame(parts,left,right)
  out.set(k,g)
 }
 const test=(k,candidates,left=46,expect)=>{
   if(!wants(k))return
   const gs=candidates.map(s=>frame(s,left))
   out.set(k,choose(k,gs,expect))
 }
 const offsets=[0,6,-6,12,-12,19,-19,26,-26,36,-36,45,-45,55,-55]
 for(const k of blanks)out.set(k,glyph(v.word))
 if(wants('ı'))out.set('ı',substitutions['ı']??undot(source.get('i')))
 const baseline=dot(0,d/2)
 const comma=(angular?D([-56,57],[0,127],[65,59],[27,-62],[-62,-127],[-79,-103],[-15,-4]):
 square?D([-61,123],[64,123],[64,-19],[-13,-113],[-61,-113],[-15,0],[-61,0]):
 D([-58,50],[-58,140,65,143,65,30],[65,-36,18,-102,-61,-131],[-72,-110],[-22,-84,11,-43,14,-4],[-30,-4,-58,16,-58,50])).scale(d/123,d/123)
 put('.',baseline,60);put(',',comma,51)
 put(':',[baseline,dot(0,x-d/2)],59);put(';',[comma,dot(0,x-d/2)],55)
 put('…',[-1,0,1].map(i=>baseline.translate(i*(d+82),0)),62)
 const ex=angular?D([-w*.7,632],[0,715],[w*.7,632],[t*.47,210],[0,174],[-t*.47,210]):
 square?rect(-w*.63,208,w*1.26,492):
 D([-t*.48,207],[-w*.65,646],[-w*.69,726,w*.69,726,w*.65,646],[t*.48,207])
 const hook=angular||square?
 D([0,502],[0,612],[91,700],[329,700],[429,611],[429,452],[255,311],[255,209],[255-w,209],[255-w,345],[429-w*1.25,485],[429-w*1.25,700-t],[w,700-t],[w,502]):
 D([0,527],V(206,711),H(437,536),[437,soft&&!slant?431:351,224+t,357,224+t,235],[224+t,202],[224,202],[224,250],[224,375,437-w*1.24,soft&&!slant?472:420,437-w*1.24,535],V(201,711-t),H(0+w,527))
 const shout=[baseline,ex],query=[dot(215+t*.4,d/2),hook]
 put('!',shout,62);put('?',query,40)
 put('¡',turn(shout,x/2),57);put('¿',turn(query,x/2),42)
 const quoted=sized(comma,d*.93,226,-d*.465,cap-212)
 const tick=angular?D([-45,662],[0,710],[45,662],[18,501],[-18,501]):D([-w*.49,700],[w*.49,700],[w*.33,478],[-w*.33,478])
 const twice=(s,gap)=>[s,convert(s,gap,0)]
 const open=turn(quoted,cap-99)
 put("'",tick,60);put('"',twice(tick,w+54),55)
 put('’',quoted,55); put('‘',open,55); put('‚',comma,55)
 put('”',twice(quoted,d+40));put('“',twice(open,d+40));put('„',twice(comma,d+42))
 const z=x*.52
 for(const [k,span] of [['-',302],['–',488],['—',897],['_',540],['−',498]])put(k,dash(0,k==='_'?-125:k==='−'?288:z,span,k==='-'?t*1.13:t),k==='_'?14:43)
 put('·',dot(0,z,d*.45),68);put('•',dot(0,z,d*.9),95)
 for(const [k,code] of [['´','\u0301'],['\x60','\u0300'],['¨','\u0308'],['¯','\u0304'],['¸','\u0327']])put(k,convert(marks[code],0,k==='¸'?0:x+51))
 put('~',tilde.scale(1.48,1.2).translate(0,225),48)
 put('^',sized(marks['\u0302'],428,319,0,381))
 const slash=seg(0,-96,354,770,t)
 put('/',slash,25);put('\\',reflect(slash),25)
 put('|',rect(0,-161,t,957),83)
 put('¦',[rect(0,-161,t,398),rect(0,393,t,403)],83)
 const p=angular?D([218,795],[0,534],[0,72],[218,-195],[253,-169],[w,113],[w,490],[253,769]):
 D([211,795],[67,660,0,521,0,298],[0,75,67,-65,211,-199],[242,-172],[139,-26,w,119,w,298],[w,477,139,623,242,768])
 put('(',p,48,53);put(')',reflect(p),53,48)
 const bracket=D([0,-176],[238,-176],[238,-176+t],[w,-176+t],[w,760-t],[238,760-t],[238,760],[0,760])
 put('[',bracket);put(']',reflect(bracket))
 const brace=D([275,775],[111,775,85,724,85,587],[85,437],[85,364,65,325,-18,325],[-18,268],[65,268,85,229,85,156],[85,6],[85,-131,111,-182,275,-182],[275,-182+t],[189,-182+t,85+w,-83,85+w,16],[85+w,169],[85+w,251,150,278,90,296],[150,315,85+w,342,85+w,424],[85+w,577],[85+w,676,189,775-t,275,775-t])
 put('{',brace);put('}',reflect(brace))
 const chevron=(W,H,y,gauge)=>D([W,y+H],[0,y+gauge*.49],[0,y-gauge*.49],[W,y-H],[W,y-H+gauge],[gauge*1.28,y],[W,y+H-gauge])
 const small=chevron(189,181,z,t*.98)
 put('‹',small);put('›',reflect(small));put('«',twice(small,170));put('»',reflect(twice(small,170)))
 const angle=chevron(440,237,290,t*1.23)
 put('<',angle);put('>',reflect(angle))
 const limit=[chevron(440,212,355,t*1.23),dash(0,52,440)]
 put('≤',limit);put('≥',reflect(limit))
 const plus=[dash(-230,291,460),rect(-t/2,61,t,460)]
 put('+',plus,63);put('±',[convert(plus,0,69),dash(-230,0,460)],62)
 const eq=[dash(0,208,460),dash(0,389,460)]
 put('=',eq,57);put('≠',[eq,seg(80,-5,380,590,t*.87)])
 put('×',plus.map(s=>s.rotate(45,[0,291]).scale(1.15,1.15,[0,291])),70)
 put('÷',[dash(-230,291,460),dot(0,98,d*.43),dot(0,484,d*.43)])
 put('†',[rect(-t*.55,-120,t*1.1,848),dash(-190,498,380)])
 put('‡',[rect(-t*.55,-120,t*1.1,848),dash(-190,498,380),dash(-190,112,380)])
 put('*',[0,60,120].map(a=>rect(-t*.46,331,t*.92,390).rotate(a,[0,526])),43)
 put('#',[seg(82,-8,203,700,t),seg(302,-8,423,700,t),dash(-4,212,475),dash(36,468,475)])
 const arrow=D([0,-t/2],[0,t/2],[541-t*.62,t/2],[351,211],[351+t*.73,211+t*.72],[659,0],[351+t*.73,-211-t*.72],[351,-211],[541-t*.62,-t/2])
 for(const [i,k] of [...'→↑←↓'].entries())put(k,arrow.rotate(90*i,[329.5,0]).translate(0,300),57)
 put('↔',[arrow,arrow.scale(-1,1)].map(s=>s.translate(0,300)),50)
 put('¬',[rect(0,370,480,t),rect(480-t,156,t,229)])
 const disc=loop(0,0,133,Math.min(73,Math.round(t*.81)))
 put('°',disc.translate(0,575))
 const perc=[disc.translate(143,573),seg(104,-15,550,718,t*.8),disc.translate(506,126)]
 put('%',perc,48);put('‰',[perc,disc.translate(811,126)])
 // A separate optical size for miniature numerals. Protect the crossbar and
 // open up joins that would close when a full figure was reduced directly.
 const smallWidth=Math.round(Math.min(79,Math.max(52,w*.73)))
 const tiny={
   1:D([10,218],[10,271],[112,331],[143,331],[143,0],[143-smallWidth,0],[143-smallWidth,255]),
   2:D([1,0],[1,42],slant?[1,138,159,174,159,239]:[72,112,159,179,159,239],[159,296,73,302,smallWidth,218],[0,218],[3,370,231,373,231,248],[231,165,146,104,86,56],[235,56],[235,0]),
   // Separate the extrema of each turn. A single half-circle cubic
   // develops a visibly flat side in a small oblique numeral.
   3:slant||square?
     D([0,87],[60,87],V(113,43),H(167,97),[167,130,137,145,77,145],[77,193],
       [135,193,156,219,156,243],V(110,286),H(64,246),[5,246],V(115,333),H(225,248),
       [225,216,202,179,170,172],[211,160,236,132,236,95],V(118,-3),H(0,87)):
     D([0,87],[60,87],[63,27,167,33,167,97],[167,136,137,145,77,145],[77,193],[135,193,156,213,156,243],[156,292,71,304,64,246],[5,246],[8,362,225,363,225,248],[225,206,202,179,170,172],[211,160,236,139,236,95],[236,-33,4,-38,0,87]),
   4:C(D([143,0],[143,67],[0,67],[0,117],[153,331],[208,331],[208,122],[243,122],[243,67],[208,67],[208,0]),D([143,122],[143,231],[65,122]))
 }
 const mini=(k,W,h,xx,yy)=>(square||slant&&k!=='2')?letter(k,W,h,xx,yy):sized(tiny[k],W,h,xx,yy)
 // Before replacing the family's three by the optical miniature, try
 // keeping the major-to-minor axis ratio of its native bowls. Stretching
 // a condensed ball terminal into a standard slot can flatten the turn.
 const reducedThree=(W,h,y,widthScale=1)=>{
   const body=ink('3'),bounds=extent(body)
   const width=Math.max(W*.75,Math.min(1.1*W,bounds.w*h/bounds.h*widthScale))
   return sized(body,width,h,(W-width)/2,y)
 }
 // Give a short flag a continuous diagonal up to the tip when
 // reduction and slant crowd the join on the full-size drawing.
 const shortOne=(W,h,y)=>sized(
   D([10,200],[10,267],[143,331],[143,0],[143-smallWidth,0],[143-smallWidth,264-smallWidth*.48]),
   W,h,0,y)
 for(const k of '¹²³'){
  if(!wants(k))continue
  const small=mini('¹²³'.indexOf(k)+1+'',k==='¹'?154:237,352,0,354)
  if(k==='¹'&&slant&&!square)test(k,[small,shortOne(154,352,354)],35)
  else if(k==='³'&&(slant||square))test(k,[small,reducedThree(237,352,354),reducedThree(237,352,354,.9),sized(tiny[3],237,352,0,354)],35)
  else put(k,small,35)
 }
 for(const [k,a,b] of [['¼','1','4'],['½','1','2'],['¾','3','4']]){
  if(!wants(k))continue
  const A=mini(a,a==='1'?151:226,328,0,372), B=mini(b,229,328,493,0)
  const slash=seg(128,-14,546,716,Math.min(56,t))
  // Try the family's own figure and its optical alternate with
  // the same numerator. Change the flag only if both still fail.
  if((slant&&!square)||(square&&a==='3')){
   const alternate=b==='4'?sized(tiny[4],229,328,493,0):letter('2',229,328,493,0)
   const choices=[[A,slash,B],[A,slash,alternate]]
   if(a==='1'){
    const smallOne=shortOne(151,328,372)
    choices.push([smallOne,slash,B],[smallOne,slash,alternate])
   }else{
    // Reuse the optical three for both the superscript and numerator.
    for(const scale of [1,.9]){
     const reduced=reducedThree(226,328,372,scale)
     choices.push([reduced,slash,B],[reduced,slash,alternate])
    }
    const smallThree=sized(tiny[3],226,328,0,372)
    choices.push([smallThree,slash,alternate],[smallThree,slash,B])
   }
   test(k,choices,49)
  }
  else put(k,[A,slash,B])
 }
 const ordinal=C(O(136,554,136,154),O(136,554,136-smallWidth,154-t*.76))
 for(const [k,b] of [['ª','a'],['º','o']]){
  if(!wants(k))continue
   const shape=square?letter(b,284,307,0,400):b==='o'?ordinal:[ordinal,slant?D([228,410],[228+smallWidth,400],[228+smallWidth,707],[228,695]):rect(228,400,smallWidth,307)]
   put(k,[shape,dash(0,318,284,t*.66)])
 }
 const tag=loop(0,326,364,Math.min(59,t*.78))
 const cw=Math.min(80,w*.76)
 put('©',[tag,D([157,416],[114,603,-181,566,-181,326],[-181,86,114,49,157,236],[157-cw,248],[47,139,cw-181,163,cw-181,326],[cw-181,489,47,513,157-cw,404])])
 // In a backslant the exit from the bowl of the small R can fall
 // behind the leg. Lift its handle without moving the waist or foot.
 const shoulder=324+Math.min(4,Math.max(0,-slant*100))
 put('®',[tag,C(D([-147,125],[-147,524],[14,524],[191,524,175,shoulder,73,299],[183,129],[98,129],[4,284],[-147+cw,284],[-147+cw,129]),D([-147+cw,344],[9,344],[105,344,106,464,9,464],[-147+cw,464]))])
 const tm=D([320,372],[320,700],[401,700],[509,493],[610,700],[695,700],[695,372],[695-cw,372],[695-cw,596],[536,398],[487,398],[320+cw,596],[320+cw,372])
 put('™',[rect(0,648,278,52),rect(139-cw/2,372,cw,309),tm])
 put('¤',[loop(0,310,199,t),...[45,135,225,315].map(a=>rect(-t/2,474,t,151).rotate(a,[0,310]))])
 for(const [k,b] of Object.entries(borrowed)){
  if(!wants(k))continue
  const a=ink(b),q=extent(a),gauge=Math.min(65,t*.79)
  const variants=offsets.map(j=>{
   const x=q.cx+j,y=q.cy+j
   if(k==='Ø'||k==='ø')return [a,seg(q.l+q.w*.075+j,q.b-22,q.r-q.w*.075-j,q.t+22,gauge)]
   if(k==='ł'||k==='Ł')return [a,seg(q.l-77,y-81,q.l+(k==='ł'?q.w+41+Math.abs(j)*1.5:q.w*.62),y+113,gauge)]
   if(k==='$'||k==='¢')return [a,rect(x-gauge/2,q.b-91,gauge,q.h+185)]
   if(k==='¥')return [a,...[y-143,y-33].map(r=>dash(q.l+q.w*.20,r,q.w*.60,gauge))]
   return [a,...[y+59,y-59].map(r=>dash(q.l-54,r,q.w*.84,gauge))]
  })
  // In a wide dollar the upright through the S can expose a short
  // reverse turn beside its end cuts. Keep both tips and the stem.
  if(k==='$')variants.push([a.map(dollarReturns),rect(q.cx-gauge/2,q.b-91,gauge,q.h+185)])
  test(k,variants,46)
 }
 const pound=D([20,0],[20,52],[112,91,96,198,96,402],[96,650,216,758,438,682],[407,684-t],[239,741-t,96+w,586,96+w,402],[96+w,248,161,126,109,w],[468,w],[468,0])
 put('£',[pound,dash(-3,321,339)])
 const pilcrow=[D([298,700],[298,255],[127,255,-18,315,-18,475],[-18,638,117,700,298,700]),rect(237,-149,t*1.22,849),rect(366,-149,t*1.22,849),rect(272,700-t,243,t)]
 put('¶',pilcrow)
 if(wants('µ')){
  const mu=ink('u'),qb=extent(mu)
  if(slant)put('µ',D([0,-202],[0,x-10],[stem,x],[stem,173],[stem,66,349,66,349,173],[349,x-9],[349+stem,x],[349+stem,0],[362,12],[350,70],[310,-7,207,-24,stem,35],[stem,-190]))
  else test('µ',offsets.map(j=>[mu,rect(qb.l+j,-204,Math.min(stem,qb.w*.255),x*.84)]),47,{bodies:1})
 }
 const hookSection=D([389,599],[343,799,36,742,36,550],[36,512,45,476,97,432],[-39,362,-42,236,105,153],[201,100],[325,36,257,-42,159,-10],[121,-1,114,34,107,59],[27,39],[73,-161,380,-104,380,88],[380,126,371,162,319,206],[455,276,458,402,311,485],[215,538],[91,602,159,680,257,648],[295,639,302,604,309,579])
 const holeSection=D([165,389],[253,341],[314,309,314,271,254,244],[163,293],[102,325,102,363,165,389])
 put('§',C(hookSection,holeSection))
 const at=D([579,64],[234,-147,-52,82,-52,362],[-52,585,107,760,355,760],[592,760,757,618,757,398],[757,208,669,130,542,130],[473,130,449,164,449,230],[449,573],[449+w*.80,569],[449+w*.80,229],[449+w*.80,204,537,187,568,187],[644,187,695,263,695,397],[695,574,557,701,355,701],[152,701,17,559,17,362],[17,134,248,-66,554,119])
 const ball=C(O(326,341,187,214),O(326,341,187-w*.87,214-t))
 test('@',offsets.map(j=>[at,ball.translate(j,0)]),45,{bodies:1,counters:1})
 for(const [k,shape] of Object.entries(substitutions))out.set(k,shape)
 return out
}

// Match a horizontal lip, its returning cubic and the start of a bowl.
// Stretch only that bracket toward the centre and roll into the lip on
// a horizontal tangent. Leave the neighbouring stroke width unchanged.
function dollarReturns(shape) {
  const limit = shape.bounds.top - shape.bounds.bottom
  const curves = shape.contours.map(({ edges, closed }) => {
    const revised = edges.slice()
    for (let i = 0; i < edges.length; i++) {
      const prev = edges.at(i - 1)
      const j = (i + 1) % edges.length
      const next = edges[j]
      if (prev.length !== 2 || edges[i].length !== 4 || next.length !== 4) continue
      const [tip, , inner, start] = edges[i]
      const [x,y] = tip
      const dx = start[0] - x, dy = start[1] - y
      if (Math.abs(prev[0][1] - y) > .01 || Math.abs(inner[1]-start[1]) > .01 ||
          Math.abs(next[1][1] - start[1]) > .01 || Math.abs(dx) > .09*limit ||
          Math.abs(dy) > .07*limit || dx*dy<=0 || dy*(next[3][1]-start[1])>=0) continue
      const run = 1.45*dx
      const join = [x+run,y+dy*.35]
      revised[i] = [tip,[x+run/4,y],[x+run/2,join[1]],join]
      revised[j] = [join,[next[1][0]+run-dx,join[1]],next[2],next[3]]
    }
    return Shape.from(revised, closed)
  })
  return curves[0].compound(...curves.slice(1))
}
