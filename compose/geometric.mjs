import { posts, arches, bowlPieces, doubleG } from './geometric-pieces.mjs'
import { bracketProfile, uprightEnd } from './ends.mjs'
import { applyAlternates } from './geometric-alternates.mjs'
import { openBowl, freeArch } from './open-joins.mjs'
import { ampersandSource } from './ampersand.mjs'
import { figureArc, sixReturn, sharpS } from './geometric-curves.mjs'
import { joinedBowls } from './bowl-joins.mjs'
import { ops } from '../scripts/runtime.mjs'
import { path, rect } from '../dist/index.js'
import { stem as post } from './parts.mjs'
// Skeleton dimensions are measured at normal width. Change horizontal distances
// before inking so a narrow drawing keeps its verticals and round dots.
export function geometric(
  {
    width,
    weight,
    serif,
    cup,
    slant,
    bar,
    capHeight: cap = 700,
    xHeight: x = 500,
    contrast = 0.08,
    roundness = 1,
    aperture = 0,
    aForm = 'single',
    yForm = 'swept',
    serifWeight = 0.36,
    serifBracket = 0.46,
    serifTension = 0.72,
    ...variants
  },
  { legacy = false, previous = false, beforeShoulders = false, beforeAnatomy = false, beforeRefinement = false } = {},
) {
  const pinned = legacy || previous
  const historic = pinned || beforeShoulders || beforeAnatomy
  const prior = historic || beforeRefinement
  // Transform skeleton landmarks before drawing. Stroke widths, baseline,
  // overshoots, and gaps below ascenders stay in absolute font units.
  const n = (v) => +v.toFixed(3)
  const C = (y) => n((y * cap) / 700)
  const L = (y) => n((y * x) / 500)
  const { ascender=740, descender:depth=210, serifStyle='bracketed', shoulder:fullness=0,
    shoulderWidth=1, shoulderJoin=.44, notch=0, terminalCut=0, lForm='straight', gForm='single',
    earLength=1, dotGap=164, dotForm='round', dotScale=1, hookLift=.22, hookCut=24, gExit=1, gLift=0 } = variants
  const asc = prior?cap+40:ascender
  const descender=prior?210:depth
  const w = weight,
    // Keep both lobes of s and the eye of e open on dense cuts.
    h = Math.min(Math.round(w * (1 - contrast)), Math.floor(x * .245)),
    a = h / 2,
    top = cap - a,
    middle = x - a,
    rim = top + 10,
    low = middle + 10,
    base = a - 10,
    root = Math.max(0, cup) + 3
  const X = (x) => n(width * x)
  const end = serif ? ' e=_foot' : ''
  // Draw the complete post in one contour. A full-width rectangle under
  // the bottom of a cupped end would fill its hollow.
  const lip = Math.round(w * (prior ? 0.29 : serifWeight)),
    run = serif * Math.min(width, 1)
  // A tiny projection needs a correspondingly short transition. Otherwise
  // a nearly vertical bracket retains its full rise and a vanishing handle.
  const rise = prior ? w * serifBracket : Math.min(w * serifBracket, run * 3.5)
  const profile = bracketProfile(serifStyle,serifTension)
  const rimOf = (left = 1, right = 1) => ({
    left: run * left,
    right: run * right,
    lip,
    rise,
    ...(!prior && { profile }),
    tension: serifTension,
    cup,
  })
  const stem = (y, b = 0, foot = true, head = true) =>
    serif
      ? 'path ' +
        post([0, b], [0, y], w, { bottom: foot ? rimOf() : undefined, top: head ? rimOf() : undefined }).d
      : '0,' + b + ' 0,' + y
  const half = w / 2,
    reach = half + run
  // Curved stems get a separate foot. Its top overlaps the recessed
  // endpoint, while its entire underside remains below the end of the pen.
  const join = lip + rise
  const handle = w * 0.12 * (serifBracket / 0.46) * ((1 - serifTension) / (1 - 0.72))
  const endShape = (at, left, right) => {
    if(!prior) return uprightEnd(w,at,left?(right?'both':'left'):'right',{reach:run,lip,rise,cup,profile})
    const L = left ? -reach : -half,
      R = right ? reach : half,
      span = R - L
    const a = path(-half, at + join)
    if (left && !prior) a.append(profile(run, rise).translate(L, at + lip).reverse())
    else if (left) a.cubic(-half, at + lip + handle, L + run * serifTension, at + lip, L, at + lip)
    a.line(L, at)
    if (cup && left && right)
      a.cubic(L + 0.28 * span, at + (cup * 4) / 3, R - 0.28 * span, at + (cup * 4) / 3, R, at)
    else a.line(R, at)
    if (right && !prior)
      a.line(R, at + lip).append(profile(run, rise).scale(-1,1).translate(R, at + lip))
    else if (right)
      a.line(R, at + lip).cubic(R - run * serifTension, at + lip, half, at + lip + handle, half, at + join)
    else a.line(R, at + join)
    return a.open()
  }
  // The side facing a shoulder or bowl has no projecting serif.
  function sided(y, b, bottom, top) {
    if (!serif) return stem(y, b)
    const low = endShape(b, bottom !== 'left', bottom !== 'right')
    const high = endShape(0, top !== 'left', top !== 'right')
      .scale(1, -1)
      .translate(0, y)
      .reverse()
    return (
      'path ' +
      path(...low.start)
        .append(low)
        .line(...high.start)
        .append(high)
        .close().d
    )
  }
  // A drawn ending is sheared after inking, but its parent arch is inked
  // after shearing. Match their horizontal spans at the edge of the rise.
  const normal = Math.cos((slant * Math.PI) / 180)
  const span = (h + (w - h) * normal ** 1.4) / normal
  const foot = serif
    ? '_foot: bracket=path ' + endShape(-root, true, true).scale(legacy ? 1 : span / w, 1).d + ' Z'
    : ''
  const dot = Math.round(w * 0.64 * (prior?1:dotScale))
  // Intermediate knots change fullness without shifting any of the four
  // extrema or losing their editable names. Let the pen solve the tangents.
  const quadrant = (x, y, r, t, fullness) => {
    // Obliquing a nearly round loop stretches opposite quarters. Ease the
    // diagonal knot toward the ellipse to keep curvature even in the lean.
    if (fullness < 1) fullness = 1 + (fullness - 1) * Math.max(0.65, 1 - Math.abs(slant) * 0.035)
    const f = Math.SQRT1_2 + (fullness - 1) * (fullness < 1 ? 0.11 : 0.22)
    return (dx, dy) => (fullness === 1 ? '' : ` ${n(x + dx * r * f)},${n(y + dy * t * f)}`)
  }
  const ring = (x, y, r, t, fullness = roundness) => {
    const turn = quadrant(x, y, r, t, fullness)
    return (
      `loop ${x},${n(y + t)}@E:top${turn(1, 1)} ${x + r},${y}@S:right${turn(1, -1)}` +
      ` ${x},${n(y - t)}@W:bottom${turn(-1, -1)} ${x - r},${y}@N:left${turn(-1, 1)}`
    )
  }
  const openingOf = (x, r, t) => {
    const opening = t * 0.55 + aperture
    const end = n(x + r * 0.84 - (aperture * r * 0.65) / t)
    return { end, opening }
  }
  const c = (x, y, r, t) => {
    const { end, opening } = openingOf(x, r, t)
    return `${end},${n(y + opening)}@122 ${x},${y + t}@W ${x - r},${y}@S ${x},${y - t}@E ${end},${n(y - opening)}@58`
  }
  // G follows the same lower quadrants as O and Q in reverse. End at
  // the right extremum, where the cap lies flush with the top of the bar.
  const quarter = quadrant(315, cap / 2, 315, cap / 2 + 10 - a, roundness)
  const { end: tip, opening } = openingOf(315, 315, cap / 2 + 10 - a)
  const G = legacy
    ? `bowl=580,${C(524)}@122 315,${rim}@W 0,${C(350)}@S 315,${base}@E 580,${C(202)}@N 580,${C(350)}@N; bar=340,${cap / 2 - a} 580,${cap / 2 - a}`
    : `bowl=${tip},${n(cap / 2 + opening)}@122 315,${rim}@W${quarter(-1, 1)} 0,${cap / 2}@S${quarter(-1, -1)} 315,${base}@E${quarter(1, -1)} 630,${cap / 2}@N e=flat; bar=340,${cap / 2 - a} 630,${cap / 2 - a} e=flat`
  // The bowl meets the underside of the e bar exactly. On dense cuts
  // reserve clear air between the lower terminal and that underside.
  // Reconstruct old rows only while identifying hand edits on migration.
  const shift = legacy ? 0 : bar - 342
  const eye = n(L(251) + shift * 0.1)
  // Ease the bar where the eye closes. Re-seat its bowl on that
  // lighter underside so the bar and upper contour still end together.
  const eyeBar = prior ? h : Math.round(h * 0.87)
  const mouth = n(Math.min(L(119) - aperture, eye - eyeBar / 2 - 0.33 * w - 30))
  const eTip = n((prior ? 404 : 409) + (mouth - L(119)) * 0.65)
  // Keep room at the joined eye for the extra horizontal ink of an
  // inclined upright. The open œ has no upright at this seam.
  const aeSeat = prior ? 440 : n(447 + (span - w) / width)
  // Keep the low leg openings clear on heavy A and AE. Reserve an extra
  // half of the increase in cross stroke thickness below the bar.
  const barLift = legacy ? 0 : Math.max(0, (h - 80) * 0.5)
  const cross = n(C(215) + shift * 0.5 + barLift)
  const aeCross = n(C(218) + barLift)
  // Shorten the flat runs before a shoulder to accommodate oblique turns.
  const runIn = legacy ? 0 : Math.abs(slant) * 2.4 * Math.max(0, Math.min(1, (1.1 - width) / 0.1))
  // Ease the incoming/outgoing flats asymmetrically so the tilted
  // bowl has room to turn back onto the stem.
  const lean = legacy ? 0 : Math.max(0, slant)
  const back = legacy ? 0 : Math.max(0, -slant)
  // P and R start their turns on the same rail as B's upper bowl.
  // The leg stays attached to the named waist at every width.
  const waist = prior ? n((pinned ? 233 : 192 + (41 * lean) / 12) - 2.4 * back + 3.8 * lean) : 206
  const shoulder = n((pinned ? 233 : 176 + (57 * lean) / 12) - 2.4 * back + 3 * lean)
  // A backslant pushes the waist left relative to the baseline. Start the
  // lower turn earlier, and give the ampersand's inside turn room to open.
  const reverseRun = pinned ? 0 : Math.max(0, back * 2)
  // A dense compressed bowl needs extra horizontal space at its extremum.
  const bowlRoom = pinned ? 0 : Math.min(serif * 0.32, Math.max(0, h - 95 * width))
  const upperJoin = n(232 - runIn)
  const lowerJoin = n(250 - runIn)
  // At low horizontal weights the lobes cross beyond the central waist.
  // Move them apart, retaining overshoot and a single substantial bridge.
  const split = legacy ? 0 : Math.max(0, C(40) + 10 - 0.7 * h) / 4
  const upperEight = n(C(518) + split),
    lowerEight = n(C(188) - split)
  const spineAngle = legacy ? 20 : n(20 - Math.min(4, Math.abs(slant) * 0.35 + Math.max(0, width - 1) * 16))
  const inset = n(87 + ((cross - C(215)) * 275) / cap)
  // Ratios preserve earlier .letters output for existing pinned edits.
  const ratio = (value) => value.toFixed(7).replace(/^0/, '')
  const lowerScale = ratio(x / cap)
  const armScale = ratio(0.73 * (x / cap) * 1.4).replace(/0+$/, '')
  const legScale = ratio(0.68 * (x / cap) * 1.4).replace(/0+$/, '')
  // Aim the return through the left diagonal endpoint at the baseline.
  const yExit = legacy || x === 500 ? 121 : n(209 - (210 * 210) / x)
  // The oblique pen cuts the opposing diagonals at different widths.
  // Hide the left cap inside the return instead of leaving a spur.
  const trim = Math.ceil(Math.abs(Math.tan((slant * Math.PI) / 180)) * w * 0.6)
  const yLeft = !legacy && !serif && trim ? `0,${x} ${n(209 * (1 - trim / x))},${trim} s=flat e=flat` : 'v.left'
  const { definitions, leftBowl, rightBowl } = !prior
    ? {definitions:bowlPieces(X,{roundness,notch,weight,serif}),leftBowl:'_leftBowl.bowl',rightBowl:'_rightBowl.bowl'} :
    joinedBowls(
    { width, w, h, x, roundness, serif, slant },
    historic,
  )
  const alternate =
    aForm === 'double' && !historic
      ? 'bowl=_aBowl; arch=_aArch'
      : aForm === 'double'
        ? `bowl=${ring(189, L(132), 189, L(132) + 10 - a)}; arch=32,${L(408)}@50 185,${low}@E 378,${L(306)}@S 378,${serif ? root : 0}${end}`
        : `bowl=${rightBowl}; stem=_short +440,0`
  const diag = ' s=flat e=flat'
  // Keep enough clearance for projecting feet and adjacent diagonals.
  const gap = Math.round(76 * width + serif * 0.45)
  // The serif already contributes space between the stem and its ink bounds.
  // Set the reading rhythm from lowercase models independently of capitals.
  const readingGap = Math.round((gap - run * 0.88) / 2)
  const sides = serif && !pinned && !beforeShoulders ? `sides n=${readingGap} o=${readingGap}\n` : ''
  const settings = `cap ${cap} x ${x} asc ${asc} desc -${descender}
thick ${w} thin ${h} slant ${slant}
gap ${gap} minimum ${pinned ? 18 : Math.round(Math.max(36, 0.45 * w) + (beforeShoulders ? 0 : 0.23 * serif))} space ${Math.round(270 * width)}
${sides}marks ${prior?'round':dotForm} dot ${dot * 2} bar ${h}
${prior?foot:serif?`reach ${n(run)} lip ${lip} rise ${n(rise)} cup ${cup} tension ${serifTension} profile ${serifStyle}`:''}
${prior?'':'let pBar='+C(320)+' hookK='+n(.55+(roundness-1)*.15)+' hookLift='+hookLift+' hookCut='+hookCut+'\n'}_dot: ball=${prior?ring(0, 0, dot * 0.5, dot * 0.5, 1)+' t='+(dot+2):'dot('+(dot*2+2)+',form='+dotForm+')'}`
  const uprights = !prior ? posts(serif) : `_cap: post=${stem(cap)}
_base: post=${stem(cap, 0, true, false)}
_high: post=${stem(cap, 0, false, true)}
_shoulder: post=${stem(cap, C(292), false, true)}
_hook: post=${stem(x, 70, false, true)}
_shaft: post=${stem(prior ? L(444) : middle, 0, true, false)}
_lower: post=${stem(x)}
_long: post=${stem(asc)}
_binding: post=${sided(cap, 0, 'right', 'right')}
_branch: post=${sided(x, 0, 'both', 'right')}
_belly: post=${sided(asc, 0, 'right', 'both')}
_back: post=${sided(asc, 0, 'left', 'both')}
_short: post=${sided(x, 0, 'left', 'left')}
_drop: post=${sided(x, -210, 'both', 'right')}
_return: post=${sided(x, -210, 'both', 'left')}
_thorn: post=${stem(asc, -210)}
`
  // Finish open diagonal ends on their own rails, keeping the lips level.
  const diagonal = (x, y, u, v, bottom, top, clip = false) => {
    if(!prior && !clip){
      const edges=(bottom?'':',foot=none')+(top?'':',head=none')
      return 'post('+[X(x),y,X(u),v].join(',')+(serif?',reach=$(reach*.87)':'')+edges+')'
    }
    const shape = post([X(x), y], [X(u), v], w, {
      bottom: bottom ? rimOf(0.87, 0.87) : undefined,
      top: top ? rimOf(0.87, 0.87) : undefined,
    })
    return 'path ' + (clip ? ops.subtract(shape, rect(-400, -40, 400, 800)) : shape).d
  }
  // An arm has a flat outside and an inward-facing bracket.
  const spur = (x, y, side, sign) => {
    const d = run * 1.24
    const tip = prior && !legacy ? Math.min(lip, d * 0.82) : lip
    if (!prior) {
      if(side<0)return '_crown fx pin join at 0,$(cap-thin)'
      if(sign>0)return '_crown fy pin join at 0,$thin'
      return 'beak(reach=$(reach*'+(variants.beakDepth??1.24)+'),rise=$(rise*.71)) pin join at 0,$(cap-thin)'
    }
    return (
      'path ' +
      path(-d, 0)
        .cubic(-tip, 0, -tip, d * 0.46, -tip, d)
        .line(0, d)
        .line(0, -h)
        .line(-d, -h)
        .close()
        .scale(side, sign)
        .translate(X(x), y).d
    )
  }
  const diagonalReach = serif ? ',reach=$(reach*.87)' : ''
  const branches = prior ? '' :
    `_arms: branch(${X(431)},$cap,${C(270)},${C(422)},${X(452)},weight=$(thick*.95)${diagonalReach})
_shortArms: branch(${X(332)},$x,${L(184)},${L(287)},${X(348)},weight=$(thick*.913)${diagonalReach})
`
  const terminals = serif
    ? `_peak: stroke=${diagonal(0, 0, 275, cap, true, false)}
_cross: stroke=${diagonal(0, cap, 480, 0, true, true)}
${prior ? '_fork: stroke='+diagonal(0,cap,252,C(317),false,true)+'\n':''}_arm: stroke=${prior ? diagonal(0, C(270), 431, cap, false, true, true) : '_arms.arm'}
_kick: stroke=${prior ? diagonal(153, C(422), 452, 0, true, false) : '_arms.leg'}
_tail: stroke=${prior?diagonal(waist, C(320), 461, 0, true, false):'post(0,$pBar,'+X((461-waist)*(variants.legLength??1))+',0,head=none,reach=$(reach*.87))'}
_outer: stroke=${diagonal(0, cap, 188, 0, false, true)}
${pinned ? `_returning: stroke=${diagonal(419, x, yExit, -210, true, true)}\n` : ''}_crown: wedge=${spur(0, cap - h, 1, -1)}
_toe: wedge=${spur(0, h, 1, 1)}
_left: wedge=${spur(0, cap - h, -1, -1)}
${prior ? '_trunk: post='+stem(C(335),0,true,false)+'\n':''}`
    : ''
  // Ink lowercase diagonals at their final size. Scaling a finished capital
  // also shrinks the serifs, and leaves a step where v meets the y return.
  const side = X(209)
  const stroke = (from, to, ends, factor = 0.95) => {
    if (!prior) {
      const edges = ends === 'both' ? '' : ends === 'top' ? ',foot=none' : ',head=none,foot=none'
      return 'post('+[...from,...to].join(',')+',pressure=$(thick*'+factor+')'+
        (serif?',reach=$(reach*.87)':'')+edges+')'
    }
    const rim = serif ? rimOf(.87,.87) : undefined
    return 'path ' + post(from, to, factor*w, {
      top: ends === 'top' || ends === 'both' ? rim : undefined,
      bottom: ends === 'both' ? rim : undefined,
    }).d
  }
  const hookCap=variants.hookEnd && variants.hookEnd!=='cut'?',cap='+variants.hookEnd:''
  const vee = (edge, tail='') => 'chevron($vSpread,$x,side='+edge+
    ',pressure=$vPressure'+(serif?',reach=$(reach*.87)':'')+tail+')'
  const measures = prior ? '' : 'let vSpread='+X(209*(variants.vWidth??1))+
    ' vPressure=$(thick*'+(variants.vWeight??.95)+')\n'
  const falling = prior ? stroke([0,x],[side,0],'top') : vee('left')
  const rising = prior ? stroke([side,0],[2*side,x],'top') : vee('right')
  const swept = !prior && yForm==='swept'
  const tailDimensions=swept?'params exit='+X(101*(variants.yExit??1))+' lift='+(variants.yLift??.19)+'; ':''
  const returning = prior
    ? stroke([side * (1 - descender / x), -descender], [2 * side, x], 'both')
    : vee('right', ',tail='+yForm+(swept?',exit=$exit,lift=$lift'+hookCap:''))
  const step = X(147)
  const wide = 4 * step
  // The shoulder starts tangent to the actual stem rail. Sans stems are
  // penned after slant, so the upright drawing needs their projected span.
  const rail = serif ? half : span / 2
  const crest = x + 10
  // f, j, t and hooked l share the same tangent construction.
  const hookTail=(variants.hookEnd==='round'?'':',cut=$hookCut')+',lift=$hookLift'+hookCap
  const hookK = '$hookK'+hookTail
  const jK = '$(hookK-.10*smoothMax(hookLift-.2,0,.02))'+hookTail
  const fK = '$(hookK-.016-.2*smoothMax(hookLift-.2,0,.02)-.0011*smoothMax(-slant,0,2))'+hookTail
  const hookRadius=(base,depth)=>'$(smoothMax('+X(base)+',thick/2+('+depth+'-thin)*.56,5))'
  const deepHook='hook($(desc-10),$x,'+hookRadius(222,'31-desc')+','+X(179*gExit)+',depth=$(31-desc),k='+n(.554+(roundness-1)*.2)+',tip=$(desc*111/210' + (gLift>=0?'+':'')+gLift+'),turn=left) +440,0'+
    (serif?'; head=_short above=$(x*.63) +440,0':'')
  const hooked = (high) => `hook(-8,${high},${hookRadius(134,195)},${X(80)},reach=0,depth=195,k=${hookK})`
  // Preserve a visible left arm even at the narrowest, heaviest extreme.
  const reachLeft = Math.max(0, (span / 2 + 0.5 * w) / width - 90)
  const tExtension = reachLeft ? ` sx=${n(1 + reachLeft / 264)}` : ''
  const tBar = prior ? '' : `${tExtension} +${n(-reachLeft)},${(h - eyeBar) / 2} t=${eyeBar}`
  function rShoulder() {
    if(!prior){
      const {rEnd='cut',rJoin=.42,rWidth=1,rDrop=1}=variants
      const cap=rEnd==='cut'?'':',cap='+rEnd
      // Preserve a clear stretch of upright above a heavy foot. Compress
      // the join range from below so even the lowest settings stay distinct.
      const clearance=serif?'+smoothMax(0,lip+rise+.8*thick-.36*x,.32*thick)*(.54-'+rJoin+')/.18':''
      return 'params span='+X(272*rWidth)+' join=$(x*'+rJoin+clearance+') drop='+rDrop+
        '; stroke=arch($span,end=free,join=$join,drop=$drop'+cap+')'
    }
    const rTip=X(262),peak=rTip-X(63),flare=run*.28
    return path(0, L(210))
      .line(0, L(325))
      .cubic(half * 0.8, L(468), peak * 0.56, crest, peak, crest)
      .cubic(peak + X(24), crest, rTip - X(15), crest - 4, rTip, crest - 11)
      .line(rTip - h * 0.21, crest - h - 9 - flare)
      .cubic(rTip - h * 0.21 - X(17), crest - h - 5, peak, crest - h, peak - X(10), crest - h)
      .cubic(rail + X(53), crest - h, rail, L(340), rail, L(210))
      .close().d
  }
  // Set the junction independently of the arch weight. A centered pen
  // crowds a heavy shoulder against the flag on compressed designs.
  const oldArches = pinned || beforeShoulders
  const shoulderPath = (distance, cupTurn = false) => {
    const crown = distance * (cupTurn ? 0.552 : 0.56)
    const apex = distance * (cupTurn ? 0.52 : 0.535)
    const turn = L(cupTurn ? 290 : 280)
    const entry = L(prior ? 370 : cupTurn && !serif ? 385 : 343)
    const bottom = L(cupTurn ? 247 : 220)
    const inside = crest - h
    const sweep = prior ? 0.56 + (roundness - 1) * 0.18 : (cupTurn ? 0.543 : 0.553) + (roundness - 1) * 0.12
    // Match curvature on either side of the horizontal crown tangent.
    const left = (crown - rail) * (cupTurn ? 0.54 : 0.55)
    const right = (distance + rail - crown) * sweep
    const shoulderHeight = crest - (crest - turn) * (1 - sweep) * (left / right) ** 2
    const outside = path(rail, bottom)
      .line(0, bottom)
      .line(0, entry - half * 1.65)
      .cubic(rail * (prior || (cupTurn && !serif) ? 0.9 : 1.15), shoulderHeight, crown - left, crest, crown, crest)
      .cubic(crown + right, crest, distance + rail, turn + (crest - turn) * sweep, distance + rail, turn)
    if (serif)
      outside.line(distance + rail, join).append(endShape(0, true, true).reverse().translate(distance, 0))
    else outside.line(distance + rail, 0).line(distance - rail, 0)
    return outside
      .line(distance - rail, turn)
      .cubic(
        distance - rail,
        turn + (inside - turn) * sweep,
        apex + (distance - rail - apex) * sweep,
        inside,
        apex,
        inside,
      )
      .cubic(apex - (apex - rail) * sweep, inside, rail, bottom + (inside - bottom) * sweep, rail, bottom)
      .close().d
  }
  // A path rotates about the ink bounds, including the 10-unit overshoot.
  // Give u its own shallower turn. The shared stem and the same arch
  // construction preserve the weight and baseline of the rotated form.
  const newArches = !prior ? arches(X,{roundness,shoulder:fullness,shoulderJoin,shoulderWidth,weight,serif}) : oldArches
    ? ''
    : `_shoulderWide: stroke=path ${shoulderPath(X(378))}
_shoulderNarrow: stroke=path ${shoulderPath(X(338))}
${prior ? '' : `_cup: n.stem; arch=path ${shoulderPath(X(378), true)}\n`}`
  // Two open strokes enter the stem. A complete ellipse behind the stem
  // left a small ledge at the foot and crowded the aperture above the bowl.
  function doubleStorey() {
    const span = X(392)
    if (!prior) {
      const controls=(roundness===1?'':',roundness='+roundness)+(aperture?',aperture='+aperture:'')
      return 'let aSpan='+span+'\n_aBowl: stroke=bowl($aSpan,join=open'+controls+')\n_aArch: stroke=arch($aSpan,start=free'+controls+')\n'
    }
    const legacy={weight:w,thin:h,roundness,aperture,legacy:true}
    const bowl=openBowl(span,x,legacy)
    const upper=freeArch(span,x,{...legacy,
      historicalEnd:serif?endShape(0,false,true):undefined,
    })
    return '_aBowl: stroke=path '+bowl.d+'\n_aArch: stroke=path '+upper.d+'\n'
  }
  const lowercase = pinned
    ? ''
    : `${!historic && aForm === 'double' ? doubleStorey() : ''}${newArches}_arch: ${prior?'stroke=path ':''}${rShoulder()}
${measures}_fall: stroke=${falling}
_rise: stroke=${rising}
_returning: ${tailDimensions}stroke=${returning}
_west: stroke=${stroke([0, x], [step, 0], 'top', 0.89)}
_climb: stroke=${stroke([step, 0], [step * 2, x], 'none', 0.89)}
_dive: stroke=${stroke([step * 2, x], [step * 3, 0], 'none', 0.89)}
_east: stroke=${stroke([step * 3, 0], [wide, x], 'top', 0.89)}
_slash: stroke=${stroke([0, x], [X(379), 0], 'both')}
`
  const diagonals = pinned
    ? `v: V sx=.76 sy=${lowerScale}
w: W sx=.78 sy=${lowerScale}
x: X sx=.79 sy=${lowerScale}
y: left=${yLeft}; right=${serif ? '_returning' : `419,${x} ${yExit},-210` + diag}`
    : `v: left=_fall; right=_rise
w: left=_west; up=_climb; down=_dive; right=_east
x: down=_slash; up=${prior ? 'down fx' : stroke([0,0],[X(379),x],'both')}
y: v.left; right=_returning`
  const pBowl = prior
    ? `0,${top}@E ${shoulder},${top}@E 411,${n((pinned ? C(510) : (top + C(320)) / 2 + (a * lean) / 24) - lean / 4)}@S ${waist},${C(320)}@W:waist 0,${C(320)}@W`
    : `turn(${X(waist)},${X(411)},$pBar,$(cap-thin/2)); bridge=0,$pBar &bowl[waist] e=$(90+slant) +3,0; arm=bridge +0,$(cap-thin/2-pBar)`
  // Fit both B bowls to a single waist before shearing. The outside
  // and counter leave their horizontals together, so a heavy oblique
  // cannot turn a crossing between independent pen strokes into a cusp.
  const bLobe = (start, right, top, bottom) =>
    `lobe(${start},${right},${n(bottom)},${n(top)},k=${n(.5523+(roundness-1)*.2)})`
  const bWaist = C(366)
  const lobes = prior
    ? `upper=0,${top}@E ${upperJoin},${top}@E ${n(383 + bowlRoom)},${C(526)}@S ${n(upperJoin - 3 * lean)},${C(366)}@W 0,${C(366)}@W; lower=0,${C(366)}@E ${n(lowerJoin - reverseRun)},${C(366)}@E 423,${C(200)}@S ${n(lowerJoin - 3 * lean)},${a}@W 0,${a}@W`
    : `upper=${bLobe(X(206), X(383), cap, bWaist - a)}; lower=${bLobe(X(228), X(423), bWaist + a, 0)}`
  const diagonalSpan = (dx, dy) => Math.max(2 * rail, 0.96 * w * Math.hypot(1, dx / dy))
  const mSpan=n(640*(variants.mWidth??1)), nSpan=n(500*(variants.nWidth??1))
  const bracePressure='$(thick*'+(variants.braceWeight??.96)+')'
  const fold='_fold(depth='+C(variants.mVertex??64)+')'
  const firstPost=serif?'_branch(high=$cap)':'_cap'
  const capM='left='+firstPost+'; right='+(serif?'post(0,$cap,head=right)':'_cap')+' +'+mSpan+',0; down='+fold+'.down; up='+fold+'.up'
  const capN='left='+firstPost+'; right='+(serif?'_back(high=$cap)':'_cap')+' +'+nSpan+',0; slash=brace('+X(nSpan)+',pressure='+bracePressure+')'
  // The flag meets the top left corner of the one. Keep its free end
  // perpendicular to its run and tuck the other end into the post.
  const shoulderOne = X(160) - rail
  const riseOne = C(180)
  const runOne = X(108) + w * 0.78
  const angleOne = Math.atan2(riseOne, runOne)
  const xOne = shoulderOne - runOne
  const flag = path(shoulderOne, cap)
    .line(xOne, cap - riseOne)
    .line(xOne + h * Math.sin(angleOne), cap - riseOne - h * Math.cos(angleOne))
    .line(X(160), cap + rail * Math.tan(angleOne) - h / Math.cos(angleOne))
    .line(X(160), cap)
    .close()
  // Miter the four at its two corners. The outer edge runs from the
  // very left end of the bar to the top left corner of the upright.
  const ledge = C(220) + a
  const edge=rail-1
  const shoulderFour = X(350) - rail
  const barEnd = prior ? 500 : n(Math.max(500, 350 + (3 * rail) / width))
  const slantFour = path(0, ledge)
    .line(shoulderFour, cap)
    .line(shoulderFour + 2 * edge, cap)
    .line(diagonalSpan(shoulderFour, cap - ledge), ledge)
    .close()

  const capReturn = (span,turn,both) =>
    'cup('+X(span)+','+C(turn)+',join='+C(340)+(both?'':',side=right')+')'
  // Keep the left end of eth's crossbar a stem width beyond the post.
  const ethLeft = prior ? 146 : n(Math.max(146, (3 * rail) / width))
  const ethRight = prior ? 204 : n(Math.max(204, (3.5 * rail) / width))
  const sSpine = capital => capital
    ? 'spine('+X(449)+',$cap)'
    : 'spine('+X(348)+',$x,upper='+X(180)+',lower='+X(172)+',inset='+X(26)+',top=$(x*.74),bottom=$(x*.27))'
  // Solve the tangent from the left end of the base to the inner
  // ellipse in its unit circle. The outside then takes a parallel
  // tangent. Both sides finish exactly on the bar, even when condensed.
  const two = () => {
    const cx = X(206)
    const cy = C(490)
    const rx = X(202) + rail
    const ry = cap + 10 - cy
    const ix = rx - 2 * rail
    const iy = ry - h
    const dx = cx / ix
    const dy = (cy - h) / iy
    const angle = Math.atan2(dx, dy) + Math.asin(1 / Math.hypot(dx, dy))
    const slope = (ix / iy) * Math.tan(angle)
    const arc = (x, y) =>
      figureArc(cx, cy, x, y, (-81 * Math.PI) / 180, [0, Math.PI / 2, Math.PI / 2 + Math.atan((slope * y) / x)])
    const outer = arc(rx, ry)
    const inner = arc(ix, iy)
    const spine = path(...outer.start)
      .append(outer)
      .line(outer.end[0] - (outer.end[1] - h) * slope, h)
      .line(0, h)
      .line(...inner.end)
      .append(inner.reverse())
      .close()
    return `2: spine=path ${spine.d}; base=path ${rect(0, 0, cx + rx + X(12), h).d}`
  }
  // Reflect the turn around the waist of the three. Its upper and
  // lower bowls have separate dimensions but one horizontal join.
  const threeLobe = (center, right, direction) => {
    const rim = direction > 0 ? cap + 10 : -10
    const cy = (rim + C(365) - direction * a) / 2
    const rx = X(right) - X(center)
    const ry = rim - cy
    const arc = (x, y) => figureArc(X(center), cy, x, y, (-66 * Math.PI) / 180, [0, Math.PI / 2, Math.PI])
    const outer = arc(rx + rail, ry)
    const inner = arc(rx - rail, ry - direction * h)
    return path(...outer.start)
      .append(outer)
      .line(X(132), outer.end[1])
      .line(X(132), inner.end[1])
      .line(...inner.end)
      .append(inner.reverse())
      .close().d
  }
  // Spread the ends of tall, narrow sevens so the turn under the bar
  // stays distinct from the slanted post. Both meet at the same vertex.
  const seven = () => {
    const height = cap - h
    const stroke = diagonalSpan(X(347) - rail, height)
    const spread = Math.max(0, height * 0.42 + stroke / 2 - X(347)) / 2
    const end = X(455) + spread
    const foot = X(108) - spread
    const slash = path(end - stroke, height)
      .line(end, height)
      .line(foot + stroke / 2, 0)
      .line(foot - stroke / 2, 0)
      .close()
    return `7: arm=path ${rect(0, height, end, h).d}; slash=path ${slash.d}`
  }
  // Fit a vertical shank to the outside of the bowl and finish the
  // elbow on the inside arc. Its flat edge should meet a decisive turn.
  const uprightFive = () => {
    const left = X(26) - rail
    const inside = left + 2 * rail
    const crest = C(446)
    const cx = X(192)
    const cy = (crest - 10) / 2
    const rx = X(398) - cx
    const ry = crest - cy
    const turns = [0, Math.PI / 2, Math.PI, Math.PI + (64 * Math.PI) / 180]
    const outer = figureArc(cx, cy, rx + rail, ry, -Math.asin((cx - inside) / (rx + rail)), turns)
    const inner = figureArc(cx, cy, rx - rail, ry - h, -Math.asin(0.86), turns)
    const join = outer.start[1]
    const bowl = path(...outer.start)
      .append(outer)
      .line(...inner.end)
      .append(inner.reverse())
      .line(left, inner.start[1])
      .line(left, join)
      .close()
    const stem = rect(left, join, inside - left, cap - join)
    const arm = rect(left, cap - h, X(412) - left, h)
    return `5: arm=path ${arm.d}; stem=path ${stem.d}; bowl=path ${bowl.d}`
  }
  const fiveCut = n((-Math.atan(0.5 / width) * 180) / Math.PI)
  const fiveTurn = n(C(220) - 0.8 * slant + 2.2 * lean * Math.max(0, 1 - width))
  const five = historic
    ? `5: arm=70,${top} 408,${top}; stem=78,${C(696)} 29,${C(342)} s=flat; bowl=29,${C(342)}@45 194,${C(415)}@E 398,${C(220)}@S 196,${base}@W 0,${C(141)}@122`
    : prior
      ? `5: arm=70,${top} 408,${top}; stem=78,${cap} 11,${n(C(342) + 9)} s=flat e=${fiveCut}; bowl=29,${C(342)}@45 194,${C(415)}@E 398,${fiveTurn}@S 196,${base}@W 0,${C(141)}@122 s=${fiveCut}`
      : uprightFive()
  const curvature = 0.552285 + (roundness - 1) * 0.18
  const roundStroke = (center,level,rx,ry)=>`ring(${X(center)},${level},${n(X(rx)+w/2)},${n(ry+h/2)},k=${n(curvature)})`
  // The upper loop needs both vertical clearance and a plausible ratio
  // to its width when short ascenders meet a very tall x-height.
  const loopDepth = Math.max(3.26*h,1.5*h+1.31*(X(172)-w/2))
  const sharp=prior?null:sharpS({width,w,h,top:asc+8,waist:Math.min(L(404),asc+8-loopDepth),k:.552+(roundness-1)*.085,foot:serif ? endShape(0,true,false):undefined})
  // Both capitals share E's arm terminals. A single bar through the stem
  // avoids two staggered crossings in Æ, and a reversed D closes Œ cleanly.
  function ligatureArms(at, level) {
    const ends = serif ? `; crown=E.crown +${at},0; tip=E.tip +${at},0` : ''
    return `arm=E.arm +${at},0; mid=E.mid +${at},${n(level - bar)}; bottom=E.bottom +${at},0${ends}`
  }
  function aeLigature() {
    const level = n(Math.min((cross + bar) / 2, cap * 0.43))
    // Reserve at least half a stem of light between the diagonal and upright.
    const opening = 1 - (level + a) / cap
    const at = n(Math.max(352, (rail + 1.19 * w) / (width * opening)))
    let upright = `${at},0 ${at},${cap}`
    if (serif) {
      const low = endShape(0, true, false)
      const shaft = path(...low.start).append(low).line(half, cap).line(-half, cap).close()
      upright = 'path ' + shaft.translate(X(at), 0).d
    }
    const leg = diagonal(0, 0, at, cap, !!serif, false)
    const bridge = `${n(at * level / cap)},${level} ${at},${level}`
    return `Æ: stem=${upright}; ${ligatureArms(at, level)}; slant=${leg}; cross=${bridge}`
  }
  // Fit the eth cross-stroke into the actual room above the bowl. A
  // cap-relative slash cuts a second, triangular counter on tall lowercase.
  function eth() {
    const crown=Math.max(asc,x+1.94*w+24)
    const gap=crown-x-10
    const thick=n(Math.min(h*.79,gap*.33))
    const low=n(x+10+gap*.25)
    const high=n(crown-gap*.095)
    const end=X(119)
    const right=X(440)+span/2
    const inside=right-span
    const y=x/2
    const widthAtTip=Math.min(h,gap*.36)
    const reach=(right-end)*.59
    // Meet the lower quadrant on its exact tangent and curvature. A
    // fixed fraction of the ascender makes a flat patch just above the join.
    const normal=(right-end-reach)/(right-X(220))
    const lift=(y+10)*ovalCurve*Math.sqrt(normal/(1-ovalCurve))
    const arm=path(right,y)
      .cubic(right,y+lift,end+reach,crown-reach*.28,end,crown)
      .line(end+widthAtTip*.28,crown-widthAtTip)
      .cubic(end+widthAtTip*.28+(inside-end)*.62,crown-widthAtTip-(inside-end)*.62*.28,inside,y+(crown-widthAtTip-y)*.59,inside,y)
      .close()
    return `arm=path ${arm.d}; slash=80,${low} 351,${high} t=${thick}`
  }
  const ovalCurve = n(curvature)
  function openRound(lower=false,bar=false) {
    const center=X(lower?220:315), level=(lower?x:cap)/2
    const opening=n(.366+aperture/(level*1.3))
    // Keep an oblique cut well clear of the local tangent on light weights.
    const cut = n(terminalCut*Math.min(1,3.3*Math.min(h,span)/Math.max(center,level)))
    return `oval(${center},${level},${center},${level+10-a},k=${ovalCurve},open=${opening},cut=${cut}${bar?',end=east':''})`
  }
  const forkJoin=C(variants.forkHeight??317)
  const forkPressure=n(w*(variants.forkWeight??.93))
  // A tall, narrow, angled Y still needs a clear change of direction
  // between its trunk and the steeper arm. Ease into that minimum angle.
  const posture=Math.abs(slant)*Math.PI/180
  const minimum=(cap-forkJoin)*(Math.tan(posture+.324)-Math.tan(posture))+(w-forkPressure)/2
  const requested=X(252*(variants.forkSpread??1))
  const forkSpread=n(requested>minimum+16?requested:minimum+16*Math.exp((requested-minimum-16)/16))
  const forkSource=prior?'':`_fork: fork(${forkSpread},${forkJoin},pressure=${forkPressure}${diagonalReach})\n`
  const capitalFork = 'left=_fork.left; right=_fork.right; stem=post(0,'+n(forkJoin+8)+',head=none)'
  const source = `_round: bowl=${prior ? ring(220, x / 2, 220, x / 2 + 10 - a) : `oval(${X(220)},${x/2},${X(220)},${x/2+10-a},k=${ovalCurve})`}
H: left=_cap; right=_cap +480,0; cross=0,${bar} 480,${bar}
I: _cap
E: stem=${serif ? '_binding' : `0,0 0,${cap}`}; arm=0,${top} 405,${top}; mid=0,${bar} 350,${bar}; bottom=0,${a} 415,${a}${serif ? '; crown=_crown +405,0; tip=_toe +415,0' : ''}
F: E; -bottom; stem=_base${serif ? '; -tip' : ''}
L: stem=_high; E.bottom${serif ? '; E.tip' : ''}
T: stem=_base +265,0; arm=0,${top} 530,${top}${serif ? '; left=_left; right=_crown +530,0' : ''}
O: bowl=${prior ? ring(315, cap / 2, 315, cap / 2 + 10 - a) : `oval(${X(315)},${cap/2},${X(315)},${cap/2+10-a},k=${ovalCurve})`}
Q: O; tail=380,${C(192)} 631,-48
C: bowl=${prior ? c(315, cap / 2, 315, cap / 2 + 10 - a):openRound()}
G: ${prior ? G : `bowl=${openRound(false,true)}; bar=340,${cap/2-a} 630,${cap/2-a} e=flat`}
D: stem=${serif ? '_binding' : `0,0 0,${cap}`}; bowl=${prior ? `0,${top}@E 172,${top}@E 510,${C(350)}@S 172,${a}@W 0,${a}@W` : bLobe(X(172), X(510), cap, 0)}
P: stem=${!pinned && serif ? prior ? sided(cap, 0, 'both', 'right') : '_branch(high=$cap)' : '_base'}; bowl=${pBowl}
R: P; leg=${serif ? prior?'_tail':'_tail pin start at &bowl[waist]' : '&bowl[waist] '+(prior?461:n(waist+(461-waist)*(variants.legLength??1)))+',0 e=flat'}
B: stem=${serif ? '_binding' : `0,0 0,${cap}`}; ${lobes}
U: cup=${prior ? `0,${C(340)}@S 0,${C(280)}@S ${n(236 - back)},${base}@E 472,${C(280)}@N 472,${C(340)}@N` : capReturn(472, 280, true)}; left=_shoulder; right=_shoulder +472,0
J: hook=${prior ? `0,${C(173)}@S 171,${base}@E 342,${C(220)}@N 342,${C(340)}@N` : capReturn(342, 173, false)}; stem=_shoulder +342,0
K: stem=_cap; arm=${serif ? '_arm' : prior ? `0,${C(270)} 431,${cap} e=flat` : '_arms.arm'}; leg=${serif ? '_kick' : prior ? `153,${C(422)} 452,0 e=flat` : '_arms.leg'}
A: left=${serif ? '_peak' : prior ? `0,0 275,${cap}` + diag : diagonal(0,0,275,cap,false,false)}; right=left fx +${serif ? n(275 + (run * 0.87) / width - (lip * 275) / cap) : 275},0; bar=${inset},${cross} ${n(550 - inset)},${cross}
V: A fy; -bar
W: left=${serif ? '_outer' : `0,${cap} 188,0` + diag}; up=188,0 376,${cap}${diag}; down=up fx +188,0; right=left fx +${serif ? n(564 + (run * 0.87) / width - (lip * 188) / cap) : 564},0
X: down=${serif ? '_cross' : `0,${cap} 480,0` + diag}; up=down fx
Y: ${prior?`left=${serif ? '_fork' : `0,${cap} 252,${C(317)}` + diag}; right=left fx +${serif ? n(252 + (run * 0.87) / width - (lip * 252) / (cap - C(317))) : 252},0; stem=${serif ? '_trunk +252,0' : `252,0 252,${C(335)}`}`:capitalFork}
Z: body=fill 0,${cap} 500,${cap} 500,${cap - h} ${w * 1.12},${h} 500,${h} 500,0 0,0 0,${h} ${500 - w * 1.12},${cap - h} 0,${cap - h}${serif ? '; left=_left; right=_toe +500,0' : ''}
N: ${prior ? `left=_cap; right=_cap +500,0; slash=0,${serif ? cap - lip : cap} 500,${serif ? lip : 0}${diag}` : capN}
M: ${prior ? `left=_cap; right=_cap +640,0; down=0,${serif ? cap - lip : cap} 320,${C(64)}${diag}; up=down fx +320,0` : capM}
S: spine=${prior ? `429,${C(552)}@111 229,${rim}@W 38,${C(512)}@S 230,${C(351)}@-${spineAngle} 449,${C(187)}@S 231,${base}@W 0,${C(158)}@114` : sSpine(true)}
o: _round
n: stem=_branch; arch=${oldArches ? `0,${L(245)}@N 198,${low}@E:top 378,${L(268)}@S ${serif ? `378,${L(130)}@S ` : ''}378,${serif ? root : 0}${end}` : '_shoulderWide'}
h: stem=_long; n.arch
m: n.stem; ${oldArches ? 'one=n.arch sx=.87; two=one after one' : prior ? 'one=_shoulderNarrow; two=one +338,0' : 'one=_shoulderNarrow; two=one pin base at &one[exit]'}
u: ${prior ? 'n' : '_cup'} rot${oldArches ? '' : ' +0,-10'}
r: n.stem; shoulder=${pinned ? `0,${L(232)}@N 207,${low}@E 249,${low - 4}@-9` : '_arch'}
l: ${prior || lForm==='straight'?'_long':lForm==='hooked'?'stroke='+hooked('$asc'):`stem=_high(high=$asc); foot=0,${a} 166,${a}`}
i: stem=_lower; dot=_dot +0,${x + (prior?164:dotGap)}
j: hook=${prior ? `0,-165@-12 49,-170@E 185,-8@N 185,${L(120)}@N` : `hook($(desc-4),${L(120)},${hookRadius(131,190)},${X(72)},depth=190,k=${jK},turn=left) +185,0`}; stem=_hook +185,0; dot=i.dot +185,0
b: stem=_belly; ${leftBowl}
d: bowl=${rightBowl}; stem=_back +440,0
p: stem=_drop; ${leftBowl}
q: bowl=${rightBowl}; stem=_return +440,0
a: ${alternate}
g: bowl=${prior ? 'o.bowl' : rightBowl}; hook=${prior ? `440,${x}@S 440,${L(55)}@S 226,${-220 + a}@W 32,-96@132` : deepHook}
c: bowl=${prior ? c(220, x / 2, 220, x / 2 + 10 - a):openRound(true)}
e: bowl=432,${n(eye - eyeBar / 2)}@N 220,${low}@W 0,${L(250)}@S 220,${base}@E ${eTip},${mouth}@${prior ? '55' : '58 e=-23 segments=3'}; bar=0,${eye} 432,${eye}${prior ? '' : ' t=' + eyeBar}
f: hook=${prior ? `92,${L(398)}@N 92,${L(521)}@N 257,${asc + 8 - a}@E 295,${asc + 4 - a}@-10` : `hook(-8,${n(asc-L(408))},${X(148)},${X(61)},depth=${Math.min(variants.hookEnd==='round'?210:195,asc-x-5)},k=${fK},turn=up) +92,${asc}`}; stem=_shaft +92,0; bar=0,${middle} 264,${middle}
t: hook=${prior ? `90,${n(x + (cap - x) * 0.7)}@S 90,${L(221)}@S 243,${a}@E 282,${a + 6}@14` : hooked(n(x+(cap-x)*.81))+' +90,0'}; f.bar${tBar}
k: stem=_long; arm=${!prior ? '_shortArms.arm' : serif ? `_arm sx=.77 sy=${armScale} +0,-${L(84)}` : `0,${L(184)} 332,${x} e=flat`}; leg=${!prior ? '_shortArms.leg' : serif ? `_kick sx=.77 sy=${legScale} +-10,0` : `108,${L(287)} 348,0 e=flat`}
${diagonals}
z: body=fill 0,${x} 385,${x} 385,${x - h} ${w * 1.1},${h} 385,${h} 385,0 0,0 0,${h} ${385 - w * 1.1},${x - h} 0,${x - h}
s: spine=${prior ? `330,${L(381)}@113 178,${low}@W 26,${n(L(354) + lean * 0.5)}@S 179,${L(250)}@-14 348,${L(138)}@S 177,${base}@W 0,${L(116)}@118` : sSpine(false)}
0: bowl=${(prior ? ring : roundStroke)(219, cap / 2, 219, cap / 2 + 10 - a)}
1: stem=_base +160,0; flag=${prior ? `0,${C(550)} 158,${top - 4}` : `path ${flag.d}`}
${prior ? `2: spine=0,${C(497)}@78 ${n(211 + back)},${rim}@E 405,${C(503)}@S 296,${C(306)}@224 35,${a}@224; base=0,${a} 437,${a}` : two()}
${prior ? `3: upper=0,${C(550)}@57 189,${rim}@E 363,${n(C(518) - lean * 0.5 - (legacy ? 0 : Math.max(0, h - 80) * 0.42))}@S ${n(188 - 2 * lean)},${C(368)}@W 132,${C(368)}@W; lower=132,${C(368)}@E ${n(188 - 2 * lean - reverseRun)},${C(368)}@E 383,${C(202)}@S 199,${base}@W -6,${C(132)}@121` : `3: upper=path ${threeLobe(178, 363, 1)}; lower=path ${threeLobe(184, 389, -1)}`}
4: stem=_base +350,0; slant=${prior ? `350,${C(675)} 27,${C(220)}` : `path ${slantFour.d}`}; bar=0,${C(220)} ${barEnd},${C(220)}
${five}
${prior ? `6: bowl=${ring(201, C(218), 201, C(218) + 10 - a, 1)}; hook=0,${C(218)}@N 260,${rim}@E 381,${rim - 39}@-34` : `6: bowl=${roundStroke(201,C(218),201,C(218)+10-a)}; hook=path ${sixReturn({width,w,h,cap,turn:C(218),k:curvature}).d}`}
${prior ? `7: arm=0,${top} 455,${top}; slash=${455 - (w * 0.55) / width},${cap - h + 1} 108,0 s=flat e=flat` : seven()}
8: upper=${(prior ? ring : roundStroke)(204, upperEight, 175, cap - upperEight + 10 - a)}; lower=${(prior ? ring : roundStroke)(204, lowerEight, 204, lowerEight + 10 - a)}
9: 6 rot
${prior ? `&: spine=489,0@135 ${n(134 + lean)},${C(408)}@135 ${n(77 - reverseRun / 2)},${C(540)}@N 226,${rim}@E 364,${C(548)}@S 201,${C(364)}@213 0,${C(170)}@S 171,${base}@E 494,${C(341)}@57` : ampersandSource({ width, cap, w, h, slant })}
${prior ? `Æ: stem=352,0 352,${cap}; arm=E.arm +352,0; mid=E.mid +352,0; bottom=E.bottom +352,0; slant=0,0 352,${cap}${diag}; cross=111,${aeCross} 352,${aeCross}` : aeLigature()}
æ: bowl=o.bowl; e.bowl +${aeSeat},0; e.bar +${aeSeat},0; stem=440,0 440,${x}
${prior ? `Œ: bowl=O.bowl; E.arm +630,0; E.mid +630,0; E.bottom +630,0; stem=630,0 630,${cap}` : `Œ: bowl=D.bowl fx; stem=510,0 510,${cap}; ${ligatureArms(510,bar)}`}
œ: o.bowl; e.bowl +${prior ? 440 : 447},0; e.bar +${prior ? 440 : 447},0
${prior ? `ß: spine=0,0@N 0,${x}@N 168,${asc + 8 - a}@E 325,${L(552)}@S 162,${L(404)}@W; bowl=162,${L(404)}@E 384,${L(209)}@S 186,${base}@W 114,${base + 12}@159` : `ß: spine=path ${sharp.spine}; bowl=path ${sharp.bowl}`}
Ð: D; cross=-${ethLeft},${C(350)} ${ethRight},${C(350)}
ð: o.bowl; ${prior ? `arm=440,${L(250)}@N 130,${C(726)}@159; slash=93,${C(550)} 358,${C(716)}` : eth()}
Þ: stem=_cap; bowl=P.bowl +0,-148${prior ? '' : '; arm=P.arm +0,-148; bridge=P.bridge +0,-148'}
þ: stem=_thorn; ${leftBowl}`
  // Scale only bare skeleton points. A construction receives its own
  // dimensions and may contain nested measurements with numeric commas.
  let depthOfCall=0
  const scaled=source.replace(/[()]|(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/g, (token, x, y) => {
    if(token==='(')depthOfCall++
    else if(token===')')depthOfCall--
    else if(!depthOfCall)return X(+x)+','+y
    return token
  })
  const original = (
    settings +
    '\n' +
    uprights +
    branches +
    (prior?'':'_fold: params depth=$(cap*.1); brace('+X(mSpan)+',$depth,pressure='+bracePressure+')\n') +
    forkSource +
    terminals +
    definitions +
    lowercase +
    scaled +
    '\n'
  )
  if(prior) return original
  const rows=gForm==='double'?original.replace(/^g: .+$/m,()=>doubleG({x,w,h,descender,X,roundness,earLength})):original
  return applyAlternates(rows,{width,weight,serif,cup,slant,bar,capHeight:cap,xHeight:x,contrast,roundness,aperture,aForm,yForm,serifWeight,serifBracket,serifTension,...variants},profile)
}
