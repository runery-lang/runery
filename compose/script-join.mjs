// A join contract refers to a specific intended connection in placed ink.
// The center and heading locate the joining stroke. Width is estimated from
// the two flanks, so a single word can have different stroke weights.
import { section, at, Shape, rect } from '../dist/index.js'
import { ops } from '../scripts/runtime.mjs'
import { velocity } from '../dist/metrics.js'
import { rayHits, connectorFindings } from '../dist/section.js'
import { outlineReview } from './outline-review.mjs'

// Script cuts and swashes often include intentional corners. Retain the
// other diagnostics for the optional full audit.
export function scriptOutlineReview(shape) {
  return outlineReview(shape).filter(
    (h) => !['flat_insert', 'bend_step'].includes(h.rule) && (h.rule !== 'outline_kink' || h.straight),
  )
}
export function joinFrame(shape, { center: [x, y], angle }) {
  return shape.translate(-x, -y).rotate(-angle)
}
export function placed(shape, { center: [x, y], angle }) {
  return shape.rotate(angle).translate(x, y)
}
export function band(shape, x, range) {
  return section(shape, [x, 0], [0, 1]).ink.filter(([l, r]) => l < range && r > -range)
}
const mid = ([a, b]) => (a + b) / 2
const width = ([a, b]) => b - a

// A cubic between two undamaged shoulders. Estimate slopes just outside
// the interval, never by reading the missing middle of a join.
export function shoulders(local, { reach, range }) {
  const get = (x) => band(local, x, range)
  const stations = [-1.3, -1, 1, 1.3].map((t) => get(t * reach))
  if (stations.some((a) => a.length !== 1)) return
  const [a, b, c, d] = stations.map((s) => s[0])
  const nominal = (width(b) + width(c)) / 2
  if (nominal <= 1) return
  const edges = [0, 1].map((k) => [
    [-reach, b[k]],
    [-reach / 3, b[k] + (b[k] - a[k]) / 0.45],
    [reach / 3, c[k] - (d[k] - c[k]) / 0.45],
    [reach, c[k]],
  ])
  return { edges, nominal, estimate: (t) => edges.map((e) => at(e, t)[1]) }
}

export function reviewJoin(shape, contract) {
  const { reach, range } = contract
  if (!Number.isFinite(reach) || !Number.isFinite(range) || reach <= 0 || range <= 0)
    throw Error('Expected positive finite join reach and range')
  const local = joinFrame(shape, contract)
  const fit = shoulders(local, contract)
  if (!fit) return { rule: 'join_flank', findings: ['join_flank'], at: contract.center }
  const findings = [],
    weightProfile = [],
    centerProfile = []
  // The authored port may slide along its tangent. Across it, a miss of
  // more than the port tolerance is an alignment problem even if
  // the two parts still overlap.
  const center = band(local, 0, range)
  const offset = center.length === 1 ? mid(center[0]) : undefined
  const tolerance = contract.tolerance ?? Math.max(0.6, 0.06 * (contract.width ?? fit.nominal))
  if (Math.abs(offset) > tolerance) findings.push('join_offset')
  if (contract.width && center.length === 1 && Math.abs(width(center[0]) - contract.width) > tolerance)
    findings.push('join_weight')
  let swell = 0,
    pinch = 0,
    high = 0,
    low = 0,
    split = 0,
    gap = 0
  for (let j = 1; j < 24; j++) {
    const t = j / 24
    const sections = band(local, reach * (2 * t - 1), range)
    if (!sections.length) {
      gap++
      continue
    }
    if (sections.length > 1) {
      split++
      continue
    }
    const s = sections[0],
      target = fit.estimate(t)
    const weight = (width(s) - width(target)) / fit.nominal
    const drift = (mid(s) - mid(target)) / fit.nominal
    weightProfile.push(weight)
    centerProfile.push(drift)
    swell = Math.max(swell, weight)
    pinch = Math.max(pinch, -weight)
    high = Math.max(high, drift)
    low = Math.min(low, drift)
  }
  if (gap) findings.push('join_gap')
  if (split) findings.push('join_split')
  // A gradual transition from hairline to downstroke may be deliberate.
  // Look for local departures from the trend on both sides of the join.
  const contrast = (profile) => {
    const values = [0, ...profile, 0],
      diffs = []
    for (const span of [3, 6])
      for (let i = span; i < values.length - span; i++) {
        diffs.push(values[i] - (values[i - span] + values[i + span]) / 2)
      }
    return Math.max(0, ...diffs)
  }
  if (!gap && !split) {
    if (swell > 0.38 || (swell > 0.115 && contrast(weightProfile) > 0.115)) findings.push('join_blob')
    if (pinch > 0.38 || (pinch > 0.115 && contrast(weightProfile.map((x) => -x)) > 0.115))
      findings.push('join_pinch')
    if (
      high - low > 0.22 ||
      (high - low > 0.085 && Math.max(contrast(centerProfile), contrast(centerProfile.map((x) => -x))) > 0.08)
    )
      findings.push('join_wobble')
  }
  return {
    rule: findings[0],
    findings,
    offset,
    at: contract.center,
    gap,
    split,
    swell,
    pinch,
    high,
    low,
    width: fit.nominal,
  }
}

