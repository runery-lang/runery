// Keep the kit editable in the .letters program. A part edit follows real
// links across the family. The public body terms still replace entire letters.
import { capitalPosts } from './editorial-cap-posts.mjs'
import { amount, armDrop, bowlPart } from './editorial-turns.mjs'
import { Shape, rect } from '../dist/index.js'
import { ops } from '../scripts/runtime.mjs'

const n = (x) => Number(x.toFixed(5))
const path = (s) => 'path ' + s.d
const center = (s) => [(s.bounds.left + s.bounds.right) / 2, (s.bounds.bottom + s.bounds.top) / 2]
const pin = (x, y) => ' pin 0,0 at ' + n(x) + ',' + n(y)
const contour = (c) => Shape.from(c.edges, true)

// Trace the outer and inner quarter-turns of a symmetric D-shaped bowl.
// A protected baseline during height changes means its horizontal and
// vertical handles may have slightly different fractions.
function lowerTurn({ edges }) {
  const tip = Math.max(...edges.map((e) => e[0][0]))
  const edge = edges.find(
    (e) => e.length === 4 && ((e[0][0] === tip && e[3][1] < e[0][1]) || (e[3][0] === tip && e[0][1] < e[3][1])),
  )
  const [[start, base], [a], [, b], [, mid]] = edge[0][0] === tip ? edge.slice().reverse() : edge
  return { tip, start, base, mid, x: (a - start) / (tip - start), y: (mid - b) / (mid - base) }
}

function lobe(shape, builder, p, side, overlap = 18) {
  const [outer, inner] = shape.contours.map(lowerTurn)
  const x = inner.start - overlap
  const args = {
    flat: outer.start - x,
    span: (outer.tip + inner.tip) / 2 - x,
    bottom: outer.base,
    top: 2 * outer.mid - outer.base,
    side,
    topScale: (inner.base - outer.base) / p.hair,
    dx: inner.start - outer.start,
    k: outer.x,
    ky: outer.y,
    inside: inner.x,
    rise: inner.y,
  }
  const precision = (v) => (Math.abs(n(v) - v) < 1e-7 ? n(v) : Number(v.toFixed(8)))
  const call = Object.entries(args)
    .map(([name, v]) => name + '=' + precision(v))
    .join(',')
  return { bowl: builder + '(' + call + ')' + pin(x, 0), cut: inner.start - 2 }
}

