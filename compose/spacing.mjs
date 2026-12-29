import {stemRails} from './repetition.mjs'
import { choices, hint } from '../dist/validation.js'
import { section, Glyph, family } from '../dist/index.js'
import { metricRound } from '../dist/metrics.js'
import { ops as defaultOps } from '../scripts/runtime.mjs'
import { diskClearance } from './clearance.mjs'

const finite = (n, label = 'value') => {
  if (!Number.isFinite(n)) throw Error('Expected a finite ' + label)
  return n
}
const median = (xs) => {
  const n = xs.length
  if (!n) throw Error('No samples')
  const v = [...xs].sort((a, b) => a - b)
  return (v[Math.floor((n - 1) / 2)] + v[Math.floor(n / 2)]) / 2
}
const clamp = (n, l, h) => Math.max(l, Math.min(h, n))
const id = (a, b) => JSON.stringify([a, b])
export const pairKey = id

// The optical signal ignores enclosed counters. Close the mouth of an open
// cavity only as far as the aperture permits, via two min-plus passes.
// Safety is a separate analytic calculation on every contour and layer.
function screen(wall, reach) {
  const result = wall.slice()
  for (let i = 1; i < result.length; i++) result[i] = Math.min(result[i], result[i - 1] + reach)
  for (let i = result.length - 2; i >= 0; i--) result[i] = Math.min(result[i], result[i + 1] + reach)
  return result
}
// Project the bounds of the actual curves, not the four corners of the box.
// This is a change of measuring frame only. Translate the output by integer
// units so the original drawing, anchors and the font's precision survive.
function writingFrame(g, slant, pivot) {
  if (!slant) return { left: 0, right: 0, advance: g.advance }
  const ink = g.bounds
  const flat = new Glyph(
    0,
    g.layers.map((s) => s.transform([1, 0, -slant, 1, slant * pivot, 0])),
  ).bounds
  const left = Math.round(ink.left - flat.left)
  const delta = Math.round(flat.right - flat.left - (ink.right - ink.left))
  if (g.advance + delta <= 0)
    throw Error(
      'Projected advance is not positive. Check slant or use bearingFrame "writing" for existing metrics.',
    )
  return { left, right: delta - left, advance: g.advance + delta }
}

export function walls(g, shape, { step = 10, slope = 1, slant = 0, baseline = 0, top = 700 } = {}) {
  if (!g.bounds || !shape || g.advance <= 0) return null
  if (
    !(
      step >= 1 &&
      step <= 100 &&
      Number.isFinite(slant) &&
      Math.abs(slant) <= 1 &&
      Number.isFinite(slope) &&
      slope > 0 &&
      top > baseline &&
      top - baseline <= 5000
    )
  )
    throw Error('Invalid sampling zone')
  const count = Math.ceil((top - baseline) / step)
  const left = new Float64Array(count).fill(Infinity),
    right = left.slice()
  for (let i = 0; i < count; i++) {
    const y = baseline + (i + 0.5) * step
    const ink = section(shape, [0, y]).ink
    if (ink.length) {
      // Do this before screening cavities. At the same height the two terms
      // cancel, but each wall must be screened along the direction of writing.
      const shift = slant * (y - baseline)
      left[i] = ink[0][0] - shift
      right[i] = g.advance - ink.at(-1)[1] + shift
    }
  }
  if (!left.some(Number.isFinite)) return null
  return {
    rawL: left,
    rawR: right,
    left: screen(left, slope * step),
    right: screen(right, slope * step),
    step,
    baseline,
  }
}
export function opticalWidth(A, B, height, { depth = 0.24, rim = 0.6 } = {}) {
  if (!(height > 0 && Number.isFinite(height) && depth > 0 && Number.isFinite(depth) && rim >= 0 && rim <= 1))
    throw Error('Use a positive height and depth, and a rim filter from 0 to 1')
  const n = Math.min(A.right.length, B.left.length, Math.max(1, Math.round(height / A.step)))
  let min = Infinity
  for (let i = 0; i < n; i++) min = Math.min(min, A.right[i] + B.left[i])
  let weight = 0,
    total = 0
  const cap = height * depth
  for (let i = 0; i < n; i++) {
    const y = (i + 0.5) / n,
      w = 1 - rim * (2 * y - 1) ** 4
    const x = A.right[i] + B.left[i] - min
    total += w * cap * -Math.expm1(-x / cap)
    weight += w
  }
  return min + total / weight
}

