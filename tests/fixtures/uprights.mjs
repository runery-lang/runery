import { stress } from './foundation-cases.mjs'

// Hold the pen, posture and span constant. All changes are ordinary
// Runery clauses, including the deliberately damaged controls.
export function uprightCuts() {
  const sources = {
    ...stress,
    Upright: { ...stress.Counterturn, slant: 0 },
    Fine: { width: 1.1, weight: 71, serif: 44, cup: 5, slant: 11 },
  }
  return Object.entries(sources).flatMap(([label, p]) => {
    const arch = (opts, shift = '') => ({
      '_shoulderWide.stroke': 'arch($span,' + opts + ')' + shift,
      '_cup.arch': 'arch(' + (378 * p.width).toFixed(1) + ',' + opts + ',turn=cup)' + shift,
    })
    return [
      ['Reference', 'nu'],
      ['Light', 'nu', arch('weight=$(thick*.68)')],
      ['Heavy', 'nu', arch('weight=$(thick*1.32)')],
      ['Short', 'nu', arch('$(x-42)', ' +0,42')],
      ['Bare', 'nu', arch('foot=none')],
      ['Continuous', 'u', undefined, 'round'],
    ].map(([variant, letters, parts, uForm = 'stem']) => [
      label + ' ' + variant,
      'geometric',
      letters,
      { ...p, uForm },
      undefined,
      parts,
    ])
  })
}
