// Rectangular grids make point correspondence and the interpolation
// between adjacent masters inspectable without a font compiler.
import { fields } from '../dist/validation.js'
import { Shape, area } from '../dist/index.js'

const registered = { wght: 'Weight', wdth: 'Width', ital: 'Italic', slnt: 'Slant', opsz: 'Optical size' }
const unique = (values) => [...new Set(values)]
const numberOrder = (a, b) => a - b
const named = (s) => typeof s === 'string' && !!s.trim() && !/[\x00-\x1f\x7f]/.test(s)
export const label = (loc) =>
  Object.entries(loc)
    .map(([tag, value]) => tag + '=' + value)
    .join(', ')

export function axis(tag, min, base, max, options = {}) {
  fields(options, ['name', 'stops'], 'axis options')
  const { name = registered[tag] ?? tag, stops = [] } = options
  if (typeof tag !== 'string' || !/^[A-Za-z][A-Za-z0-9]{3}$/.test(tag))
    throw Error('Use a four-character OpenType axis tag, e.g. wght or SREF')
  if (!named(name)) throw Error('Give ' + tag + ' a nonempty axis name')
  if (!Array.isArray(stops)) throw Error(tag + ' stops must be an array of extra master values')
  if (![min, base, max, ...stops].every(Number.isFinite) || !(min < max && min <= base && base <= max))
    throw Error('Use axis("' + tag + '", min, default, max) with min ≤ default ≤ max and min < max')
  if (min < -32768 || max >= 32768 || Math.round(max * 65536) >= 2 ** 31)
    throw Error(tag + ' must fit a signed 16.16 OpenType value')
  if (tag === 'wght' && (min < 1 || max > 1000)) throw Error('wght must stay within 1–1000')
  if (tag === 'ital' && (min < 0 || max > 1)) throw Error('ital must stay within 0–1')
  if ((tag === 'wdth' || tag === 'opsz') && min <= 0) throw Error(tag + ' must be positive')
  if (tag === 'slnt' && (min <= -90 || max >= 90)) throw Error('slnt must be between −90° and 90°')
  if (stops.some((n) => n < min || n > max)) throw Error('Master stops outside ' + tag + ' range')
  const points = unique([min, base, max, ...stops]).sort(numberOrder)
  // fvar stores 16.16 user coordinates. CFF2 region peaks use F2DOT14.
  const normalized = points.map((n) => (n === base ? 0 : (n - base) / (n > base ? max - base : base - min)))
  if (
    unique(points.map((n) => Math.round(n * 65536))).length !== points.length ||
    unique(normalized.map((n) => Math.round(n * 16384))).length !== points.length
  )
    throw Error('Master stops on ' + tag + ' are too close for OpenType coordinate precision')
  return Object.freeze({ tag, name, min, default: base, max, stops: Object.freeze(points) })
}

function grid(axes, midpoint = false) {
  let rows = [{}]
  for (const { tag, stops } of axes) {
    const points = midpoint ? stops.flatMap((n, i) => (i ? [(stops[i - 1] + n) / 2, n] : [n])) : stops
    if (!midpoint && points.length * rows.length > 64)
      throw Error(
        'More than 64 CFF2 masters. Reduce the number of stops or export independent axes separately.',
      )
    rows = rows.flatMap((row) => points.map((v) => Object.freeze({ ...row, [tag]: v })))
  }
  return rows
}

