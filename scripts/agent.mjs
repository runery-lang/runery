// Machine-readable context for a designer or model. Keep the prompt small by
// recording each active part and control once, with links to its users.
import { fields } from '../dist/validation.js'
import { checkLocks, maximumProposals, trialsFor, selectFont as choose } from './generate.mjs'

export function designBrief(font) {
  const keys = font.keys,
    values = font.values
  const parts = new Map(),
    owners = new Map(),
    controls = new Map()
  for (const [key, definition] of Object.entries(font.controls))
    controls.set(key, { ...definition, current: values[key], users: [] })
  const add = (table, key, glyph) => {
    if (!table.has(key)) table.set(key, [])
    const users = table.get(key)
    if (users.at(-1) !== glyph) users.push(glyph)
  }
  const pinned = []
  for (const key of keys) {
    const { nodes } = font.trace(key)
    if (nodes[0].owner) add(owners, nodes[0].owner, key)
    for (const node of nodes) {
      if (node.kind === 'param') controls.get(node.name).users.push(key)
      if (node.kind !== 'part') continue
      add(parts, node.name, key)
      if (node.bindings)
        pinned.push({ glyph: key, part: node.name, args: { ...node.args }, bindings: { ...node.bindings } })
    }
  }
  return {
    format: 'runery-brief/1',
    family: font.name,
    unitsPerEm: 1000,
    keys,
    controls: Object.fromEntries(controls),
    parts: Object.fromEntries(parts),
    groups: Object.fromEntries(owners),
    pinned,
  }
}

// A draft 2020-12 schema for an ordered array of independent edits. A step
// controls the sampler. Hand-authored values can lie between its grid points.
export function proposalSchema(font, options = {}) {
  fields(options, ['locked'], 'proposal schema option')
  const { locked = [] } = options,
    base = font.values
  checkLocks(base, locked)
  const properties = Object.fromEntries(
    Object.entries(font.controls).map(([key, { min, max }]) => [
      key,
      locked.includes(key)
        ? { type: 'number', const: base[key] }
        : { type: 'number', minimum: min, maximum: max, default: base[key] },
    ]),
  )
  return {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    title: font.name + ' proposals',
    description:
      'Try each patch independently in priority order. Omitted controls retain their starting values.',
    type: 'array',
    minItems: 1,
    maxItems: maximumProposals,
    items: { type: 'object', additionalProperties: false, properties },
  }
}

export function compareProposals(font, proposals, options = {}) {
  fields(options, ['policy', 'locked', 'strict'], 'comparison option')
  const { policy = {}, locked, strict = true } = options
  return trialsFor(font, policy, proposals, { locked, strict })
}

export function selectFont(destination, font, proposals, options = {}) {
  fields(options, ['policy', 'locked', 'opentype'], 'selection option')
  const { policy = {}, locked, opentype = {} } = options
  return choose(font, policy, proposals, destination, { locked, opentype })
}
