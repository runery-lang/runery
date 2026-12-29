import { Shape } from '../dist/index.js'
import { clippedRims } from '../dist/serif-rim.js'

// Refit the *exposed* edge of a managed serif. Work at the native width
// before slanting, scaling or tidying short segments. Keep the lip, bracket,
// counter, stroke weight and the endpoints of the receiving arm fixed.
function fit(edges, rim, cup, minimumSpan) {
  const { before, after, level, depth } = rim
  const start = (rim.edge - (before ? 2 : 0) + edges.length) % edges.length
  const rotated = edges.slice(start).concat(edges.slice(0,start))
  const n = before && after ? 5 : 3
  const p = rotated[0][0], q = rotated[n-1].at(-1)
  // A buried serif between two flat bars has no free tip (e.g. Œ).
  // Reconnect the two rails instead of leaving an engraved slot.
  if (before && after) return [[p, q], ...rotated.slice(n)]
  const tip = before ? q : p, stop = before ? p : q
  const span = stop[0] - tip[0], exposed = Math.abs(edges[rim.edge][0][0] - edges[rim.edge][3][0])
  // Borrow a little length from the flat so the dish can return to it
  // horizontally. Never consume the whole flat or move the start of a bowl.
  // A diagonal may hide most of the exposed half (Æ). Give the dish
  // at least one bracket projection on each side of its low point.
  const bracket=before ? rotated[n+1] : rotated.at(-2)
  const projection=bracket?.length===4 ? Math.abs(bracket[0][0]-bracket[3][0]) : 0
  const natural = Math.max(exposed * 1.52, 2 * projection)
  // A diagonal can hide the entire approach. Ease a deep dish into the
  // remaining rail without adding knots or borrowing from the next arc.
  const blend = Math.max(0, 8 - Math.abs(natural - minimumSpan))
  const run = minimumSpan ? Math.max(natural, minimumSpan) + blend * blend / 32 : natural
  const width = Math.sign(span) * Math.min(Math.abs(span) * 0.82, run)
  const point = (x, y) => [tip[0] + width*x, level + Math.sign(depth)*cup*y]
  // The two cubics meet at the exact requested depth on a common tangent.
  // Matching normal accelerations / squared handle lengths also matches
  // curvature at the low point. The exit is tangent to the straight rail.
  const trough = point(.43,1), landing = point(1,0)
  const arc = [
    [tip, point(.145,.64), point(.29,1), trough],
    [trough, point(.43+.14/.6,1), point(.75,0), landing],
    [landing,stop],
  ]
  return [...(before ? arc.reverse().map(edge=>edge.reverse()) : arc), ...rotated.slice(n)]
}

export function fitSerifRims(shape,cup,minimumSpan = 0) {
  if (!cup) return shape
  let changed = false
  const contours=shape.contours.map(contour=>{
    let {edges,closed}=contour
    // Resolve buried sections first: on a shared stem an adjacent clipped
    // tip may then use the whole rejoined rail. Re-read after each splice.
    for (let pass=0; pass<contour.edges.length; pass++){
      const rims=clippedRims({edges,closed})
      if (!rims.length) break
      edges=fit(edges,rims.find(r=>r.before && r.after) ?? rims[0],cup,minimumSpan)
      changed=true
    }
    return {edges,closed}
  })
  if(!changed) return shape
  const [first,...others] = contours.map(c=>Shape.from(c.edges,c.closed))
  let result=first.compound(...others)
  for (const [name,point] of Object.entries(shape.anchors)) result=result.anchor(name,...point)
  return result
}
