export const measure = (label, group, initial, min, max, step, description, dependsOn, when) =>
  Object.freeze({
    label,
    group,
    default: initial,
    min,
    max,
    step,
    description,
    ...(dependsOn && { dependsOn }),
    ...(when !== undefined && { when: Array.isArray(when) ? Object.freeze(when) : when }),
  })
export const form = (label, group, choices, description, dependsOn) =>
  Object.freeze({
    label,
    group,
    default: choices[0],
    choices: Object.freeze(choices),
    description,
    ...(dependsOn && { dependsOn }),
  })

export function controlActive(field, values) {
  if (!field.dependsOn) return true
  const current = values[field.dependsOn]
  if (Array.isArray(field.when)) return field.when.includes(current)
  return field.when === undefined ? !!current : current === field.when
}

export function controlValues(name, schema, patch) {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) throw Error('Expected a control object')
  for (const k of Object.keys(patch))
    if (!Object.hasOwn(schema, k))
      throw Error('Unknown ' + name + ' control ' + k + '. Choose ' + Object.keys(schema).join(', '))
  const values = {}
  for (const [k, field] of Object.entries(schema)) {
    const v = Object.hasOwn(patch, k) ? patch[k] : field.default
    if (field.choices) {
      if (!field.choices.includes(v)) throw Error(k + ' must be ' + field.choices.join(' or '))
    } else if (!Number.isFinite(v) || v < field.min || v > field.max)
      throw Error(k + ' must be between ' + field.min + ' and ' + field.max)
    values[k] = v
  }
  return values
}
