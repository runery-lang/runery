import { oval, path, Shape, portion } from '../dist/index.js'

// A closed ellipse and a hook share the left tangent. The hook can be
// reused for the rotated nine. Its terminal is cut normal to the rise.
export function sixReturn({ width, w, h, cap, turn, k }) {
  const center=249*width
  const arc=(side)=>{
    const start=-side*w/2
    const peak=cap+10-(side<0?h:0)
    const tipX=396*width + side*h*0.325
    const tipY=cap-85 + side*h*0.38
    const left=(center-start)*k
    const right=left*Math.sqrt((peak-tipY)*0.65/((peak-turn)*(1-k)))
    const drop=(peak-turn)*(1-k)*(right/left)**2
    return path(start,turn)
      .cubic(start,turn+(peak-turn)*k,center-left,peak,center,peak)
      .cubic(center+right,peak,tipX-(peak-drop-tipY)*1.15,peak-drop,tipX,tipY)
      .open()
  }
  const outer=arc(1),inside=arc(-1)
  return path(...outer.start).append(outer).line(...inside.end).append(inside.reverse()).close()
}

// Sharp s has a tall arch, an inward stroke and an open lower bowl.
// The two returns share the same short vertical edge at the waist.
export function sharpS({ width, w, h, top, waist, k, foot }) {
  const half=w/2
  const joint=172*width
  const high=(top+waist-h/2)/2
  const low=(waist+h/2-10)/2
  const spine=(side)=>{
    const rail=-half*side, far=328*width+half*side
    const up=top-(side<0?h:0), floor=waist-h*side/2
    return path(rail,high)
      .cubic(rail,high+(up-high)*k,joint-(joint-rail)*k,up,joint,up)
      .cubic(joint+(far-joint)*k,up,far,high+(up-high)*k,far,high)
      .cubic(far,high-(high-floor)*k,joint+(far-joint)*k,floor,joint,floor)
      .open()
  }
  const outside=spine(1), inside=spine(-1)
  const upright=path(...outside.start).append(outside).line(...inside.end).append(inside.reverse())
  if(foot) upright.line(...foot.end).append(foot.reverse())
  else upright.line(half,0).line(-half,0)
  const middle=187*width
  const terminalAngle=Math.min(0.37, Math.asin(Math.min(1,(middle-half-0.38*w)/(380*width+half-middle))))
  const lower=side=>{
    const right=380*width+side*half
    const rim=waist+side*h/2, base=-10+(side<0?h:0)
    const rx=right-middle, ry=low-base
    const k = 0.552285
    const sin=Math.sin(terminalAngle),cos=Math.cos(terminalAngle)
    const x=middle-rx*sin, y=low-ry*cos
    const tangent=4/3*Math.tan(terminalAngle/4)
    return path(joint,rim)
      .line(middle,rim)
      .cubic(middle+rx*k,rim,right,low+ry*k,right,low)
      .cubic(right,low-ry*k,middle+rx*k,base,middle,base)
      .cubic(middle-rx*tangent,base,x+rx*cos*tangent,y-ry*sin*tangent,x,y).open()
  }
  const outer=lower(1),inner=lower(-1)
  return {spine:upright.close().d,bowl:path(...outer.start).append(outer).line(...inner.end).append(inner.reverse()).close().d}
}

// C, G and c take their opening from the same oval as O. Cutting the
// original cubics keeps the foot of the G coincident with the bowl of Q.
export function openEllipse({center,level,rx,ry,span,h,k,opening,bar=false,terminal=0}){
  function arc(side){
    const edges=oval(center,level,rx+side*span/2,ry+side*h/2,k).contours[0].edges
    const cut=Math.min(.84,Math.max(.14,opening-side*terminal))
    return Shape.from([portion(edges[0],cut,1),edges[1],edges[2],bar?edges[3]:portion(edges[3],0,1-cut)],false)
  }
  const outside=arc(1), inside=arc(-1).reverse()
  return path(...outside.start).append(outside).line(...inside.start).append(inside).close()
}

  // Walk an ellipse clockwise from twelve o'clock, one quadrant or
  // less at a time. Partial turns share the exact tangent of the next arc.
export const figureArc = (cx, cy, rx, ry, start, ends) => {
    const point = (t, scale = 0) => [
      cx + rx * (Math.sin(t) + scale * Math.cos(t)),
      cy + ry * (Math.cos(t) - scale * Math.sin(t)),
    ]
    const shape = path(...point(start))
    for (const end of ends) {
      const handle = (4 / 3) * Math.tan((end - start) / 4)
      shape.cubic(...point(start, handle), ...point(end, -handle), ...point(end))
      start = end
    }
    return shape.open()
  }
