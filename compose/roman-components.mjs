// Publish the shared Runery pieces in the source. A wrapper keeps
// the original X.body address valid for whole-letter recipe replacements.
import { projectRoman, romanShoulder } from './roman-variation.mjs'
import { oval, Shape } from '../dist/index.js'
import { ops } from '../scripts/runtime.mjs'

const round = (value) => +value.toFixed(7)
const path = (shape) => 'path ' + shape.d
const at = (x, y) => (round(x) || round(y) ? ' pin 0,0 at ' + round(x) + ',' + round(y) : '')
const call = (name, fields) =>
  name +
  '(' +
  Object.entries(fields)
    .map(([k, v]) => k + '=' + round(v))
    .join(',') +
  ')'
const spans = ({ left, right, bottom, top }) => [
  (left + right) / 2,
  (bottom + top) / 2,
  (right - left) / 2,
  (top - bottom) / 2,
]

// Roles follow the family layers before union. A capitalized word is a
// shared instrument. Lowercase words name local, independently editable ink.
const rowName = (key) =>
  ({
    Æ: 'CapitalAE',
    æ: 'LowerAE',
    Œ: 'CapitalOE',
    œ: 'LowerOE',
    Þ: 'CapitalThorn',
    þ: 'LowerThorn',
    Ð: 'CapitalEth',
    ð: 'LowerEth',
    ß: 'SharpS',
    4: 'Four',
  })[key] ?? (/^[A-Z]$/.test(key) ? 'Capital' + key : 'Lower' + key.toUpperCase())
const staff = 'Post CapHead CapFoot'
const arms = 'Post Toe Base LowerTip Crown Roof UpperTip Crossbar Beak'
const recipes = {
  A: 'diagonals Crossbar',
  H: 'left right Crossbar',
  G: 'curve Post Crossbar foot',
  f: 'foot Crossbar hook',
  Z: 'Crossbar Crossbar left right diagonal',
  B: staff + ' bowls',
  D: staff + ' DBowl',
  Ð: staff + ' DBowl Crossbar',
  ð: 'Round ascender slash',
  ß: 'foot spine',
  E: arms,
  Œ: 'round ' + arms,
  Æ: 'joint Toe Base LowerTip Roof UpperTip Crossbar Beak',
  F: 'Post foot Crown roof UpperTip Crossbar Beak',
  I: 'IFoot Post IHead',
  Þ: 'IFoot Post IHead PBowl',
  L: 'Post Toe base LowerTip head',
  P: 'foot Post head PBowl',
  R: 'Post CapHead foot leg',
  T: 'Crossbar left right Post head foot',
  b: 'Bowl Post Head spur',
  d: 'Bowl Post Head Heel',
  p: 'Bowl Post Head Foot',
  q: 'Bowl Post Spur Foot',
  þ: 'Bowl Post Head Foot',
  a: 'Ball bowl',
  e: 'OpenBowl',
  œ: 'Round OpenBowl',
  æ: 'OpenBowl Ball crest counter',
  h: 'Post Head InsideFoot Shoulder ShoulderFoot',
  i: 'Head Post Foot Tittle',
  j: 'Head Tittle hook',
  k: 'Post Head InsideFoot arm',
  l: 'Head Post Foot',
  m: 'Post Head InsideFoot Shoulder middle Shoulder foot',
  n: 'Post Head InsideFoot Shoulder ShoulderFoot',
  r: 'Post Head Foot shoulder',
  u: 'Head Head Shoulder Post Heel',
  o: 'Round',
  O: 'Round',
  0: 'Round',
  4: 'frame Foot',
}

// The inner and outer crest extrema bound the same drop in a and æ.
// The single-storey g turns that drop upside down at the descender.
// Close the two pieces along that shared chord. No new curve knots,
// cropped extrema or guessed intersections are needed at the seam.
function dropLayers(key, shape) {
  const [outer, ...counters] = shape.contours
  const start = { a: -2, g: 2, 3: 5, 5: 6 }[key] ?? 0
  const edges = [...outer.edges.slice(start), ...outer.edges.slice(0, start)]
  const drop = edges.slice(0, 3)
  const body = edges.slice(3)
  const close = (edges) => Shape.from([...edges, [edges.at(-1).at(-1), edges[0][0]]], true)
  return [close(drop), close(body).compound(...counters.map((c) => Shape.from(c.edges, true)))]
}