// Fit a single target to one style, from caller-provided reference strings.
// No glyph name is required if measurements, class and models are supplied.
export function analyze(
  font,
  {
    ops = defaultOps,
    shape,
    step = 10,
    slope = 1,
    slant = 0,
    bearingFrame = 'bounds',
    mode = 'fit',
    baseline = 0,
    lower = 'n',
    round = 'o',
    highest = 'H',
    capital = 'O',
    isUpper = (k) => /^[A-Z]$/.test(k),
    xHeight,
    capHeight,
    only = () => true,
    ...options
  } = {},
  cache,
) {
  if (!Number.isFinite(slant) || Math.abs(slant) > 1)
    throw Error('Use a slant between -1 and 1, in horizontal units per vertical unit')
  if (!['bounds', 'writing'].includes(bearingFrame)) throw Error('Choose bounds or writing for bearingFrame')
  const project = mode === 'fit' && bearingFrame === 'bounds' ? slant : 0
  const map = new Map(),
    frame = new Map(),
    profiles = new Map(),
    shapes = new Map()
  for (const k of font.keys) {
    const g = font.get(k)
    if (g.bounds && g.advance > 0 && only(k, g)) map.set(k, g)
  }
  const useTop = (k, fallback) => map.get(k)?.bounds?.top ?? fallback
  const x = finite(xHeight ?? useTop(lower, useTop(round, baseline + 490)) - baseline, 'body height')
  const cap = finite(capHeight ?? useTop(highest, useTop(capital, baseline + 700)) - baseline, 'cap height')
  if (x <= 0 || cap <= 0) throw Error('Heights must be positive')
  for (const [k, g] of map) {
    const top = baseline + Math.max(x, cap),
      last = !shape && cache?.profiles.get(g)
    if (
      last &&
      last.ops === ops &&
      last.top === top &&
      last.baseline === baseline &&
      last.step === step &&
      last.slope === slope &&
      last.slant === slant &&
      last.project === project &&
      last.x === x
    ) {
      frame.set(k, last.frame)
      profiles.set(k, last.profile)
      shapes.set(k, last.s)
      cache.hits++
      continue
    }
    const s = shape ? shape(g, k) : ops.outline(g)
    if (!s) throw Error('No visible contour in ' + k)
    const profile = walls(g, s, { step, slope, slant, baseline, top })
    frame.set(k, writingFrame(g, project, baseline + x / 2))
    // An accent or descender may be entirely outside the optical zone.
    // Retain it for the hard distance pass even when it has no rhythm signal.
    profiles.set(k, profile)
    shapes.set(k, s)
    if (!shape && cache)
      cache.profiles.set(g, {
        ops,
        top,
        baseline,
        step,
        slope,
        slant,
        project,
        x,
        frame: frame.get(k),
        profile,
        s,
      })
  }
  const keys = [...profiles.keys()]
  const groups = (a, b) => (isUpper(a) ? (isUpper(b) ? 'CC' : 'Cl') : isUpper(b) ? 'lC' : 'll')
  const zone = (a, b) => (groups(a, b) === 'CC' ? cap : x)
  const gap = (a, b) => {
    const l = profiles.get(a),
      r = profiles.get(b)
    if (!l || !r) return null
    const h = zone(a, b)
    if (!cache) return opticalWidth(l, r, h, options)
    let rows = cache.gaps.get(l)
    if (!rows) cache.gaps.set(l, (rows = new WeakMap()))
    const prev = rows.get(r)
    if (prev && prev.h === h && prev.depth === options.depth && prev.rim === options.rim) return prev.result
    const result = opticalWidth(l, r, h, options)
    rows.set(r, { h, depth: options.depth, rim: options.rim, result })
    return result
  }
  const defaults = { CC: [highest, capital], ll: [lower, round] }
  const modelGroups = {
    CC: [defaults.CC, defaults.CC],
    Cl: [defaults.CC, defaults.ll],
    lC: [defaults.ll, defaults.CC],
    ll: [defaults.ll, defaults.ll],
  }
  const targets = {}
  for (const [key, [a, b]] of Object.entries(modelGroups)) {
    const values = []
    for (const l of a)
      for (const r of b)
        if (profiles.get(l) && profiles.get(r)) values.push(gap(l, r) + frame.get(l).right + frame.get(r).left)
    targets[key] = values.length ? median(values) : (key === 'CC' ? cap : x) * 0.18
  }
  return { font, map, profiles, keys, shapes, groups, gap, zone, targets, x, cap, frame }
}

