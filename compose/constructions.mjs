import {ornament,motifs,eye,scroll} from './motifs.mjs'
import { hint } from '../dist/validation.js'
import { smoothArch } from './smooth-arch.mjs'
// Language constructions accept dimensions, never glyph names. They return
// ordinary knots or shapes so edits, links and diagnostics use the same route.
import { hook } from './hook.mjs'
import { dimensions, positional, bindDimensions, signatures } from './part-options.mjs'
import { openBowl, freeArch, freeExit, bareExit } from './open-joins.mjs'
import { scoop, ball } from './numeral-return.mjs'
import { loopLink } from './loop-link.mjs'
import { brace, forkArm, branchingArms, chevron, projectedWeight } from './diagonal-joins.mjs'
import { flag } from './flag.mjs'
import { pressureArch, fineShoulder } from './pressure-arch.mjs'
import { at, path, oval, rect } from '../dist/index.js'
import { ovalPull } from './piece-values.mjs'
import { stem } from './parts.mjs'
import { joinedProfile } from './bowl-joins.mjs'
import { openEllipse, roundedCup, curvedSpine, armHandles } from './geometric-curves.mjs'
import { upright, uprightEnd, bracketProfile, cleftRim } from './ends.mjs'

const number = (v, label) => {
  if ((typeof v === 'string' && !/^-?(?:\d+\.?\d*|\.\d+)$/.test(v)) || !Number.isFinite(+v))
    throw Error('Give ' + label + ' a number')
  return +v
}
function range(n, min, max, label) {
  if (!(n >= min && n <= max)) throw Error(label + ' must be between ' + min + ' and ' + max)
  return n
}
function list(v, options, label) {
  if (!options.includes(v)) throw Error(label + ' must be ' + options.join(' or '))
  return v
}

const bracketHandles=(a,b)=>(run,height)=>path(0,0).cubic(a*run,0,run,(1-b)*height,run,height).open()

// Move the four points of tangency *along* their bounding box.
function stressedOval(x, y, rx, ry, k, ky, lean, peak=0) {
  if(peak){
    if(lean||peak+ky>=1)throw Error('Leave room under the peak and keep the axis upright')
    const w=rx*k,h=ry*ky,z=ry*(1-peak)
    return path(x+rx,y)
      .cubic(x+rx,y+h,x+w,y+z,x,y+ry)
      .cubic(x-w,y+z,x-rx,y+h,x-rx,y)
      .cubic(x-rx,y-h,x-w,y-z,x,y-ry)
      .cubic(x+w,y-z,x+rx,y-h,x+rx,y).close()
  }
  if (!lean) return oval(x, y, rx, ry, k, ky)
  const long = ovalPull(lean) / ovalPull(0)
  const short = ovalPull(-lean) / ovalPull(0)
  if (Math.max(k, ky) * long >= 1 + lean || Math.max(k, ky) * short >= 1 - lean)
    throw Error('Reduce the oval tension or lean to keep its handles inside the extrema')
  const a = rx * k, b = ry * ky
  const n = x - rx * lean, s = x + rx * lean, w = y + ry * lean, e = y - ry * lean
  return path(x + rx, e)
    .cubic(x + rx, e + b * long, n + a * long, y + ry, n, y + ry)
    .cubic(n - a * short, y + ry, x - rx, w + b * short, x - rx, w)
    .cubic(x - rx, w - b * long, s - a * long, y - ry, s, y - ry)
    .cubic(s + a * short, y - ry, x + rx, e - b * short, x + rx, e)
    .close()
}