// Separate the lower return at the vertical tangents. Three and five
// have a ball closing the open end. Eight has a crossed stroke instead.
const closed = (edges) => Shape.from([...edges, [edges.at(-1).at(-1), edges[0][0]]], true)
function lowest(edges) {
  const min = edges.reduce((a, b) => (a[0][1] < b[0][1] ? a : b))
  return edges.indexOf(min) - 1
}
function bottomFirst({ edges }) {
  const i = lowest(edges)
  return edges
    .slice(i)
    .concat(edges.slice(0, i))
    .map((edge) => edge.slice())
}
// The three returns share a floor, but the stroke entering that floor is
// either a ball, an elbow or a crossing. Keep each tangent and its landing
// fixed, changing the length of its handles as the available space changes.
function numeralCurves(p) {
  const depth = (p.stem - 112) / 112
  const weight = depth * (0.5 + 2 * depth)
  const height = (p.capHeight - 700) / 700
  const aspect = Math.sqrt(p.width / (1 + height)) - 1
  const lean = Math.tan((p.slant * Math.PI) / 180)
  const hair = (p.hair - 16) / 40
  const gain = Math.min(
    1,
    Math.abs(p.stem - 112) / 10 + Math.abs(p.hair - 16) / 4 + Math.abs(p.capHeight - 700) / 24,
  )
  function scale(edge, handle, change) {
    const join = edge[handle === 1 ? 0 : 3]
    edge[handle] = edge[handle].map((x, i) => x + gain * change * (x - join[i]))
  }
  function pair(incoming, outgoing, change) {
    scale(incoming, 2, change)
    scale(outgoing, 1, change)
  }
  // Share a quarter of the difference in endpoint curvature between
  // adjacent handles. Their product is preserved at full strength.
  function balance(incoming, outgoing, normal) {
    const p = outgoing[0],
      axis = 1 - normal
    const before = (p[normal] - incoming[1][normal]) / (p[axis] - incoming[2][axis]) ** 2
    const after = (p[normal] - outgoing[2][normal]) / (p[axis] - outgoing[1][axis]) ** 2
    const ratio = (before / after) ** (1 / 16)
    scale(incoming, 2, ratio - 1)
    scale(outgoing, 1, 1 / ratio - 1)
  }
  function open(top, terminal, left, right) {
    let crown
    const entry = terminal[0]
    scale(entry, 1, aspect)
    balance(terminal.at(-1), left, 0)
    const wall = top.at(-1),
      elbow = top.at(-2)
    const flat = elbow.length === 2
    // On a tall, heavy backslant the short returns of the three lose
    // horizontal room at both balls. Preserve the projected radius of
    // the floor before fitting the neck. A thick crown needs part of
    // the same compensation on the smaller, inverted return.
    const lost = 2 * Math.min(0, aspect) * Math.min(0, lean) * amount((p.stem - 100) / 20)
    // A flat waist can give up reach to the lower arc. The upper ball
    // turns back into the crown just as the lower one turns into the floor.
    if (flat) {
      scale(wall, 1, -0.5 * weight)
      scale(right, 2, 0.55 * weight)
      const leftmost = Math.min(...top.map((edge) => edge[0][0]))
      const tip = top.findIndex((edge) => edge[0][0] === leftmost)
      const apex = top.slice(tip).reduce((a, b) => (a[0][1] > b[0][1] ? a : b))
      balance(top[tip - 1], top[tip], 0)
      const crest = top.indexOf(apex)
      pair(top[crest - 2], top[crest - 1], 0.15 * aspect)
      pair(top[crest - 1], apex, 0.2 * weight + 0.04 * lean)
      // The small upper curl returns in the opposite direction. As the
      // crown rises, move reach from the neck into the horizontal sweep.
      const lift = 0.2 * aspect - 0.4 * height
      pair(top[crest - 2], top[crest - 1], lift)
      pair(top[crest - 1], apex, -lift / 2 + (0.05 - 0.7 * height) * lean)
      pair(top[crest - 1], apex, 0.5 * lost * amount((p.hair - 16) / 12))
      pair(apex, top[crest + 1], -0.2 * weight)
      const seam = [top[tip][0], top[crest - 1][0]]
      crown = top
        .splice(tip, crest - 1 - tip, seam)
        .reverse()
        .map((e) => e.slice().reverse())
    } else {
      // The round elbow needs room on both sides as the two walls
      // approach. Preserve the sloped entrance and the upper join.
      pair(elbow, wall, -0.78 * weight)
      pair(elbow, wall, 0.7 * height)
      pair(elbow, wall, -0.08 * hair)
      pair(wall, right, -0.1 * weight)
      pair(wall, right, 0.5 * height)
      pair(wall, right, -0.08 * hair)
      scale(right, 2, -0.25 * weight)
      scale(right, 2, -0.4 * aspect)
      balance(elbow, wall, 1)
    }
    scale(right, 2, (flat ? 0.125 * hair : 0) - lean * (flat ? 0.17 : 0.34))
    // The neck and the outer flank turn in opposite directions.
    // Share the change in projected aspect between their two handles.
    scale(entry, 1, (flat ? 1 : 0.65) * aspect)
    scale(entry, 2, -aspect)
    // The bottom radius grows with the square of the horizontal reach.
    // Compensate for the projected stroke as a heavy rail leans over it.
    scale(right, 2, -18 * weight * weight * lean)
    if (flat) scale(right, 2, lost)
    else {
      // Carry the slant through both sides of the elbow on the five.
      scale(right, 2, 1.5 * (weight - depth) * lean)
      pair(wall, right, 0.5 * weight * lean)
      pair(elbow, wall, 0.5 * weight * lean)
      // A wide elbow meets the scoop sooner, unless pressure or
      // slant has already shortened the span inside the wall.
      const wide = amount((p.width - 1) / 0.09)
      const load = amount((p.stem - 118) / 14)
      scale(right, 1, wide * (0.5 * lean ** 2 + 0.03 * load - 0.02))
    }
    // Match the live scoop at the ball. A slightly tighter radius on
    // the short side lets the curve accelerate into the curl.
    const radius = (1.5 * (entry[1][1] - entry[0][1]) ** 2) / (entry[2][0] - entry[0][0])
    return { crown, fit: { neckRadius: n(radius), balance: 0.7744, blend: n(gain) } }
  }
  function crossed(wall, outside, insideRight, insideLeft, [shoulder, diagonal], eye) {
    // At the crossing the projection of the diagonal must still meet the
    // far side. Taper each diagonal along its own tangent.
    pair(insideLeft, shoulder, -0.3 * weight + 0.05 * aspect)
    scale(insideLeft, 1, 0.28 * weight - 0.15 * aspect + (0.1 * lean - 0.02) * lean)
    scale(insideRight, 2, 0.2 * aspect + 0.06 * lean)
    // The long return on a high-contrast backslant meets a short,
    // steep diagonal. Transfer reach from that shoulder to the wall
    // along their shared tangent, holding the whole floor fixed.
    const trim = 0.02 * amount((p.stem / p.hair - 6) / 3) * amount(-p.slant / 6)
    scale(insideLeft, 2, trim)
    scale(shoulder, 1, -trim)
    scale(shoulder, 2, (0.15 - 0.9 * lean) * lean + 0.07 * hair)
    // Compression shortens the inside diagonal in either direction.
    // Restore some reach as the projected bowl spreads under slant.
    scale(diagonal, 2, 0.09 * lean - 4 * aspect ** 2 + 0.35 * lean ** 2)
    pair(wall, outside[0], 0.35 * aspect)
    pair(outside[3], outside[4], 0.2 * aspect)
    // Carry the diagonal through the extra ink at both ends of the crossing.
    for (const arc of [outside[1], outside.at(-1)]) {
      scale(arc, 1, 0.35 * weight)
      scale(arc, 2, 0.35 * weight)
    }
    // The upper eye has less room than the lower bowl. Shorten its
    // flanks faster as weight and slant squeeze the counter.
    const [, inner, left, outer] = eye
    const squeeze = lean * weight
    pair(diagonal, insideRight, -(0.5 + 5 * height) * squeeze)
    pair(inner, left, 0.2 * aspect - 2 * squeeze)
    pair(left, outer, 0.22 * lean)
    scale(outer, 2, 0.25 * lean)
    scale(left, 2, -0.18 * hair)
    // This is a closed counter with its own two joins, no ball to match.
    return { blend: 0 }
  }
  return { open, crossed }
}

