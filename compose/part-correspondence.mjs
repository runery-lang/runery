// Compare adjacent samples from one construction, in the order supplied.
// This is a drawing diagnostic. It does not interpolate or compile a font.
import { area } from '../dist/index.js'
import { align } from '../scripts/variable-plan.mjs'
import { letters, outline } from './letters.mjs'
import { readCall } from './part-options.mjs'
import { instantiate } from './piece-values.mjs'

// Two different forms (e.g. square and diamond) can have identical line
// counts. Retain the named choices on the calls as well as their geometry.
// Never compare substituted lengths, path coordinates or a whole source row.
function choices(L, row, style) {
  const list = new Map()
  const { source, head, scope } = L.source
  const body = (k) => (style && source.get(k + '/' + style)) ?? source.get(k)
  for (const key of [row.key, ...row.inputs]) {
    const src = body(key)
    if (!src) continue
    for (const [i, clause] of src.split(';').entries()) {
      const [, name, text] = clause.trim().match(/^(?:([A-Za-z]\w*)\s*=\s*)?(.*)$/)
      const expression = text.replace(/^cut\s+/, '')
      const call = readCall(expression)
      const kind = call?.name ?? (/^path\s/.test(expression) ? 'path' : undefined)
      if (!kind) continue
      const owner = name ? key + '.' + name : key
      // Ignore unrelated sibling clauses when the borrower asks for just one part.
      if (key !== row.key && name && !row.from.includes(owner) && !row.inputs.includes(kind)) continue
      const id = name ? owner : key + '#' + (i + 1)
      const add = (field, value) =>
        list.set(id + ':' + field, { owner, part: name, clause: i + 1, field, value })
      add('construction', kind)
      if (!call) continue
      const child = call.name.startsWith('_') && body(call.name)
      if (child && child.includes('|')) {
        const { choices, parameters } = instantiate(child, scope ?? head, call.name)
        for (const field in choices) add(field, parameters[field])
      }
      for (const [field, value] of call.opts) if (/^[A-Za-z]\w*$/.test(value)) add(field, value)
    }
  }
  return list
}

function snapshot({ source, values }, only, style) {
  if (typeof source !== 'string' && values !== undefined)
    throw Error('Supply overrides with notation text. A letters() result is already drawn.')
  // Ensure even malformed one-line input is treated as text, never a filename.
  const L =
    typeof source === 'string'
      ? letters(source + '\n', { only, style, values, cache: false, unspaced: true })
      : source
  if (!L?.layers || !L?.links) throw Error('Expected .letters text or a letters() drawing')
  if (L.errors.length) throw Error(L.errors.join('\n'))
  const rows = new Map()
  for (const row of L.links().rows) {
    if (only && !only.includes(row.key)) continue
    const layers = new Map()
    const repeats = new Map()
    for (const [index, layer] of L.layers(row.key).entries()) {
      // A linked "body" may have several owners or repeat one of them.
      const { name: part, from: owner = row.key, cut } = layer
      const name = JSON.stringify([part, owner])
      const copy = repeats.get(name) ?? 0
      repeats.set(name, copy + 1)
      layers.set(name + copy, { part, owner, index, cut, shape: outline(layer.path) })
    }
    const glyph = L.raw.get(row.key)
    rows.set(row.key, { layers, calls: choices(L, row, style), ink: glyph.layers[0] })
  }
  const foundation = L.source.foundation
  const design = { foundation: foundation?.name }
  for (const [key, value] of Object.entries(foundation?.values ?? {}))
    if (typeof value === 'string') design[key] = value
  return { rows, design }
}

function compareShape(before, after, where, report, broken = false) {
  const ink = where.stage === 'ink'
  const { error, changes } = align(before, after)
  const note = (info) => report.notes.push({ ...where, ...info })
  const fail = (info) => report.findings.push({ ...where, ...info })
  if (!error) {
    if (broken) return
    for (const { contour, from, shift } of changes) {
      const { edges } = after.contours[from]
      const issue = {
        rule: from !== contour ? 'contour_order' : 'contour_start',
        contour,
        otherContour: from,
        edge: shift,
        point: edges[shift][0],
        detail: 'Contour ' + contour + ' matches contour ' + from + ' starting at edge ' + shift + '.',
      }
      if (ink) note(issue)
      else fail(issue)
    }
    return
  }
  // A counter can disappear while a second island breaks loose. The total
  // count then stays the same, even if the first alignment error is a split.
  if (ink && before.contours.length === after.contours.length) {
    const counts = (s) =>
      s.contours.reduce(
        (n, c) => {
          const sign = Math.sign(area(c))
          n[sign === 1 ? 'bodies' : sign === -1 ? 'counters' : 'collapsed']++
          return n
        },
        { bodies: 0, counters: 0, collapsed: 0 },
      )
    const a = counts(before),
      b = counts(after)
    if (a.bodies !== b.bodies || a.counters !== b.counters)
      return fail({
        rule: 'winding',
        before: a,
        after: b,
        detail: 'Body and counter counts changed after welding.',
      })
  }
  const { rule, at: point, contour, edge } = error
  const a = before.contours[contour],
    b = after.contours.find((c) => c.edges[edge ?? 0]?.[0] === point)
  const measure = (s, c) => {
    if (rule === 'contour_count') return s.contours.length
    if (rule === 'edge_count') return c.edges.length
    if (rule === 'winding') return Math.sign(area(c))
    return c.edges[edge].length === 2 ? 'line' : 'cubic'
  }
  const info = { rule, contour, edge, point, before: measure(before, a), after: measure(after, b) }
  if (ink && rule !== 'contour_count') {
    if (!broken) note({ ...info, detail: 'Native parts match. Finished segment layout differs after welding.' })
  } else {
    fail({
      ...info,
      detail: rule.replaceAll('_', ' ') + ' changed from ' + info.before + ' to ' + info.after + '.',
    })
  }
}

