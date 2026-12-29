import { path } from '../dist/index.js'
import { ops } from '../scripts/runtime.mjs'

const { cos, sin, atan2, hypot, tan, PI }=Math
const halfTurn=PI/2
function ellipse(x, y, rx, ry) {
  const point=(t)=>[x+rx*cos(t),y+ry*sin(t)]
  const param=(a,b)=>atan2(ry*b,rx*a)
  const support=(a,b)=>hypot(rx*a,ry*b)
  // Cubic along a directed arc, split before a quarter turn. Use the
  // analytical tangent at both ends so an adjoining straight is flush.
  function arc(start,end,landing) {
    const count=Math.ceil(Math.abs(end-start)/halfTurn)
    const step=(end-start)/count, handle=4/3*tan(step/4)
    const p=path(...point(start))
    for(let i=0;i<count;i++){
      const t=start+i*step, u=t+step
      const [x1,y1]=point(t),[x2,y2]=point(u)
      const tip = i===count-1 && landing ? landing : [x2,y2]
      p.cubic(x1-handle*rx*sin(t),y1+handle*ry*cos(t),
        x2+handle*rx*sin(u),y2-handle*ry*cos(u),...tip)
    }
    return p.open()
  }
  return {x,y,param,support,arc,point}
}

// Find the shared tangent of the upper right and lower left turns.
// Solving each side of the stroke separately preserves both apertures.
function commonTangent(upper,lower) {
  let a=0,b=halfTurn
  for(let i=0;i<32;i++){
    const t=(a+b)/2
    const dx=sin(t),dy=-cos(t)
    const gap=(upper.x-lower.x)*dx+(upper.y-lower.y)*dy+upper.support(dx,dy)+lower.support(dx,dy)
    if(gap>0)b=t
    else a=t
  }
  return [upper.param(sin(a),-cos(a)),lower.param(-sin(a),cos(a))]
}
function cut([x,y],[u,v],angle) {
  const c=cos(angle),s=sin(angle),d=(u-x)*c+(v-y)*s
  return [x+d*c,y+d*s]
}
function stroke(a,b){
  return path(...a.start).append(a).line(...b.end).append(b.reverse()).close()
}

// Place the two centers on the writing angle. Inking the actual turns
// between those centers prevents a sheared lower curve from gaining
// weight on its way out of the bowl. Return to the unslanted source frame.
function rails({ width, cap, w, h, slant }) {
  const shift = tan(slant*PI/180) * (slant<0 ? Math.max(.49,Math.min(.76, .76-(w/cap-.12)*10)):.76)
  h = Math.min(h,cap*.133)
  w = Math.min(w,cap*.144)
  const x=225*width,y=cap*0.762
  const baseline=cap*.243
  const down=atan2(-cap*0.61,368*width-shift*cap*0.61)
  const up=atan2(cap*0.35,165*width+shift*cap*0.35)
  const flank=(side,crossing)=>{
    const hi=ellipse(x+shift*y,y,146*width+side*w/2,cap+10-y-(side<0?h:0))
    const lo=ellipse(177*width+shift*baseline,baseline,177*width-side*w/2,baseline+10-(side>0?h:0))
    const [t,u]=commonTangent(hi,lo)
    const left=hi.arc(halfTurn,hi.param(sin(down),-cos(down))+2*PI)
    const upper=hi.arc(halfTurn,t)
    const stop=lo.param(sin(up),-cos(up))+2*PI
    // The outside turn can meet the slash right at the point it becomes
    // straight. In this case carry the final handle up to the actual corner.
    // This keeps the slope and eliminates the tiny exposed line fragment.
    let landing
    if(crossing){
      const [x0,y0]=lo.point(stop)
      const gap=((crossing[1]-y0)*cos(down)-(crossing[0]-x0)*sin(down))/sin(up-down)
      if(gap>0 && gap<3)landing=[x0+gap*cos(up),y0+gap*sin(up)]
    }
    const lower=lo.arc(u,stop,landing)
    const slash=path(...left.start).append(left).line(...cut(left.end,[489*width+shift*cap*.012,cap*.012],down)).open()
    const loop=path(...upper.start).append(upper).line(...lower.start)
      .append(lower).line(...cut(lower.end,[494*width+shift*cap*.49,cap*.49],up)).open()
    return {slash,loop,crossing:left.end}
  }
  const a=flank(1), b=flank(-1,a.crossing)
  return { a, b, shift }
}

export function ampersand(values) {
  const { a, b, shift } = rails(values)
  return ops.union(stroke(a.slash,b.slash),stroke(a.loop,b.loop)).transform([1,0,-shift,1,0,0])
}

// Keep the two strokes separate until Runery welds them. As width
// changes, the slash meets either the lower curve or its straight exit.
// The visible intersection moves without changing either native path.
function editableRail(first, second, shift, extension) {
  const rail = stroke(first, second).transform([1, 0, -shift, 1, 0, 0])
  const { edges } = rail.contours[0]
  const terminal = first.contours[0].edges.length - 1
  const n = (v) => +v.toFixed(5)
  const point = ([x, y]) => n(x) + ' ' + n(y)
  let out = 'path M' + point(rail.start)
  // The final segment is the common seam at the crown. Close with Z.
  for (let i = 0; i < edges.length - 1; i++) {
    const [p, q, r, s] = edges[i]
    if (s) {
      // Equal intervals on one ellipse share a reflected handle.
      const prior = edges[i - 1]?.[2]
      const smooth = prior && q.every((v, j) => Math.abs(v + prior[j] - 2 * p[j]) < 1e-6)
      out += (smooth ? 'S' : 'C' + point(q) + ' ') + point(r) + ' ' + point(s)
    } else if (i === terminal || i === terminal + 1) {
      out += 'L$(' + n(q[0]) + '+' + extension + ') $(' + n(q[1]) + '+' + extension + 'Y)'
    } else out += 'L' + point(q)
  }
  return out + 'Z'
}

// Each terminal slides along its two parallel tangents. The writing
// angle was undone above, so both sides move in the upright frame.
export function ampersandSource(values) {
  const { a, b, shift } = rails(values)
  const leg = +(368 * values.width).toFixed(5)
  const arm = +(165 * values.width).toFixed(5)
  return [
    '_ampersand: params leg=0 arm=0',
    'let legY=$(-leg*cap*.61/' + leg + ') armY=$(arm*cap*.35/' + arm + ')',
    'slash=' + editableRail(a.slash, b.slash, shift, 'leg'),
    'return=' + editableRail(a.loop, b.loop, shift, 'arm'),
  ].join('; ') + '\n&: spine=_ampersand(leg=0,arm=0)'
}