// Resolve the two junctions whose tangents are fitted after union.
// Preserve the clipped Bézier segments when the metrics move. The stem,
// serifs and projecting arms still come from their own named sources.
function layersOf(font, key, values) {
  const layers = font.get(key).layers
  if (key === 'a') return dropLayers(key, projectRoman(key, layers[0], values))
  if (key === 'æ') {
    const [open, crest, counter] = layers.map((s) => projectRoman(key, s, values))
    return [open, ...dropLayers(key, crest), counter]
  }
  if (key === 'Æ') {
    const [post, toe, base, end, crown, roof, tip, bar, beak, leg, crossbar] = layers
    return [ops.union(post, crown, leg, crossbar), toe, base, end, roof, tip, bar, beak]
  }
  if (key === 'B') return [...layers.slice(0, 3), ops.union(...layers.slice(3))]
  return layers
}

export function romanRows(kit, values, drawings, repaired, alternates) {
  const pieces = new Map()
  const models = new Map()
  const define = (key, body) => {
    const id = '_roman' + key
    if (!pieces.has(id)) pieces.set(id, body)
    return id
  }
  const model = (key, index) => projectRoman(key, kit.font.get(key).layers[index], values)
  const thick = values.stem * values.width
  const post = (s) => {
    const { bottom, top, left, right } = s.bounds
    const id = define(
      'Post',
      'params cx=0 bottom=0 top=700 ratio=1; ink=post($cx,$bottom,$cx,$top,weight=$(thick*ratio),head=none,foot=none)',
    )
    return call(id, { cx: (left + right) / 2, bottom, top, ratio: (right - left) / thick })
  }
  const crossbar = (s) => {
    const { bottom, top, left, right } = s.bounds
    const id = define(
      'Crossbar',
      'params left=0 right=300 base=0 pressure=1; bar=path M$left $base L$right $base L$right $(base+thin*pressure) L$left $(base+thin*pressure) Z',
    )
    return call(id, { left, right, base: bottom, pressure: (top - bottom) / values.hair })
  }
  const tittle = (s) => {
    const [cx, cy, rx, ry] = spans(s.bounds)
    const id = define('Tittle', 'params cx=0 cy=0 rx=50 ry=50; ink=ellipse($cx,$cy,$rx,$ry)')
    return call(id, { cx, cy, rx, ry })
  }
  const roundBody = (s, key) => {
    // A metric move can stretch the handles of a zero unequally.
    // Preserve both pulls in the ring. The letters keep their own
    // path when the correction differs between opposing sides.
    const [cx, cy, rx, ry] = spans(s.bounds)
    const [outer, inner] = s.contours
    const xRadius = inner.edges[0][0][0] - cx
    const yRadius = cy - inner.edges[0][3][1]
    const outside = (outer.edges[0][1][1] - cy) / ry
    const inside = (cy - inner.edges[0][1][1]) / yRadius
    const ring = oval(cx, cy, rx, ry, outside).compound(oval(cx, cy, xRadius, yRadius, inside).reverse())
    if (key !== '0' && ring.d !== s.d) return translate('Round' + (key === 'O' ? 'Cap' : 'Lower'), s)
    const id = define(
      'Round',
      'params cx=0 cy=0 rx=320 ry=360 side=1 top=1 outside=.55 inside=.59 ky=$outside innerY=$inside; ink=ring($cx,$cy,$rx,$ry,weight=$(thick*side),thin=$(thin*top),k=$outside,inner=$inside,ky=$ky,innerY=$innerY)',
    )
    return call(id, {
      cx,
      cy,
      rx,
      ry,
      side: (rx - xRadius) / thick,
      top: (ry - yRadius) / values.hair,
      outside: key === '0' ? (outer.edges[0][2][0] - cx) / rx : outside,
      inside: key === '0' ? (inner.edges[0][2][0] - cx) / xRadius : inside,
      ...(key === '0' && { ky: outside, innerY: inside }),
    })
  }
  // The arch is authored once at the stem edge. The narrow arches in
  // m have their own spans, while u turns the same construction over.
  const arch = (shape, returning, followed) => {
    const upright = returning ? shape.scale(-1, -1) : shape
    const [entry, turn, post, , , inside, exit] = upright.contours[0].edges
    const origin = exit[3][0],
      base = post[1][1]
    const x = (point) => (point[0] - origin) / values.width
    const y = (point) => point[1] - base
    const span = x(inside[0]),
      apex = x(entry[3]),
      overlap = -x(entry[0])
    const crest = y(entry[3])
    const id = define(
      'Shoulder',
      'params span=245 crest=488 weight=83 thin=28 join=321 turn=295 k=.55 apex=149 inside=135 approach=.165 opening=195 overlap=8; ' +
        'ink=shoulder($span,$crest,weight=$weight,thin=$thin,join=$join,turn=$turn,k=$k,apex=$apex,inside=$inside,approach=$approach,opening=$opening,overlap=$overlap)',
    )
    const shoulder = call(id, {
      span,
      crest,
      weight: x(turn[3]) - span,
      thin: crest - y(inside[3]),
      join: y(entry[0]) + 2 * overlap,
      turn: y(turn[3]),
      k: romanShoulder(values.shoulder, returning, values, followed),
      apex,
      inside: x(inside[3]),
      approach: x(entry[1]) / apex,
      opening: y(exit[3]),
      overlap,
    })
    const { left, bottom } = shape.bounds
    return (
      shoulder +
      (values.width === 1 ? '' : ' sx=' + round(values.width)) +
      (returning ? ' rot' : '') +
      ' at ' +
      round(left) +
      ',' +
      round(bottom)
    )
  }
  const flag = (shape) => {
    if (values.serifStyle === 'wedge') return wedgeHead(shape)
    const edges = shape.contours[0].edges
    const [tip, crown] = edges[0]
    const [x, low] = edges[2][1]
    const turn = edges.at(-2)
    const reach = x - tip[0]
    const lip = tip[1] - turn.at(-1)[1]
    const rise = turn.length === 4 ? turn[3][1] - turn[0][1] : 0
    const u = rise ? (turn[2][0] - tip[0]) / reach : 0.8
    const v = rise ? (turn[1][1] - turn[0][1]) / rise : 0.8
    const id = define(
      'Head',
      'params width=83 reach=58 lip=20 drop=19 rise=42 depth=87 u=.78 v=.82; ' +
        'ink=flag($width,$reach,top=straight,lip=$lip,drop=$drop,rise=$rise,depth=$depth,u=$u,v=$v)',
    )
    return (
      call(id, {
        width: crown[0] - x,
        reach,
        lip,
        drop: crown[1] - tip[1],
        rise,
        depth: crown[1] - low,
        u,
        v,
      }) + at(x, crown[1])
    )
  }
  // The same hanging spur terminates the bars of E, F, L, T and Z.
  // Its lip and bracket can face any quadrant. Use signed dimensions
  // so each turn follows its own projected approach to the bar.
  const armTip = (shape) => {
    const edges = shape.contours[0].edges
    const [[left, bottom], [right]] = edges[0]
    const [, [outer, top]] = edges[1]
    const [[inside], [side, rise], [reach], [entry, lip]] = edges[3]
    const id = define(
      'ArmTip',
      'params span=102 overhang=110 tip=90 height=152 side=86 rise=48 reach=41 entry=0 lip=28; ' +
        'ink=path M0 0 L$span 0 L$overhang $height L$tip $height C$side $rise $reach $lip $entry $lip Z',
    )
    return (
      call(id, {
        span: right - left,
        overhang: outer - left,
        tip: inside - left,
        height: top - bottom,
        side: side - left,
        rise: rise - bottom,
        reach: reach - left,
        entry: entry - left,
        lip: lip - bottom,
      }) + at(left, bottom)
    )
  }
  const translate = (name, s) => {
    if (!models.has(name)) models.set(name, s)
    const base = models.get(name)
    const dx = s.bounds.left - base.bounds.left,
      dy = s.bounds.bottom - base.bounds.bottom
    const draw = name === 'UpperTip' || name === 'LowerTip' ? armTip : path
    if (base !== s && base.translate(dx, dy).d !== s.d) return draw(s)
    return define(name, 'ink=' + draw(base)) + at(dx, dy)
  }
  let ballDefaults
  const ball = (shape, turned = false) => {
    const [entry, drop, rise] = shape.contours[0].edges
    const [[crest, inside], [turn], [, lead], [neck, tip]] = entry
    const [, [, fall], [left, base], [, side]] = drop
    const [, [, lift], [shoulder, top], [apex]] = rise
    const values = { crest, inside, turn, lead, neck, tip, fall, left, base, side, lift, shoulder, top, apex }
    const fields = Object.entries(values).map(([k, v]) => [k, +v.toFixed(5)])
    ballDefaults ??= Object.fromEntries(fields)
    const id = define(
      'Ball',
      'params ' +
        fields.map(([k, v]) => k + '=' + v).join(' ') +
        '; ink=path M$crest $inside C$turn $inside $neck $lead $neck $tip ' +
        'C$neck $fall $left $base $left $side C$left $lift $shoulder $top $apex $top Z',
    )
    if (turned) {
      // Positive reach moves out of the bowl, even on the inverted six.
      // Move the two vertical knots with their end handles, retaining
      // the ratio of the incoming and outgoing tangents. The seam stays
      // pinned and the existing bowl and shoulder controls stay still.
      const upright = tip > inside
      const delta = upright ? '+lift' : '-lift'
      const offsets = {
        neck: upright ? '-reach' : '+reach',
        tip: delta + '*' + round((tip - lead) / (fall - lead)),
        side: delta + '*' + round((side - lift) / (base - lift)),
        base: delta,
        fall: delta,
      }
      const args = fields.map(([k, v]) => {
        const edit = offsets[k]
        return k + '=' + (edit ? '$(' + v + edit + ')' : v)
      })
      return id + '(' + args.join(',') + ')'
    }
    const args = fields.filter(([k, v]) => v !== ballDefaults[k])
    return args.length ? call(id, Object.fromEntries(args)) : id
  }
  // The arch and its drop meet at two horizontal extrema. A quarter
  // turn lets the numeral ball supply the complete terminal here.
  // Keep reach and drop as local adjustments for a bespoke r.
  const arm = (shape) => {
    const [outer, shoulder, side, bulb, inner] = shape.contours[0].edges
    const [edge, join] = inner[3]
    const crest = shoulder[0][1]
    const x = ([u]) => u - edge
    const depth = ([, v]) => crest - v
    const fields = {
      edge,
      join,
      apex: x(shoulder[0]),
      crest,
      thickness: depth(inner[0]),
      inside: x(inner[0]),
      entry: outer[0][1],
      overlap: -x(outer[0]),
      approach: x(outer[1]),
      rise: outer[1][1],
      pull: x(outer[2]),
      innerRun: inner[0][0] - inner[1][0],
      turn: inner[2][1],
      depth: depth(bulb[0]),
      tip: x(side[0]),
      center: depth(side[0]),
      bulb: x(bulb[0]),
      neck: bulb[2][0] - inner[0][0],
      lead: bulb[0][0] - bulb[1][0],
      lip: side[2][0] - bulb[0][0],
      down: side[0][1] - side[1][1],
      up: shoulder[2][1] - side[0][1],
      fall: shoulder[1][0] - shoulder[0][0],
    }
    // Split a drop change between the inside shoulder and the bulb.
    // Both wall handles scale together. The two horizontal handles
    // follow the square root of the rise to preserve their curvature.
    const id = define(
      'Arm',
      'params reach=0 drop=0; let ' +
        fieldsText(fields) +
        ' bridge=$(thickness+drop/2) sideScale=$(1+drop/(up+down))' +
        ' roll=$(sqrt(1+drop/(2*(depth-thickness))))' +
        '; branch=arch($(apex+reach),$crest,end=free,cap=none,thin=$bridge,inside=$(inside+reach),' +
        'entry=$entry,join=$join,overlap=$overlap,approach=$approach,rise=$rise,pull=$(pull+reach),' +
        'innerPull=$(innerRun/(inside+reach)),turn=$(turn-drop/2)) pin join at $edge,$join' +
        '; terminal=ball($(depth+drop),$apex,$inside,$tip,inset=$bridge,center=$(center+up*(sideScale-1)),' +
        'side=$bulb,neck=$(neck*roll),lead=$(lead*roll),rise=$lip,rx=$(down*sideScale),lx=$(up*sideScale),' +
        'fall=$fall) cw pin left at &branch[crest]',
    )
    return id + '(reach=0,drop=0)'
  }
  const fieldsText = (fields) =>
    Object.entries(fields)
      .map(([k, v]) => k + '=' + round(v))
      .join(' ')
  const defaults = new Map()
  const instrument = (name, fields, expression) => {
    if (!defaults.has(name)) defaults.set(name, fields)
    const base = defaults.get(name)
    const id = define(name, 'params ' + fieldsText(base) + '; ink=' + expression)
    const args = Object.entries(fields).filter(([k, v]) => round(v) !== round(base[k]))
    return args.length ? call(id, Object.fromEntries(args)) : id
  }
  const freeFoot = (shape) => {
    const e = shape.contours[0].edges
    const [[left, base], [, cup], , [right]] = e[0]
    const lip = e[1][1][1] - base
    const [[east, top], [west]] = e[e.length / 2]
    const fields = {
      cx: (east + west) / 2,
      base,
      top,
      width: east - west,
      left: west - left,
      right: right - east,
      lip,
      cup: (cup - base) * 0.75,
    }
    if (e[2].length === 4) {
      const pulls = ([p, q, r, t]) => [(q[0] - p[0]) / (t[0] - p[0]), (r[1] - t[1]) / (p[1] - t[1])]
      const [lp, sp] = pulls(e.at(-2).slice().reverse())
      const [rp, rs] = pulls(e[2])
      const rise = e[2][3][1] - base - lip
      return instrument(
        'Foot',
        { ...fields, rise, lp, sp, rp, rs },
        'post($cx,$base,$cx,$top,head=none,weight=$width,reach=$left,rightReach=$right,lip=$lip,rise=$rise,' +
          'cup=$cup,profile=bracketed,lipPull=$lp,stemPull=$sp,rightLipPull=$rp,rightStemPull=$rs)',
      )
    }
    const wedge = e.length === 12
    const a = {
      left,
      right,
      west,
      east,
      base,
      top,
      lip: base + lip,
      cup,
      first: e[0][1][0],
      second: e[0][2][0],
    }
    if (wedge) Object.assign(a, { rt: e[2][1][0], rh: e[3][1][1], lt: e.at(-2)[0][0], lh: e.at(-3)[0][1] })
    return instrument(
      'Foot',
      a,
      'path M$left $base C$first $cup $second $cup $right $base L$right $lip ' +
        (wedge ? 'L$rt $lip L$east $rh ' : 'L$east $lip ') +
        'L$east $top L$west $top ' +
        (wedge ? 'L$west $lh L$lt $lip ' : 'L$west $lip ') +
        'L$left $lip Z',
    )
  }
  const wedgeHead = (shape) => {
    const e = shape.contours[0].edges
    const [[left, tip], [right, top]] = e[0]
    const [[edge, low]] = e[3]
    const [[, rise], [corner, lip]] = e.at(-3)
    return instrument(
      'Head',
      { left, tip, right, top, edge, low, rise, corner, lip },
      'path M$left $tip L$right $top L$right $low L$edge $low L$edge $rise L$corner $lip L$left $lip Z',
    )
  }
  const layer = (key, name, s, followed) => {
    if (name === 'Ball') return ball(s)
    if (name === 'Foot') return freeFoot(s)
    if (key === 'r' && name === 'shoulder') return arm(s)
    if (key === 'g' && name === 'tail') {
      const [drop, hook] = dropLayers(key, s)
      return define('Hook', 'ball=' + ball(drop) + '; stem=' + path(hook))
    }
    if ('TZ'.includes(key) && (name === 'left' || name === 'right')) return armTip(s)
    if (name === 'Post') return post(s)
    if (name === 'Crossbar') return crossbar(s)
    if (name === 'Tittle') return tittle(s)
    if (name === 'Shoulder') return arch(s, key === 'u', followed)
    if (name === 'Head') return flag(s)
    if (name === 'Round') return roundBody(s, key)
    if (name === 'Bowl') {
      const bowl = model('q', 0)
      const id = define('Bowl', 'bowl=' + path(bowl))
      return id + ('bpþ'.includes(key) ? ' fx' : '') + at(s.bounds.left - bowl.bounds.left, 0)
    }
    if (name === 'Spur') return define('Spur', 'blade=' + path(s))
    return /^[A-Z]/.test(name) ? translate(name, s) : path(s)
  }
  // Split the same three-cubic return used by a and æ. The shared chord
  // is internal, so changing the terminal never shifts the bowl or waist.
  const turnedFigure = (key, shape) => {
    const [terminal, curve] = dropLayers(key, shape)
    const id = define(
      { 3: 'Three', 5: 'Five', 6: 'Figure' }[key],
      'params reach=0 lift=0; turn=' + ball(terminal, true) + '; curve=' + path(curve),
    )
    return id + '(reach=0,lift=0)'
  }
  const loop = drawings.get('6')
  const turned = loop.scale(-1, -1).translate(555 * values.width, values.capHeight)
  // The boolean engine rounds the same cubic differently after a half
  // turn. Compare the corresponding handles to sub-milliunit precision.
  const nine = drawings.get('9')
  const paired =
    turned.contours.length === nine.contours.length &&
    turned.contours.every(({ edges }, i) => {
      const other = nine.contours[i].edges
      return (
        edges.length === other.length &&
        edges.every(
          (edge, j) =>
            edge.length === other[j].length &&
            edge.every(([x, y], k) => Math.hypot(x - other[j][k][0], y - other[j][k][1]) < 0.0002),
        )
      )
    })
  const bodies = []
  for (const [key, shape] of drawings) {
    if (typeof shape === 'string') {
      bodies.push(shape)
      continue
    }
    let body = path(shape)
    const single = alternates.get(key)
    const line = single?.roles ?? recipes[key]
    // A fairing pass can touch the lower return of j, or a serif
    // on i. Its separate dot stays live for the shared tittle controls.
    if (repaired.has(key) && 'ij'.includes(key)) {
      const post = shape.contours.find(({ edges }) => edges.some((e) => e[0][1] < values.xHeight))
      const ink = Shape.from(post.edges, post.closed)
      const mark = tittle(model(key, key === 'i' ? 3 : 1))
      body = define(rowName(key), 'post=' + path(ink) + '; tittle=' + mark)
    } else if ('35'.includes(key)) {
      body = turnedFigure(key, shape)
    } else if (paired && '69'.includes(key)) {
      const loopId = turnedFigure('6', loop)
      body = loopId + (key === '9' ? ' rot' + at(turned.bounds.left - loop.bounds.left, 0) : '')
    } else if (line && (single || !repaired.has(key))) {
      const layers = single?.layers ?? layersOf(kit.font, key, values)
      const roles = line.split(' ')
      if (roles.length !== layers.length) throw Error('Check the Roman layer names on ' + key)
      const used = new Set()
      const terms = layers.map((s, i) => {
        const role = roles[i]
        let label = role[0].toLowerCase() + role.slice(1)
        if (used.has(label)) label += key === 'Z' ? 'Bottom' : 'Right'
        used.add(label)
        const expression = layer(
          key,
          role,
          single || 'aæ'.includes(key) ? s : projectRoman(key, s, values),
          key === 'm' && label === 'shoulder',
        )
        return [label, expression]
      })
      body =
        terms.length === 1 ? terms[0][1] : define(rowName(key), terms.map(([k, v]) => k + '=' + v).join('; '))
    }
    bodies.push(key + ': body=' + body)
  }
  return [...Array.from(pieces, ([k, v]) => k + ': ' + v), ...bodies]
}
