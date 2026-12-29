// A finished word as one clean SVG path. No font file and no full alphabet involved.
import { layout } from '../dist/index.js'
import { characters } from './letters.mjs'
import { weld, tidy } from './weld.mjs'

const escape = (s) =>
  s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
/** Your letters set as a word, spaced like the font they could become. The drawing is
 *  cropped to its ink. `findings` covers these letters and the pairs that meet here. */
export function logo(source, text, { fill = '#000', title = text, ...options } = {}) {
  if (!/^(#[\da-f]{3,8}|[a-z]+)$/i.test(fill)) throw Error('Use a hex or named color for fill')
  text = text.normalize('NFC')
  if (!text.trim()) throw Error('Name the word to set')
  const L = characters(source, text, options),
    errors = [...L.errors]
  if (L.undrawn.length) errors.push('Still to draw for this word: ' + L.undrawn.join(' '))
  if (errors.length) return { ok: false, errors, undrawn: L.undrawn, findings: [], letters: L }
  const run = L.shape(text),
    { items } = layout(L.font, run, { metrics: 'otf' }),
    meets = new Set(run.slice(1).map((k, i) => run[i] + '\0' + k)),
    findings = L.review().findings.filter((h) => !(h.left && h.right) || meets.has(h.left + '\0' + h.right)),
    placed = items.flatMap(({ x, glyph }) => glyph.layers.map((s) => s.translate(x, 0))),
    // Letters that join become one piece of ink.
    shapes = L.joins.size ? [tidy(weld(...placed)).shape] : placed,
    all = shapes.map((s) => s.bounds),
    left = Math.min(...all.map((b) => b.left)),
    top = Math.max(...all.map((b) => b.top)),
    width = Math.max(...all.map((b) => b.right)) - left,
    height = top - Math.min(...all.map((b) => b.bottom)),
    n = (v) => String(+v.toFixed(2)),
    p = ([x, y]) => n(x - left) + ' ' + n(top - y),
    d = shapes
      .flatMap((s) => s.contours)
      .map(
        ({ edges }) =>
          'M' +
          p(edges[0][0]) +
          edges.map((e) => ' LQC'[e.length - 1] + e.slice(1).map(p).join(' ')).join('') +
          'Z',
      )
      .join('')
  return {
    ok: !findings.some((h) => h.severity !== 'note'),
    errors,
    undrawn: [],
    findings,
    letters: L,
    width: +n(width),
    height: +n(height),
    svg:
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n(width)} ${n(height)}" role="img">` +
      `<title>${escape(title)}</title><path fill="${fill}" d="${d}"/></svg>\n`,
  }
}
