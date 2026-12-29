import { accents, western, vocabulary, decorate, undot } from './latin.mjs'
import { signs, signInputs } from './signs.mjs'

export function latinTheme(H) {
  return {
    cap: H.cap,
    x: H.x,
    stem: H.thick,
    hair: H.thin,
    slant: Math.tan((H.slant * Math.PI) / 180),
    mark: H.marks ?? (H.ends === 'round' ? 'round' : 'soft'),
    word: H.space ?? Math.round(0.47 * H.x),
    ...(H.bar && { bar: H.bar }),
    ...(H.dot && { dot: H.dot }),
  }
}

export function proofInputs(keys) {
  const inputs = new Set(keys)
  for (const k of keys)
    for (const base of accents.get(k)?.[0] ?? signInputs(k)) inputs.add(base)
  return inputs
}

// Temporary proof ink only. Final character generation fits, repairs and
// checks the signs together with the rest of the design.
export function addProofSigns({ settings, raw }, keys) {
  const missing = new Set([...keys].filter((k) => western.includes(k) && !raw.keys.includes(k)))
  if (!missing.size) return
  const kit = vocabulary(latinTheme(settings))
  let drawn
  for (const key of missing) {
    const base = accents.get(key)?.[0]
    if (base) {
      const letter = raw.get(base)
      raw.glyph(key, () => decorate(key, base === 'i' ? undot(letter) : letter, kit))
    } else {
      drawn ??= signs(raw, kit, {}, true, missing)
      if (drawn.has(key)) raw.glyph(key, () => drawn.get(key))
    }
  }
}