// A cup joins two posts at their center lines. The turn depth is a
// minimum, since wide hooks need room for the light inner contour.
export function roundedCup(span,depth,{rail,thin,join,past,side}) {
  const center=span/2
  const y=Math.max(depth,thin-past+(center-rail)*.67)
  if(!(center>rail && depth>0 && y<join && y+past>thin))throw Error('Leave room for the cup below its join')
  const arc=(rx,ry)=>figureArc(center,y,rx,ry,-Math.PI/2,[-Math.PI,-3*Math.PI/2])
  const outside=arc(center+rail,y+past)
  const inside=arc(center-rail,y+past-thin)
  const shape=path(...outside.start)
    .append(outside)
    .line(outside.end[0],join)
    .line(inside.end[0],join)
    .line(...inside.end)
    .append(inside.reverse())
  if(side==='both')shape.line(inside.start[0],join).line(outside.start[0],join)
  const left=side==='both'?join:y
  return {path:shape.close(),landmarks:{left:[0,left],right:[span,join],bottom:[center,-past],turn:[0,y]}}
}

// Two partial ellipses and one common inflection. Match curvature where the
// ellipses meet the spine. Both middle controls follow the same tangent.
// In local coordinates the tip points down. Both straight arms and
// curved returns use the same two tangent handles, measured from the lip.
export function armHandles(x,y,run,rise,tension,base=x,level=y+rise) {
  return [x,y+rise*tension,base-run*(1-tension),level]
}

export function curvedSpine(span,height,{rail,thin,upper,lower,inset,top,bottom,past,head,foot,tension,terminal}){
  const rx=upper-inset,sx=span-lower
  const ry=height+past-top,sy=bottom+past
  if(!(rx>rail && sx>rail && upper<span && lower>inset && sy>thin && ry>thin && top>bottom && inset>=0))
    throw Error('Leave space for both lobes of the spine')
  const quarter=(4/3)*Math.tan(Math.PI/8)
  const bend=(tension/quarter)**2*(1-quarter)
  // Replace the whole end quadrant. Joining at its horizontal tangent
  // avoids leaving any of the old oblique cut exposed under a new tip.
  function turn(cx,cy,x,y,angle,outer) {
    if (!terminal) return figureArc(cx,cy,x,y,angle*Math.PI/180,[0,-Math.PI/2])
    const {drop,lip,pull}=terminal
    const run=drop*.85
    if (!(drop>thin && lip>0 && drop<height/2 && run+lip<=Math.abs(x)+rail*2))
      throw Error('Leave room for the bracketed return')
    const dir=Math.sign(x)
    const point=(dx,dy)=>[cx+dir*dx,cy+y+dir*dy]
    const arc=figureArc(cx,cy,x,y,0,[-Math.PI/2])
    const tip=run+lip
    if (outer) {
      const notch=Math.asin(Math.min(.85,run*1.04/Math.abs(x)))
      const shoulder=figureArc(cx,cy,x,y,notch,[0,-Math.PI/2])
      return path(...point(tip,-past)).line(...shoulder.start).append(shoulder).open()
    }
    const [a,b,,d]=armHandles(run,thin-drop-past,run,drop+past-thin,pull)
    // Match the quarter ellipse's endpoint curvature 2(1-q)|y|/(3(qx)^2).
    const handle=quarter*Math.abs(x)*Math.sqrt(-b/((1-quarter)*Math.abs(y)))
    if (!(handle>0 && handle<run)) throw Error('Adjust pull or drop to leave room for the inner return')
    return path(...point(tip,thin-drop-past)).line(...point(run,thin-drop-past))
      .cubic(...point(a,b),...point(handle,d),...point(0,0)).append(arc).open()
  }
  function bridge(u,v,r,s,outer) {
    const first=turn(upper,top,u,v,head,outer)
    const last=turn(lower,bottom,-r,-s,foot,!outer)
    const [left,high]=first.end
    const [right,low]=last.end
    const from=high-v*tension
    const to=low+s*tension
    const y=x=>from+(to-from)*(x-left)/(right-left)
    const mid=(upper+lower)/2
    const a=left+bend*u
    const b=right-bend*r
    if(!(a<mid && mid<b && from>to))throw Error('Leave space between the turns of the spine')
    const curve=path(...first.start)
      .append(first)
      .cubic(left,from,a,y(a),mid,y(mid))
      .cubic(b,y(b),right,to,right,low)
      .append(last.reverse())
      .open()
    return {curve,middle:[mid,y(mid)]}
  }
  const outside=bridge(rx+rail,ry,sx-rail,sy-thin,true)
  const inside=bridge(rx-rail,ry-thin,sx+rail,sy)
  const a=outside.curve,b=inside.curve
  const middle=([x,y],[u,v])=>[(x+u)/2,(y+v)/2]
  return {
    path:path(...a.start).append(a).line(...b.end).append(b.reverse()).close(),
    landmarks:{top:[upper,height+past],bottom:[lower,-past],waist:middle(outside.middle,inside.middle),head:middle(a.start,b.start),foot:middle(a.end,b.end)},
  }
}
