// Keep the full evidence. Reduce only what the designer has to read.
// Groups are hints about similar measurements, never authority to edit a part.
const tips = {
  beak_notch: 'Follow the inner curve through the upper terminal. Remove the reverse step where the two meet.',
  gate_shelf: 'Carry the outside of the G bowl to the edge of the post. A square stem end is showing below the join.',
  short_cross_stroke: 'Extend the G bar into the opening. Compare its inward reach with the shorter outer serif.',
  fork_spur: 'Trim the descending arm against the continuing diagonal. Inspect both sides of the fork.',
  tail_hinge: 'Extend the stem tangent through the join. Spread the bend across a longer part of the tail.',
  tail_reversal: 'Trace both edges down from the stem. Remove the counterbend before shaping the terminal.',
  crowded_ear: 'Give the ear more room to turn clear of the upper bowl. Check its reach and lift.',
  flat_loop_floor: 'Shorten the bottom handles and compare the sweep with the lower counter at text size.',
  stroke_continuation:
    'Align the two exposed edges across the gap. Use crossing() or declare an intended link.',
  tangent_break: 'Project the incoming and outgoing handles onto a common tangent, or design a clear corner.',
  curve_step: 'Balance curvature across the join. Change the length of the short handle first.',
  curve_flat_spot: 'Check the two neighboring handles for a pinch or flat section.',
  curve_reversal: 'Move a control toward its chord to remove the short reverse bend.',
  stroke_reversal: 'Trace the pen from one point to the other. Remove the backward bend, usually by shortening a long handle or turning the knot between them.',
  hollow_loop: 'Move the knot on the dented side outward, or add one at its widest place.',
  curve_sweep: 'Smooth the bend over its full run. Inspect both sides of this witness.',
  pinched_join: 'Allow more room between the stem and the shoulder. Check the counter near the entry.',
  flag_weight_ratio: 'Compare the projecting tip of the flag with the bottom serif on the same post.',
  uneven_uprights: 'Measure the straight runs of the posts. Share one weight between the post and return.',
  missing_upright: 'Inspect the counter and make room for the missing stem.',
  uneven_u_heads: 'Match the height, reach and lip on both heads of u.',
  round_u_floor: 'Share the thin stroke with the bottom of the cup. Check its overshoot.',
  uneven_arch_feet: 'Use one foot profile and equal clearance on neighboring posts.',
  serif_depth: 'Align the cupped lip with the baseline or cap and check the join to the bowl.',
  small_eye: 'Move the bar away from the inside of the top curve.',
  closed_mouth: 'Give the terminal room below the bar.',
  arm_imbalance: 'Measure both diagonals perpendicular to their strokes.',
  dot_gap: 'Lift the dot clear of the stem or reduce its size.',
  body_count: 'Separate an intended island or join the two source pieces before export.',
  counter_count: 'Check the hole orientation and the join that closes the opening.',
  self_intersection: 'Inspect the crossing. Split unintended loops, or outline an intentional overlap before measuring the visible ink.',
  micro_segment:'Check nearby knots and nearly coincident layer ends before adjusting the curve.',
  zero_segment:'Check the stroke ends or the intersection where the shapes meet.',
  pinched_counter: 'Widen the counter or move its surrounding wall.',
  pair_collision: 'Change the requested advance or declare an intended connection.',
  missing_glyph: 'Submit the missing drawing to its assigned group.',
}
export const findingAdvice = (rule) => tips[rule]
const neat = (v) => (typeof v === 'number' ? Number(v.toFixed(3)) : v)
const location = (pt) => pt?.map(neat).join(',')
const facts = (h) =>
  Object.entries(h.evidence ?? {})
    .map(([k, v]) => k + '=' + neat(v))
    .join(' ')
export function groupFindings(report, { owner = () => '', mapPoint = (k, p) => p, font } = {}) {
  const groups = new Map()
  for (const h of report.findings) {
    if (h.severity === 'note') continue
    const who = owner(h.key) || h.owner || '',
      detail = facts(h) || h.detail
    const crit = JSON.stringify([who, h.severity, h.rule, detail])
    const list = groups.get(crit) ?? {
      owner: who,
      level: h.severity,
      rule: h.rule,
      detail,
      tip: tips[h.rule] || h.detail,
      hits: [],
    }
    const hint =
      font && h.rule === 'tangent_break' && font.keys.includes(h.key)
        ? tangentHint(font.get(h.key), h, mapPoint)
        : undefined
    list.hits.push({
      key: h.key,
      hint,
      at: mapPoint(h.key, h.at),
      other: h.other && mapPoint(h.key, h.other),
      contour: h.contour,
      edge: h.edge,
      layer: h.layer,
    })
    groups.set(crit, list)
  }
  return [...groups.values()].sort(
    (a, b) => Number(b.level === 'error') - Number(a.level === 'error') || b.hits.length - a.hits.length,
  )
}
export function briefFindings(report, options = {}) {
  const groups = groupFindings(report, options)
  const count = options.limit ?? 12,
    seen = new Set()
  const lines = groups.slice(0, count).map((g) => {
    const once = !seen.has(g.rule)
    seen.add(g.rule)
    const hit = g.hits[0]
    const other = hit.other ? ' → ' + location(hit.other) : ''
    const address = Number.isInteger(hit.edge) ? ' edge ' + hit.contour + '/' + hit.edge : ''
    const matches = g.hits.slice(1).map((h) => h.key + '@' + location(h.at))
    const rest = matches.length
      ? ' · also ' + matches.slice(0, 5).join(' ') + (matches.length > 5 ? ' +' + (matches.length - 5) : '')
      : ''
    const hint =
      options.tips !== false && hit.hint?.length
        ? ' · if smooth ' + hit.hint.map((x) => x.handle + ' ' + location(x.to)).join(' ')
        : ''
    return (
      (g.owner ? g.owner + '/' : '') +
      hit.key +
      ' ' +
      g.rule +
      ' @' +
      location(hit.at) +
      other +
      address +
      ' ' +
      g.detail +
      hint +
      rest +
      (once && options.tips !== false && g.tip !== g.detail ? ' · ' + g.tip : '')
    )
  })
  if (groups.length > count) lines.push('+' + (groups.length - count) + ' groups in the full report')
  return lines.join('\n')
}

// Proposal only. A tangent calculation has no authority to move the handles.
// When either side is a line its direction is fixed. For two cubics the
// shared direction is the chord between controls, retaining their lengths.
export function tangentHint(g, h, mapPoint = (k, p) => p) {
  if (h.rule !== 'tangent_break' || h.layer == null || h.edge == null) return
  const edges = g?.layers[h.layer]?.contours[h.contour]?.edges
  if (!edges?.length) return
  const a = edges.at(h.edge - 1),
    b = edges[h.edge]
  if (!a || !b || (a.length === 2 && b.length === 2)) return
  const q = b[0],
    l = a.at(-2),
    r = b[1]
  const size = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1])
  if (size(q, h.at) > 0.05) return
  const start = b.length === 2 ? q : l,
    end = a.length === 2 ? q : r,
    denom = size(start, end)
  if (!denom) return
  const move = (p, sign) =>
    mapPoint(
      h.key,
      q.map((v, j) => v + (sign * (end[j] - start[j]) * size(p, q)) / denom),
    )
  const changes = []
  if (a.length === 4) changes.push({ handle: 'in', from: mapPoint(h.key, l), to: move(l, -1) })
  if (b.length === 4) changes.push({ handle: 'out', from: mapPoint(h.key, r), to: move(r, 1) })
  return changes
}
