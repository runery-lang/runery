import { path } from '../dist/index.js'

// Shared, local model of a bracket. Coordinates run from the exposed lip
// to the rail. A diagonal uses the same profile with a shear from serif().
export function bracketProfile(style, tension, incline = 0) {
  if (!(tension > 0 && tension < 1)) throw Error('Serif tension must be between 0 and 1')
  // The final few percent of tension would put almost all of the
  // horizontal movement in the first handle. Ease the upper end of the
  // control so a long foot still has room to approach the upright.
  const pull = tension <= 0.7 ? tension : 0.7 + 0.085 * Math.tanh((tension - 0.7) / 0.085)
  return (run, rise, flat = false) => {
    // A sharp lip needs only a horizontal tangent. Match first and
    // second derivatives at the knot and leave zero curvature at the rail.
    if(style==='smooth' && !flat){
      const a=.1,b=.25,m=.09+.05*tension,z=b+(1-a)/4
      return path(0,0)
        .cubic((1-4*m)*run,0,(1-2*m)*run,(1-2*z+b)*rise,(1-m)*run,(1-z)*rise)
        .cubic(run,(1-b)*rise,run,(1-a)*rise,run,rise).open()
    }
    // Match first and second derivatives at the knot, zero curvature at
    // both straight ends. Reflect the normalized controls about x+y=1.
    if(style==='smooth'){
      const a=.12+.15*tension,b=(1+a)/2,w=(1-a)/4,z=1-w
      return path(0,0).cubic(a*run,0,b*run,0,z*run,w*rise)
        .cubic(run,(1-b)*rise,run,(1-a)*rise,run,rise).open()
    }
    // A short projection has no space for an extra ledge. Merge the
    // transition into a single compact quarter turn at that size.
    if (style === 'slab' && run >= 5) {
      // Preserve a round corner even when an oblique maps a tiny slab
      // onto the short diagonal of the turn.
      const radius = Math.min(run * 0.31, rise * 0.46) * tension
      const r = Math.min(run * 0.6, rise * 0.65, Math.hypot(radius, 1.4))
      return path(0, 0)
        .line(run - r, 0)
        .cubic(run - 0.448 * r, 0, run, 0.448 * r, run, r)
        .line(run, rise)
        .open()
    }
    // A long projection needs a longer handle into the stem. Otherwise
    // the corner tightens abruptly on the last few units beside a foot.
    // At the vertical tangent the radius is 1.5 * up² / (run - across).
    const ease = (across, up, ratio) => {
      const minimum = Math.min(rise * 0.76, Math.sqrt((ratio * rise * (run - across)) / 1.5))
      return (up + minimum + Math.hypot(up - minimum, rise * 0.024)) / 2
    }
    if (style === 'wedge') {
      // Short tangents retain a straight-looking bevel without introducing
      // sharp internal corners on a strongly inclined band.
      const a = run * (0.33 + 0.2 * tension)
      const b = ease(a, rise * (0.45 - 0.12 * tension), 0.47)
      return path(0, 0)
        .cubic(a, 0, run, rise - b, run, rise)
        .open()
    }
    // Move the horizontal and vertical tangents together to carry the
    // bend along the foot without tightening its inside end abruptly.
    if (style === 'bracketed') {
      const t = (tension - 0.45) / 0.4
      // A long serif on inclined rails has less space inside the
      // vertex. Keep the bend compact as its projected lip widens.
      const fit = Math.min(1, Math.abs(incline) * 2.8) * Math.min(1, Math.max(0, (run - 30) / 20))
      const across = run * (0.45 + 0.215 * t - fit * (0.034 + 0.052 * t))
      const up = rise * (0.502 - 0.184 * t - fit * (0.05 + 0.005 * t))
      return path(0, 0)
        .cubic(across, 0, run, rise - up, run, rise)
        .open()
    }
    const across = run * (style === 'flare' ? 0.32 + pull * 0.126 : pull)
    const up =
      style === 'flare'
        ? Math.min(rise * (0.28 + 0.29 * pull), across * 4.5)
        : Math.max(rise * (1 - pull), across * 0.12)
    const handle = ease(across, up, style === 'flare' ? 0.54 : 0.48)
    return path(0, 0)
      .cubic(across, 0, run, rise - handle, run, rise)
      .open()
  }
}

