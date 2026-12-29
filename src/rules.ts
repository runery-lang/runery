import { fields, coordinate } from './validation.js'
import type { Family, Glyph, Schema } from './family.js'
import { finite, type Bounds, type Point, type Shape } from './geometry.js'
import { area, type Operations } from './boolean.js'
import { finding, type Finding, round, mix } from './metrics.js'
import { strokeProfile, type Profile, type StrokeSample } from './profile.js'

export type Target = number | readonly [minimum: number, maximum: number]
export type RuleOptions = {
  tolerance?: number
  severity?: 'warning' | 'error'
  at?: Point
  detail?: string
}
export type Observation = {
  key: string
  rule: string
  actual: number | null
  min: number
  max: number
  pass: boolean
  /** A measured perpendicular, or null if the requested stroke did not arrive. */
  section?: StrokeSample | null
}
export type Drawing = {
  glyph: Glyph
  outline: Shape | null
  advance: number
  ink: number
  bounds?: Bounds
  leftBearing?: number
  rightBearing?: number
}
export type RuleContext = {
  keys: readonly string[]
  get: (key: string) => Drawing
  pair: (left: string, right: string) => number
  /** Measure repeated normal widths, optionally along a changing target. */
  stroke: (
    key: string,
    rule: string,
    guide: Profile,
    target: Target | ((t: number) => Target),
    options?: Omit<RuleOptions, 'at'>,
  ) => boolean
  check: (
    key: string,
    rule: string,
    actual: number | undefined,
    target: Target,
    options?: RuleOptions,
  ) => boolean
}
export type DesignRule = (context: RuleContext) => void
/** Apply a brief to source and compiled ink using exactly the same functions.
 * A missing or non-finite observation always fails, never compares as NaN. */
export function testBrief<S extends Schema>(
  face: Family<S>,
  ops: Operations,
  required: readonly string[],
  rules: readonly DesignRule[],
) {
  const issues: (Finding & { key: string })[] = [],
    observations: Observation[] = []
  const keys = Object.freeze(face.keys)
  for (const key of required) {
    if (!keys.includes(key))
      issues.push({
        key,
        ...finding('missing_glyph', [0, 0], 0, 'The brief requires this glyph.', {}, 'error'),
      })
  }
  if (!keys.length)
    issues.push({ key: '', ...finding('empty_family', [0, 0], 0, 'Define at least one glyph.', {}, 'error') })
  if (issues.length || !rules.length) return { issues, observations }
  const cache = new Map<string, Drawing>()
  const get = (key: string) => {
    let v = cache.get(key)
    if (!v) {
      const glyph = face.get(key),
        outline = ops.outline(glyph),
        bounds = outline?.bounds
      const ink = outline?.contours.reduce((a, c) => a + area(c), 0) ?? 0
      v = Object.freeze({
        glyph,
        outline,
        advance: glyph.advance,
        bounds,
        ink,
        leftBearing: bounds?.left,
        rightBearing: bounds ? glyph.advance - bounds.right : undefined,
      })
      cache.set(key, v)
    }
    return v
  }
  function validateOptions(options: RuleOptions) {
    fields(options, ['tolerance', 'severity', 'at', 'detail'], 'rule option')
    if (options.severity !== undefined && options.severity !== 'warning' && options.severity !== 'error')
      throw Error('Use error or warning for severity')
    if (options.at !== undefined) coordinate(options.at, 'rule position')
    if (options.detail !== undefined && typeof options.detail !== 'string')
      throw Error('Use text for a rule detail')
  }
  function observe(key: string, rule: string, actual: number | undefined, target: Target, padding = 0) {
    if (typeof target !== 'number' && (!Array.isArray(target) || target.length !== 2))
      throw Error('Expected a number or ordered [minimum, maximum] target for ' + rule)
    if (typeof rule !== 'string' || typeof key !== 'string' || !rule || !key)
      throw Error('A measurement needs a glyph and a rule name')
    const [lo, hi] = typeof target === 'number' ? [target, target] : target
    const pad = finite(padding, 'tolerance')
    const min = finite(finite(lo) - pad),
      max = finite(finite(hi) + pad)
    if (pad < 0 || lo > hi) throw Error('Expected an ordered interval and a nonnegative tolerance for ' + rule)
    const value = actual !== undefined && Number.isFinite(actual) ? actual : null
    const pass = value !== null && value >= min && value <= max
    const row: Observation = { key, rule, actual: value, min, max, pass }
    observations.push(row)
    return row
  }
  function fail(row: Observation, options: RuleOptions) {
    const { key, rule, min, max, actual: value } = row
    const point = options.at ?? (keys.includes(key) ? get(key).outline?.start : undefined) ?? [0, 0]
    const detail =
      options.detail ??
      'Expected ' +
        round(min, 4) +
        ' to ' +
        round(max, 4) +
        ', measured ' +
        (value === null ? 'nothing' : round(value, 4)) +
        '.'
    issues.push({
      key,
      ...finding(rule, point, 0, detail, { actual: value, min, max }, options.severity ?? 'error'),
    })
  }
  const context: RuleContext = {
    keys,
    get,
    pair: (a, b) => face.pair(a, b),
    check(key, rule, actual, target, options = {}) {
      validateOptions(options)
      const row = observe(key, rule, actual, target, options.tolerance)
      if (!row.pass) fail(row, options)
      return row.pass
    },
    stroke(key, rule, guide, target, options = {}) {
      validateOptions(options)
      const samples = strokeProfile(get(key).outline, guide)
      // Keep every station as evidence. Flag only the worst to avoid a
      // dozen duplicate messages about one incorrectly weighted stroke.
      let worst: Observation | undefined,
        where: Point | undefined,
        error = 0
      for (const [i, s] of samples.entries()) {
        const t = i / (samples.length - 1)
        const row = observe(
          key,
          rule,
          s?.width,
          typeof target === 'function' ? target(t) : target,
          options.tolerance,
        )
        row.section = s
        const d = row.actual === null ? Infinity : Math.max(row.min - row.actual, row.actual - row.max)
        if (d > error) {
          worst = row
          where = s?.at ?? mix(guide.from, guide.to, t)
          error = d
        }
      }
      if (worst) fail(worst, { ...options, at: where })
      return !worst
    },
  }
  for (const rule of rules) {
    const start = observations.length
    const result: unknown = rule(context)
    if (result === false && observations.slice(start).every((row) => row.pass))
      throw Error(
        'A rule returned false without a failed measurement. Report the failure with check() or stroke().',
      )
    if (typeof (result as Promise<unknown>)?.then === 'function')
      throw Error('Design checks must run synchronously')
  }
  return { issues, observations }
}