function arch(distance, x, pen, spec, options) {
  const { w, h, rail, roundness } = pen
  const { invert, fullness, join, overshoot, end } = options
  if (distance <= 2 * rail || x <= h * 1.3) throw Error('Leave space for the inner arch')
  const crown = distance * (options.apex ?? (invert ? 0.552 : 0.56))
  const apex = distance * (options.inside ?? (invert ? 0.52 : 0.535))
  const crest = x + overshoot
  const turn = x * (options.stemRise ?? (invert ? 0.58 : 0.56) + fullness * 0.22)
  const bottom = options.smooth ? turn : x * join
  const entry = x * (options.entry ?? (invert && !spec ? 0.77 : 0.686) + fullness * 0.7)
  const inside = crest - h
  if (
    !(
      crown > rail &&
      crown < distance &&
      apex > rail &&
      apex < distance - rail &&
      bottom < inside &&
      turn < inside &&
      turn > 0 &&
      entry > w * 0.825 &&
      entry < crest
    )
  )
    throw Error('Keep both arch turns clear of the stems and below the inside crown')
  // A broad counter needs a shorter handle at the crown, especially on
  // the inverted shoulder. Let the outer turn carry more of the change.
  const slope = Math.tanh(Math.max(0, (distance + rail * 2) / x - 0.84) * 4)
  const sweep =
    (invert ? 0.543 : 0.553) +
    (roundness - 1) * 0.1 +
    (fullness > 0 ? 0.18 - 0.32 * slope : 0.44) * fullness -
    (invert ? 0.011 * slope : 0)
  // Damp extra fullness in a broad counter. A long horizontal handle
  // can pause the turn as it runs across the shoulder's inner crown.
  const growth = (roundness - 1) * 0.12 + fullness * 0.35
  const inner = (invert ? 0.543 : 0.553) + growth - Math.max(0, growth) * slope * 0.48
  const left = (crown - rail) * ((invert ? 0.54 : 0.55) + fullness * 0.045)
  const right = (distance + rail - crown) * sweep
  const lift = crest - (crest - turn) * (1 - sweep) * (left / right) ** 2
  const foot = uprightEnd(2 * rail, 0, end, spec).reverse().translate(distance, 0)
  if(options.smooth){
    if(turn<= (spec && end!=='none'?spec.lip+spec.rise:0)) throw Error('Raise the turn above the bracket')
    return smoothArch(path(rail,turn).line(0,turn).line(0,entry-w*.825),foot,
      {rail,distance,crown,turn,inside,crest,left,entryHandle:rail*(invert&&!spec?.9:1.15)})
  }
  const outline = path(rail, bottom)
    .line(0, bottom)
    .line(0, entry - w * 0.825)
    .cubic(rail * (invert && !spec ? 0.9 : 1.15), lift, crown - left, crest, crown, crest)
    .cubic(crown + right, crest, distance + rail, turn + (crest - turn) * sweep, distance + rail, turn)
  return outline
    .line(...foot.start)
    .append(foot)
    .line(distance - rail, turn)
    .cubic(
      distance - rail,
      turn + (inside - turn) * inner,
      apex + (distance - rail - apex) * inner,
      inside,
      apex,
      inside,
    )
    .cubic(apex - (apex - rail) * inner, inside, rail, bottom + (inside - bottom) * inner, rail, bottom)
    .close()
}