// Each independent group gets a complete local grid. Its changes are
// additive relative to the same default. Group axes that interact together.
function partition(axes, groups) {
  if (groups === undefined) return [axes]
  const pending = new Map(axes.map((a) => [a.tag, a]))
  if (!Array.isArray(groups)) throw Error('Provide an array of axis groups')
  const result = groups.map((group) => {
    if (!Array.isArray(group) || !group.length) throw Error('An axis group cannot be empty')
    return group.map((tag) => {
      if (!pending.has(tag)) throw Error('Unknown or repeated grouped axis ' + tag)
      const a = pending.get(tag)
      pending.delete(tag)
      return a
    })
  })
  if (pending.size) throw Error('Missing grouped axes ' + [...pending.keys()].join(', '))
  return result
}
export function plan({
  axes: raw,
  draw,
  axisGroups,
  instances = [],
  samples = [],
  correspondence = 'nearest',
}) {
  if (!Array.isArray(raw) || !raw.length)
    throw Error('Provide one or more axes with axis(tag, min, default, max)')
  if (typeof draw !== 'function') throw Error('Supply a synchronous draw(location) returning a Family')
  if (!['nearest', 'strict'].includes(correspondence)) throw Error('Use nearest or strict correspondence')
  const axes = raw.map((a) => {
    fields(a, ['tag', 'name', 'min', 'default', 'max', 'stops'], 'axis')
    return axis(a.tag, a.min, a.default, a.max, { name: a.name, stops: a.stops })
  })
  const tags = axes.map((a) => a.tag)
  if (unique(tags).length !== tags.length) throw Error('Duplicate axis tag')
  if (unique(axes.map((a) => a.name)).length !== axes.length) throw Error('Duplicate axis name')
  const complete = (loc) => {
    if (!loc || typeof loc !== 'object' || Array.isArray(loc))
      throw Error('Use a location such as { wght: 500 }')
    for (const k of Object.keys(loc)) if (!tags.includes(k)) throw Error('Unknown axis ' + k)
    return Object.freeze(
      Object.fromEntries(
        axes.map(({ tag, min, default: base, max }) => {
          const v = Object.hasOwn(loc, tag) ? loc[tag] : base
          if (!Number.isFinite(v) || v < min || v > max)
            throw Error(tag + ' must be in [' + min + ', ' + max + ']')
          return [tag, v]
        }),
      ),
    )
  }
  const base = complete({})
  const groups = partition(axes, axisGroups)
  const locations = [base]
  for (const group of groups) {
    for (const point of grid(group)) {
      const loc = complete(point)
      if (label(loc) !== label(base)) locations.push(loc)
      if (locations.length > 64) throw Error('More than 64 CFF2 masters across axis groups')
    }
  }
  if (!Array.isArray(instances) || !Array.isArray(samples))
    throw Error('Use arrays of named instances and sample locations')
  const namedInstances = instances.map((row) => {
    fields(row, ['name', 'location'], 'named instance')
    const { name, location } = row
    if (!named(name)) throw Error('Name each variable font instance')
    return { name, location: complete(location) }
  })
  if (
    unique(namedInstances.map((i) => i.name)).length !== namedInstances.length ||
    unique(namedInstances.map((i) => label(i.location))).length !== namedInstances.length
  )
    throw Error('Give every instance a distinct name and location')
  const all = new Map(locations.map((loc) => [label(loc), loc]))
  // Probe each group locally and exercise combined settings without
  // constructing the exponentially larger cross-product of sample grids.
  for (const group of groups)
    for (const point of grid(group, true)) {
      const loc = complete(point)
      all.set(label(loc), loc)
    }
  if (groups.length > 1) {
    for (const [i, g] of groups.entries())
      for (const h of groups.slice(i + 1))
        for (const a of ['min', 'max'])
          for (const b of ['min', 'max']) {
            const loc = complete(
              Object.fromEntries([...g.map((x) => [x.tag, x[a]]), ...h.map((x) => [x.tag, x[b]])]),
            )
            all.set(label(loc), loc)
          }
    for (const f of [0, 0.25, 0.5, 0.75, 1]) {
      const loc = complete(
        Object.fromEntries(axes.map((a) => [a.tag, f === 1 ? a.max : a.min + (a.max - a.min) * f])),
      )
      all.set(label(loc), loc)
    }
  }
  for (const loc of [...namedInstances.map((i) => i.location), ...samples.map(complete)])
    all.set(label(loc), loc)
  return { axes, masters: locations, samples: [...all.values()], instances: namedInstances }
}

// The tensor product of the two neighboring stops on each varying axis.
// This is independent of the compiler's support regions and delta calculation.
export function neighbors(axes, location, axisGroups) {
  if (axisGroups) {
    const base = Object.fromEntries(axes.map((a) => [a.tag, a.default]))
    const weights = []
    let shared = 1
    for (const group of partition(axes, axisGroups)) {
      for (const { at, weight } of neighbors(group, location)) {
        if (group.every((a) => at[a.tag] === base[a.tag])) continue
        weights.push({ at: { ...base, ...at }, weight })
        shared -= weight
      }
    }
    if (Math.abs(shared) > 1e-12) weights.push({ at: base, weight: shared })
    return weights
  }
  let rows = [{ at: {}, weight: 1 }]
  for (const { tag, stops } of axes) {
    const x = location[tag]
    const i = stops.findIndex((n) => n >= x)
    const t = x === stops[i] ? 1 : (x - stops[i - 1]) / (stops[i] - stops[i - 1])
    const terms =
      t === 1
        ? [[x, 1]]
        : [
            [stops[i - 1], 1 - t],
            [stops[i], t],
          ]
    rows = rows.flatMap(({ at, weight }) =>
      terms.map(([v, w]) => ({ at: { ...at, [tag]: v }, weight: weight * w })),
    )
  }
  return rows
}

