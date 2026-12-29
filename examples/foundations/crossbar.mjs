// Base Latin crossbar demos. Keep the same glyph constructions at all masters.
// Space the letters once, at the default. Moving a bar then never reflows text.
import { family, glyph } from '../../dist/index.js'
import { axis } from '../../scripts/variable.mjs'
import { geometric } from '../../compose/geometric.mjs'
import { romanFoundation } from '../../compose/roman-foundation.mjs'
import { foundationNames } from '../../compose/foundation-names.mjs'
import { parameters } from '../../compose/foundation.mjs'
import { letters } from '../../compose/letters.mjs'

export function crossbar(name) {
  const roman = name === 'roman'
  const draw = roman ? romanFoundation : geometric
  const key = roman ? 'crossbar' : 'bar'
  if (!roman && name !== 'geometric') throw Error('Choose geometric or roman')
  const [min, initial, max] = roman ? [290, 320, 350] : [310, 342, 370]
  const title = foundationNames[name] + ' Study'
  const render = (value) => {
    const source = draw(parameters(name, { [key]: value }))
    const result = letters(source, { name: title, cache: false })
    if (result.errors.length) throw Error(result.errors.join('\n'))
    return result.font
  }
  let spaced
  return {
    // The bar of the geometric e bends its bowl, so draw one more master there.
    axes: [axis('XBAR', min, initial, max, { name: 'Crossbar', stops: roman ? [] : [326] })],
    maxDrawError: 2,
    draw({ XBAR }) {
      spaced ??= render(initial)
      const drawn = XBAR === initial ? spaced : render(XBAR)
      const font = family(title, {})
      for (const k of spaced.keys) {
        const fit = spaced.get(k)
        const ink = drawn.get(k)
        const shift = ink.layers.length ? fit.bounds.left - ink.bounds.left : 0
        const g = glyph(fit.advance, ...ink.layers.map((layer) => layer.translate(shift, 0)))
        font.glyph(k, () => g)
      }
      for (const [a, b, amount] of spaced.pairs) font.kern(a, b, amount)
      return font
    },
  }
}

export default crossbar('geometric')
