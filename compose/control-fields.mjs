import { controlValues } from './foundation-controls.mjs'

export function validateFields(fields) {
  for (const [key, spec] of Object.entries(fields)) {
    if (spec.choices) {
      if (
        !Array.isArray(spec.choices) ||
        !spec.choices.length ||
        !spec.choices.includes(spec.default) ||
        spec.choices.some((v) => typeof v !== typeof spec.default) ||
        (spec.labels && spec.labels.length !== spec.choices.length)
      )
        throw Error('Invalid choices for ' + key)
    } else if (
      ![spec.min, spec.max, spec.step ?? 1].every(Number.isFinite) ||
      spec.min > spec.max ||
      (spec.step ?? 1) <= 0
    )
      throw Error('Give ' + key + ' finite min, max and positive step.')
    if (spec.dependsOn && !Object.hasOwn(fields, spec.dependsOn))
      throw Error('Unknown dependency ' + spec.dependsOn)
    if (
      spec.pair &&
      (!Object.hasOwn(fields, spec.pair) || fields[spec.pair].choices || spec.choices || spec.pair === key)
    )
      throw Error('Pair ' + key + ' with another numeric control.')
  }
  controlValues('Studio', fields, {})
  return fields
}

// Metadata lives beside a real measurement. Older readers still draw the same defaults.
export function controlFields(text, inputs) {
  const fields = Object.create(null)
  for (const line of text.split('\n')) {
    if (!/^\s*# @control\b/.test(line)) continue
    const match = line.match(/^\s*# @control\s+(\w+)\s+(\{.*\})\s*$/)
    if (!match) throw Error('Use # @control name {"min":0,"max":100}')
    const [, key, json] = match
    if (!Object.hasOwn(inputs, key) || !Number.isFinite(Number(inputs[key])))
      throw Error('Bind ' + key + ' to a numeric let before exposing it.')
    if (Object.hasOwn(fields, key)) throw Error('Duplicate control ' + key)
    fields[key] = { ...JSON.parse(json), default: Number(inputs[key]) }
  }
  return validateFields(fields)
}
