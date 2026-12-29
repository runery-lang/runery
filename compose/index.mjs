// Runery's composition layer. Reuse ordinary JS modules and immutable
// Shapes. No alphabet, type classification or fitted outline is built in.
import {
  family,
  placeInk,
  withBearings,
  zones,
  strokeWidth,
  ribbon,
  interpolate,
  Glyph,
  Shape,
  glyph,
  oval,
  path,
  rect,
  area,
  at,
  section,
  reviewer,
  band,
  serif,
  smoothBracket,
  capped,
  graft,
  range,
} from '../dist/index.js'
import { brief, fields, choices, hint } from '../dist/validation.js'
import { ops } from '../scripts/runtime.mjs'
import { weld, tidy, lean } from './weld.mjs'
import { stem, bridge, splice, part } from './parts.mjs'
export * from './parts.mjs'
import { repairGlyph } from './finish.mjs'
export { repairGlyph }
import { crossing } from './crossing.mjs'
import {
  point,
  line,
  bow,
  cubic,
  outline,
  punch,
  profile,
  vertical,
  horizontal,
  stroke,
  extract,
  route,
  sweep,
} from './paths.mjs'
import { createSpacer } from './spacing.mjs'
import { spacingRules } from './rhythm.mjs'
export { rhythmRule, measureRhythm } from './rhythm.mjs'
import { briefFindings, groupFindings } from './findings.mjs'
export { range, ribbon }
export * from './paths.mjs'
export * from './findings.mjs'
export * from './contracts.mjs'
export { crossing } from './align.mjs'
export { diskClearance } from './clearance.mjs'
export * from './spacing.mjs'

