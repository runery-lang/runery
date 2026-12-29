import {directions} from '../../compose/directions.mjs'

export const stress = {
  Keystone: { width: 0.8, xHeight: 520, weight: 98, contrast: 0.05, serif: 53, serifWeight: 0.56, serifBracket: 0.3 },
  Counterturn: { width: 0.9, weight: 101, serif: 56, serifWeight: 0.56, cup: 9, slant: -9 },
}

// Shared design decisions for regression tests and review scripts.
export const foundationPresets = (customLeg) => ({
  mono: [
    ["Regular", {}],
    ["Typewriter", {"width": 1.05, "xHeight": 490, "ascender": 740, "descender": 210, "weight": 66, "contrast": 0.05, "squareness": 0.57, "gForm": "book", "yForm": "swept", "zeroForm": "dotted", "threeForm": "flat", "sevenBar": "crossed", "starForm": "raised", "footLength": 1.06, "dotScale": 1.12}],
    ["Light", {"weight": 56, "contrast": 0.08}],
    ["Bold", {"weight": 120, "contrast": 0.13, "signWeight": 0.95}],
    ["Terminal", {"xHeight": 540, "ascender": 740, "descender": 170, "weight": 80, "squareness": 0.64, "aperture": 14, "dotForm": "square", "zeroForm": "dotted", "lForm": "slab", "signWeight": 1.08}],
    ["Plain", {"weight": 76, "squareness": 0.565, "contrast": 0.06, "aForm": "single", "rForm": "plain", "lForm": "hook", "oneForm": "plain", "fourForm": "open", "tailForm": "short", "mVertex": 0.12}],
    ...directions.mono.filter(([label]) => label !== 'Terminal'),
  ],
  woodhouse: [['Regular', {}], ...directions.woodhouse],
  harville: [['Regular', {}], ...directions.harville],
  humanist: [['Regular', {}], ...directions.humanist],
  script: [['Regular', {}], ...directions.script],
  octavo: [['Book', {}], ...directions.octavo],
  oldstyle: [['Regular', {}], ...directions.oldstyle],
  geometric: [
    ['Book sans', {}],
    ['Compressed', { width: 0.8 }],
    ['Wide & light', { width: 1.14, weight: 68, bar: 315 }],
    ['Heavy grotesk', { width: 1.05, weight: 103, bar: 374 }],
    ['Fast italic', { width: 0.9, weight: 91, slant: 12 }],
    ['Bracketed', { serif: 56 }],
    ['Cupped', { serif: 56, cup: 10 }],
    ['Narrow slab', { width: 0.8, serif: 48, cup: 10 }],
    ['Soft incline', { serif: 42, cup: 6, bar: 310, weight: 74, slant: 8 }],
    ['Tall lowercase', { xHeight: 535, capHeight: 680, aForm: 'double', aperture: 10 }],
    ['Wide open', { width: 1.12, weight: 76, aperture: 15, roundness: 1.08 }],
    ['High contrast', { weight: 100, contrast: 0.24, capHeight: 730, roundness: 0.94 }],
    ['Compact text', { width: 0.9, xHeight: 524, contrast: 0.12, aperture: 12, aForm: 'double' }],
    ['Custom R leg', customLeg.values, customLeg.parts],
    ['Keystone', stress.Keystone],
    ['Counterturn', stress.Counterturn],
    ...directions.geometric,
  ],
  roman: [
    ['Regular', {}],
    ['Quiet book', { stem: 82, hair: 28, reach: 55, bracket: 45, tension: 0.69, cup: 3, shoulder: 0.56 }],
    ['Cupped title', { stem: 105, hair: 24, reach: 69, bracket: 35, tension: 0.63, cup: 7, roundness: 0.54 }],
    ...directions.roman,
  ],
  editorial: [
    ['Aubadelle', {}],
    ['Cupped roman', { cup: 8 }],
    ['Compact', { width: 0.87, cup: 3 }],
    ['Display wide', { width: 1.12, cup: 5 }],
    ['Forward', { slant: 11, width: 0.97 }],
    ['Backslant', { slant: -8, cup: 7 }],
    ...directions.editorial,
  ],
})

// Preset names are local to a foundation. A selection by label should
// include every matching design, just like an unfiltered review.
export function reviewPresets(presets, requested = []) {
  const designs = Object.create(null)
  const seen = new Set()
  for (const [name, cuts] of Object.entries(presets)) {
    for (const [label, values, parts] of cuts) {
      const key = name + '/' + label
      if (Object.hasOwn(designs, key)) throw Error('Duplicate preset ' + key)
      designs[key] = { name, values, parts }
      seen.add(label)
    }
  }
  for (const key of requested)
    if (!Object.hasOwn(designs, key) && !seen.has(key))
      throw Error('Choose cases from ' + Object.keys(designs).join(', '))
  if (!requested.length) return designs
  return Object.fromEntries(Object.entries(designs).filter(([key]) =>
    requested.includes(key) || requested.includes(key.slice(key.indexOf('/') + 1))))
}
