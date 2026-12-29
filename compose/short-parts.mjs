// Numeric component notation. No key-to-shape lookup. Every row is an
// explicit assembly and expands into ordinary Runery calls before linking.
export function shortParts(row, scope) {
  const value = (v) => {
    if (v === '') throw Error('Missing dimension')
    const n = Number(v?.startsWith('$') ? scope[v.slice(1)] : v)
    if (!Number.isFinite(n)) throw Error('Expected a dimension, got ' + v)
    return n
  }
  const round = Math.round
  const { thin, thick, x, cap, upstroke = thin } = scope
  const parts = {
    ink: (a, b, c, d, t = thick) => `${a},${b} ${c},${d} t=${t}`,
    bow: (a, b, c, d, e, f, t = thick) => `${a},${b} ${c},${d} ${e},${f} t=${t}`,
    dab: (a, b, t = thick) => `dot(${t}) +${a},${b}`,
    loop: (w, h) => `ring(${w/2},${h/2},${(w+thick)/2},${h/2+10},lean=-.08,dx=11,dy=5)`,
    scoop: (w, h) => `cup(${w},${round(w*.63)},join=${h})`,
    flick: (b, t, r, e) => `hook(${b},${t},${r},${e},cap=round,lift=.72)`,
    dip: (w, h) => `0,${h} ${round(w*.28)},${round(thin*.57)}@E ${w},${h},${thin}`,
    stem: (h, side = 'both', point = 0) => {
      const sides = {
        both: '',
        left: ',head=left',
        in: ',head=left,foot=left',
        out: ',head=right,foot=right',
        bare: ',head=none',
        top: ',foot=none',
        light: ',weight=' + round(thick * 0.61),
      }
      if (!Object.hasOwn(sides, side))
        throw Error('Stem end must be both, left, in, out, bare, top or light')
      return (
        'post(0,' +
        h +
        sides[side] +
        (+point
          ? ',spur=' + point + (side === 'both' ? '' : ',spurSide=' + (side === 'out' ? 'right' : 'left'))
          : '') +
        ')'
      )
    },
    rail: (bottom, top, side = 'both') => parts.stem(top, side).replace('post(0,', 'post(' + bottom + ','),
    deck: (w, h, d = round(cap * 0.24)) => 'yard(' + w + ',' + h + ',' + d + ') fy=' + h / 2,
    eye: (w) => 'eye(' + w + ')',
    bridge: (w, h) => 'beam(' + round(w * 0.6) + ',' + h + ',form=slab) +' + round(w * 0.2),
    mouth: (r, h, opening = 0.52) =>
      parts.wedge(
        round(h * 0.5),
        round(r * 1.15),
        round(h * (0.5 + opening * 0.5)),
        round(h * (0.5 - opening * 0.5)),
      ),
    slot: (r, h) => parts.wedge(round(h * 0.505), round(r * 1.15), round(h * 0.765), round(h * 0.51)),
    cross: (r, y) => parts.bar(round(r * 1.34), y) + ' +' + -round(r * 0.61),
    arc: (w) => 'arch(' + w + ',smooth=on)',
    beak: (w) => 'arch(' + w + ',end=free,cap=beak)',
    bowl: (w, p = 0) => 'bowl(' + w + ',peak=' + p + ')',
    round: (r, h, p = 0) =>
      'ring(0,' +
      h / 2 +
      ',' +
      r +
      ',' +
      (h / 2 + round(h * 0.022)) +
      (+p ? ',peak=' + p + ',k=.6,ky=.74' : '') +
      ')',
    bar: (w, h) => 'beam(' + w + ',' + h + ',form=slab)',
    beam: (w, h, depth = 0) => 'beam(' + w + ',' + h + ',depth=' + depth + ')',
    arm: (w, h, d = round(cap * 0.24)) => 'yard(' + w + ',' + h + ',' + d + ')',
    lob: (w, b, t, flat = round(thick * 0.93)) => 'lobe(' + flat + ',' + w + ',' + b + ',' + t + ')',
    curl: (w, h, t = round(thin * Math.sqrt(h / x))) => 'scroll(' + w + ',' + h + ',thin=' + t + ')',
    hook: (b, t, r, exit, cut = 25) =>
      'hook(' + b + ',' + t + ',' + r + ',' + exit + ',turn=left,cut=' + cut + ')',
    turn: (b, t, r, exit, cut = 25) => 'hook(' + b + ',' + t + ',' + r + ',' + exit + ',cut=' + cut + ')',
    cup: (w, d, j) => 'cup(' + w + ',' + d + ',join=' + j + ')',
    vee: (r, h, exit = 0) => 'chevron(' + r + ',' + h + (+exit ? ',tail=swept,exit=' + exit : '') + ')',
    fork: (r, j) => 'fork(' + r + ',' + j + ',upstroke=' + upstroke + ')',
    brace: (w, low = undefined) => 'brace(' + w + (low === undefined ? '' : ',' + low) + ')',
    branch: (w, h, foot = w) => 'branch(' + [w, h, round(0.39 * h), round(0.54 * h), foot].join(',') + ')',
    slash: (w, h, kind = 'down') => {
      if (kind === 'inset') {
        const inset = round(thick * 0.55),
          lip = round(thin * 0.48)
        return 'post(' + [inset, lip, w - inset, h - lip].join(',') + ',reach=0)'
      }
      if (kind === 'up') return 'post(0,0,' + w + ',' + h + ',weight=' + upstroke + ')'
      if (kind !== 'down') throw Error('Use slash up, down or inset')
      return 'post(0,' + h + ',' + w + ',0)'
    },
    wedge: (y, right, hi, lo) => 'cut path M0,' + y + ' L' + right + ',' + hi + ' V' + lo + ' Z',
    notch: (y, right, lo) => 'cut path M0,' + y + ' H' + right + ' V' + lo + ' Z',
    // A swept ribbon. Direction is set by two landmarks, thickness by the
    // center drop and cut. The entry and following control share a tangent.
    sweep: (a, b, c, d, t) => {
      const w = c - a,
        h = b - d
      return (
        'path M' +
        a +
        ',' +
        b +
        ' C' +
        [a + round(0.46 * w), b + round(0.13 * h), a + round(0.54 * w), d - round(0.67 * h), c, d].join(
          ' ',
        ) +
        ' L' +
        [c - round(0.17 * w), d - t].join(' ') +
        ' C' +
        [
          a + round(0.48 * w),
          d + round(0.13 * h) - t,
          a + round(0.37 * w),
          b - round(0.32 * h),
          a,
          b - round(0.39 * t),
        ].join(' ') +
        ' Z'
      )
    },
  }
  return row
    .slice(1)
    .replace(/\s+(wedge|notch)\s+/g, ';$1 ')
    .replace(/\s+spur[= ]/g, ' ')
    .split(';')
    .map((term) => {
      if(!term.trim())throw Error('Missing stroke between separators or after join')
      if(['flow','corner','crossing'].includes(term.trim()))return term.trim()
      const [op, ...args] = term.trim().split(/\s+/)
      const [, label, kind] = op.match(/^(\w+=)?(.+)$/) ?? []
      const extra = []
      const params = []
      for (const arg of args) {
        const m = arg.match(/^(at|pair|mx|my)=([^ ]+)$/)
        if ((kind === 'hook' && arg === 'turn=left') || (kind === 'turn' && arg === 'turn=right')) continue
        if (!m) {
          params.push(arg)
          continue
        }
        const dim = m[2].split(',').map(value)
        if (dim.length > (m[1] === 'at' ? 2 : 1)) throw Error('Invalid placement ' + arg)
        extra.push({ at: '+', pair: '+0 +', mx: 'fx=', my: 'fy=' }[m[1]] + dim.join(','))
      }
      let body = kind
      if (Object.hasOwn(parts, kind)) {
        const fn = parts[kind]
        if (params.length < fn.length) throw Error(kind + ' needs ' + fn.length + ' dimensions')
        const names = { stem: [1], rail: [2], slash: [2] }
        const max = {
          ink: 5, bow: 7, dab: 3,
          deck: 3,
          mouth: 3,
          stem: 3,
          rail: 3,
          slash: 3,
          bowl: 2,
          round: 3,
          beam: 3,
          arm: 3,
          lob: 4,
          curl: 3,
          hook: 5,
          turn: 5,
          vee: 3,
          brace: 2,
          branch: 3,
        }
        if (params.length > (max[kind] ?? fn.length)) throw Error('Too many arguments for ' + kind)
        body = fn(...params.map((a, i) => (names[kind]?.includes(i) ? a : value(a))))
      } else if (params.length || !/^([a-zA-Z]|_\w+)(\.\w+)?$/.test(kind))
        throw Error('Unknown short part ' + op + ' or invalid placement. Use at=x,y pair=dx mx=x my=y')
      return [(label ?? '') + body, ...extra].join(' ')
    })
    .join(';')
}
