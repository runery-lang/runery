import { diskClearance } from './clearance.mjs'

// These probes use finished ink and actual pair positions. They never read
// the optical fitter's targets, reference letters, cavity filter or requests.
// The measurements are approximate: minimum horizontal gaps over 3-unit
// bands, projected normal to the writing angle. They are not collision tests.
const labels = {
  CC: 'capital pairs',
  Cl: 'capital to lowercase',
  lC: 'lowercase to capital',
  ll: 'lowercase pairs',
}
const caps = /^[A-Z]$/,
  small = /^[a-z]$/
const valid = (x) => Number.isFinite(x) && x > 0
const mid = (xs) => (xs[Math.floor((xs.length - 1) / 2)].gap + xs[Math.floor(xs.length / 2)].gap) / 2

export function measureRhythm(
  { keys, get, pair },
  { xHeight, capHeight, slant = 0, baseline = 0, only = () => true, rhythm = {} } = {},
) {
  const { max = {}, maxTransition, minLetters = 6 } = rhythm
  if (!Number.isInteger(minLetters) || minLetters < 2 || minLetters > 26)
    throw Error('Choose 2 to 26 letters per case for rhythm checks')
  if (!Number.isFinite(slant) || Math.abs(slant) > 1) throw Error('Invalid rhythm slant')
  const alphabet = keys.filter((k) => (caps.test(k) || small.test(k)) && get(k).bounds && only(k, get(k).glyph))
  const upper = alphabet.filter((k) => caps.test(k)),
    lower = alphabet.filter((k) => small.test(k))
  const top = (k, fallback) => (alphabet.includes(k) ? get(k).bounds.top - baseline : fallback)
  const x = xHeight ?? top('n', top('o', 490)),
    cap = capHeight ?? top('H', top('O', 700))
  if (!valid(x) || !valid(cap)) throw Error('Choose positive body and cap heights')
  const limits = { CC: 0.26 * cap, Cl: 0.35 * x, lC: 0.35 * x, ll: 0.29 * x, ...max }
  const jump = maxTransition ?? 0.12 * x
  if (!valid(jump) || Object.entries(limits).some(([key, v]) => !Object.hasOwn(labels, key) || !valid(v)))
    throw Error('Choose positive spacing limits in font units for CC, Cl, lC and ll')
  const probe = diskClearance(0, 3)
  const normal = Math.hypot(1, slant),
    rows = {}
  for (const group of Object.keys(labels)) {
    const first = group[0] === 'C' ? upper : lower
    const second = group[1] === 'C' ? upper : lower
    if (Math.min(first.length, second.length) < minLetters) continue
    const values = []
    for (const a of first)
      for (const b of second) {
        const v = probe(get(a).glyph, get(b).glyph)
        if (v) values.push({ a, b, gap: (v.gap + pair(a, b)) / normal, y: v.y })
      }
    if (values.length < minLetters ** 2) continue
    values.sort((u, v) => u.gap - v.gap)
    const median = mid(values),
      sample = values[Math.floor(values.length / 2)]
    rows[group] = { group, count: values.length, median, limit: limits[group], sample }
  }
  // Capital initials should not create a second, much looser rhythm within
  // words. A separate floor avoids penalizing otherwise tight display faces.
  if (rows.Cl && rows.ll && max.Cl === undefined)
    rows.Cl.limit = Math.min(rows.Cl.limit, Math.max(0.18 * x, rows.ll.median + jump))
  return rows
}

export function rhythmRule(options = {}) {
  return (ctx) => {
    const stats = measureRhythm(ctx, options)
    for (const { group, median, limit, count, sample } of Object.values(stats)) {
      const { a, b, y } = sample
      ctx.check(a, 'spacing_loose_' + group, median, [-10000, limit], {
        at: [ctx.get(a).bounds.right, y],
        detail:
          'Median gap for ' +
          labels[group] +
          ' is ' +
          Math.round(median) +
          ' across ' +
          count +
          ' pairs. Limit ' +
          Math.round(limit) +
          '. Try ' +
          a +
          b +
          ' and check the slant and bearings. Set an explicit gap limit for deliberately open spacing.',
      })
    }
  }
}

// Use the same design rule at source and after reading back the font's CFF
// and GPOS. Existing metrics, connected scripts and opted-out groups stay free.
export function spacingRules(options = {}) {
  if ((options.mode ?? 'fit') !== 'fit' || options.rhythm === false) return []
  return [rhythmRule(options)]
}
