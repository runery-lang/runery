// Describe just the selected call. Use the ordinary scope and renderer so
// pins, local measurements and pen-dependent defaults are the actual ones.
import { authoredPart, editOf, expand } from './notation.mjs'
import { positional, readCall, reviseExpression } from './part-options.mjs'
import { argumentsOf, instantiate } from './piece-values.mjs'
import { construction } from './constructions.mjs'

export function partFields(id, F, { style, outline } = {}) {
  const edit = editOf('replace ' + id + ':')
  if (!edit || edit.expression) throw Error('Choose one part, such as R.leg')
  if (style && F.source.has(edit.key + '/' + style)) {
    edit.key += '/' + style
    edit.id = edit.key + '.' + edit.part
  }
  const expression = authoredPart(F.source, edit)
  const result = { id: edit.id, expression, kind: null, fields: {}, optional: [] }
  const call = readCall(expression)
  if (!call) return result
  let token
  expand(edit.key, F, {
    style,
    outline,
    memo: new Map(),
    onClause: (name, body) => {
      if (name === edit.part) token = body.split(/\s+/, 1)[0]
    },
  })
  if (!token) throw Error('No resolved drawing for ' + id)
  const { name, args, opts } = call
  result.kind = name
  if (name.startsWith('_')) {
    const source = (style && F.source.get(name + '/' + style)) ?? F.source.get(name)
    const values = token === name ? undefined : argumentsOf(token.slice(name.length + 1, -1), name)
    const { parameters, choices } = instantiate(source, F.scope ?? F.head, name, values)
    for (const [key, value] of Object.entries(parameters ?? {}))
      result.fields[key] = {
        value,
        ...(choices[key] && { choices: choices[key] }),
        ...(opts.has(key) && { source: opts.get(key) }),
      }
    return result
  }
  const info = { fields: [], optional: result.optional }
  const ink = construction(token, F.head, info)
  if (!ink) return result
  const signature = positional(name, args.length)
  const before = JSON.stringify(ink)
  for (const { name: key, value, choices, ...limits } of info.fields) {
    const source = args[signature.indexOf(key)] ?? opts.get(key)
    const changes = (v) => {
      try {
        const patch = reviseExpression(token, 'with(' + key + '=' + v + ')')
        return JSON.stringify(construction(patch, F.head)) !== before
      } catch {
        return false
      }
    }
    // A construction can read a common pen default without using it in
    // this particular form. Only offer controls that can change the ink.
    const field = { value, ...limits, ...(source !== undefined && { source }) }
    if (choices) {
      const active = choices.filter((v) => v === value || changes(v))
      if (active.length < 2) continue
      field.choices = active
    } else if (typeof value === 'number') {
      const delta = Math.max(0.005, Math.abs(value) * 0.015)
      if (![delta, -delta, 1, -1, 30].some((d) => changes(+(value + d).toFixed(7)))) continue
    } else continue
    result.fields[key] = field
  }
  return result
}