// These triplets check the outer letters after two advance changes stack.
// Use a dense table of already measured pair floors, not more Booleans.
export function tripleAudit(keys, advances, kerns, required) {
  const n = keys.length
  let failures = 0,
    worst = 0,
    witness
  if (n > 200) throw Error('Choose a smaller set for exhaustive triple checking')
  for (let a = 0; a < n; a++)
    for (let b = 0; b < n; b++) {
      const lead = kerns[a * n + b] + Math.min(advances[b], metricRound(advances[b]))
      for (let c = 0; c < n; c++) {
        const short = required[a * n + c] - lead - kerns[b * n + c]
        if (short > 1e-6) {
          failures++
          if (short > worst) {
            worst = short
            witness = [keys[a], keys[b], keys[c]]
          }
        }
      }
    }
  return { checked: n ** 3, failures, worst, witness }
}
function shifted(g, left, right) {
  if (!left && !right) return g
  const anchors = Object.fromEntries(Object.entries(g.anchors).map(([k, [x, y]]) => [k, [x + left, y]]))
  return new Glyph(
    g.advance + left + right,
    g.layers.map((s) => s.translate(left, 0)),
    anchors,
  )
}
const compact = (x, d) => (Math.abs(x) < d ? 0 : Math.round(x))
function fitSides(keys, requests, gs, n) {
  // Robust additive fit. Absorb recurrent corrections into the two sides.
  // The remaining pair table describes exceptions to that fit.
  const left = new Float64Array(n),
    right = left.slice(),
    indices = keys.map((_, i) => i)
  for (let iter = 0; iter < 3; iter++) {
    for (let i = 0; i < n; i++) right[i] = median(indices.map((j) => requests[i * n + j] - left[j]))
    for (let i = 0; i < n; i++) left[i] = median(indices.map((j) => requests[j * n + i] - right[j]))
    const center = (median(left) - median(right)) / 2
    for (let i = 0; i < n; i++) {
      left[i] -= center
      right[i] += center
    }
  }
  return keys.map((_, i) => {
    const limit = Math.floor(Math.min(100, 0.16 * gs[i].advance))
    return {
      left: compact(clamp(left[i], -limit, limit), 4),
      right: compact(clamp(right[i], -limit, limit), 4),
    }
  })
}
export function wordMeasure(
  model,
  { wordSpace, wordFactor = 1, minWordBreak, bodyRound = 'o', xStem = 'n', narrow = 'i' } = {},
  maxPositive = 0,
) {
  const { x, map, shapes } = model
  const width = (k) => model.frame?.get(k)?.advance ?? map.get(k)?.advance
  const shape = shapes.get(bodyRound)
  const row = shape
    ? section(shape, [0, shape.bounds.bottom + (shape.bounds.top - shape.bounds.bottom) / 2]).ink
    : []
  const counter = row.length > 1 ? row[1][0] - row[0][1] : undefined
  // A robust combination avoids letting a flamboyant i, very small aperture,
  // or a very wide n alone define the word space. Caller picks the use size.
  const candidates = [
    0.47 * x,
    0.47 * (width(xStem) ?? x),
    width(narrow) ?? 0.51 * x,
    counter === undefined ? 0.5 * x : 0.46 * counter + 0.24 * x,
  ]
  const normal = Math.round(median(candidates) * finite(wordFactor))
  const floor = Math.ceil(maxPositive + finite(minWordBreak ?? 0.21 * x))
  const value = Math.round(finite(wordSpace ?? Math.max(normal, floor), 'word space'))
  if (value < floor)
    throw Error('Word space ' + value + ' cannot keep every word break. Need at least ' + floor)
  return { advance: value, minimumBreak: value - maxPositive, normal, floor, candidates }
}