export function construction(token, H, report) {
  const m = token.match(/^([a-z]+)\(([^()]*)\)$/)
  if (!m || !Object.hasOwn(dimensions, m[1])) return
  const kind = m[1],
    raw = [],
    options = new Map()
  for (const t of m[2] ? m[2].split(',') : []) {
    const [k, v, extra] = t.split('=')
    if (v === undefined && !options.size) raw.push(k)
    else if (!k || !v || extra !== undefined || options.has(k)) throw Error('Check the options on ' + token)
    else options.set(k, v)
  }
  bindDimensions(kind, raw, options)
  const args = raw.map(v => number(v, kind))
  const opts = Object.assign(Object.create(null), Object.fromEntries(options))
  // On request an editor can inspect this exact call, including defaults
  // taken from the current pen and conditional options. Drawing needs no report.
  if (report) {
    const names=positional(kind,args.length)
    for(const [i,value] of args.entries())report.fields.push({name:names[i],value})
    if (names.length>args.length) {
      const name=names[args.length]
      if(name==='height'||name==='top') report.fields.push({name,value:name==='top'?H.cap:H.x})
      else report.optional.push(name)
    }
  }
  function bounded(name,fallback,min,max,label){
    return range(take(name,fallback,report&&{min,max}),min,max,label)
  }
  function choice(name,fallback,choices,label){
    return list(take(name,fallback,report&&{choices}),choices,label)
  }
  function take(name, fallback, bounds) {
    const v = opts[name] ?? fallback
    delete opts[name]
    const value=typeof fallback === 'number' ? number(v, name) : v
    if(report)report.fields.push({name,value,...bounds})
    return value
  }
  function finish(q) {
    const [key] = Object.keys(opts)
    if (key) throw Error('Unknown ' + kind + ' option ' + key)
    return q
  }
  const fixed = (shape, landmarks) => finish({ k: [], path: shape, ...(landmarks && { landmarks }) })
  const size = (sample) => {
    const sizes = signatures[kind].map(fields=>fields.length)
    if (sizes.includes(args.length)) return
    const missing = positional(kind,args.length)[args.length]
    if (missing && args.length < Math.min(...sizes)) {
      for (const key of Object.keys(opts)) {
        const suggestion = hint(key,[missing])
        if (suggestion) throw Error('Unknown ' + kind + ' option ' + key + suggestion + ' Use ' + sample)
      }
      throw Error('Missing ' + kind + ' dimension ' + missing + '. Use ' + sample)
    }
    throw Error('Use ' + sample)
  }
  // Leave omitted dimensions to the construction. The defaults can depend
  // on other inputs, so filling them with constants here changes the pen.
  const numeric = (...keys) => {
    const values={}
    for(const key of keys){
      if(Object.hasOwn(opts,key))values[key]=take(key,0)
      else report?.optional.push(key)
    }
    return values
  }
  if (kind === 'link') {
    size('link(run,rise,entry)')
    const [run, rise, entry] = args
    return fixed(loopLink(run, rise, entry, take('thin', H.thin), numeric('angle', 'landing', 'reach')), {
      start: [entry - run, rise],
      bend: [-run, rise / 2],
      end: [0, 0],
    })
  }
  if (kind === 'flag') {
    size('flag(width,reach)')
    return finish({
      k: [],
      ...flag(...args, {
        lip: take('lip', H.lip ?? H.thin),
        top: choice('top','curved',['curved','straight'],'flag top'),
        ...numeric('drop', 'rise', 'tension', 'depth', 'u', 'v'),
      }),
    })
  }
  if (kind === 'shoulder') {
    size('shoulder(span,crest)')
    const fine = choice('profile', 'normal', ['normal', 'fine'], 'shoulder profile') === 'fine'
    const draw = fine ? fineShoulder : pressureArch
    const ink = draw(...args, {
      ...(fine && {
        returning: choice('direction', 'up', ['up', 'return'], 'shoulder direction') === 'return',
        ...numeric('innerTurn', 'fullness'),
      }),
      weight: take('weight', H.thick),
      thin: take('thin', H.thin),
      ...numeric('join', 'turn', 'k', 'apex', 'inside', 'approach', 'opening', 'overlap', 'foot'),
    })
    return fixed(ink, ink.anchors)
  }
  if (kind === 'dot') {
    size('dot(diameter,form=round)')
    const r = range(args[0], 0.01, 1e5, 'dot diameter') / 2
    const form = choice('form', 'round', ['round', 'square', 'diamond'], 'dot form')
    const rx = r * bounded('aspect', 1, 0.05, 20, 'dot aspect')
    const marks = { center: [0, 0], north: [0, r], south: [0, -r], east: [rx, 0], west: [-rx, 0] }
    if (form === 'square') return fixed(rect(-rx, -r, rx * 2, r * 2), marks)
    if (form === 'diamond') return fixed(path(0, r).line(rx, 0).line(0, -r).line(-rx, 0).close(), marks)
    return fixed(oval(0, 0, rx, r), marks)
  }
  if (kind === 'ellipse' || kind === 'ring') {
    size(kind + '(cx,cy,rx,ry)')
    const [cx, cy, rx, ry] = args
    if (!(rx > 0 && ry > 0)) throw Error('Use positive radii')
    const k = bounded('k', 0.5522847498307936, 0.01, 0.99, 'outer handle fraction')
    const ky = bounded('ky', k, 0.01, 0.99, 'outer vertical handle fraction')
    const lean = bounded('lean', 0, -0.99, 0.99, 'outer oval lean')
    const peak=bounded('peak',0,0,.6,'apex pull')
    const outside = stressedOval(cx, cy, rx, ry, k, ky, lean,peak)
    // At t=.5 a quarter cubic is .5 + 3k/8 of the radius on each axis.
    // Average the corresponding outer and inner points, including offsets.
    const half = (handle) => 0.5 + 0.375 * handle
    const diagonal = (inside = outside, u = 0, v = 0, sx = rx, sy = ry, ki = k, kj = ky, tilt = lean) => {
      if (lean || tilt || peak) {
        const pins = { center: [cx, cy] }
        for (const [i, key] of ['ne', 'nw', 'sw', 'se'].entries()) {
          const p = at(outside.contours[0].edges[i], 0.5)
          const q = at(inside.contours[0].edges[i], 0.5)
          pins[key] = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]
        }
        return pins
      }
      const px = (rx * half(k) + sx * half(ki)) / 2,
        py = (ry * half(ky) + sy * half(kj)) / 2
      const x = cx + u / 2,
        y = cy + v / 2
      return {
        center: [cx, cy],
        ne: [x + px, y + py],
        nw: [x - px, y + py],
        se: [x + px, y - py],
        sw: [x - px, y - py],
      }
    }
    if (kind === 'ellipse') return fixed(outside, diagonal())
    const width = take('weight', H.thick),
      height = take('thin', H.thin)
    const inner = bounded('inner', k, 0.01, 0.99, 'inner handle fraction')
    const dx = take('dx', 0),
      dy = take('dy', 0)
    if (!(rx > width && ry > height && width > Math.abs(dx) && height > Math.abs(dy)))
      throw Error('Keep the counter inside the ring with positive radii and thicknesses')
    const innerY = bounded('innerY', inner, 0.01, 0.99, 'inner vertical handle fraction')
    const tilt = bounded('innerLean', lean, -0.99, 0.99, 'inner oval lean')
    const inside = stressedOval(cx + dx, cy + dy, rx - width, ry - height, inner, innerY, tilt,peak)
    return fixed(outside.compound(inside.reverse()), diagonal(inside, dx, dy, rx - width, ry - height, inner, innerY, tilt,peak))
  }
  if(kind==='arch' && opts.end==='free' && opts.cap==='none'){
    size('arch(span,height)')
    take('end','free')
    take('cap','none')
    const ink=bareExit(args[0],args[1]??H.x,{
      thin:bounded('thin',H.thin,.01,1e5,'thin'),
      ...numeric('past','join','entry','turn','inside','overlap','approach','pull','innerPull','rise')
    })
    return fixed(ink,ink.anchors)
  }
  const fitted = kind === 'cup' && Object.hasOwn(opts, 'weight')
  const w = bounded('weight', H.thick, 0.01, 1e5, 'weight')
  const h = bounded('thin', H.thin, 0.01, 1e5, 'thin')
  const cos = Math.cos((H.slant * Math.PI) / 180)
  const span = (h + (w - h) * cos ** H.swell) / cos
  if (['finial','pennant','valley','beam'].includes(kind)) {
    size(kind+' dimensions')
    const form=choice('form',H.motif??'split',motifs,'terminal form')
    return finish(ornament(kind,args,{w,h,x:H.x,form,
      reach:take('reach',Math.round(w*.45)),lip:take('lip',Math.round(h*.91)),rise:take('rise',Math.round(w*.455)),
      depth:take('depth',H.motifDepth??Math.round(h*.6)),past:take('past',10),
      tension:take('tension',H.tension??.72),side:kind==='finial'?choice('side','both',['both','left','right'],'foot side'):'both'}))
  }
  if(kind==='scroll'||kind==='eye'){
    size(kind+'(span,height)')
    const [width,height=H.x]=args
    const options={w,h,past:take('past',10),budget:bounded('budget',kind==='scroll'?w*.2424:w*.14,0,w*.35,'handle budget')}
    return finish(kind==='scroll'?scroll(width,height,{...options,tilt:bounded('tilt',14,8,32,'diagonal angle')}):
      eye(width,height,{...options,bar:take('bar',height*.46),opening:take('opening',height*.28)}))
  }
  if (kind === 'ball') {
    size('ball(span,left,start,top)')
    return finish({
      k: [],
      ...ball(...args, numeric('inset', 'side', 'center', 'neck', 'lead', 'rise', 'rx', 'lx', 'fall')),
    })
  }
  if (kind === 'scoop') {
    size('scoop(span,left,right)')
    return finish({
      k: [],
      ...scoop(...args, {
        weight: w,
        thin: h,
        ...numeric(
          'inset',
          'base',
          'center',
          'offset',
          'start',
          'end',
          'k',
          'inner',
          'lx',
          'ly',
          'rx',
          'ry',
          'ilx',
          'ily',
          'irx',
          'iry',
          'neckRadius',
          'balance',
          'blend',
        ),
      }),
    })
  }
  if (kind === 'turn') {
    // An open return between two horizontal strokes. Hold horizontal
    // pressure through the entry and exit before letting the pen rotate.
    size('turn(flat,span,lower,upper)')
    const [start, right, low, high] = args
    if (!(right > start && high - low > h))
      throw Error('A turn needs room between the arms and a positive span')
    const sweep = (bounded('ease', 6, 1, 30, 'turn ease') * Math.PI) / 180
    const side = start + (right - start) * Math.sin(sweep)
    const depth = ((high - low) * (1 - Math.cos(sweep))) / 2
    const cut = 90 + H.slant
    return finish({
      s: cut,
      e: cut,
      k: [
        [start, high, h, { d: 0, name: 'shoulder' }],
        [side, high - depth, h, {}],
        [right, (high + low) / 2, m[2].includes('weight=') ? w : undefined, { d: 270, name: 'side' }],
        [side, low + depth, h, {}],
        [start, low, h, { d: 180, name: 'waist' }],
      ],
    })
  }
  if (kind === 'oval') {
    size('oval(cx,cy,rx,ry)')
    const [cx, cy, rx, ry] = args
    if (!(rx > 0 && ry > 0)) throw Error('Use positive radii')
    const k = bounded('k', 0.552285, 0.01, 0.99, 'handle fraction')
    if ('open' in opts) {
      const opening = bounded('open', 0.36, 0.01, 0.97, 'opening')
      const terminal = bounded('cut', 0, -0.3, 0.3, 'terminal cut')
      const bar = choice('end', 'open', ['open', 'east'], 'end') === 'east'
      if (rx <= span / 2 || ry <= h / 2) throw Error('The oval pen closes its counter')
      return fixed(openEllipse({ center: cx, level: cy, rx, ry, span, h, k, opening, terminal, bar }))
    }
    // Keep real point names for later references, slices and pen edits.
    const vert = m[2].includes('weight=') ? w : undefined
    const hor = m[2].includes('thin=') ? h : undefined
    return finish({
      oval: k,
      loop: true,
      k: [
        [cx, cy + ry, hor, { d: 0, name: 'top' }],
        [cx + rx, cy, vert, { d: 270, name: 'right' }],
        [cx, cy - ry, hor, { d: 180, name: 'bottom' }],
        [cx - rx, cy, vert, { d: 90, name: 'left' }],
      ],
    })
  }
  const reach = bounded('reach', H.reach ?? 0, 0, 1e5, 'reach')
  if (kind === 'cup' || kind === 'spine') {
    // Explicit cup widths can come from a measured upright in the writing frame.
    const rail = reach || fitted ? w / 2 : span / 2
    const past = take('past', 10)
    if (kind === 'cup') {
      size('cup(span,depth)')
      const join = take('join', H.x)
      const side = choice('side', 'both', ['both', 'right'], 'side')
      return finish({ k: [], ...roundedCup(...args, { rail, thin: h, join, past, side }) })
    }
    size('spine(span,height)')
    const [run, height] = args
    const drop = take('drop', 0)
    const terminal = drop ? {drop,lip:take('lip',H.lip ?? w*.36),pull:bounded('pull',H.tension ?? .72,0,1,'bracket tension')} : null
    return finish({
      k: [],
      ...curvedSpine(run, height, {
        terminal,
        rail,
        thin: h,
        past,
        upper: take('upper', (run * 236) / 449),
        lower: take('lower', (run * 224) / 449),
        inset: take('inset', (run * 36) / 449),
        // Lift the upper turn on condensed cuts so its inner wall keeps
        // accelerating smoothly through the join with the spine.
        top: take('top', Math.max(height * 0.75, height - run * 0.51)),
        // Reserve enough height for the inside of the wider lower turn.
        bottom: take('bottom', Math.max(height * 0.26, h - past + ((run * 225) / 449 - rail) * 0.47)),
        head: bounded('head', 69, 10, 90, 'head angle'),
        foot: bounded('foot', 66, 10, 90, 'foot angle'),
        tension: bounded('tension', 0.66, 0.4, 0.77, 'spine tension'),
      }),
    })
  }
  if (kind === 'lobe') {
    size('lobe(flat,span,bottom,top)')
    const [start, right, bottom, top] = args
    const k = bounded('k', 0.5523, 0.01, 0.99, 'handle fraction')
    const inner = bounded('inner', k, 0.01, 0.99, 'inner handle fraction')
    const ky = bounded('ky', k, 0.01, 0.99, 'outer vertical handle fraction')
    const innerY = bounded('innerY', inner, 0.01, 0.99, 'inner vertical handle fraction')
    const dx = take('dx', 0)
    const rail = reach || m[2].includes('weight=') ? w / 2 : span / 2
    if (!(top - bottom > 2 * h && start >= 0 && start + dx >= 0 && right - start > rail + Math.max(dx, 0)))
      throw Error('Leave room for the return inside the lobe')
    const mid = (top + bottom) / 2
    function side(hi, lo, x, start, k, ky) {
      const turn = (hi - mid) * ky
      const handle = start + (x - start) * k
      return path(0, hi)
        .line(start, hi)
        .cubic(handle, hi, x, mid + turn, x, mid)
        .cubic(x, mid - turn, handle, lo, start, lo)
        .line(0, lo)
        .open()
    }
    const outside = side(top, bottom, right + rail, start, k, ky)
    const inside = side(top - h, bottom + h, right - rail, start + dx, inner, innerY)
    return finish({
      k: [],
      path: path(0, top)
        .append(outside)
        .line(0, bottom + h)
        .append(inside.reverse())
        .close(),
      landmarks: { shoulder: [start, top - h / 2], waist: [start, bottom + h / 2], side: [right, mid] },
    })
  }
  if (kind === 'hook') {
    size('hook(bottom,top,radius,exit)')
    const direction = choice('turn', 'right', ['right', 'left', 'up'], 'turn')
    return finish({
      k: [],
      ...hook(...args, {
        half: reach ? w / 2 : span / 2,
        thin: h,
        turn: direction,
        slant: H.slant,
        cap: choice('cap', 'cut',['cut','round','hollow'],'cap'),
        ...numeric('depth', 'k', 'lift', 'tip', 'cut', 'follow', 'entry'),
      }),
    })
  }
  const lip = take('lip', H.lip ?? w * 0.36)
  const rise = take('rise', H.rise ?? Math.min(w * 0.46, reach * 3.5))
  const cup = take('cup', H.cup ?? 0)
  const tension = take('tension', H.tension ?? 0.72)
  const style = choice(
    'profile', H.profile ?? 'bracketed',
    ['bracketed', 'slab', 'wedge', 'flare', 'smooth'],
    'profile',
  )
  const incline = kind === 'chevron' ? args[0] / (args[1] ?? H.x) : 0
  const spec = reach ? { reach, lip, rise, cup, profile: bracketProfile(style, tension, incline) } : undefined
  const cleft=take('cleft',H.cleft??0)
  if(spec && cleft)spec.rim=cleftRim(cleft,lip)
  if (spec && (Object.hasOwn(opts, 'lipPull') || Object.hasOwn(opts, 'stemPull'))) {
    if (style !== 'bracketed') throw Error('Explicit bracket handles need the bracketed profile')
    const a = bounded('lipPull', tension, 0.01, 0.99, 'lip pull')
    const b = bounded('stemPull', tension, 0.01, 0.99, 'stem pull')
    spec.profile = bracketHandles(a,b)
    spec.cubicBase = true
  }
  const end = (name) => choice(name, 'both', ['both', 'left', 'right', 'none'], name)
  if (kind === 'bend') {
    size('bend(run,drop)')
    const [run, drop] = args
    const turn = choice('turn', 'down', ['down', 'out'], 'turn')
    const over = take('overlap', 0)
    const marks = { start: [0, 0], end: [run, -drop] }
    if (!(over >= 0 && run > w * 0.65 && drop > h)) throw Error('Give the bend room to turn before its end')
    if (turn === 'out') {
      const length = run + over
      const offset = bounded('spread', w * 0.57, 0.01, length * 0.45, 'spread')
      const handle = bounded('bow', 0.36875, 0.12, 0.64, 'bow') * length
      const x = -over
      const stroke = path(x - offset, 0)
        .cubic(x + handle - offset, -drop * 0.6875, run - length * 0.390625, -drop, run, -drop)
        .line(run, h - drop)
        .cubic(run - length * 0.296875, h - drop, x + handle + offset, -drop * 0.54375, x + offset, 0)
        .close()
      return fixed(stroke, marks)
    }
    // Ease the handles as the writing angle turns the vertical past
    // perpendicular. Keep both curves tangent to the horizontal entry.
    const rail = reach ? w / 2 : span / 2
    const shear = Math.tan((H.slant * Math.PI) / 180)
    // Short, wide brackets need the extra correction. A taller bracket
    // can continue almost vertically and would flatten under the same shear.
    const squeeze = spec
      ? Math.max(0, Math.min(1, (lip + rise - w * 0.65) / (w * 0.28), (reach / rise - 1.08) / 0.47))
      : 0
    const k = bounded('k', 0.631, 0.34, 0.78, 'bend tension') - shear * (0.074 + 0.36 * squeeze)
    const bottom = uprightEnd(2 * rail, -drop, end('foot'), spec).translate(run, 0)
    const depth = bounded('straight', drop * 0.234375, 0, drop, 'straight')
    // Reserve a straight run after a wide bracket so its exit doesn't
    // run directly into the leg's next turn.
    const clear = w * 0.25 + Math.max(0, reach - w * 0.62)
    const y = Math.max(depth - drop, Math.max(bottom.start[1], bottom.end[1]) + clear)
    if (y >= -h / 2) throw Error('The upright and bracket leave no room to bend')
    const edge = (side) => {
      const x = run + side * rail,
        top = (side * h) / 2
      return path(-over, top)
        .cubic((x + over) * (k + 0.01) - over, top, x, y + (top - y) * (k - 0.01), x, y)
        .open()
    }
    const outer = edge(1),
      inner = edge(-1)
    return fixed(
      path(...outer.start)
        .append(outer)
        .line(...bottom.end)
        .append(bottom.reverse())
        .line(...inner.end)
        .append(inner.reverse())
        .close(),
      { ...marks, bend: [run, y] },
    )
  }
  if (kind === 'brace') {
    size('brace(span) or brace(span,vertex)')
    const config = {
      rail: reach ? w / 2 : span / 2,
      pressure: take('pressure', w * 0.96),
      top: take('top', H.cap),
      base: args.length === 1 ? take('base', 0) : 0,
      shear: Math.tan((H.slant * Math.PI) / 180),
    }
    return finish(brace(args[0], args[1], config))
  }
  if (kind === 'chevron') {
    size('chevron(spread,height)')
    const [spread, height = H.x] = args
    const tail = choice('tail', 'none', ['none', 'straight', 'swept'], 'tail')
    const side = choice('side', 'both', ['both', 'left', 'right'], 'side')
    const pressure=take('pressure',w*.95)
    if (side === 'left' && tail !== 'none') throw Error('The tail belongs to the right arm')
    return finish(
      chevron(spread, height, {
        side,
        tail,
        rim: spec,
        thin: h,
        pressure,
        upstroke:bounded('upstroke',H.upstroke??pressure,.01,1e5,'upstroke'),
        shear: Math.tan((H.slant * Math.PI) / 180),
        ...(tail !== 'none' && { depth: take('depth', -H.desc) }),
        ...(tail === 'swept' && { cap: choice('cap', 'cut',['cut','round','hollow'],'cap'), ...numeric('exit', 'lift', 'cut') }),
      }),
    )
  }
  if (kind === 'fork') {
    size('fork(spread,joint,top)')
    const [spread, joint, top = H.cap] = args
    const side = choice('side', 'both', ['left', 'right', 'both'], 'side')
    const pressure = bounded('pressure', w * 0.93, 0.01, 1e5, 'arm pressure')
    const upstroke=bounded('upstroke',pressure,.01,1e5,'upstroke')
    const make = (name) => ({
      name,
      k: [],
      ...forkArm(spread, joint, {
        top,
        stem: w,
        pressure,upstroke,
        side: name,
        rim: spec,
        shear: Math.tan((H.slant * Math.PI) / 180),
      }),
    })
    return finish(side === 'both' ? { parts: [make('left'), make('right')] } : make(side))
  }
  if (kind === 'branch') {
    size('branch(topX,topY,join,crossing,footX)')
    const [top, height, join, fork, bottom] = args
    const { arm, leg, crossing } = branchingArms({
      height,
      join,
      fork,
      top,
      bottom,
      upstroke:bounded('upstroke',H.upstroke??w,.01,1e5,'upstroke'),
      weight: w,
      shear: Math.tan((H.slant * Math.PI) / 180),
      rim: spec,
    })
    return finish({
      parts: [
        {
          name: 'arm',
          k: [],
          path: arm,
          landmarks: { start: [0, join], crossing: [crossing, fork], tip: [top, height] },
        },
        { name: 'leg', k: [], path: leg, landmarks: { foot: [bottom, 0], joint: [crossing, fork] } },
      ],
    })
  }
  // Horizontal arm. Its free end retains the common lip and turns back
  // into a horizontal hairline with a tangent bracket at both ends.
  if(kind==='yard'){
    size('yard(span,level,drop)')
    const [length,y,drop=h+reach*2.2]=args
    if(!(length>drop*.7+lip && drop>h && lip>0))throw Error('Leave room for a return on the arm')
    const run=Math.min(length-lip,drop*.85), lean=take('lean',0)
    const end=length+lean
    const p=path(0,y).line(length,y).line(end,y-drop)
    if(cleft)p.line(end-lip/2,y-drop+cleft*.65)
    const arm=p.line(end-lip,y-drop).cubic(...armHandles(end-lip,y-drop,run,drop-h,tension,length-lip,y-h),length-lip-run,y-h)
      .line(0,y-h).close()
    return fixed(arm,{start:[0,y],tip:[end,y-drop],corner:[length,y]})
  }
  if (kind === 'beak') {
    size('beak(side=right,edge=top)')
    const side = choice('side', 'right', ['left', 'right'], 'side') === 'right' ? 1 : -1
    const sign = choice('edge', 'top', ['top', 'bottom'], 'edge') === 'top' ? -1 : 1
    if (!(reach > 0 && lip > 0 && rise > 0)) throw Error('A beak needs positive reach, lip and rise')
    const turn = spec.profile(reach, rise).transform([0, -1, -1, 0, -lip, reach]).reverse()
    const shape = path(...turn.start)
      .append(turn)
      .line(0, reach)
      .line(0, -h)
      .line(turn.start[0], -h)
      .close()
    return fixed(shape.scale(side, sign), { corner: [0, -sign * h], tip: [0, sign * reach], join: [0, 0] })
  }
  if (kind === 'post') {
    size('post(y0,y1) or post(x0,y0,x1,y1)')
    const [x, y, u, v] = args.length === 2 ? [0, args[0], 0, args[1]] : args
    const foot = end('foot'),
      head = end('head')
    if (y === v) throw Error('A post needs a nonzero height')
    const marks = { start: [x, y], end: [u, v] }
    if (x === u) {
      if (spec) {
        if(Object.hasOwn(opts,'spur')){
          spec.spur=bounded('spur',0,0,w,'spur')
          spec.spurSide=choice('spurSide','both',['both','left','right'],'spur side')
          spec.level=take('level',(y+v)/2)
        }
        spec.rightReach = take('rightReach', reach)
        spec.leftFlat = take('leftFlat', 0)
        spec.rightFlat = take('rightFlat', 0)
        if(Object.hasOwn(opts,'rightLipPull')||Object.hasOwn(opts,'rightStemPull')){
          if(style!=='bracketed')throw Error('Explicit bracket handles need the bracketed profile')
          const [,[ax],[,by]]=spec.profile(reach,rise).contours[0].edges[0]
          const lipPull=bounded('rightLipPull',ax/reach,.01,.99,'right lip pull')
          const stemPull=bounded('rightStemPull',1-by/rise,.01,.99,'right stem pull')
          spec.rightProfile=bracketHandles(lipPull,stemPull)
          spec.cubicBase = true
        }
      }
      return fixed(upright(w, Math.min(y, v), Math.max(y, v), foot, head, spec).translate(x, 0), marks)
    }
    if (spec && [head, foot].some((s) => s === 'left' || s === 'right'))
      throw Error('An inclined post needs both or none at each end')
    // An explicit pressure is measured normal to the finished diagonal.
    // Weight stays in the uninclined drawing for historical post calls.
    const normal = Object.hasOwn(opts, 'pressure')
      ? projectedWeight(
          bounded('pressure', w, 0.01, 1e5, 'post pressure'),
          (u - x) / (v - y),
          Math.tan((H.slant * Math.PI) / 180),
        )
      : w
    return fixed(
      stem([x, y], [u, v], normal, {
        bottom: foot === 'none' ? undefined : spec,
        top: head === 'none' ? undefined : spec,
      }),
      marks,
    )
  }
  size(kind + '(span,height)')
  const [distance, x = H.x] = args
  const rail = reach ? w / 2 : span / 2
  const roundness = bounded('roundness', 1, 0.65, 1.35, 'roundness')
  if (kind === 'bowl' && choice('join', 'closed', ['closed', 'open'], 'bowl join') === 'open') {
    const right = openBowl(distance, x, {
      weight: w,
      thin: h,
      roundness,
      ...numeric('k', 'aperture', 'past', 'shoulder', 'belly', 'stretch', 'overlap'),
    })
    const side = choice('stem', 'right', ['left', 'right'], 'stem')
    const ink = side === 'right' ? right : right.scale(-1, 1).translate(distance, 0)
    return fixed(ink, ink.anchors)
  }
  if (kind === 'arch' && choice('end', 'joined', ['joined', 'free'], 'arch end') === 'free') {
    const cap = choice('cap', 'cut', ['cut', 'round', 'beak','none'], 'arch terminal')
    const ink = freeExit(distance, x, {
      weight: w,
      thin: h,
      rail,
      spec,
      shear: Math.tan((H.slant * Math.PI) / 180),
      cap,
      ...numeric('past', 'join', 'entry', 'drop', 'innerPull'),
      ...(cap === 'round' ? numeric('radius') : numeric('turn', 'apex', 'inside', 'lean', 'fullness')),
    })
    return fixed(ink, ink.anchors)
  }
  if (kind === 'arch' && choice('start', 'joined', ['joined', 'free'], 'arch start') === 'free') {
    const ink = freeArch(distance, x, {
      weight: w,
      thin: h,
      roundness,
      spec,
      foot: choice('foot', 'right', ['left', 'right', 'none', 'both'], 'foot'),
      ...numeric('k', 'aperture', 'past', 'turn', 'tip'),
      ...(Object.hasOwn(opts, 'inset') ? { start: take('inset', 0) } : {}),
    })
    return fixed(ink, ink.anchors)
  }
  if (kind === 'bowl') {
    const side = choice('stem', 'left', ['left', 'right'], 'stem')
    const notch = bounded('notch', 0, -0.12, 0.12, 'notch')
    if (distance <= 2 * rail || x + 20 <= 2 * h) throw Error('A bowl needs room for its counter')
    const inner = Object.hasOwn(opts, 'inner')
      ? bounded('inner', 0.552285, 0.25, 0.8, 'counter handle fraction')
      : undefined
    const bowl = joinedProfile(distance, x, { w, h, roundness, slant: H.slant, serif: reach, notch, inner, peak:bounded('peak',0,0,.75,'crown slope') })
    const anchor = side === 'left' ? 0 : distance
    return fixed(side === 'left' ? bowl : bowl.scale(-1, 1).translate(distance, 0), {
      foot: [anchor, 0],
      head: [anchor, x],
    })
  }
  const invert = choice('turn', 'normal', ['normal', 'cup'], 'turn') === 'cup'
  const smooth=choice('smooth','off',['on','off'],'smooth')==='on'
  if(smooth && ('join' in opts || 'inside' in opts)) throw Error('Smooth arches center the counter and use stemRise for both joins')
  return fixed(
    arch(distance, x, { w, h, rail, roundness }, spec, {
      invert,smooth,
      ...numeric('apex', 'inside', 'stemRise', 'entry'),
      fullness: bounded('fullness', 0, -0.16, 0.16, 'arch fullness'),
      join: bounded('join', invert ? 0.494 : 0.44, 0.2, 0.7, 'join'),
      overshoot: take('past', 10),
      end: end('foot'),
    }),
    { base: [0, 0], exit: [distance, 0] },
  )
}