function numeralParts(shape, curves) {
  const bottom = (c) => Math.min(...c.edges.map((e) => e[0][1]))
  const [body, counter, eye] = shape.contours.slice().sort((a, b) => bottom(a) - bottom(b))
  const [a, b, ...rest] = bottomFirst(body)
  let c, d, upper, ball, crown, fit
  if (counter) {
    const [right, left, ...arch] = bottomFirst(counter)
    c = right
    d = left
    const loop = bottomFirst(eye)
    fit = curves.crossed(b, rest, c, d, arch, loop)
    upper = closed([...rest, [a[0], d[3]], ...arch]).compound(Shape.from(loop, true))
  } else {
    // Find the inside floor on the return, after the upper half.
    const j = lowest(rest)
    c = rest[j]
    d = rest[j + 1]
    const top = rest.slice(0, j)
    ball = rest.slice(j + 2)
    const open = curves.open(top, ball, a, c)
    crown = open.crown
    fit = open.fit
    upper = closed(top)
  }
  const [l, , , [cx, base]] = a
  const [r, s, t] = [b[3], c[0], d[3]]
  const ox = n(l[0]),
    span = n(n(r[0]) - ox)
  const ratio = (p, u, q, j) => Number(((u[j] - p[j]) / (q[j] - p[j])).toFixed(8))
  const atStart = (edge, j) => ratio(edge[0], edge[1], edge[3], j)
  const atEnd = (edge, j) => ratio(edge[3], edge[2], edge[0], j)
  const values = {
    span,
    left: n(l[1]),
    right: n(r[1]),
    base: n(base),
    weight: n(n(r[0]) - n(s[0])),
    inset: n(n(t[0]) - ox),
    thin: n(c[3][1] - base),
    center: n(cx - ox),
    offset: n(c[3][0] - cx),
    start: n(t[1]),
    end: n(s[1]),
    lx: atEnd(a, 0),
    ly: atStart(a, 1),
    rx: atStart(b, 0),
    ry: atEnd(b, 1),
    ilx: atStart(d, 0),
    ily: atEnd(d, 1),
    irx: atEnd(c, 0),
    iry: atStart(c, 1),
    ...fit,
  }
  return { ox, upper, ball, crown, values }
}