// Build a new snapshot. Re-run after changing a source control. Never mutate
// the input family, respace marks or apply proportional analysis to joins.
export function createSpacer() {
  let cache
  const clear = () => {
    cache = { profiles: new WeakMap(), gaps: new WeakMap(), hits: 0 }
  }
  function fit(source, options = {}) {
    cache.hits = 0
    return fitSpacing(source, options, cache)
  }
  clear()
  return Object.assign(fit, { clear })
}
const settings =
  'mode context name stemGap minimum band deadband minInterlock blend models exceptions adjustments fixedSides targets keepExisting triples maxTripleAdjustment step slope slant bearingFrame rhythm baseline rim depth xHeight capHeight lower round highest capital isUpper only ops shape wordSpace wordFactor minWordBreak bodyRound xStem narrow setWordSpace'.split(
    ' ',
  )
// Use the same unscreened wall samples as the optical fitter. The mean
// measures white area per unit height. The existing optical request also
// accounts for where that space occurs and for cavities.
function softStemFit(left, right, height, desired, stem, target) {
  if (!left || !right || stem >= target) return desired
  let sum = 0, count = 0
  for (let i = 0; i < left.rawR.length && (i + 0.5) * left.step < height; i++) {
    const gap = left.rawR[i] + right.rawL[i]
    if (!Number.isFinite(gap)) continue
    sum += gap
    count++
  }
  if (!count) return desired
  const mean = sum / count + desired
  // Minimize d² + (stem+d-target)² + 2(mean+d-target)².
  // Only open a tight pair, stopping when either measure reaches target.
  const room = target - mean, shortfall = target - stem
  return desired + Math.max(0, Math.min(room, shortfall, (shortfall + 2 * room) / 4))
}

