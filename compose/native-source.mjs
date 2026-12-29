// Native foundations keep their drawings as .letters rows. Custom parts
// follow those rows as replace directives, including user-defined names.
export function nativeRecipe(family, parameters, input) {
  const { name = family, version = 2, values = {}, parts = {} } = input
  if (name !== family) throw Error('Expected ' + (family === 'oldstyle' ? 'an ' : 'a ') + family + ' recipe')
  if (version !== 2) throw Error('Unsupported foundation recipe version ' + version)
  if (!parts || typeof parts !== 'object' || Array.isArray(parts)) throw Error('Expected named parts')
  for (const [key, clause] of Object.entries(parts))
    if (typeof clause !== 'string' || !clause.trim() || /[;#\r\n]/.test(clause))
      throw Error('Expected one drawing expression for ' + key)
  return {
    version,
    name,
    values: parameters(values),
    ...(Object.keys(parts).length && { parts: { ...parts } }),
  }
}

export function renderNative(generate, { values, parts = {} }) {
  const edits = Object.entries(parts).map(([id, clause]) => 'replace ' + id + ': ' + clause + '\n')
  return generate(values) + edits.join('')
}

export function sourceRows(sources) {
  return Object.values(sources)
    .join('\n')
    .split('\n')
    .filter((row) => row.trim() && !/^\s*#(?!:)/.test(row))
}

export function fillRows(name, rows, settings, lets, draw, sides) {
  const used = new Set()
  function replace(values, separator) {
    return (match, key) => {
      if (!Object.hasOwn(values, key)) return match
      used.add(key)
      return key + separator + values[key]
    }
  }
  const variable = replace(lets, '=')
  const setting = replace(settings, ' ')
  const fresh = rows.map((row) => {
    if (row.startsWith('let ')) return row.replace(/([A-Za-z]\w*)=(\S+)/g, variable)
    if (sides && row.startsWith('sides ')) return sides(row)
    if (/^[a-z]+ [^:]*$/.test(row)) return row.replace(/([a-z]+) (\S+)/g, setting)
    return draw(row)
  })
  // A renamed measurement would otherwise turn a control into a silent no-op.
  for (const key of [...Object.keys(settings), ...Object.keys(lets)])
    if (!used.has(key)) throw Error('The ' + name + ' source no longer declares ' + key)
  return fresh.join('\n') + '\n'
}