export { ops, weld, tidy, lean }
/** Full vector review with the bundled Node geometry backend. */
export const review = (font, policy = {}) => reviewer({ ...brief(policy), ops })(font)
export const pens = Object.freeze({
  point,
  line,
  bow,
  cubic,
  zones,
  strokeWidth,
  ribbon,
  interpolate,
  withBearings,
  outline,
  punch,
  profile,
  vertical,
  horizontal,
  crossing,
  stroke,
  extract,
  route,
  sweep,
  band,
  serif,
  smoothBracket,
  capped,
  graft,
  weld,
  stem,
  bridge,
  splice,
  part,
  D: outline,
  C: punch,
  V: vertical,
  H: horizontal,
  O: oval,
  oval,
  path,
  rect,
  area,
  at,
  section,
  ops,
  Shape,
  glyph,
})
const have = (obj, k) => Object.hasOwn(obj, k)
function setEquals(a, b) {
  return a.size === b.size && [...a].every((k) => b.has(k))
}
function stable(keys) {
  const order = [...keys]
  if (!order.length || order.some((k) => !k || typeof k !== 'string') || new Set(order).size !== order.length)
    throw Error('Specify unique nonempty glyph names')
  return order
}
function tip(name, src) {
  if (typeof src !== 'function') throw Error('Expected a drawing function for ' + name)
}
const projectFields = [
  'name',
  'keys',
  'groups',
  'controls',
  'parts',
  'policy',
  'repair',
  'bearings',
  'width',
  'tracking',
  'spacing',
  'connections',
]
export function project(options) {
  choices(options, projectFields, 'project()')
  const {
    name,
    keys,
    groups,
    controls = {},
    parts = () => ({}),
    policy = {},
    repair = false,
    bearings = () => [24, 24],
    width = () => 1,
    tracking = () => 0,
    spacing,
    connections = [],
  } = options
  const all = stable(keys),
    entries = Object.entries(groups).map(([k, v]) => [k, stable(v)])
  const ownership = new Map(),
    axis = family(name, controls)
  for (const [lane, ks] of entries)
    for (const k of ks) {
      if (ownership.has(k)) throw Error('More than one owner for ' + k)
      ownership.set(k, lane)
    }
  if (!setEquals(new Set(ownership.keys()), new Set(all)))
    throw Error('Group coverage must match the requested glyphs')
  const linkSet = new Set(connections),
    bounds = new Map(),
    cached = new Map(),
    space = createSpacer()
  for (const k of linkSet) if (!ownership.has(k)) throw Error('Unknown crossing key ' + k)
  // Art modules are pure functions. Shared controls are tracked per module.
  // A local change never invalidates a group that did not read that value.
  function render(modules, values = {}, options = {}) {
    const active = new Set(Object.keys(modules))
    for (const lane of active)
      if (!have(groups, lane)) throw Error('Unknown group ' + lane + hint(lane, Object.keys(groups)))
    if (!options.partial && entries.some(([k]) => !active.has(k)))
      throw Error('Submit every group, or request partial review')
    if (!active.size) throw Error('Supply a drawing group')
    const selected = all.filter((k) => active.has(ownership.get(k)))
    const state = axis.set({ ...defaults, ...values }).values
    const requested = typeof policy === 'function' ? policy(selected, state) : policy
    const checks = { ...brief(requested), required: selected }
    // An independent group may be checked against a family-wide policy.
    // Exclude other known groups, but still flag typos in the full repertoire.
    if (options.partial && checks.expect !== undefined) {
      const source = checks.expect
      const partial = (table) => {
        fields(table, all, 'expectation glyph')
        return Object.fromEntries(selected.filter((key) => have(table, key)).map((key) => [key, table[key]]))
      }
      checks.expect = typeof source === 'function' ? () => partial(source()) : partial(source)
    }
    const expectations = typeof checks.expect === 'function' ? checks.expect() : (checks.expect ?? {})
    const staged = new Map(),
      usedBy = new Map(),
      inverse = new Map(),
      locked = new Set(),
      linked = new Set(linkSet),
      smoothed = new Set(),
      drawn = [],
      reused = []
    for (const [lane, members] of entries) {
      if (!active.has(lane)) continue
      const unit = modules[lane]
      tip(lane, unit)
      const saved = cached.get(lane)
      const signature = options.revisions?.[lane] ?? unit
      let batch
      if (
        saved &&
        saved.identity === unit &&
        saved.revision === signature &&
        [...saved.used].every((k) => saved.state[k] === state[k])
      ) {
        batch = saved
        reused.push(lane)
      } else {
        drawn.push(lane)
        const used = new Set()
        const p = new Proxy(state, {
          get(o, k) {
            if (typeof k === 'string') {
              if (!have(o, k)) throw Error('Unknown control ' + k + hint(k, Object.keys(o)))
              used.add(k)
            }
            return o[k]
          },
          getOwnPropertyDescriptor(o, k) {
            if (have(o, k)) used.add(k)
            return Object.getOwnPropertyDescriptor(o, k)
          },
        })
        const locals = parts(Object.freeze({ ...pens, p }), lane)
        const own = (k) => {
          if (ownership.get(k) !== lane) throw Error('Wrong owner ' + lane + ' / ' + k)
        }
        const protectedKeys = new Set(),
          connected = new Set(),
          smoothKeys = new Set(),
          ink = new Map(),
          origins = new Map()
        function G(k, shape, left, right) {
          own(k)
          if (ink.has(k)) throw Error('Duplicate drawing ' + k)
          if (shape instanceof Glyph) {
            if (left !== undefined || right !== undefined) throw Error('A Glyph already specifies its metrics')
            ink.set(k, shape)
            return
          }
          const layers = [shape].flat()
          if (!layers.length || layers.some((s) => !(s instanceof Shape)))
            throw Error(k + ' needs closed outline layers')
          const [l, r] = bearings(k, p),
            scale = width(p, k),
            track = tracking(p, k)
          const L = left ?? l,
            R = right ?? left ?? r ?? l
          const placed = placeInk(layers, [L, R], scale, track)
          origins.set(k, { scale, shift: placed.shift })
          ink.set(k, placed.glyph)
        }
        const mark = (set, keys) => {
          for (const k of keys) {
            own(k)
            set.add(k)
          }
        }
        const result = unit(
          Object.freeze({
            ...pens,
            ...locals,
            p,
            G,
            letter: G,
            lock: (keys) => mark(protectedKeys, keys),
            link: (keys) => mark(connected, keys),
            smooth: (keys) => mark(smoothKeys, keys),
          }),
        )
        if (result?.then) throw Error('Drawing modules must be synchronous')
        if (ink.size !== members.length) throw Error('Missing ' + members.filter((k) => !ink.has(k)).join(' '))
        batch = {
          ink,
          origins,
          locked: protectedKeys,
          linked: connected,
          smoothed: smoothKeys,
          used,
          state,
          identity: unit,
          revision: signature,
        }
        cached.set(lane, batch)
      }
      usedBy.set(lane, new Set(batch.used))
      for (const [k, o] of batch.origins) inverse.set(k, o)
      for (const [k, g] of batch.ink) staged.set(k, g)
      for (const k of batch.locked) locked.add(k)
      for (const k of batch.linked) linked.add(k)
      for (const k of batch.smoothed) smoothed.add(k)
    }
    const repairs = [],
      attempts = [],
      cost = { ms: 0, tests: 0, fixed: 0, unfixed: 0, stopped: {}, slowest: [] },
      input = family(name, {})
    for (const key of selected) {
      const g = staged.get(key),
        expect = have(expectations, key) ? expectations[key] : undefined,
        allow = repair && !locked.has(key)
      const stamp = JSON.stringify([allow, linked.has(key), smoothed.has(key), expect])
      const prior = bounds.get(key),
        began = performance.now()
      const outcome =
        prior?.input === g && prior.stamp === stamp
          ? prior.result
          : allow
            ? repairGlyph(key, g, { expect, link: linked.has(key), smooth: smoothed.has(key) })
            : { glyph: g }
      bounds.set(key, { input: g, stamp, result: outcome })
      if (outcome.record) {
        const { accepted, tests, stopped } = outcome.record,
          ms = performance.now() - began
        ;(accepted ? repairs : attempts).push(outcome.record)
        cost[accepted ? 'fixed' : 'unfixed']++
        cost.ms += ms
        cost.tests += tests
        if (stopped) cost.stopped[stopped] = (cost.stopped[stopped] ?? 0) + 1
        cost.slowest.push({ key, ms: Math.round(ms), tests, accepted })
      }
      input.glyph(key, () => outcome.glyph)
    }
    cost.ms = Math.round(cost.ms)
    cost.slowest = cost.slowest.sort((a, b) => b.ms - a.ms).slice(0, 5)
    let font = input,
      explain,
      summary = { preserved: true }
    if (spacing && !options.unspaced) {
      const settings = typeof spacing === 'function' ? spacing(state, selected) : spacing
      if (settings) {
        if (checks.connections && settings.mode !== 'preserve') {
          const joined = new Set()
          for (const c of checks.connections()) for (const k of [...c.left, ...c.right]) joined.add(k)
          for (const k of joined)
            if (selected.includes(k) && (settings.only?.(k, input.get(k)) ?? true))
              throw Error(
                'Connected key ' +
                  k +
                  ' needs preserved spacing. Use mode preserve or exclude connected keys with only().',
              )
        }
        const out = space(input, { ops, ...settings })
        font = out.font
        checks.rules = [...(checks.rules ?? []), ...spacingRules(settings)]
        summary = out.report
        explain = out.explain
      }
    }
    // Resolve translated findings into the coordinates actually written by
    // the designer. Pairs and manually positioned glyphs remain in font units.
    const sourcePoint = (k, pt) => {
      if (!pt || !ownership.has(k)) return pt
      const { scale, shift } = inverse.get(k) ?? { scale: 1, shift: 0 }
      return [(pt[0] - (summary.sides?.[k]?.left ?? 0)) / scale - shift, pt[1]]
    }
    function review() {
      const r = reviewer({ ...checks, ops, strict: true })(font)
      const report = { ...r, findings: r.findings.map((f) => ({ ...f, owner: ownership.get(f.key) ?? null })) }
      const opts = { font, mapPoint: sourcePoint }
      return { ...report, groups: groupFindings(report, opts), brief: briefFindings(report, opts) }
    }
    return {
      font,
      policy: checks,
      review,
      explain,
      input,
      repairs,
      attempts,
      repair: cost,
      spacing: summary,
      drawn,
      reused,
      values: state,
      sourcePoint,
      users: (key) => entries.filter(([lane]) => usedBy.get(lane)?.has(key)).map(([lane]) => lane),
    }
  }
  const defaults = axis.values
  return Object.freeze({
    render,
    defaults,
    keys: Object.freeze(all),
    owner: (k) => ownership.get(k),
    clear: () => {
      bounds.clear()
      cached.clear()
      space.clear()
    },
  })
}
