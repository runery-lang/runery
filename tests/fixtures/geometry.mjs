import portico from '../../examples/portico.mjs'
import { legRule } from '../../examples/leg.js'
import { romanStrokes } from '../../examples/strokes.js'
import { makeRoman } from '../../examples/roman.js'
import { romanMeasurements, romanCoverage, romanZones } from '../../examples/contracts.js'
import { family, glyph, rect, range } from '../../dist/index.js'
export const designs = { Book: {}, Display: {}, Fit: {}, Connectors: {} }
export const joinOptions = (p) => ({ width: p.hair, direction: [1, 0], distance: 2, tolerance: 0.15 })
export function connectors() {
  const font = family('Connectors', { hair: range(10, 6, 17), span: range(280, 240, 360) })
  for (const [i, k] of [...'Limnul'].entries())
    font.glyph(k, (p) => {
      const w = p.span + i * 12
      return glyph(w, rect(-1, 100 - p.hair / 2, w + 2, p.hair))
        .anchor('entry', 0, 100)
        .anchor('exit', w, 100)
    })
  return {
    font,
    lines: ['minimum'],
    policy: { connections: () => [{ left: 'Limnul', right: 'imnul', geometry: joinOptions(font.values) }] },
  }
}
export function loadDesign(name = 'Book') {
  if (name === 'Connectors') return connectors()
  const kit = makeRoman(name)
  const f = kit.font
  if (name === 'Display')
    f.set({
      stem: 123,
      hair: 17,
      reach: 73,
      bracket: 20,
      tension: 0.59,
      cup: 0,
      roundness: 0.517,
      shoulder: 0.68,
      crossbar: 300,
    })
  if (name === 'Fit') return { ...portico, lines: ['OHIO'] }
  const policy = {
    required: romanCoverage,
    rules: [romanZones, legRule, romanStrokes(kit.font)],
    expect: () => romanMeasurements(kit.font),
    separated: true,
  }
  return { ...kit, policy, word: 'Kiosk', lines: ['Kiosk', 'Type & Form', '0123456789'] }
}
export default loadDesign()