// Replace only the band bounded by the two transverse cuts. Never weld
// the rest of the word. Each cut must expose exactly one stroke end.
export function bridge(local, { reach, range }, makeEdges) {
  const opened = ops.subtract(local, rect(-reach, -range, reach * 2, range * 2))
  if (!opened) return
  const cuts = [],
    pieces = []
  for (const { edges } of opened.contours) {
    const ids = []
    for (const [i, e] of edges.entries())
      if (
        e.length === 2 &&
        Math.abs(Math.abs(e[0][0]) - reach) < 0.001 &&
        Math.abs(e[0][0] - e[1][0]) < 0.001 &&
        e.every((p) => Math.abs(p[1]) < range)
      )
        ids.push(i)
    if (!ids.length) {
      pieces.push(Shape.from(edges, true))
      continue
    }
    for (let j = 0; j < ids.length; j++) {
      const index = ids[j],
        end = ids[(j + 1) % ids.length]
      cuts.push({
        cut: edges[index],
        tail: edges.concat(edges).slice(index + 1, end > index ? end : end + edges.length),
      })
    }
  }
  if (cuts.length !== 2) return
  cuts.sort((a, b) => a.cut[0][0] - b.cut[0][0])
  const [l, r] = cuts
  if (l.cut[0][0] >= 0 || r.cut[0][0] <= 0 || !l.tail.length || !r.tail.length) return
  const forward = l.cut[0][1] < l.cut[1][1] ? 0 : 1
  const a = makeEdges(l.cut[0], r.cut[1], forward)
  const b = makeEdges(l.cut[1], r.cut[0], 1 - forward)
    .reverse()
    .map((e) => [...e].reverse())
  if (Math.abs(l.tail.at(-1).at(-1)[0] - r.cut[0][0]) < 0.001) {
    pieces.push(Shape.from([...a, ...r.tail], true), Shape.from([...b, ...l.tail], true))
  } else pieces.push(Shape.from([...a, ...r.tail, ...b, ...l.tail], true))
  return pieces[0].compound(...pieces.slice(1))
}

// A pair contract is explicit. Open writing and unconnected alternates
// must not be inferred to have missing strokes.
export function reviewPlacedJoin(left, right, contract) {
  const both = ops.intersect(left, right)
  if (
    !both ||
    !ops.intersect(
      joinFrame(both, contract),
      rect(-contract.reach, -contract.range, 2 * contract.reach, 2 * contract.range),
    )
  )
    return { rule: 'join_contact', findings: ['join_contact'], at: contract.center }
  const shape = ops.union(left, right)
  const report = reviewJoin(shape, contract)
  if (!report.rule && contract.width) {
    const angle = (contract.angle * Math.PI) / 180
    const hits = connectorFindings(shape, contract.center, [Math.cos(angle), Math.sin(angle)], contract.width)
    if (hits.length) return { ...report, rule: hits[0].rule, findings: [...new Set(hits.map(h => h.rule))] }
  }
  return report
}

function slopes(shape, x, range) {
  const hits = []
  for (const c of shape.contours)
    for (const e of c.edges) {
      for (const [y, , t] of rayHits(e, [x, 0], [0, 1])) {
        if (Math.abs(y) >= range) continue
        const [dx, dy] = velocity(e, t)
        if (Math.abs(dx) < 1e-6) return
        hits.push([y, dy / dx])
      }
    }
  if (hits.length !== 2) return
  return hits.sort((a, b) => a[0] - b[0]).map((row) => row[1])
}

export function repairJoin(shape, contract) {
  const local = joinFrame(shape, contract),
    fit = shoulders(local, contract)
  const report = reviewJoin(shape, contract)
  if (!fit || !report.rule || report.findings.every((h) => h === 'join_offset')) return
  // Match the surviving endpoint tangents. Decline to guess if multiple
  // strokes touch a cut, or the repair would leave its designated band.
  const { reach, range } = contract
  const a = slopes(local, -reach - 0.002, range),
    b = slopes(local, reach + 0.002, range)
  if (!a || !b) return
  const handles = fit.edges.map(([p, , , q], k) => [
    [-reach / 3, p[1] + (2 * reach * a[k]) / 3],
    [reach / 3, q[1] - (2 * reach * b[k]) / 3],
  ])
  if (handles.flat().some((p) => Math.abs(p[1]) >= range)) return
  if (handles[0].some((p, i) => p[1] >= handles[1][i][1])) return
  const repaired = bridge(local, contract, (p, q, k) => [[p, ...handles[k], q]])
  if (!repaired) return
  const result = placed(repaired, contract)
  if (!reviewJoin(result, contract).rule) return result
}

// Restrict word-level checks to joins explicitly declared in the design.
// Retain the original anchor and direction after kerning and placement.
export function scriptWordReview(design, items) {
  const findings = []
  if (!design.joins?.size || typeof design.policy?.connections !== 'function') return findings
  const contracts = design.policy.connections()
  for (let i = 1; i < items.length; i++) {
    const a = items[i - 1],
      b = items[i]
    const pair = a.key + b.key
    const spec = contracts.find((c) => c.left.includes(a.key) && c.right.includes(b.key))
    if (!spec) continue
    const {
      direction: [dx, dy],
      width,
      tolerance,
      leftAnchor = 'exit',
    } = spec.geometry
    const center = a.glyph.anchors[leftAnchor]
    const l = ops.outline(a.glyph),
      r = ops.outline(b.glyph)
    if (!center || !l || !r) continue
    const contract = {
      center,
      angle: (Math.atan2(dy, dx) * 180) / Math.PI,
      width,
      tolerance,
      reach: Math.max(8, Math.min(36, width * 0.7)),
      range: width,
    }
    const result = reviewPlacedJoin(l, r.translate(b.x - a.x, 0), contract)
    for (const rule of result.findings) {
      findings.push({
        rule,
        pair,
        at: [center[0] + a.x, center[1]],
        width: result.width ?? width,
        target: width,
      })
    }
  }
  return findings
}
