// The same .letters pieces can be pasted into a blank project. Positions on
// the skeleton come from the family, while each post uses the current pen.
export function posts(serif) {
  const plain = '0,$low 0,$high'
  const pair = (foot,head)=>serif ? 'post($low,$high,foot='+foot+',head='+head+')' : plain
  return `_post: params low=0 high=$cap; ink=${serif?'post($low,$high)':plain}
_cap: post=_post
_base: params low=0 high=$cap; post=${pair('both','none')}
_high: params low=0 high=$cap; post=${pair('none','both')}
_shoulder: post=_high(low=$(cap*292/700))
_hook: post=_high(low=70,high=$x)
_shaft: post=_base(high=$(x-thin/2))
_lower: post=_post(high=$x)
_long: post=_post(high=$asc)
_binding: params low=0 high=$cap; post=${pair('left','left')}
_branch: params low=0 high=$x; post=${pair('both','left')}
_belly: params low=0 high=$asc; post=${pair('left','both')}
_back: params low=0 high=$asc; post=${pair('right','both')}
_short: params low=0 high=$x; post=${pair('right','right')}
_drop: post=_branch(low=$desc)
_return: params low=$desc high=$x; post=${pair('both','right')}
_thorn: post=_post(low=$desc,high=$asc)
`
}

const unit = value => Math.max(0, Math.min(1, value))

export function bowlPieces(X,{roundness,notch,weight,serif}) {
  // A shorter notch fills the join. Leave room for the flag on narrow,
  // heavy and bracketed cuts, and keep the user's positive notch travel.
  const room = unit((X(440) - 343.2) / 79.2) * unit((132 - weight) / 28) * unit(1 - serif / 50)
  const lift = .105 * room
  const adjusted = lift + notch * (notch > 0 ? 1 - lift / .12 : 1)
  const turn = 'roundness='+roundness+',notch='+adjusted.toFixed(6)
  return `_leftBowl: params span=${X(440)}; bowl=bowl($span,${turn})
_rightBowl: params span=${X(440)}; bowl=bowl($span,stem=right,${turn})
`
}
export function arches(X,{roundness,shoulder,shoulderJoin,shoulderWidth,weight,serif}) {
  // A shared shoulder for n, h, m and the inverted u. The open r has
  // its own return and terminal. Allow for the entry lift from fullness.
  const room = unit((X(338 * shoulderWidth) - weight - 165) / 55) * unit(1 - serif / 50)
  const pressure = unit((weight - 66) / 20)
  const entry = .686 + room * (.18 + .094 * pressure) - .5 * Math.max(0, shoulder)
  const pen = 'apex=.57,roundness='+roundness+',fullness='+shoulder
  const cupEntry = .77 + room * .19 - .5 * Math.max(0, shoulder)
  const cupRise = .50 - .11 * room - Math.max(0, weight - 104) * .0015
  // Enter both sides of the counter at zero curvature. Raise the turns
  // together for fuller shoulders, leaving the cup its own starting height.
  const rise = base => +(base + .17 * shoulder + .18 * (roundness - 1)).toFixed(4)
  return `_shoulderWide: params span=${X(378*shoulderWidth)}; stroke=arch($span,smooth=on,entry=${entry},stemRise=${rise(shoulderJoin + .04 - .09 * room)},${pen})
_shoulderNarrow: stroke=_shoulderWide(span=${X(338*shoulderWidth)})
_cup: n.stem; arch=arch(${X(378*shoulderWidth)},turn=cup,smooth=on,entry=${cupEntry},stemRise=${rise(cupRise)},${pen})
`
}

// The bowls are separate named strokes. The link enters the upper loop
// from the side and runs out tangent to the top of the lower loop.
export function doubleG({x,w,h,descender,X,roundness,earLength}) {
  const n=v=>+v.toFixed(3)
  const thin=n(Math.min(h*.85,x*.145))
  const weight=n(w*.91)
  const upperHeight=n(.68*x+10)
  const upper=n(x+10-upperHeight/2)
  const lowTop=n(.145*x)
  const bottom=-descender-10
  const lower=n((lowTop+bottom)/2)
  const k=n(.552285+(roundness-1)*.15)
  const ring='k='+k+',weight='+weight+',thin='+thin
  const mouth=n(x+10-upperHeight+thin/2)
  const link=n(lowTop-thin/2)
  const top=`oval(${X(198)},${upper},${X(179)},${n((upperHeight-thin)/2)},${ring})`
  const low=`oval(${X(211)},${lower},${X(211)},${n((lowTop-bottom-thin)/2)},${ring})`
  const join=`link(${X(153)},${n(mouth+thin*.26-link)},${X(53)},thin=${thin}) pin end at &looped[top]`
  const ear=`${X(313)},${n(x-56)}@29 ${X(342+112*earLength)},${n(x-thin*.45)}@E t=${thin} e=flat`
  return `g: bowl=${top}; looped=${low}; link=${join}; ear=${ear}`
}