// A one-sided foot stops flush on the side occupied by the bowl. Its
// underside stays flat. Only a free foot has two tips to carry a cup.
export function cleftRim(depth,lip){
  if(Math.abs(depth)>=lip)throw Error('Keep the cleft depth below the lip')
  return {fit([a,y],[b],sign){
    const x=(a+b)/2,r=(b-a)/2,d=depth*sign
    return path(a,y).cubic(a+.48*r,y,x-.22*r,y+d*.18,x,y+d)
      .cubic(x+.22*r,y+d*.18,b-.48*r,y,b,y).open()
  }}
}
export function uprightEnd(width, y, ends, spec) {
  const half = width / 2
  if (!spec || !spec.reach || ends === 'none') return path(-half, y).line(half, y).open()
  const { reach, rightReach = reach, lip, rise, cup, profile } = spec
  if (!(reach > 0 && rightReach > 0 && lip > 0 && rise > 0 && Math.abs(cup) < lip))
    throw Error('Use positive reach, lip, rise and a cup shallower than the lip')
  const left = ends !== 'right',
    right = ends !== 'left'
  const a = left ? -half - reach : -half
  const b = right ? half + rightReach : half
  // An extended head can carry a cross stroke. Its straight portion
  // continues the same lip without stretching the bracket or splitting
  // the outer cup into two lines at the stem.
  const { leftFlat = 0, rightFlat = 0 } = spec
  if (!(leftFlat >= 0 && leftFlat < reach && rightFlat >= 0 && rightFlat < rightReach))
    throw Error('Leave a positive bracket between the straight run and the post')
  const run = reach - leftFlat, otherRun = rightReach - rightFlat
  const turn = profile(run, rise, leftFlat > 0)
  const out = path(-half, y + lip + rise)
  if (left) {
    out.append(turn.translate(a + leftFlat, y + lip).reverse())
    if (leftFlat) out.line(a, y + lip)
  }
  out.line(a, y)
  // Explicit handles define a compatible curved foot even at zero depth.
  if (spec.rim && left && right) out.append(spec.rim.fit([a,y],[b,y],1))
  else if(spec.rim && left)out.append(spec.rim.fit([a,y],[0,y],1)).line(b,y)
  else if(spec.rim && right)out.line(0,y).append(spec.rim.fit([0,y],[b,y],1))
  else if ((cup || spec.cubicBase) && left && right)
    out.cubic(a + 0.28 * (b - a), y + (cup * 4) / 3, b - 0.28 * (b - a), y + (cup * 4) / 3, b, y)
  else out.line(b, y)
  if (right) {
    const other = spec.rightProfile
      ? spec.rightProfile(otherRun, rise)
      : otherRun === run && rightFlat === leftFlat
        ? turn
        : profile(otherRun, rise, rightFlat > 0)
    out.line(b, y + lip)
    if (rightFlat) out.line(b - rightFlat, y + lip)
    out.append(other.scale(-1, 1).translate(b - rightFlat, y + lip))
  } else out.line(b, y + lip + rise)
  return out.open()
}

export function upright(width, bottom, top, foot, head, spec) {
  const low = uprightEnd(width, bottom, foot, spec)
  const high = uprightEnd(width, 0, head, spec).scale(1, -1).translate(0, top).reverse()
  if (low.end[1] >= high.start[1] || low.start[1] >= high.end[1])
    throw Error('Overlapping post ends. Reduce the rise.')
  // A scroll or engraved post can grow a cusp directly out of its rail.
  // Keep tangent and foot positions exact, with the two sides independently optional.
  if(spec?.spur){
    const p=path(...low.start).append(low)
    const flank=(a,b,sign)=>{
      const reach=spec.spur,dir=Math.sign(b[1]-a[1])
      const mid=spec.level??(bottom+top)/2
      const radius=Math.min(width*.86,Math.min(Math.abs(a[1]-mid),Math.abs(b[1]-mid))*.88)
      if(!((mid-a[1])*dir>0&&(b[1]-mid)*dir>0&&radius>reach*.7))throw Error('Give the spur more space between the brackets')
      const x=a[0],dx=sign*reach,h=radius*dir
      p.line(x,mid-h)
        .cubic(x,mid-h*.38,x+dx*.17,mid-h*.15,x+dx,mid)
        .cubic(x+dx*.17,mid+h*.15,x,mid+h*.38,x,mid+h)
        .line(...b)
    }
    if(spec.spurSide==='left')p.line(...high.start)
    else flank(low.end,high.start,1)
    p.append(high)
    if(spec.spurSide!=='right')flank(high.end,low.start,-1)
    return p.close()
  }
  return path(...low.start)
    .append(low)
    .line(...high.start)
    .append(high)
    .close()
}