export function fitSpacing(source, options = {}, cache) {
  choices(options, settings, 'spacing')
  const {
    minimum = 24,
    band = 4,
    mode = 'fit',
    deadband = mode === 'refine' ? 32 : 7,
    blend = mode === 'refine' ? 0.58 : 1,
    models = [],
    exceptions = [],
    targets = {},
    triples = true,
    keepExisting = true,
  } = options
  if (!['fit', 'refine', 'guard', 'preserve'].includes(mode))
    throw Error('Choose fit, refine, guard or preserve')
  if (mode === 'guard' && (!keepExisting || models.length || Object.keys(targets).length))
    throw Error('Guard mode retains current placement. Use exceptions to pin keys or refine to model spacing.')
  if (mode === 'preserve') return { font: source, report: { preserved: true, changed: 0, corrected: 0 } }
  if (!(Number.isFinite(deadband) && deadband >= 0 && Number.isFinite(blend) && blend >= 0 && blend <= 2))
    throw Error('Invalid spacing thresholds')
  const prose = options.context === 'prose'
  if (!['prose', 'all'].includes(options.context ?? 'all') || (prose && mode !== 'refine'))
    throw Error('Use context prose only for refining a conventionally capitalized text face')
  const start = performance.now()
  if (options.maxTripleAdjustment !== undefined && !(finite(options.maxTripleAdjustment) >= 0))
    throw Error('Invalid triple budget')
  if (options.wordFactor !== undefined && !(finite(options.wordFactor) > 0))
    throw Error('Use a positive word factor')
  if (options.minWordBreak !== undefined && !(finite(options.minWordBreak) >= 0))
    throw Error('Use a nonnegative word break')
  const m = analyze(source, options, cache),
    { keys, groups, gap, map } = m
  const n = keys.length
  if (!n || n > 1200) throw Error('Choose 1 to 1200 visible advancing glyphs')
  if (n > 200 && triples) throw Error('Exhaustive triple checking supports at most 200 letters')
  const gs = keys.map((k) => map.get(k)),
    frame = keys.map((k) => m.frame.get(k)),
    ix = new Map(keys.map((k, i) => [k, i]))
  const adjustedExisting = [],
    pins = new Map(),
    training = {},
    reference = { ...m.targets },
    locked = new Set()
  const explicit = (a, b, amount) => {
    if (!ix.has(a) || !ix.has(b)) throw Error('Unknown or ineligible pair ' + a + '/' + b)
    const i = ix.get(a) * n + ix.get(b)
    if (!Number.isInteger(amount)) throw Error('Pin an integer distance in font units')
    if (pins.has(i) && pins.get(i) !== amount) throw Error('Conflicting requests for ' + a + '/' + b)
    pins.set(i, Math.round(finite(amount, 'pair adjustment')))
  }
  // Model values are offsets relative to the original ink origins. A local
  // exception makes no contribution to the style targets.
  for (const [a, b, v] of models) {
    explicit(a, b, v)
    const measured = gap(a, b)
    if (measured === null) throw Error('A reference pair must have ink in the reading zone')
    ;(training[groups(a, b)] ??= []).push(measured + v)
  }
  for (const [k, vs] of Object.entries(training)) reference[k] = median(vs)
  for (const [k, v] of Object.entries(targets)) {
    if (!Object.hasOwn(reference, k)) throw Error('Unknown rhythm class ' + k + hint(k, Object.keys(reference)))
    reference[k] = finite(v)
  }
  for (const row of exceptions) explicit(...row)
  const wanted = new Float64Array(n * n),
    min = new Float64Array(n * n),
    bare = new Float64Array(n * n)
  const warm = cache && cache.minimum === minimum && cache.band === band
  const safety = warm ? cache.safety : diskClearance(minimum, band)
  const safeOff = warm ? cache.safeOff : diskClearance(1, band)
  if (cache) Object.assign(cache, { minimum, band, safety, safeOff })
  let corrected = 0,
    changed = 0,
    largest = 0,
    limiting = '',
    worstSlack = Infinity,
    positive = 0
  const target=options.stemGap
  if(target && (!(target.gap>0 && target.weight>0) || !Number.isFinite(target.gap+target.weight)))
    throw Error('Use positive stem gap and weight')
  const rails=target && mode==='fit' ? gs.map(g=>stemRails(g,m.x,target.weight)):null
  const toArray = performance.now()
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const a = keys[i],
        b = keys[j],
        pos = i * n + j,
        l = gs[i],
        r = gs[j]
      const floor = safety(l, r)?.required ?? -Infinity
      min[pos] = floor
      const offLimit = mode !== 'fit' ? 0 : (safeOff(l, r)?.required ?? -Infinity)
      bare[pos] = offLimit
      const existing =
        mode === 'guard'
          ? metricRound(source.pair(a, b))
          : keepExisting
            ? metricRound(source.adjustment(a, b).authored)
            : 0
      const fixed = pins.get(pos) ?? (mode === 'guard' ? existing : existing || undefined)
      if (fixed !== undefined && (mode !== 'guard' || pins.has(pos))) locked.add(pos)
      const measure = fixed === undefined ? gap(a, b) : null
      // All safety floors, pins and the final report stay in source coordinates.
      // Damping, tuck limits and side fitting act on the optical residual only.
      const origin = frame[i].right + frame[j].left
      const correction = measure === null ? 0 : (reference[groups(a, b)] - (measure + origin)) * blend
      let desired = fixed ?? origin + correction
      if (fixed === undefined) {
        if (rails?.[i].length && rails[j].length) {
          const stem = l.advance - rails[i].at(-1) + rails[j][0] + desired
          desired = softStemFit(m.profiles.get(a), m.profiles.get(b), m.x, desired, stem, target.gap)
        }
        desired = Math.max(desired, origin - Math.min(frame[i].advance, frame[j].advance) * 0.39)
        if (mode === 'refine') {
          // On an existing face only very clear excess air triggers a new
          // tuck. Default advances already carry a designer's rhythm.
          // Long wedges have spare room even when boxes nearly touch.
          const room = minimum - floor - (l.advance - l.bounds.right + r.bounds.left)
          const edge = options.minInterlock ?? m.x * (prose ? 0.18 : 0.08)
          if (desired > 0 || room < edge) desired = 0
          desired = compact(desired, deadband)
          // For ordinary mixed-case running text, preserve reverse case
          // transitions and bias lowercase pairs toward the existing rhythm.
          // Hard floors, user examples and exceptional pairs still win.
          if (prose) desired *= { lC: 0, Cl: 1, CC: 0.85, ll: 0.35 }[groups(a, b)]
        }
      }
      if (fixed !== undefined && desired < floor && pins.has(pos))
        throw Error(
          'Locked pair ' + a + '/' + b + ' needs ' + Math.ceil(floor - desired) + ' more units of clearance',
        )
      if ((mode === 'guard' || existing) && desired < floor)
        adjustedExisting.push({ a, b, from: desired, to: floor })
      if (desired < floor - 0.5) corrected++
      wanted[pos] = Math.max(floor, Math.round(desired))
    }
  const adjustments = new Map()
  for (const [a,b,delta] of options.adjustments ?? []) {
    if (!ix.has(a) || !ix.has(b)) throw Error('Unknown or ineligible kern pair '+a+b)
    const idx = ix.get(a)*n + ix.get(b)
    if (!Number.isSafeInteger(delta)) throw Error('Use an integer kern adjustment')
    if (locked.has(idx) || adjustments.has(idx)) throw Error('Conflicting adjustments for '+a+b)
    adjustments.set(idx,delta)
  }
  const projected = mode === 'fit' && options.slant && options.bearingFrame !== 'writing'
  const residual = projected
    ? wanted.map((value, p) => value - frame[Math.floor(p / n)].right - frame[p % n].left)
    : wanted
  const sides = mode === 'fit' ? fitSides(keys, residual, frame, n) : keys.map(() => ({ left: 0, right: 0 }))
  // Authored side bearings stay on the glyph. The optical pair fit can
  // still move its neighbors, subject to the same safety floors as before.
  for(const key of options.fixedSides ?? []) {
    if(ix.has(key))sides[ix.get(key)]={left:0,right:0}
  }
  if (projected)
    for (let i = 0; i < n; i++) {
      sides[i].left += frame[i].left
      sides[i].right += frame[i].right
    }
  if (mode === 'fit')
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        const deficit = bare[i * n + j] - sides[i].right - sides[j].left
        if (deficit > 0) {
          sides[i].right += Math.ceil(deficit / 2)
          sides[j].left += Math.floor(deficit / 2)
        }
      }
  const applied = new Float64Array(n * n),
    required = applied.slice(),
    advance = keys.map((k, i) => gs[i].advance + sides[i].left + sides[i].right)
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const idx = i * n + j,
        bearing = sides[i].right + sides[j].left
      const floor = (required[idx] = min[idx] - bearing)
      let k = wanted[idx] - bearing
      if (mode === 'fit' && !locked.has(idx)) k = compact(k, deadband)
      k = Math.max(k, floor)
      if (adjustments.has(idx)) {
        k += adjustments.get(idx)
        if (k < floor) throw Error('kern '+keys[i]+keys[j]+' needs '+Math.ceil(floor-k)+' more units of clearance')
        locked.add(idx)
      }
      applied[idx] = k
      if (Math.min(advance[i], metricRound(advance[i])) + k <= 0)
        throw Error('Pair reverses advance ' + keys[i] + '/' + keys[j])
      if (k) changed++
      if (k > positive) positive = k
      largest = Math.max(largest, Math.abs(k))
      if (k - floor < worstSlack) {
        worstSlack = k - floor
        limiting = keys[i] + keys[j]
      }
    }
  let triple = triples ? tripleAudit(keys, advance, applied, required) : null
  const tripleRepairs = []
  // Resolve a stacked adjustment by a monotone projection. Only advances
  // grow, so previously protected pair and triple distances cannot decrease.
  if (triple?.failures) {
    for (let a = 0; a < n; a++)
      for (let b = 0; b < n; b++)
        for (let c = 0; c < n; c++) {
          const u = a * n + b,
            v = b * n + c
          const miss = Math.ceil(
            required[a * n + c] -
              Math.min(advance[b], metricRound(advance[b])) -
              applied[u] -
              applied[v] -
              1e-6,
          )
          if (miss <= 0) continue
          const budget = options.maxTripleAdjustment ?? 64
          if (locked.has(u) && locked.has(v))
            throw Error('Locked pairs conflict in ' + [keys[a], keys[b], keys[c]].join('/'))
          const du = locked.has(u) ? 0 : locked.has(v) ? miss : Math.floor(miss / 2)
          const dv = miss - du
          if (Math.max(du, dv) > budget)
            throw Error(
              'Large overhang in ' +
                [keys[a], keys[b], keys[c]].join('/') +
                ' needs ' +
                miss +
                ' units. Draw a context variant or authorize more room.',
            )
          applied[u] += du
          applied[v] += dv
          tripleRepairs.push({ keys: [keys[a], keys[b], keys[c]], du, dv })
        }
    triple = tripleAudit(keys, advance, applied, required)
    if (triple.failures) throw Error('Unresolved stacked kerning')
    changed = positive = largest = 0
    worstSlack = Infinity
    for (let i = 0; i < applied.length; i++) {
      const k = applied[i]
      if (k) changed++
      positive = Math.max(positive, k)
      largest = Math.max(largest, Math.abs(k))
      if (k - required[i] < worstSlack) {
        worstSlack = k - required[i]
        limiting = keys[Math.floor(i / n)] + keys[i % n]
      }
    }
  }
  const word = wordMeasure(m, options, positive)
  const face = family(options.name ?? source.name, {})
  const bearingMap = new Map(keys.map((k, i) => [k, sides[i]]))
  for (const k of source.keys) {
    const g = source.get(k)
    const { left, right } = bearingMap.get(k) ?? { left: 0, right: 0 }
    const ink =
      k === ' ' && options.setWordSpace && !g.layers.length
        ? new Glyph(word.advance, [], g.anchors)
        : shifted(g, left, right)
    face.glyph(k, () => ink)
  }
  for (const [a, b, v] of source.pairs)
    if (!ix.has(a) || !ix.has(b)) {
      if ((a === ' ' || b === ' ') && options.setWordSpace)
        throw Error('Review explicit space kerning before setting a new default')
      const delta = (bearingMap.get(a)?.right || 0) + (bearingMap.get(b)?.left || 0)
      if (v !== delta) face.kern(a, b, v - delta)
    }
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const k = applied[i * n + j]
      if (k) face.kern(keys[i], keys[j], k)
    }
  const end = performance.now()
  function explain(a, b) {
    if (!ix.has(a) || !ix.has(b)) throw Error('Unknown or excluded pair ' + a + '/' + b)
    const i = ix.get(a),
      j = ix.get(b),
      pos = i * n + j
    const measure = gap(a, b),
      rhythm = groups(a, b)
    const shift = sides[i].right + sides[j].left,
      amount = shift + applied[pos]
    return {
      left: a,
      right: b,
      rhythm,
      target: reference[rhythm],
      before: measure,
      frameChange: frame[i].right + frame[j].left,
      after: measure === null ? null : measure + amount,
      zone: m.zone(a, b),
      locked: pins.has(pos) || adjustments.has(pos),
      sourceFloor: Number.isFinite(min[pos]) ? min[pos] : null,
      limitingBand: safety(gs[i], gs[j])?.y,
      requested: wanted[pos],
      bearingChange: shift,
      kern: applied[pos],
      total: amount,
      adjustmentAboveFloor: Number.isFinite(min[pos]) ? amount - min[pos] : null,
    }
  }
  return {
    font: face,
    explain,
    report: {
      mode,
      minimum,
      band,
      changed,
      corrected,
      largest,
      limiting,
      word,
      triples: triple,
      tripleRepairs,
      targets: reference,
      slant: options.slant ?? 0,
      adjustedExisting,
      sides: Object.fromEntries(bearingMap),
      pairs: n * n,
      profilesReused: cache?.hits ?? 0,
      outsideZone: keys.filter((k) => !m.profiles.get(k)),
      profileMs: toArray - start,
      solveMs: end - toArray,
      ms: end - start,
    },
  }
}
