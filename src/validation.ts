function steps(a: string, b: string) {
  // Two swapped letters count as one slip.
  let before: number[] = [],
    row = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const next = [i]
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
        next[j] = Math.min(next[j], before[j - 2] + 1)
    }
    before = row
    row = next
  }
  return row[b.length]
}
/** The known word closest to a mistyped one, if any is close enough. */
export function closest(word: string, known: Iterable<string>) {
  let best: string | undefined,
    score = Math.max(1, Math.floor(word.length / 3)) + 1
  for (const k of known) {
    const d = steps(word.toLowerCase(), k.toLowerCase())
    if (d < score) {
      best = k
      score = d
    }
  }
  return best
}
/** ", did you mean `top`?" or an empty string. */
export function hint(word: unknown, known: Iterable<string>) {
  const k = closest(String(word), known)
  return k ? ', did you mean `' + k + '`?' : ''
}

// Data authored in JavaScript gets the same feedback as a misspelled typed field.
// Unknown keys are rejected before the first measurement, even on a passing shape.
export function fields(input: unknown, names: readonly string[], label: string) {
  if (!input || typeof input !== 'object' || ![Object.prototype, null].includes(Object.getPrototypeOf(input)))
    throw Error('Expected a plain object for ' + label)
  for (const k of Object.keys(input))
    if (!names.includes(k))
      throw Error(
        'Unknown ' + label + ' field "' + k + '"' + (hint(k, names) || '.') + ' Available: ' + names.join(', '),
      )
}
/** The same check for the optional last argument of a drawing function. */
export function choices(input: unknown, names: readonly string[], label: string) {
  if (input === undefined) return
  if (!input || typeof input !== 'object') throw Error('Expected options for ' + label)
  for (const k of Object.keys(input))
    if (!names.includes(k))
      throw Error(
        'unknown option `' + k + '` for ' + label + (hint(k, names) || '. It takes ' + names.join(', ')),
      )
}
export function coordinate(value: unknown, label: string) {
  if (!Array.isArray(value) || value.length !== 2 || !Number.isFinite(value[0]) || !Number.isFinite(value[1]))
    throw Error('Use two finite coordinates for ' + label)
}

export function brief<T>(value: T): T {
  if (!value || typeof value !== 'object' || ![Object.prototype, null].includes(Object.getPrototypeOf(value)))
    throw Error('Expected a policy object. Apply contracts(options)(font.keys) before passing it as a policy.')
  if ('strict' in value && value.strict !== undefined && typeof value.strict !== 'boolean')
    throw Error('Expected a boolean for strict')
  return value
}
