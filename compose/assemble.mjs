import { letters } from './letters.mjs'
import { inspectKeys } from './inspect-keys.mjs'
import { plan } from './derive.mjs'

// Assemble ordinary, editable .letters source from the dependencies of a word.
// No stored outlines. The cap and lower case share a stroke and terminal system.
export function assemble(word, style, patch = {}) {
  const spec = plan(word, style)
  if (!style || spec.manual.length || !spec.order.length)
    throw Error('Use a motif and supported letters, or draw manually: ' + spec.manual.join(' '))
  const { round } = Math
  const {
    x = 500,
    cap = round(x * 1.4),
    asc = cap,
    desc = -round(x * 0.43),
    thick = round(x * 0.26),
    thin = round(thick * 0.52),
    gap = round(thick * 0.48),
    span = round(x * 0.67),
    depth = round(thin * 0.6),
    scroll = round(x * 0.88),
    eye = round(x * 0.95),
    valley = round(x * 0.65),
    bar = round(cap / 2),
  } = patch
  const controls = { x, cap, asc, desc, thick, thin, gap, span, depth, scroll, eye, valley, bar }
  for (const k of Object.keys(patch))
    if (!Object.hasOwn(controls, k)) throw Error('Use --set with ' + Object.keys(controls).join(', '))
  for (const [k, v] of Object.entries(controls))
    if (!Number.isFinite(v) || (k === 'desc' ? v >= 0 : v <= 0)) throw Error('Invalid ' + k)
  const width = span + thick
  const foot = spec.order.includes('n') ? 'n.foot' : 'finial()'
  const rows = {
    H: `post(0,$cap) +0,0 +${width},0; ${foot} +0,0 +${width},0; ${foot} fy=${cap / 2} +0,0 +${width},0; beam(${width},${bar})`,
    n: `s=post(0,${round(0.79 * x)}); flag=pennant(); foot=finial(); a=arch(${span},smooth=on); end=.foot +${span},0`,
    b: `post(0,$asc); n.foot fy=${asc / 2}; body=bowl(${span})`,
    r: `n.s; n.flag; n.foot; arch(${round(0.84 * span)},end=free,cap=round)`,
    o: `ring(0,${x / 2},${round(0.5 * x)},${x / 2 + 10})`,
    e: `eye(${eye})`,
    v: `valley(${valley})`,
    s: `scroll(${scroll})`,
  }
  // Only tune the handle budget on a flagged scroll. Keep its landmark
  // positions, thicknesses, tilt and width fixed. Recheck the entire word
  // in make, including any interactions with neighboring letters.
  if (spec.order.includes('s')) {
    const probe = (row) => {
      const drawing = letters('thick ' + thick + ' thin ' + thin + ' x ' + x + '\ns: ' + row + '\n', {
        cache: false,
      })
      if (drawing.errors.length) return null
      return inspectKeys(drawing, ['s'])
    }
    const issues = probe(rows.s)
    if (issues?.some((f) => f.rule.startsWith('curve_'))) {
      for (const ratio of [0.25, 0.23, 0.26, 0.22, 0.28, 0.2, 0.3, 0.18]) {
        const trial = 'scroll(' + scroll + ',budget=' + round(thick * ratio) + ')'
        if (probe(trial)?.length === 0) {
          rows.s = trial
          break
        }
      }
    }
  }
  const [motif, ...declarations] = spec.source.split('\n')
  return (
    [
      `thick ${thick} thin ${thin} x ${x} cap ${cap} asc ${asc} desc ${desc} gap ${gap} minimum ${round(gap * 0.48)} stemGap ${gap + 2 * round(thick * 0.45)}`,
      motif + ' motifDepth ' + depth,
      ...declarations.filter((s) => s.startsWith('counters')),
      ...spec.order.filter((k) => Object.hasOwn(rows, k)).map((k) => k + ': ' + rows[k]),
      ...declarations.filter((s) => s.startsWith('derive')),
    ].join('\n') + '\n'
  )
}
