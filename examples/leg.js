import { section, strokeProfile } from '../dist/index.js'

// Descend through the unobstructed center of a roman capital R. The first
// interval is the left upright and the last interval is the right leg.
export function legWeight(shape, cap = 700) {
  const stem = section(shape, [0, 0.24 * cap]).ink[0]
  const width = stem ? stem[1] - stem[0] : undefined
  const samples = strokeProfile(shape, {
    from: [0, cap * 0.32],
    to: [0, cap * 0.16],
    count: 5,
    index: 1,
    step: cap * 0.01,
  })
  const ratios = samples.map((v) => (v && width ? v.width / width : undefined))
  return { samples, ratios, width }
}

export function legRule({ get, check }) {
  const { samples, ratios } = legWeight(get('R').outline)
  const peak = ratios.indexOf(Math.max(...ratios))
  const low = ratios.indexOf(Math.min(...ratios))
  const index = low < 0 ? ratios.indexOf(undefined) : ratios[low] < 0.8 ? low : peak
  check('R', 'leg_weight', ratios[index], [0.8, 1.16], {
    at: samples[index]?.at,
    detail: 'The R leg should stay close to the weight of the upright. Check the normal to both edges.',
  })
  if (low >= 0)
    check('R', 'leg_swell', ratios[peak] - ratios[low], [0, 0.14], {
      at: samples[peak].at,
      detail: 'Weight changes too quickly through the middle of the leg.',
    })
}
