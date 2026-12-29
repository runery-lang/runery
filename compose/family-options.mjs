// Shared settings produce ordinary .letters clauses. Edits made through
// the CLI, Studio and an agent session all see the same named parts.
const n = (value) => +value.toFixed(3)

// Separate the targets used to fit letters from the explicit blank. The
// minimum remains the safety limit set by the foundation's designer.
function spaces(line, { spacing, wordSpace }) {
  if (line.startsWith('gap ')) {
    return line.replace(
      /\b(gap|space) ([\d.]+)/g,
      (_, field, value) => field + ' ' + n(Number(value) * (field === 'gap' ? spacing : wordSpace)),
    )
  }
  if (line.startsWith('sides ') && spacing !== 1)
    return line.replace(/([=,])(-?[\d.]+)/g, (_, before, value) => before + n(+value * spacing))
  return line
}

// Reuse I's actual stem and foot. A lighter diagonal terminates on the
// top of a contrasting bar. Only the spacing of their centers varies.
function openFour(p) {
  const width = p.width
  const h = p.capHeight
  const foot = n(214 * width)
  const bar = n(1.39 * p.hair)
  const ledge = n(h * 0.285 + bar / 2)
  // Keep the diagonal optically distinct from the end cut of the
  // crossbar. An oblique compresses the angle between the two.
  const a = (p.slant * Math.PI) / 180
  const min = (h - ledge) * (Math.tan(a + 0.34) - Math.tan(a))
  const dx = n((229 * width + min + Math.hypot(229 * width - min, 13)) / 2)
  const pen = n(Math.hypot(1, dx / (h - ledge)) * p.hair * 1.19)
  const left = n(16 * width)
  const right = n(531 * width)
  return (
    '4: stem=I below=$(cap*.68) +' +
    foot +
    ',0; ' +
    'slant=fill ' +
    left +
    ',' +
    ledge +
    ' ' +
    n(left + dx) +
    ',$cap:tip ' +
    n(left + dx + pen) +
    ',$cap ' +
    n(left + pen) +
    ',' +
    ledge +
    '; bar=' +
    left +
    ',$(cap*.285) ' +
    right +
    ',$(cap*.285) t=' +
    bar
  )
}

function figures(line, p) {
  if (line.startsWith('4: ') && p.fourForm === 'open') return openFour(p)
  if (line.startsWith('7: ') && p.sevenBar === 'crossed') {
    const half = n(141 * p.width)
    return line + '; cross=-' + half + ',0 ' + half + ',0 t=$(thin*1.15) pin 0,0 at &body[row47%]'
  }
  if (line.startsWith('0: ')) {
    if (p.zeroForm === 'slashed') return line + '; slash=&body[west29%] &body[east71%] t=$thin'
    if (p.zeroForm === 'dotted')
      return line + '; dot=dot($(thick*.83),form=' + p.dotForm + ') pin center at &body[center]'
  }
  return line
}

function tittle(line, p) {
  const roman = line.startsWith('_romanTittle: ')
  if (!roman && !line.startsWith('_tittle: ')) return line
  const size = (roman ? 'ry*2' : 'size') + (p.dotScale === 1 ? '' : '*' + p.dotScale)
  const shift = p.dotLift === 0 ? '' : p.dotLift < 0 ? String(p.dotLift) : '+' + p.dotLift
  const aspect = roman ? '$(rx/ry)' : '$stretch'
  // Keep a 30-unit minimum even when the user combines a high lowercase,
  // very short ascenders, a large tittle and a negative lift. Include the
  // nine-unit overshoot at the top of the entry flag.
  const height = '$(smoothMax(cy' + shift + ',x+39+' + size + '/2,12))'
  return (
    line.split('; ink=')[0] +
    '; ink=dot($(' +
    size +
    '),aspect=' +
    aspect +
    ',form=' +
    p.dotForm +
    ') pin center at $cx,' +
    height
  )
}

// Keep the existing u heads and let their measured stems set the span and
// pressure of the new return. Both serif designs use exactly the same clause.
function roundedU(name, p) {
  if (name === 'geometric') {
    const turn = 'cup($(&n.arch[exit].x),$(x*.4)'
    if (!p.serif) return 'u: turn=' + turn + ')'
    return (
      'u: turn=' + turn + ',join=$(x*.61)); left=_high(low=$(x*.55),high=$x); right=left +$(&turn[right].x),0'
    )
  }
  const heads = name === 'roman' ? '_romanLowerU' : '_returnedArch'
  const left = '&heads[west14%]'
  return (
    'u: heads=' +
    heads +
    ' above=$(x*.58); turn=cup($(&heads[east14%].x-' +
    left +
    '.x),$(x*.4),join=$(' +
    left +
    '.y),weight=$(' +
    left +
    '.thickness)) pin left at ' +
    left
  )
}

export function familyOptions(source, name, p) {
  const roundBottom = p.uForm === 'round'
  const marked = name !== 'geometric' && (p.dotForm !== 'round' || p.dotLift !== 0 || p.dotScale !== 1)
  const figuresChanged =
    name !== 'geometric' && (p.zeroForm !== 'plain' || p.sevenBar !== 'plain' || p.fourForm !== 'closed')
  if (!roundBottom && !marked && !figuresChanged && p.spacing === 1 && p.wordSpace === 1) return source
  return source
    .split('\n')
    .map((raw) => {
      if (roundBottom && raw.startsWith('u: ')) return roundedU(name, p)
      let line = spaces(raw, p)
      if (marked) {
        if (line.startsWith('gap ')) line = line.replace('marks round', 'marks ' + p.dotForm)
        line = tittle(line, p)
      }
      return figuresChanged ? figures(line, p) : line
    })
    .join('\n')
}
