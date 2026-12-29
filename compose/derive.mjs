import { motifs } from './motifs.mjs'
// Defaults remain live until the normal measurement solver has resolved all
// explicit settings. A preset never takes ownership of an authored override.
export const book = {
  thick: 94,
  gap: 78,
  profile: 'smooth',
  thin: '$(round(thick*36/94))',
  reach: '$(round(thick*.51))',
  lip: '$(round(thin*.61))',
  rise: '$(round(thick*.40))',
  stemGap: '$(gap+2*reach)',
  dot: '$(round(thick*1.21))',
  // At the smooth bracket knot tan(angle from vertical) = 4*m*reach/(.9*rise).
  // Solve for m = .09 + .05*tension to preserve the book angle. Clamp to
  // the supported tension range when an extreme aspect makes it infeasible.
  tension: '$(clamp((.126*48*rise/(38*max(1,reach))-.09)/.05,.2,.92))',
}
const rules = {
  m: 'chain(n,2)',
  u: 'invert(n)',
  d: 'b fx=0',
  p: 'b fy=$(x/2)',
  q: 'b fx=0 fy=$(x/2)',
  F: 'P.s; E.head; E.mid',
  L: 'P.s fy=$(cap/2); E.base',

  i: 'n.s; tittle($(round(thick*1.21)),$(round(x*.184)))',
  h: 's=post(0,$asc,head=left); n.a',
  l: 's=post(0,$asc,head=left)',
}

const bowlRules = {
  a: 'n.s; n.flag fx=0; finial(side=right); b.body fx=0',
  g: 'hook($desc,$(&n.s[north].y),$(round(x*.36)),$(round(x*.316)),turn=left,cut=24); n.flag fx=0; b.body fx=0',
}
export function derive(text, source, useDot, motif) {
  const [keys, ...terms] = text.split(/\s+/)
  if (!keys) throw Error('Use derive mui')
  const overrides = {}
  for (const term of terms) {
    const match = term.match(/^(m|dot|clearance)=(-?\d+(?:\.\d+)?)$/)
    if (!match || match[1] in overrides || !keys.includes(match[1] === 'm' ? 'm' : 'i'))
      throw Error('Use derive mui m=-12 dot=110 clearance=90')
    overrides[match[1]] = Number(match[2])
  }
  for (const k of new Set(keys)) {
    if (!Object.hasOwn(rules, k) && !Object.hasOwn(bowlRules, k))
      throw Error('Draw ' + k + ' explicitly. Derivation supports ' + Object.keys(rules).join(''))
    if (source.has(k)) continue
    let body = rules[k] ?? bowlRules[k]
    if(k==='h' && source.has('l'))body='l; n.a'
    if (k === 'm' && motif && source.get('n')?.match(/\bend=/))
      body = 'n; n.a pin base at &a[exit]; n.end +$(&a[exit].x),0'
    if (k === 'm' && overrides.m) {
      // Change span only. Scaling the whole glyph changes stroke weight.
      const span = '$(&n.a[exit].x-&n.a[base].x+' + overrides.m + ')'
      body = 'n.s; a=arch(' + span + ',smooth=on); b=.a pin base at &a[exit]'
    }
    if (k === 'i')
      body =
        'n.s; tittle(' +
        (overrides.dot ?? (useDot ? '$dot' : '$(round(thick*1.21))')) +
        ',' +
        (overrides.clearance ?? '$(round(x*.184))') +
        ')'
    source.set(k, body)
  }
}

export function plan(word, style) {
  if (style) {
    const form = style === 'tuscan' ? 'split' : style
    if (!motifs.includes(form)) throw Error('Use a terminal style: ' + motifs.join(', '))
    const needs = new Set([...word].filter((k) => k !== ' '))
    const derived = [...'muag'].filter((k) => needs.has(k))
    if (derived.length || needs.has('r')) needs.add('n')
    if (needs.has('a') || needs.has('g')) needs.add('b')
    const tips = {
      n: 'Name s=post, flag=pennant(), foot=finial(), a=arch and end=finial() at the exit',
      b: 'post + reflected n.foot + body=bowl',
      H: 'paired posts with finial() at each end and beam(span,level)',
      e: 'eye(span)',
      s: 'scroll(span)',
      v: 'valley(spread)',
      o: 'ring(cx,cy,rx,ry)',
      r: 'n.s + n.flag + n.foot + free arch',
    }
    if (needs.has('b')) needs.add('n')
    const parents = Object.keys(tips).filter((k) => needs.has(k))
    const manual = [...needs].filter((k) => !parents.includes(k) && !derived.includes(k))
    const counters = [...'abego'].filter((k) => needs.has(k)).join('')
    return {
      word,
      style,
      order: [...parents, ...derived, ...manual],
      manual,
      links: parents.map((k) => k + ' → ' + tips[k]),
      source: [
        'motif ' + form,
        ...(counters ? ['counters ' + counters] : []),
        ...(derived.length ? ['derive ' + derived.join('')] : []),
      ].join('\n'),
    }
  }
  const keys = [...new Set(word)].filter((k) => k !== ' ')
  const derived = Object.keys(rules).filter((k) => keys.includes(k))
  const needBay = keys.includes('n') || derived.some((k) => k !== 'l')
  const manual = keys.filter((k) => k !== 'n' && !derived.includes(k))
  const order = [...(needBay ? ['n'] : []), ...derived, ...manual]
  return {
    word,
    order,
    manual,
    links: derived.map((k) => k + ': ' + rules[k]),
    source: [
      ...(needBay ? ['n: bay(334)'] : []),
      ...(derived.length ? ['derive ' + derived.join('')] : []),
    ].join('\n'),
  }
}