export function compound(contours) {
  if (!contours.length) return null
  const parts = contours.map((edges) => Shape.from(edges, true))
  return parts[0].compound(...parts.slice(1))
}

// Skia can change which knot starts a closed ring or reorder islands. Only
// cyclic rotations and permutations are considered, never a reflection, a
// relabeling of edge types, or a change to any drawn point.
function profiles(shape) {
  if (!shape) return []
  const { left, bottom, right, top } = shape.bounds
  return shape.contours.map((c) => ({
    sign: Math.sign(area(c)),
    edges: c.edges,
    nodes: c.edges.map(([[x, y]]) => [(x - left) / (right - left || 1), (y - bottom) / (top - bottom || 1)]),
  }))
}

function bestRotation(a, b) {
  const n = a.edges.length
  if (n !== b.edges.length || a.sign !== b.sign) return
  let best
  search: for (let shift = 0; shift < n; shift++) {
    let distance = 0
    for (let i = 0; i < n; i++) {
      const j = (i + shift) % n
      if (a.edges[i].length !== b.edges[j].length) continue search
      const [x, y] = a.nodes[i],
        [u, v] = b.nodes[j]
      distance += (x - u) ** 2 + (y - v) ** 2
      if (best && distance >= best.distance) continue search
    }
    best = { shift, distance }
  }
  return best
}

function mismatch(a, b, contour) {
  const at = b.edges[0][0]
  if (a.sign !== b.sign)
    return {
      rule: 'winding',
      contour,
      at,
      detail: 'Body and counter polarity differ. Check nesting and preserve winding across masters.',
    }
  if (a.edges.length !== b.edges.length)
    return {
      rule: 'edge_count',
      contour,
      at,
      detail:
        'Expected ' +
        a.edges.length +
        ' edges after union, got ' +
        b.edges.length +
        '. Keep the same knots. Look for merged collinear edges or a change in overlap.',
    }
  const edge = a.edges.findIndex((e, i) => e.length !== b.edges[i].length)
  const kind = (e) => (e.length === 2 ? 'line' : 'cubic')
  return {
    rule: 'edge_kind',
    contour,
    edge,
    at: b.edges[edge][0],
    detail:
      'Expected a ' +
      kind(a.edges[edge]) +
      ', got a ' +
      kind(b.edges[edge]) +
      '. Use matching line and cubic segments at every master.',
  }
}

export function align(reference, candidate, strict) {
  const a = profiles(reference),
    b = profiles(candidate)
  if (a.length !== b.length)
    return {
      error: {
        rule: 'contour_count',
        at: candidate?.start ?? reference?.start,
        detail:
          'Expected ' +
          a.length +
          ' contours after union, got ' +
          b.length +
          '. Check for a counter closing or two components touching at this setting.',
      },
    }
  const choices = []
  for (const [i, x] of a.entries())
    for (const [j, y] of b.entries()) {
      const match = bestRotation(x, y)
      if (match) choices.push({ contour: i, from: j, ...match, score: match.distance / x.edges.length })
    }
  choices.sort((x, y) => x.score - y.score)
  const used = new Set(),
    ordered = new Map()
  for (const row of choices)
    if (!ordered.has(row.contour) && !used.has(row.from)) {
      used.add(row.from)
      ordered.set(row.contour, row)
    }
  const changes = [],
    edges = []
  for (let i = 0; i < a.length; i++) {
    const match = ordered.get(i)
    if (!match) {
      const j = b.findIndex((_, k) => !used.has(k))
      return { error: mismatch(a[i], b[j], i) }
    }
    const { from, shift } = match
    if (from !== i || shift !== 0) {
      if (strict)
        return {
          error: {
            rule: 'contour_order',
            contour: i,
            at: b[from].edges[shift][0],
            detail:
              'Contour ' +
              i +
              ' matches contour ' +
              from +
              ' at edge ' +
              shift +
              '. Align start points and order, or use nearest correspondence.',
          },
        }
      changes.push({ contour: i, from, shift })
    }
    const es = b[from].edges
    edges.push([...es.slice(shift), ...es.slice(0, shift)])
  }
  return { shape: changes.length ? compound(edges) : candidate, changes }
}
