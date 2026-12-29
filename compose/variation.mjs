// Studio and the CLI use the same seeded choices and the same optical
// checks. Only the seed, recipe, locks and exploration mode affect a result.
import { controlActive } from './foundation-controls.mjs'
export { controlActive }
import { directions } from './directions.mjs'
import { createLetterSession } from './letters.mjs'
import { bases } from './latin.mjs'
import { reviewFoundation } from './base-review.mjs'
import { inspectKeys } from './inspect-keys.mjs'

function generator(seed) {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let x = Math.imul(state ^ (state >>> 15), state | 1)
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61)
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296
  }
}

function onGrid({ min, max, step }, value) {
  return Math.max(min, Math.min(max, +(min + Math.round((value - min) / step) * step).toFixed(6)))
}

const main = new Set([
  'width',
  'weight',
  'stem',
  'xHeight',
  'capHeight',
  'ascender',
  'descender',
  'slant',
  'hair',
  'contrast',
  'serif',
])
// Try changes that leave most of the alphabet reusable before going back
// to a named direction. Every proposal still passes the same drawing checks.
const local = new Set([
  'aForm',
  'gForm',
  'gLift',
  'gExit',
  'hookLift',
  'hookCut',
  'hookEnd',
  'rWidth',
  'rJoin',
  'rDrop',
  'rEnd',
  'vWidth',
  'vWeight',
  'yExit',
  'yLift',
  'uForm',
  'legForm',
  'yForm',
  'legLength',
  'tailForm',
  'tailLength',
  'gSpur',
  'dotScale',
  'dotLift',
  'dotForm',
  'zeroForm',
  'fourForm',
  'sevenBar',
  'ascender',
  'descender',
  'spacing',
  'wordSpace',
  'mVertex',
  'forkHeight',
])
function* proposals(fields, input, { mode = 'randomize', seed = 1, locks = [] }) {
  const { name, values } = input
  if (!['randomize', 'vary'].includes(mode)) throw Error('Choose randomize or vary')
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff)
    throw Error('Use a whole-number seed from 0 to 4294967295')
  if (typeof locks === 'string' || !locks?.[Symbol.iterator]) throw Error('List the control names to lock')
  const held = new Set(locks)
  for (const key of held) if (!Object.hasOwn(fields, key)) throw Error('Unknown ' + name + ' lock ' + key)
  const study = directions[name]
  // Keep neighboring seeds stylistically far apart. Rotate each new
  // group so seeds ten apart also start from different silhouettes.
  const block = Math.floor(Math.max(seed - 1, 0) / study.length)
  const pick = (seed + study.length - 1 + block * 3) % study.length
  const random = generator(seed)
  const small = mode === 'vary'
  const sans = name === 'geometric'
  const rows = Object.entries(fields)
  const available = rows.filter(
    ([key, f]) =>
      !held.has(key) &&
      (!small || (!f.choices && controlActive(f, values) && (key !== 'serif' || values.serif))),
  )
  if (!available.length)
    throw Error(
      small ? 'Unlock an active numeric control to vary this design.' : 'Unlock a control before randomizing.',
    )
  function candidate(center, amount, limit) {
    const p = { ...center }
    for (const [key, f] of rows) {
      if (held.has(key)) {
        p[key] = values[key]
        continue
      }
      if (!amount || (limit && !limit.has(key))) continue
      if (f.choices) {
        // Substitution is an explicit construction change. A local Vary
        // keeps it, including the number of storeys and the serif profile.
        if (!small && random() < amount * 0.56) p[key] = f.choices[Math.floor(random() * f.choices.length)]
        continue
      }
      if (key === 'serif' && !center.serif) continue
      if (small && !controlActive(f, center)) continue
      const broad = main.has(key)
      const scale = small ? 0.072 : broad ? 0.126 : 0.27
      const delta = (2 * random() - 1) * scale * amount * (f.max - f.min)
      p[key] = onGrid(f, center[key] + delta)
    }
    if (sans) {
      if (!held.has('serif') && (p.serif || (small && values.serif) || (held.has('cup') && p.cup)))
        p.serif = Math.max(p.serif, small ? 1 : 28)
      if (!p.serif) p.cup = 0
    }
    return { ...input, values: p }
  }
  if (small) {
    for (const amount of [1, 1, 0.7, 0.5]) yield candidate(values, amount)
    yield candidate(values, 1, local)
    yield candidate(values, 0.2)
    // On a coarse grid the whole jitter can round back to the same value.
    // Try an adjacent setting, without unpinning a lock or swapping a form.
    const first = Math.floor(random() * available.length)
    for (let j = 0; j < available.length; j++) {
      const [key, f] = available[(first + j) % available.length]
      const sign = random() < 0.5 ? -1 : 1
      for (const direction of [sign, -sign]) {
        const changed = onGrid(f, values[key] + direction * f.step)
        if (changed === values[key] || (key === 'serif' && !changed)) continue
        yield { ...input, values: { ...values, [key]: changed } }
      }
    }
    return
  }
  for (let i = 0; i < 3; i++) {
    const [, settings] = study[(pick + i * 3) % study.length]
    const center = Object.fromEntries(rows.map(([key, f]) => [key, settings[key] ?? f.default]))
    for (const amount of i ? [0.75] : [1, 0.68, 0.42]) yield candidate(center, amount)
    yield candidate(center, 1, local)
    yield candidate(
      center,
      0.55,
      new Set(['spacing', 'wordSpace', 'dotScale', 'ascender', 'descender', 'tailLength', 'legLength']),
    )
    yield candidate(center, 0)
  }
}

export async function selectVariation(fields, input, options, render) {
  const tried = new Set([JSON.stringify(input.values)])
  const draw = createLetterSession()
  let reason
  for (const next of proposals(fields, input, options)) {
    const id = JSON.stringify(next.values)
    if (tried.has(id)) continue
    tried.add(id)
    let source
    try {
      source = await render(next)
    } catch (e) {
      if (!e.message.startsWith('Missing named part')) throw e
      reason = e.message
      continue
    }
    const draft = draw(source, { cache: false, unspaced: true })
    const missing = draft.missing(bases)
    if (draft.errors.length || missing.length) {
      reason = draft.errors[0] ?? 'Missing ' + missing.join(' ')
      continue
    }
    const anatomy = reviewFoundation(input.name, draft, next.values)
    const hit = anatomy.findings[0] ?? inspectKeys(draft, draft.keys).find((f) => f.severity !== 'note')
    if (!hit) return { recipe: next, source }
    reason = hit.key + ' ' + hit.rule
  }
  if (!reason) throw Error('No distinct variation. Unlock an active control or change the seed.')
  throw Error('No clean variation found for this seed and these locks. Last finding was ' + reason)
}