// In all three terminals the order is neck, side, tip, then the wall.
// Measure lengths in the local frame. Keep one piece, with a continuous
// trim for five and the opposite direction for the crown of three.
function ballMeasures([entry, rise, fall]) {
  const [start, neck, lead, side] = entry
  const [, up, right, tip] = rise
  const [, left, down, wall] = fall
  const run = (a, b) => n(Math.abs(n(a) - n(b)))
  return {
    span: run(side[0], wall[0]),
    left: n(wall[1]),
    start: n(start[1]),
    top: n(tip[1]),
    inset: run(start[0], wall[0]),
    side: n(side[1]),
    center: run(tip[0], wall[0]),
    neck: run(neck[1], start[1]),
    lead: run(lead[1], side[1]),
    rise: run(up[1], side[1]),
    rx: run(right[0], tip[0]),
    lx: run(left[0], tip[0]),
    fall: run(down[1], wall[1]),
    origin: n(wall[0]),
  }
}
function figureBalls(part, three, five) {
  const first = ballMeasures(three.ball),
    last = ballMeasures(five.ball),
    cap = ballMeasures(three.crown)
  const fields = Object.keys(first)
  const defaults = fields.map((k) => {
    const delta = n(last[k] - first[k])
    const value = delta ? '$(' + first[k] + (delta > 0 ? '+' : '') + delta + '*trim)' : first[k]
    return k + '=' + value
  })
  const args = fields.slice(0, -1).map((k, i) => (i < 4 ? '' : k + '=') + '$' + k)
  const ball = part(
    'figureBall',
    'params trim=0 ' + defaults.join(' ') + '; ink=ball(' + args.join(',') + ') pin 0,0 at $(origin),0',
  )
  const overrides = fields.filter((k) => cap[k] !== first[k]).map((k) => k + '=' + cap[k])
  return { ball, crown: ball + '(' + overrides.join(',') + ')' }
}
function numeralPieces(drawings, part, bind, p) {
  const curves = numeralCurves(p)
  const [three, five, eight] = Array.from('358', (key) => numeralParts(drawings.get(key), curves))
  const { ball, crown } = figureBalls(part, three, five)
  // The three authored outer left walls align. Keep the common origin
  // and pass individual measurements only where they differ.
  const fields = Object.keys(three.values)
  const defaults = fields.map((k) => k + '=' + three.values[k]).join(' ')
  const args = fields
    .map((k, i) => (i < 3 ? '' : k + '=') + (k === 'ilx' || k === 'irx' ? '$(' + k + '*fullness)' : '$' + k))
    .join(',')
  const shared = part(
    'figureReturn',
    'params ' + defaults + ' fullness=1; ink=scoop(' + args + ')' + pin(three.ox, 0),
  )
  for (const [key, name, v] of [
    ['3', 'three', three],
    ['5', 'five', five],
    ['8', 'eight', eight],
  ]) {
    const changed = fields
      .filter((k) => v.values[k] !== undefined && v.values[k] !== three.values[k])
      .map((k) => k + '=' + v.values[k])
    const turn = shared + (changed.length ? '(' + changed.join(',') + ')' : '')
    const cap = v.ball ? '; terminal=' + ball + (key === '5' ? '(trim=1)' : '') : ''
    const head = v.crown ? '; crown=' + crown : ''
    bind(key, name, 'upper=' + path(v.upper) + head + '; lower=' + turn + cap)
  }
}

