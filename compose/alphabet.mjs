// Optional Node toolkit. The drawing entry point stays independent of
// PathKit, the repertoire and the spacing engine.
import { Family, Glyph, Shape, reviewer } from '../dist/index.js'
import { ops } from '../scripts/runtime.mjs'
import { brief, fields } from '../dist/validation.js'
import { accents as source, bases, western, blanks, vocabulary, decorate, unclutter } from './latin.mjs'
import { signs } from './signs.mjs'
import { completeLatin as fit } from './western.mjs'

export { bases, western }
// Keep the public index independent of the tables read by the builder.
export const accents = new Map([...source].map(([key, pair]) => [key, Object.freeze([...pair])]))
export function baseLetter(key) {
  return unclutter(key)
}

function metrics(theme) {
  fields(
    theme,
    ['cap', 'x', 'stem', 'hair', 'slant', 'mark', 'word', 'bar', 'dot', 'symbolStem'],
    'Latin theme',
  )
  return vocabulary(theme)
}

function placement(key, value) {
  if (!source.has(key)) throw Error('No diacritic recipe for ' + key)
  fields(value, ['anchor', 'overlap', 'shift', 'raise', 'custom'], 'accent placement for ' + key)
  if (value.anchor !== undefined && (typeof value.anchor !== 'string' || !value.anchor.trim()))
    throw Error('Name a glyph anchor for ' + key)
  if (value.overlap !== undefined) {
    if (value.anchor !== undefined) throw Error('Choose either an anchor or overlap for ' + key)
    if (
      !['\u0327', '\u0328'].includes(source.get(key)[1]) ||
      !Number.isFinite(value.overlap) ||
      value.overlap <= 0
    )
      throw Error('Use a positive overlap for a cedilla or ogonek on ' + key)
  }
  for (const name of ['shift', 'raise'])
    if (value[name] !== undefined && !Number.isFinite(value[name]))
      throw Error('Expected a finite ' + name + ' for ' + key)
  const { custom } = value
  if (custom !== undefined) {
    const parts = Array.isArray(custom) ? custom : [custom]
    if (
      !parts.length ||
      parts.some((s) => !(s instanceof Shape) || !s.contours.length || s.contours.some((c) => !c.closed))
    )
      throw Error('Supply closed mark shapes for ' + key)
  }
}

function needFamily(core) {
  if (!(core instanceof Family)) throw Error('Pass a Runery family of base letters')
}

// Assemble a single letter or a set of signs without taking over a script's
// own placement and entry/exit rules.
export function latinMarks(theme) {
  const kit = metrics(theme)
  return {
    metrics: Object.freeze({ bar: kit.bar, dot: kit.d, symbolStem: kit.weight }),
    decorate(key, base, options = {}) {
      placement(key, options)
      if (!(base instanceof Glyph) || !base.layers.length) throw Error('Supply a visible base glyph for ' + key)
      return decorate(key, base, kit, options)
    },
    signs(core, options = {}) {
      needFamily(core)
      fields(options, ['dotlessI', 'along'], 'signs')
      const { dotlessI, along = false } = options
      if (typeof along !== 'boolean') throw Error('Expected a boolean for along')
      if (dotlessI !== undefined && (!(dotlessI instanceof Glyph) || !dotlessI.layers.length))
        throw Error('Supply a visible dotless i')
      return signs(core, kit, dotlessI ? { ı: dotlessI } : {}, along)
    },
  }
}

// The single-pass fitter is for separated faces. A cursive face can use
// latinMarks directly and keep its own joins, advances and pair checks.
export function completeLatin(core, theme, options = {}) {
  needFamily(core)
  fields(
    options,
    ['overrides', 'supplements', 'placement', 'policy', 'spacing', 'allowance', 'fixedPitch'],
    'Latin completion',
  )
  const { spacing = {}, allowance = 110, policy = {}, fixedPitch } = options
  fields(
    spacing,
    [
      'mode',
      'minimum',
      'targets',
      'models',
      'exceptions',
      'deadband',
      'bearingFrame',
      'fixedSides',
      'blend',
      'band',
      'maxTripleAdjustment',
      'slope',
      'rim',
      'depth',
      'step',
      'rhythm',
      'xHeight',
      'capHeight',
      'slant',
    ],
    'Latin spacing',
  )
  brief(policy)
  fields(
    policy,
    ['required', 'expect', 'rules', 'strict', 'deep', 'notes', 'block', 'advisory', 'separated', 'connections', 'intended'],
    'Latin policy',
  )
  if (policy.connections !== undefined || (policy.separated !== undefined && policy.separated !== true))
    throw Error('Use latinMarks for joining scripts. completeLatin spaces separate letters.')
  if (fixedPitch !== undefined) {
    if (!Number.isInteger(fixedPitch) || fixedPitch < 1 || fixedPitch > 3000)
      throw Error('Use an integer fixedPitch from 1 to 3000')
    if (fixedPitch <= (spacing.minimum ?? 8) + 4) throw Error('Leave room for ink inside the fixed cell')
    if (Object.keys(spacing).some((k) => k !== 'minimum'))
      throw Error('Only spacing.minimum applies to fixedPitch')
    if (core.pairs.some(([, , amount]) => amount !== 0)) throw Error('Remove pair adjustments for fixedPitch')
  }
  if (spacing.mode !== undefined && spacing.mode !== 'fit') throw Error('completeLatin uses fit mode')
  if (!Number.isFinite(allowance) || allowance < 0) throw Error('Expected a nonnegative correction allowance')
  if (spacing.targets !== undefined) fields(spacing.targets, ['ll', 'lC', 'Cl', 'CC'], 'Latin spacing targets')
  for (const name of ['overrides', 'supplements', 'placement']) {
    const data = options[name]
    if (data !== undefined && (!data || ![Object.prototype, null].includes(Object.getPrototypeOf(data))))
      throw Error('Expected a record of ' + name)
  }
  for (const [k, p] of Object.entries(options.placement ?? {})) {
    placement(k, p)
    if (Object.hasOwn(options.overrides ?? {}, k))
      throw Error('Choose either placement or a complete override for ' + k)
  }
  const kit = metrics(theme)
  const required = new Set([...western, ...Object.keys(options.supplements ?? {})])
  // Freeze the policy inputs for this instance. A generator or callback may
  // only be usable once. Validate before entering the full spacing pass.
  if (policy.required !== undefined && typeof policy.required?.[Symbol.iterator] !== 'function')
    throw Error('Use a string or iterable for required glyphs')
  const keys = [...(policy.required ?? [])]
  const expect = typeof policy.expect === 'function' ? policy.expect() : policy.expect
  if (policy.expect !== undefined) fields(expect, [...required], 'Latin expectations')
  const snapshot = { ...policy, required: keys, expect }
  reviewer({ ...snapshot, ops })
  for (const k of keys) if (!required.has(k)) throw Error('Required glyph missing from Latin set: ' + k)
  const additions = core.keys.filter((k) => k.length !== 1 || !(bases + blanks).includes(k))
  if (additions.length)
    throw Error('Move extra drawings into overrides or supplements: ' + additions.join(', '))
  return fit(core, theme, { ...options, policy: snapshot }, kit)
}
