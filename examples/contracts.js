// These decisions belong to this face. Deliberate cuts and stencil faces can
// have different island counts or counter shapes. All measurements on filled ink.
export function romanContracts(font) {
  return Object.fromEntries(
    font.keys.map((k) => [
      k,
      {
        bodies: k === ' ' ? 0 : ':;ij!?ÁÍÓáéóń'.includes(k) ? 2 : 1,
        counters: 'Bg&8'.includes(k) ? 2 : 'ADOPQRabdeopq0469ÁÓáéó'.includes(k) ? 1 : 0,
        minCounterArea: 1200,
        height: 'acemnorsuvwyxz'.includes(k) ? 490 : 700,
      },
    ]),
  )
}
// Recalculate targets from current design intent. No target comes from measuring
// the outline under test. A right-looking contour can still be the wrong weight.
export function romanMeasurements(font) {
  const result = romanContracts(font),
    p = font.values
  for (const key of font.keys) {
    const lower = key !== key.toUpperCase()
    result[key].hairline = lower ? Math.round(p.hair * 0.89) : p.hair
  }
  const pin = (key, name, at, width, direction = [1, 0], mode = 'ink') => {
    const probe = { name, at, direction, min: width - 0.14, max: width + 0.14, centerTolerance: 0.14, mode }
    ;(result[key].probes ??= []).push(probe)
  }
  pin('I', 'Fixed serif stem', [108 + p.stem / 2, 350], p.stem)
  pin('K', 'Left upright', [91 + p.stem / 2, 548], p.stem)
  pin('H', 'Left upright', [96 + p.stem / 2, 180], p.stem)
  pin('H', 'Right upright', [596 - p.stem / 2, 530], p.stem)
  pin('H', 'Crossbar', [346, p.crossbar + p.hair * 0.61], p.hair * 1.22, [0, 1])
  pin('H', 'Upper clearance', [346, 530], 500 - 2 * p.stem, [1, 0], 'gap')
  const lower = Math.round(p.stem * 0.885),
    light = Math.round(p.hair * 0.89)
  for (const key of 'nhmń') pin(key, 'Shared lowercase stem', [76 + lower / 2, 212], lower)
  for (const key of 'OÓoó') {
    const small = key === key.toLowerCase()
    const [left, center, rise, w, t, span] = small
      ? [30, 263.5, 244.5, lower * 1.05, light, 467]
      : [40, 360.5, 350, p.stem * 1.06, p.hair, 641]
    pin(key, 'Outside weight', [left + w / 2, rise], w)
    pin(key, 'Inside width', [center, rise], span - 2 * w, [1, 0], 'gap')
    pin(key, 'Crown weight', [center, (small ? 500 : 712) - t / 2], t, [0, 1])
  }
  const lip = Math.round(10 + p.hair * 0.48)
  for (const [name, x0, x1, width, y] of [
    ['Heavy diagonal', 553, 115, p.stem, 182],
    ['Light diagonal', 106, 562, p.hair * 1.19, 525],
  ]) {
    const slope = (x1 - x0) / (700 - 2 * lip)
    pin('X', name, [x0 + (y - lip) * slope, y], width, [1, -slope])
  }
  return result
}

// Explicit decisions in the design brief. The same tests run on emitted CFF
// contours. Use references independent of the outlines being measured.
export const romanCoverage = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789 .,:;-!?&ÁÓÍóáéń'
export function romanZones({ get, check }) {
  const zones = [
    ['cap_line', 'BDEFHIJKLMNPRTUVWXYZ57', 700],
    ['round_cap', 'CGOQS0123689&?', 712],
    ['round_base', 'CGOSU035689&Ó', -12, 'bottom'],
    ['pointed_cap', 'A', 709],
    ['baseline', 'ABDEFHIKLMPTXYZ124fhiklmnrxzÁÍń', 0, 'bottom'],
    ['ascender', 'bdhkl', 730],
    ['x_height', 'vwxyz', 489],
    ['shoulder_height', 'mnu', 499],
    ['round_lowercase', 'aceopqrs', 500],
    ['lowercase_base', 'aceostáéó', -11, 'bottom'],
    ['descender', 'jy', -225, 'bottom'],
    ['lowercase_accent', 'áéńó', 658],
    ['uppercase_accent', 'ÁÍ', 864],
    ['uppercase_accent', 'Ó', 863],
  ]
  for (const [rule, keys, y, side = 'top'] of zones)
    for (const key of keys) {
      const { bounds: b } = get(key)
      check(key, rule, b?.[side], y, { tolerance: 0.15, at: b ? [(b.left + b.right) / 2, b[side]] : [0, y] })
    }
  for (const key of '0123456789') check(key, 'tabular_width', get(key).advance, 555)
  for (const key of 'Oo') {
    const { leftBearing: l, rightBearing: r } = get(key)
    check(key, 'balanced_bearings', l - r, 0, { tolerance: 0.1 })
  }
  // An accent moves relative to the letter, never changes its origin or width.
  for (const key of 'ÁÓÍáéóń') {
    const base = key.normalize('NFD')[0]
    check(key, 'accent_advance', get(key).advance, get(base).advance)
    const mark = get(key).ink - get(base).ink
    check(key, 'acute_area', mark, ((34 + 86) * 112) / 2, { tolerance: 1 })
  }
}