export function editorialRows(drawings, font, p, finish, fitHead) {
  const definitions = [],
    substitutions = new Map()
  const part = (name, body) => {
    definitions.push('_' + name + ': ' + body)
    return '_' + name
  }
  const piece = (name, s) => part(name, 'ink=' + path(s))
  const bind = (key, name, body) => substitutions.set(key, part(name, body))
  const source = (k) => font.get(k).layers

  numeralPieces(drawings, part, bind, p)

  // One 6/9 bowl with a half-turn about its native bounds.
  const figure = piece('figureLoop', drawings.get('6'))
  substitutions.set('6', figure)
  substitutions.set('9', figure + ' rot')

  // The dot is positioned by its centre. The lower post also starts n and m.
  const idot = drawings
    .get('i')
    .contours.map(contour)
    .sort((a, b) => a.bounds.top - b.bounds.top)
  const [x, y] = center(idot[1])
  const diameter = n(idot[1].bounds.top - idot[1].bounds.bottom)
  const tittle = part(
    'tittle',
    'params size=' +
      diameter +
      ' stretch=' +
      p.width +
      ' cx=0 cy=0; ink=dot($size) sx=$stretch pin $(size*(stretch-1)/2),0 at $cx,$cy',
  )
  const mark = (x, y) => tittle + '(cx=' + n(x) + ',cy=' + n(y) + ')'
  const jdot = drawings
    .get('j')
    .contours.map(contour)
    .sort((a, b) => a.bounds.top - b.bounds.top)
  // The same asymmetric serif caps the short and tall posts and, turned
  // through half a revolution, closes the lowercase u. Vertical metric
  // changes preserve the lip but can move its tangents independently.
  function headFor(key, index, turned = false) {
    const head = fitHead(key, source(key)[index])
    const { edges } = head.contours[0]
    const [tip, lip] = edges[0]
    const [, , tangent, join] = edges[1]
    const up = turned ? -1 : 1
    const rise = (lip[1] - join[1]) * up
    const { left, bottom, top } = head.bounds
    return {
      at: (turned ? ' rot' : '') + ' at ' + n(left) + ',' + n(bottom),
      args: {
        lip: n((tip[1] - lip[1]) * up),
        rise: n(rise),
        depth: n(top - bottom),
        v: Number((((tangent[1] - join[1]) * up) / rise).toFixed(9)),
      },
    }
  }
  const baseline = headFor('i', 1).args
  const entry = part(
    'entryFlag',
    'params reach=' +
      n((61 * p.width * p.reach) / 74) +
      ' ' +
      Object.entries(baseline)
        .map(([key, v]) => key + '=' + v)
        .join(' ') +
      '; ink=flag($(thick*94/112),$reach,lip=$lip,rise=$rise,depth=$depth,v=$v)',
  )
  function cap(key, index, turned = false) {
    const { at, args } = headFor(key, index, turned)
    const patch = Object.entries(args)
      .filter(([key, v]) => baseline[key] !== v)
      .map(([k, v]) => k + '=' + v)
    return entry + (patch.length ? '(' + patch.join(',') + ')' : '') + at
  }
  // The same upright forms the short, tall, and returning posts. The
  // outside footing projects further than the one that faces the counter.
  const reach = (value) => n((value * p.reach * p.width) / 74)
  const lip = p.lip + (p.serifStyle === 'slab' ? 8 : 0)
  const rise = n(p.bracket * 0.88 * (p.serifStyle === 'slab' ? 0.45 : p.serifStyle === 'flare' ? 1.6 : 1))
  const profile =
    p.serifStyle === 'bracketed'
      ? 'lipPull=' + p.tension + ',stemPull=' + p.tension
      : 'profile=' + p.serifStyle + ',tension=' + p.tension
  const staff = part(
    'lowerPost',
    'params height=190 left=' +
      reach(58) +
      ' right=$left; ink=post(0,$height,weight=$lowerRail,head=none,reach=$left,rightReach=$right,lip=' +
      lip +
      ',rise=' +
      rise +
      ',cup=' +
      p.cup +
      ',' +
      profile +
      ')',
  )
  const staffFor = (key) =>
    'head=' + cap(key, 1) + '; post=' + staff + '(height=$(&head[stem].y+24)) pin 0,0 at $(&head[stem].x),0'
  const low = part('shortStaff', staffFor('i'))
  const tall = part('tallStaff', staffFor('l'))
  substitutions.set('l', tall)
  bind('i', 'dottedStaff', 'stem=' + low + '; dot=' + mark(x, y))
  const hook = finish('j', ops.union(...source('j').slice(1, 3)))
  bind('j', 'dottedHook', 'hook=' + path(hook) + '; head=' + cap('j', 0) + '; dot=' + mark(...center(jdot[1])))
  const arm = (key) => finish(key, ops.union(source(key)[0], source(key)[2]))
  bind('r', 'shortArm', 'arm=' + path(armDrop(arm('r'), p)) + '; head=' + cap('r', 1))
  bind('k', 'tallArm', 'arm=' + path(arm('k')) + '; head=' + cap('k', 1))
  // A single Runery piece carries the high-contrast turn of n/h and both
  // arches of m. The inverted construction borrows the same rail, overshoot
  // and crown weight. Work in the final coordinate system before slant.
  const step = n(294 * p.width)
  const narrow = n(282 * p.width)
  const fullness = n(p.shoulder - 1)
  definitions.push('let lowerRail=$(thick*94/112) crownWeight=$(thin*.68+15.12)')
  const rising =
    'shoulder($(step-lowerRail),$(x+11),profile=fine,weight=$lowerRail,thin=$crownWeight,fullness=$fullness'
  const foot = part(
    'archFoot',
    'ink=' +
      staff +
      '(left=' +
      reach(53) +
      ',right=' +
      reach(57) +
      ') pin 0,0 at $(' +
      n(step + n(20 * p.width) + reach(61)) +
      '+lowerRail/2),0',
  )
  const fine = part(
    'fineArch',
    'params step=' +
      step +
      ' fullness=0; base=' +
      foot +
      ' pin 0,0 at $(step-' +
      step +
      '),0; bend=' +
      rising +
      ',k=$(1-.1*max(0,fullness)*clamp(slant/12,0,1)),foot=120) pin foot at $(&base[row80%].x),120',
  )
  const arch = part('shoulder', 'ink=' + fine + '(fullness=' + fullness + ')')
  const middle = part(
    'middleShoulder',
    'params shift=0; ink=' + fine + '(step=' + narrow + ',fullness=' + fullness + ') pin 0,0 at $shift,0',
  )
  bind('n', 'shortArch', 'staff=' + low + '; arch=' + arch)
  bind('h', 'tallArch', 'staff=' + tall + '; arch=' + arch)
  bind('m', 'doubleArch', 'staff=' + low + '; left=' + middle + '; right=' + middle + '(shift=' + narrow + ')')
  bind(
    'u',
    'returnedArch',
    'left=' +
      cap('u', 0) +
      '; right=' +
      cap('u', 1) +
      '; heel=' +
      cap('u', 3, true) +
      '; bridge=shoulder($(&right[join].x-&left[crown].x),$(x+11),profile=fine,direction=return,weight=$lowerRail,thin=$crownWeight,fullness=' +
      fullness +
      ',foot=58) rot at $(&left[join].x),-11' +
      '; post=post(80,$(x-57),weight=$lowerRail) pin 0,0 at $(&right[stem].x),0',
  )

  // The same bowl faces both ways in the upright and descending families.
  if (source('p').length === 3) {
    const bowl = finish('p', source('p').at(-1))
    const shared = part('lowerBowl', bowlPart(bowl, p))
    for (let [key, name, count, index] of [
      ['b', 'tallBowl', 4, 3],
      ['p', 'lowBowl', 3, 2],
      ['þ', 'thornBowl', 3, 2],
      ['d', 'turnedTallBowl', 4, 3],
      ['q', 'turnedLowBowl', 3, 0],
      ...(p.aForm === 'single' ? [['a', 'singleStoreyA', 4, 3]] : []),
      ...(p.gForm === 'single' ? [['g', 'singleStoreyG', 4, 0]] : []),
    ]) {
      const layers = source(key)
      if (layers.length !== count) continue
      const head = { b: 0, p: 1, þ: 1, d: 0 }[key]
      const heel = 'ad'.includes(key) ? 2 : undefined
      const post = layers.filter((_, i) => i !== index && i !== head && i !== heel)
      const staff = finish(key, post.length === 1 ? post[0] : ops.union(...post))
      const top = head === undefined ? '' : '; head=' + cap(key, head)
      const base = heel === undefined ? '' : '; heel=' + cap(key, heel, true)
      const dx = layers[index].bounds.left * p.width - bowl.bounds.left
      const transform = ('dqag'.includes(key) ? ' fx' : '') + (Math.abs(dx) > 0.00001 ? pin(dx, 0) : '')
      bind(key, name, 'stem=' + path(staff) + top + base + '; bowl=' + shared + transform)
    }
  }
  // Fit the cup over the whole rail before separating the D's upright.
  // Reuse the same complete D in the crossed form. Thorn has a free post.
  const lobePart = part(
    'capitalLobe',
    'params flat=22 span=320 bottom=0 top=$cap side=123 topScale=1 dx=-4 k=.553 ky=.553 inside=.627 rise=.627; ' +
      'ink=lobe($flat,$span,$bottom,$top,weight=$(thick*side/112),thin=$(thin*topScale),dx=$dx,k=$k,ky=$ky,inner=$inside,innerY=$rise)',
  )
  capitalPosts(drawings, p, part, substitutions, finish('U', source('U')[2]), finish('H', source('H')[2]))
  const capital = drawings.get('D')
  const { bowl: side, cut } = lobe(capital, lobePart, p, 123)
  const upright = ops.intersect(
    capital,
    rect(capital.bounds.left - 10, -10, cut - capital.bounds.left + 10, p.capHeight + 20),
  )
  const full = part('capitalD', 'staff=' + path(upright) + '; bowl=' + side)
  substitutions.set('D', full)
  const crossed = drawings.get('Ð')
  const offset = crossed.bounds.right - capital.bounds.right
  const [left, right] = crossed.contours.map(({ edges }) =>
    edges.find(
      (e) =>
        e.length === 2 &&
        e[0][0] === e[1][0] &&
        e.every(([, y]) => y > p.capHeight * 0.4 && y < p.capHeight * 0.6),
    ),
  )
  const bar = rect(
    left[0][0],
    Math.min(left[0][1], left[1][1]),
    right[0][0] - left[0][0],
    Math.abs(left[0][1] - left[1][1]),
  )
  bind('Ð', 'barredD', 'base=' + full + pin(offset, 0) + '; bar=' + path(bar))
  const thorn = lobe(drawings.get('Þ'), lobePart, p, 118, (199 - 56) * p.width)
  bind('Þ', 'capitalThorn', 'staff=' + path(finish('Þ', source('Þ')[0])) + '; bowl=' + thorn.bowl)

  // These four characters share a single native ring construction. Its
  // pressure follows the live thick/thin settings, independent of the radii.
  const round = part(
    'roundBody',
    'params cx=0 cy=0 rx=313 ry=362 side=122 top=17 outside=.532 inside=.612; ink=ring($cx,$cy,$rx,$ry,weight=$(thick*side/112),thin=$(thin*top/16),k=$outside,inner=$inside)',
  )
  const bowl = (key, side, top, outer, inner) => {
    const { left, right } = drawings.get(key).bounds
    const outside = key === 'o' && p.roundness < 1 ? Math.sqrt(p.roundness) : p.roundness
    const half = key === 'o' ? 'x/2' : 'cap/2',
      past = key === 'o' ? 11 : 12
    return (
      round +
      '(cx=' +
      n((left + right) / 2) +
      ',cy=$(' +
      half +
      '),rx=' +
      n((right - left) / 2) +
      ',ry=$(' +
      half +
      '+' +
      past +
      '),side=' +
      side +
      ',top=' +
      top +
      ',outside=' +
      n(outer * outside) +
      ',inside=' +
      n(inner * p.roundness) +
      ')'
    )
  }
  const ring = part('capitalRing', 'ink=' + bowl('O', 122, 17, 0.532, 0.612))
  substitutions.set('o', bowl('o', 101, 16, 0.538, 0.615))
  substitutions.set('0', bowl('0', 109, 17, 0.545, 0.629))
  substitutions.set('O', ring)
  if (source('Q').length === 2) {
    const tail = finish('Q', source('Q')[1])
    bind('Q', 'tailedRing', 'bowl=' + ring + '; tail=' + path(tail))
  }
  return [
    ...definitions,
    ...Array.from(drawings, ([k, s]) =>
      typeof s === 'string' ? s : k + ': body=' + (substitutions.get(k) ?? path(s)),
    ),
  ]
}
