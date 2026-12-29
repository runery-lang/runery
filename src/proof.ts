import { choices } from './validation.js'
import { type Glyph, type Schema, type Family } from './family.js'
import { finite } from './geometry.js'
import { metricRound } from './metrics.js'

type Item = { key: string; x: number; glyph: Glyph }
export type LayoutOptions = { tracking?: number; metrics?: 'source' | 'otf' }
export function layout<S extends Schema>(
  face: Family<S>,
  text: Iterable<string>,
  options: number | LayoutOptions = {},
) {
  if (typeof options !== 'number')
    choices(options, ['tracking', 'metrics', 'padding', 'fill', 'paper', 'title'], 'layout() and svg()')
  const { tracking = 0, metrics = 'source' } = typeof options === 'number' ? { tracking: options } : options
  if (metrics !== 'source' && metrics !== 'otf') throw Error('Use source or otf for metrics')
  finite(tracking, 'tracking')
  const place = metrics === 'otf' ? metricRound : (x: number) => x
  let advance = 0,
    last = ''
  const items: Item[] = []
  for (const key of text) {
    const glyph = face.get(key)
    if (last) advance += place(face.pair(last, key)) + tracking
    items.push({ key, x: advance, glyph })
    advance += place(glyph.advance)
    last = key
  }
  let left = 0,
    right = advance,
    bottom = 0,
    top = 0
  for (const { glyph, x } of items) {
    const b = glyph.bounds
    if (!b) continue
    left = Math.min(left, x + b.left)
    right = Math.max(right, x + b.right)
    bottom = Math.min(bottom, b.bottom)
    top = Math.max(top, b.top)
  }
  return { items, advance, left, right, bottom, top }
}
export type ProofOptions = LayoutOptions & {
  padding?: number
  fill?: string
  paper?: string
  title?: string
}
const escape = (s: string) =>
  s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
export function svg<S extends Schema>(face: Family<S>, text: Iterable<string>, options: ProofOptions = {}) {
  const { items, left, right, bottom, top } = layout(face, text, options)
  const pad = finite(options.padding ?? 40, 'padding')
  if (pad < 0) throw Error('Use nonnegative padding')
  const w = Math.max(1, right - left + 2 * pad),
    h = Math.max(1, top - bottom + 2 * pad)
  const color = (v: string) => {
    if (!/^(#[\da-f]{3,8}|[a-z]+)$/i.test(v)) throw Error('Use a hex or named color')
    return v
  }
  const label = options.title ?? face.name + ' / ' + items.map((i) => i.key).join('')
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' +
    w +
    ' ' +
    h +
    '" role="img"><title>' +
    escape(label) +
    '</title>' +
    (options.paper ? '<rect width="100%" height="100%" fill="' + color(options.paper) + '"/>' : '') +
    '<g fill="' +
    color(options.fill ?? '#000') +
    '" transform="translate(' +
    (pad - left) +
    ' ' +
    (pad + top) +
    ') scale(1 -1)">' +
    items
      .map(
        ({ x, glyph }) =>
          '<g transform="translate(' +
          x +
          ' 0)">' +
          glyph.layers.map((s) => '<path d="' + s.d + '"/>').join('') +
          '</g>',
      )
      .join('') +
    '</g></svg>'
  )
}
/** A portable snapshot, independent of code and of the live graph. No JS evaluation on import. */
export function snapshot<S extends Schema>(face: Family<S>) {
  const { glyphs, preset } = face.build()
  return {
    format: 'counterform-outline/1',
    em: 1000,
    preset,
    glyphs: Object.entries(glyphs).map(([key, g]) => ({
      key,
      advance: g.advance,
      anchors: g.anchors,
      layers: g.layers.map((s) => s.d),
    })),
    pairs: face.pairs,
  }
}