function compareRow(before, after, where, report) {
  const start = report.findings.length
  const part = { ...where, stage: 'part' }
  const a = before.layers,
    b = after.layers
  let previous = -1
  for (const id of new Set([...a.keys(), ...b.keys()])) {
    const x = a.get(id),
      y = b.get(id)
    const { owner, part: name, index } = y ?? x
    const location = { ...part, owner, part: name, index }
    if (!x || !y) {
      report.findings.push({
        ...location,
        rule: x ? 'part_removed' : 'part_added',
        detail: 'Keep the same named pieces and owners.',
      })
      continue
    }
    if (y.index < previous)
      report.findings.push({
        ...location,
        rule: 'part_order',
        before: x.index,
        after: y.index,
        detail: 'Part order changed.',
      })
    previous = y.index
    if (x.cut !== y.cut)
      report.findings.push({
        ...location,
        rule: 'part_polarity',
        before: x.cut,
        after: y.cut,
        detail: 'The part switched between ink and cut.',
      })
    compareShape(x.shape, y.shape, location, report)
  }
  for (const [id, { owner, part: name, clause, field, value }] of before.calls) {
    const other = after.calls.get(id)
    if (other && value !== other.value)
      report.findings.push({
        ...part,
        owner,
        part: name,
        clause,
        rule: 'part_choice',
        field,
        before: value,
        after: other.value,
        detail: 'Keep ' + field + ' fixed when varying continuous dimensions.',
      })
  }
  compareShape(before.ink, after.ink, { ...where, stage: 'ink' }, report, report.findings.length > start)
}

/**
 * Samples are {at, source, values?}. Supply notation text and optional let
 * overrides or a letters() result. Locations are labels for replay, not
 * overrides. The comparison holds two shape snapshots at a time.
 */
export function partCorrespondence(samples, { only, style } = {}) {
  if (!Array.isArray(samples) || samples.length < 2) throw Error('Compare at least two drawing samples')
  const selected = only === undefined ? undefined : [...new Set(only)]
  const keys = new Set(selected)
  const report = { samples: [], findings: [], notes: [] }
  let prior
  for (const [i, sample] of samples.entries()) {
    const at = typeof sample === 'object' ? (sample?.at ?? i) : i
    report.samples.push(at)
    const where = { sample: i, from: report.samples[i - 1], to: at }
    let current
    try {
      current = snapshot(sample ?? {}, selected, style)
    } catch (e) {
      report.findings.push({ ...where, stage: 'source', rule: 'invalid_source', detail: e.message })
      prior = undefined
      continue
    }
    for (const key of current.rows.keys()) keys.add(key)
    if (selected) {
      for (const key of selected)
        if (!current.rows.has(key))
          report.findings.push({
            ...where,
            stage: 'source',
            rule: 'missing_glyph',
            key,
            detail: 'No drawing for ' + key,
          })
    }
    if (!current.rows.size && !selected?.length)
      report.findings.push({
        ...where,
        stage: 'source',
        rule: 'empty_drawing',
        detail: 'Choose at least one drawn glyph.',
      })
    if (prior) {
      for (const [field, before] of Object.entries(prior.design)) {
        const after = current.design[field]
        if (before !== after)
          report.findings.push({
            ...where,
            stage: 'source',
            rule: 'construction_choice',
            field,
            before,
            after,
            detail: 'Compare one construction at a time. Hold ' + field + ' fixed.',
          })
        if (field === 'foundation' && before !== after) break
      }
      if (prior.design.foundation !== current.design.foundation) {
        prior = current
        continue
      }
      for (const key of new Set([...prior.rows.keys(), ...current.rows.keys()])) {
        const a = prior.rows.get(key),
          b = current.rows.get(key)
        if (a && b) compareRow(a, b, { ...where, key }, report)
        else if (!selected)
          report.findings.push({
            ...where,
            stage: 'source',
            rule: 'missing_glyph',
            key,
            detail: 'The drawing for ' + key + ' is absent in one sample.',
          })
      }
    }
    prior = current
  }
  return { ok: !report.findings.length, keys: [...keys], ...report }
}
