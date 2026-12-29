/** Structural diagnostics in 1000 unit design space. Adapted from the Runery
 * source/visible split in vector_checks, point_checks, joins and structure. */
import { type Point, type Contour, type Edge, distance, at, extrema } from './geometry.js'
import { clippedRims } from './serif-rim.js'
import { joinError } from './joins.js'
import {
  velocity,
  polygonLength,
  dot,
  cross,
  last,
  sub,
  norm,
  unit,
  round,
  roundPt,
  cubicVector,
  roots,
  finding,
  type Finding,
} from './metrics.js'

const line = (e: Edge) => e.length === 2
const vec = (e: Edge) => sub(last(e), e[0])
function cubicChecks(
  e: Edge,
  emit: (
    rule: string,
    p: Point,
    detail: string,
    evidence?: Record<string, number>,
    severity?: Finding['severity'],
  ) => void,
  notes: boolean,
) {
  if (e.length !== 4) return
  const [a, b, c, d] = e,
    n = polygonLength(e),
    l = distance(a, b),
    r = distance(c, d),
    m = Math.min(l, r)
  if (m < 0.005)
    emit('collapsed_handle', l < r ? a : d, 'A control point coincides with its knot.', { length: round(m, 4) })
  else if (m < 0.023 * n && n > 30)
    emit('squashed_handle', l < r ? a : d, 'Short handle relative to the control polygon.', {
      fraction: round(m / n, 4),
    })
  if (m > 0 && Math.max(l, r) > 12 * m)
    emit('handle_ratio', l < r ? a : d, 'Handle lengths differ by more than 12×.', {
      factor: round(Math.max(l, r) / m),
    })
  if (distance(a, d) < n * 0.06 && n > 50) emit('foldback', a, 'Long handles with nearly coincident endpoints.')
  const [A, B, C] = cubicVector(e)
  // Eliminate P(t) = P(u), t != u using their sum and product.
  const det = cross(A, B)
  if (Math.abs(det) > 1e-8) {
    const sum = (-2 * cross(A, C)) / det,
      product = sum * sum + (3 * cross(C, B)) / det
    const disc = sum * sum - 4 * product
    if (disc > 1e-8) {
      const t = (sum - Math.sqrt(disc)) / 2,
        u = sum - t
      if (t > 0 && u < 1)
        emit('cubic_loop', at(e, t), 'This cubic crosses itself.', { t: round(t, 5), u: round(u, 5) }, 'error')
    }
  }
  const ts = extrema(e)
  for (const t of ts) {
    if (t > 0.015 && t < 0.985 && n >= 8 && norm(velocity(e, t)) < 0.012 * n) {
      emit('cusp', at(e, t), 'The curve nearly stops inside this segment.', { t: round(t, 5) })
      break
    }
  }
  const flips = roots(cross(B, A), 2 * cross(C, A), cross(C, B)).filter((t) => t > 0.03 && t < 0.97)
  if (flips.length === 2 && Math.abs(flips[1] - flips[0]) > 0.02)
    emit('double_inflection', at(e, flips[0]), 'The cubic changes turning direction twice.')
  if (notes) {
    for (const t of ts)
      if (t > 1e-6 && t < 1 - 1e-6)
        emit(
          'interior_extremum',
          at(e, t),
          'An extremum lies inside the curve. Split only if useful.',
          { t: round(t, 6) },
          'note',
        )
    const chord = vec(e)
    if (norm(chord) && [b, c].every((p) => Math.abs(cross(sub(p, a), chord)) < 1e-8 * dot(chord, chord)))
      emit('line_as_curve', a, 'Check whether a line would suffice.', {}, 'note')
  }
}
export function source(c: Contour, id: number, notes = false, smooth = false) {
  const hits: Finding[] = [],
    es = c.edges
  es.forEach((e, i) => {
    function emit(
      rule: string,
      p: Point,
      detail: string,
      evidence: Record<string, number> = {},
      severity: Finding['severity'] = 'warning',
    ) {
      hits.push({ ...finding(rule, p, id, detail, evidence, severity), edge: i })
    }
    const n = polygonLength(e),
      a = e[0]
    if (n < 0.01) {
      emit('zero_segment', a, 'Segment below 0.01 units.', { length: round(n, 5) }, 'error')
      return
    }
    if (n < 1.5) emit('micro_segment', a, 'Segment below 1.5 units.', { length: round(n, 3) })
    cubicChecks(e, emit, notes)
    if (!i && !c.closed) return
    const prev = es[(i + es.length - 1) % es.length]
    const left = distance(last(prev), prev[prev.length - 2]),
      right = distance(e[0], e[1])
    if (!left || !right) return
    const { degrees: d } = joinError(prev, e)
    if (d > 179.9999)
      emit('reversed_tangent', a, 'The outline turns back on itself.', { degrees: round(d) }, 'error')
    else if (smooth && d > 2)
      emit('noncollinear_handles', a, 'Join declared smooth.', { degrees: round(d) }, 'error')
    else if (
      d < 38 &&
      (!line(prev) || !line(e) || d < 18) &&
      d > 3 + (Math.atan(1.6 / Math.min(left, right)) * 180) / Math.PI
    )
      emit('tangent_break', a, 'Small kink. Project both handles onto one tangent.', { degrees: round(d) })
    else if (notes && d < 0.04 && line(prev) && line(e))
      emit('redundant_node', a, 'Two straight lines share one direction.', {}, 'note')
  })
  return hits
}
// Inspect the visible union, following either contour direction. Tiny remnants
// of a vertical stem between the step and the bracket still count as a shelf.
export function structures(c: Contour, id: number, height: number) {
  const out: Finding[] = [],
    es = c.edges,
    n = es.length
  const edge = (j: number) => es[((j % n) + n) % n]
  const v = (j: number) => vec(edge(j))
  for (const rim of clippedRims(c, height)) {
    for (const dir of [-1, 1]) {
      if (!(dir < 0 ? rim.before : rim.after)) continue
      const i = (rim.edge + dir + n) % n
      const [a, b] = edge(i)
      out.push({
        ...finding('serif_step', a, id, 'A flat stroke cuts into a cupped serif. Return the rim smoothly to the rail.', {
          height: round(Math.abs(b[1] - a[1])), span: round(Math.abs(v(rim.edge)[0])),
        }, 'error'),
        edge: i, other: roundPt(b),
      })
    }
  }
  // At a fork the two outside edges should run straight into the stem.
  // Look for a matched pair of short flats at the same level. Each must
  // sit between a long stem rail and a diagonal going away from that rail.
  // Requiring the opposite rail distinguishes this from a flag or spur.
  const shelves = es.flatMap((e,i)=>{
    if (!line(e) || !line(edge(i-1)) || !line(edge(i+1))) return []
    // An oblique arm can overshoot and leave a second tiny edge right
    // before the shelf. Read the direction of the main stroke beyond it.
    const rail=(dir:number)=>{
      const near=v(i+dir),far=v(i+2*dir)
      return Math.abs(near[1])<height*.035 && line(edge(i+2*dir)) &&
        near[1]*far[1]>0 && Math.abs(far[1])>height*.13 ? far : near
    }
    const [dx,dy]=v(i), before=rail(-1), after=rail(1)
    if (Math.abs(dy)>.1 || Math.abs(dx)<1 || Math.abs(dx)>height*.05 ||
        Math.abs(before[1])<2 || Math.abs(after[1])<2 || before[1]*after[1]<=0) return []
    const forward=dx>0
    return [{i,lo:forward?e[0]:last(e),hi:forward?last(e):e[0],
      left:forward?before:after,right:forward?after:before}]
  })
  const slope=(p:Point)=>p[0]/p[1]
  for(const a of shelves) for(const b of shelves){
    const span=b.lo[0]-a.hi[0]
    if(span<height*.03 || span>height*.33 || Math.abs(a.lo[1]-b.lo[1])>.3) continue
    if(Math.min(Math.abs(a.right[1]),Math.abs(b.left[1]))<height*.13 ||
        Math.abs(slope(a.right)-slope(b.left))>.012) continue
    const left=slope(a.right)-slope(a.left), right=slope(b.right)-slope(b.left)
    if(left*right<=0 || Math.min(Math.abs(left),Math.abs(right))<.2 ||
        Math.max(Math.abs(left),Math.abs(right))>1.8)continue
    out.push({
      ...finding('fork_shelf', a.lo,id,
        'The arms leave short shelves on both sides of the stem. Seat the outer edges directly on its rails.', {
          left:round(a.hi[0]-a.lo[0]),right:round(b.hi[0]-b.lo[0]),stem:round(span)
        }), edge:a.i, other:roundPt(b.hi)
    })
  }
  const inclined = (z: Point) =>
    Math.abs(z[1]) > 0.05 * height && Math.abs(z[0] / z[1]) > 0.045 && Math.abs(z[0] / z[1]) < 3
  // A bracket turns out from a long rail, then resumes the same
  // direction along its short outer lip. After a shear that lip looks
  // diagonal. Confirm the horizontal return and the parallel stem.
  const serifLip = (i: number, dir: number, flat: number) => {
    const lip = v(i + dir)
    if (Math.abs(lip[1]) >= height * .18) return false
    const turn = edge(i + 2 * dir)
    const tangent = dir > 0 ? sub(turn[1],turn[0]) : sub(last(turn),turn[turn.length-2])
    if (Math.abs(tangent[1]) > .18 || tangent[0]*flat >= 0 || Math.abs(tangent[0]) >= Math.abs(flat)) return false
    let j = i + 3 * dir
    // A gently rounded slab has a short flat then one curved corner.
    if (line(turn) && !line(edge(j))) j += dir
    const rail = v(j)
    return line(edge(j)) && Math.abs(rail[1]) > height * .3 && rail[1] * lip[1] > 0 &&
      Math.abs(cross(rail,lip)) <= .05 * norm(rail)
  }
  // A bar through a stem can resemble a short spur on one side. Require
  // matching end cuts, horizontal rails at both heights, and a stem's
  // width of ink between them. This works after a shear or path reversal.
  const throughBar = (cut: number) => {
    const horizontal = (i: number) => line(edge(i)) && Math.abs(v(i)[1]) < 0.18 && Math.abs(v(i)[0]) > 3
    const projecting = (i: number) =>
      line(edge(i)) && horizontal(i - 1) && horizontal(i + 1) && v(i - 1)[0] * v(i + 1)[0] < 0
    if (!projecting(cut) || Math.abs(v(cut)[1]) < 0.04 * height) return false
    const side = Math.sign(v(cut - 1)[0])
    return es.some(
      (other, j) =>
        Math.abs(other[0][1] - last(edge(cut))[1]) < 0.18 &&
        Math.abs(last(other)[1] - edge(cut)[0][1]) < 0.18 &&
        Math.abs(v(j)[0] + v(cut)[0]) < 0.2 &&
        projecting(j) &&
        side * v(j - 1)[0] < 0 &&
        side * (edge(cut - 1)[0][0] - last(edge(j + 1))[0]) > 0.04 * height &&
        side * (last(edge(cut + 1))[0] - edge(j - 1)[0][0]) > 0.04 * height,
    )
  }
  for (let i = 0; i < n; i++) {
    const e = es[i]
    if (!line(e)) continue
    const [x, y] = vec(e),
      a = e[0],
      b = last(e)
    // Edge resumes with the same bearing and intercept after a short triangular projection.
    if (norm(v(i)) > 0.1 * height) {
      const d = unit(v(i))
      for (let k = 2; k <= 4 && k + 2 <= n; k++) {
        const j = i + k + 1,
          z = sub(edge(j)[0], b)
        if (
          !line(edge(j)) ||
          norm(v(j)) < 0.047 * height ||
          dot(d, v(j)) <= 0 ||
          Math.abs(cross(d, v(j))) > 0.3
        )
          continue
        const span = dot(d, z)
        if (span < 0.25 || span > 0.14 * height || Math.abs(cross(d, z)) > 0.2) continue
        const short = Array.from({ length: k }, (_, m) => edge(i + m + 1))
        if (short.some((q) => !line(q) || norm(vec(q)) > 0.14 * height)) continue
        const pt = short
          .map(last)
          .sort((l, r) => Math.abs(cross(d, sub(r, b))) - Math.abs(cross(d, sub(l, b))))[0]
        const rise = Math.abs(cross(d, sub(pt, b)))
        if (rise > 1 && rise < 0.09 * height) {
          if (k === 3 && throughBar(i + 2)) continue
          out.push({
            ...finding(
              'edge_spur',
              pt,
              id,
              'A cut protrudes from a straight edge. Trim to the receiving rail.',
              { rise: round(rise), span: round(span) },
              'error',
            ),
            edge: i,
          })
          break
        }
      }
    }
    if (Math.abs(y) > 0.18 || Math.abs(x) < 3 || Math.abs(x) > 0.21 * height) continue
    // A bar ending inside a round can leave a two-step corner. The short
    // shelf and the bar run the same way, unlike a projecting serif.
    if (Math.abs(x) < height * 0.13)
      for (const step of [-1, 1]) {
        const rise = v(i - step),
          bar = v(i - 2 * step),
          turn = edge(i + step)
        if (
          !line(edge(i - step)) ||
          !line(edge(i - 2 * step)) ||
          line(turn) ||
          Math.abs(bar[1]) > 0.18 ||
          bar[0] * x <= 0 ||
          Math.abs(bar[0]) < height * 0.38 ||
          Math.abs(rise[0]) > 0.18 ||
          Math.abs(rise[1]) < 3 ||
          Math.abs(rise[1]) > height * 0.13
        )
          continue
        const handle = step === 1 ? sub(turn[1], turn[0]) : sub(last(turn), turn[turn.length - 2])
        if (
          handle[1] * rise[1] <= 0 ||
          Math.abs(handle[0]) > 0.12 * Math.abs(handle[1]) ||
          norm(vec(turn)) < height * 0.15
        )
          continue
        out.push({
          ...finding(
            'bar_step',
            step === 1 ? a : b,
            id,
            'Step where a bar meets a curve. Align the end of the curve with the outer edge of the bar.',
            { width: round(Math.abs(x)), height: round(Math.abs(rise[1])) },
          ),
          edge: i,
        })
      }
    // A vertical stamp on an oblique stroke can leave a folded U-shaped return
    // between two tiny straight extensions. Inspect both sides of the ledge.
    if (
      [i - 1, i + 1].every((j) => line(edge(j)) && Math.abs(v(j)[0]) < 0.2 && Math.abs(v(j)[1]) < 8) &&
      v(i - 1)[1] * v(i + 1)[1] < 0 &&
      [i - 2, i + 2].every((j) => !line(edge(j))) &&
      Math.min(norm(v(i - 2)), norm(v(i + 2))) < 22 &&
      [i - 3, i + 3].some((j) => line(edge(j)) && inclined(v(j)))
    ) {
      out.push({
        ...finding(
          'bracket_return',
          a,
          id,
          'A squared-off bracket doubles back before reaching its diagonal.',
          { span: round(Math.abs(x)) },
          'error',
        ),
        edge: i,
        other: roundPt(b),
      })
    }
    for (const step of [-1, 1]) {
      const neighbor = edge(i - step)
      if (!line(neighbor) || !inclined(vec(neighbor))) continue
      const z = step === 1 ? a : b,
        opposite = step === 1 ? b : a
      let j = i + step
      const remainder = edge(j)
      if (line(remainder) && norm(vec(remainder)) < 7 && Math.abs(v(j)[0]) < 0.2) j += step
      if (!line(edge(j))) {
        const first = edge(j)
        const h = sub(step === 1 ? first[1] : first[first.length - 2], step === 1 ? first[0] : last(first))
        const dy = v(i - step)[1] * -step
        if (h[1] * dy >= 0 || Math.abs(h[1]) < 1 || Math.abs(h[0]) > Math.abs(h[1]) * 0.85) continue
        for (let k = 0; k < n && !line(edge(j)); k++) j += step
        if (!line(edge(j)) || Math.abs(v(j)[1]) < 2) continue
        const rim = edge(j + step)
        if (Math.abs(vec(rim)[1]) > 0.2 || norm(vec(rim)) < Math.abs(x) * 1.35 || throughBar(i - step)) continue
        out.push({
          ...finding(
            'serif_shelf',
            z,
            id,
            'Ledge between a diagonal and its bracket. Fit the profile to the rail.',
            { length: round(Math.abs(x)) },
            'error',
          ),
          edge: i,
          other: roundPt(opposite),
        })
      } else if (Math.abs(x) > 0.018 * height && inclined(v(j))) {
        // A V or A has a flat between legs that diverge from the apex.
        // An end that folds back inside this span is the footprint of an untrimmed leg.
        const prev = v(i - step),
          next = v(j)
        if (prev[1] * next[1] >= 0 || Math.sign(prev[0]) === Math.sign(next[0])) continue
        // Parallel rails end a single slanted stem or diagonal. Allow at
        // most 0.01 unit of lateral drift over the shorter rail for the
        // float coordinates of a boolean intersection. A kink still counts.
        if (j === i + step && Math.abs(cross(prev, next)) <= 0.01 * Math.max(norm(prev), norm(next))) continue
        if (step===1 && (serifLip(i,-1,x) || serifLip(i,1,x))) continue
        const u = step === 1 ? prev : next,
          r = step === 1 ? next : prev
        const inward = Math.max(0, -Math.sign(x) * u[0], -Math.sign(x) * r[0])
        if (
          inward > 3 &&
          Math.max(Math.abs(u[1]), Math.abs(r[1])) > 0.4 * height &&
          Math.min(Math.abs(u[1]), Math.abs(r[1])) < height * 0.23 &&
          step === 1
        )
          out.push({
            ...finding(
              'apex_hook',
              z,
              id,
              'One side folds back past the apex. Intersect the two inner rails.',
              { length: round(Math.abs(x)) },
            ),
            edge: i,
            other: roundPt(opposite),
          })
      }
    }
  }
  return out
}
