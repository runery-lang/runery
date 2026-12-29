import { path } from '../dist/index.js'

// Ink four editable, axis-aligned extrema as cubic quadrants. Solve their
// contact points in the upright frame, with the normal thickness measured
// in the final writing angle. Each extreme can carry its own optical weight.
export function ovalPen(q, H, weight) {
  const k=q.oval
  if(!q.loop || q.k.length!==4 || !(k>0 && k<1))
    throw Error('oval needs a four-knot loop and a handle fraction between 0 and 1')
  const lean=Math.tan(H.slant*Math.PI/180)
  const points=q.k.map(([x,y])=>[x-y*lean,y])
  const center=[0,1].map(i=>(points[0][i]+points[2][i])/2)
  const radii=points.map(([x,y])=>[x-center[0],y-center[1]])
  const axes=radii.map(([x,y])=>Math.abs(x)>Math.abs(y)?0:1)
  const next=i=>(i+1)%4
  const sides=q.k.map(([x,y,w,o],i)=>{
    const axis=axes[i]
    if(axes[next(i)]===axis || Math.abs(radii[i][1-axis])>.02 ||
      radii[i][axis]*radii[(i+2)%4][axis]>=0 || o?.l || o?.r || o?.b)
      throw Error('Place oval knots at consecutive top, right, bottom and left extrema without nib offsets')
    const [u,v]=q.k[next(i)], [a,b]=q.k[(i+3)%4]
    const g=Math.atan2(v-b,u-a)
    if(o?.d!==undefined && Math.cos(o.d*Math.PI/180-g)<.99999)
      throw Error('The heading must follow the oval tangent')
    const width=w===undefined?weight({p:[x,y],g,k:1/Math.abs(radii[i][axis])},i):w*(q.w??1)
    const half=width*.5*(axis===0?Math.hypot(1,lean):1)
    if(half>=Math.abs(radii[i][axis]))throw Error('The oval pen closes its counter. Increase the radius or reduce the stroke weight.')
    return half*Math.sign(radii[i][axis])
  })
  const rim=sign=>{
    const ends=points.map((p,i)=>p.map((x,j)=>x+(j===axes[i]?sign*sides[i]:0)))
    const contour=path(...ends[0])
    for(let i=0;i<4;i++){
      const a=ends[i],b=ends[next(i)]
      const h=a.map((x,j)=>x+(j===axes[i]?0:k*(b[j]-x)))
      const t=b.map((x,j)=>x+(j===axes[i]?k*(a[j]-x):0))
      contour.cubic(...h,...t,...b)
    }
    return contour.close()
  }
  return rim(1).compound(rim(-1).reverse()).transform([1,0,lean,1,0,0])
}
