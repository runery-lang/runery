// The CFF compiler keeps the contour, edge and point order. Equal areas can
// hide a shifted bowl or a displaced handle. Compare every point instead.
// A Bezier point is a convex combination of the controls, so this also
// bounds the distance moved at every parameter on each corresponding curve.
export function checkOutline(key, source, emitted, limit = 0.002) {
  const before = source?.contours ?? []
  const after = emitted?.contours ?? []
  const changed = (msg) => {
    throw Error(key + ' changed during export. ' + msg)
  }
  if (before.length !== after.length) changed('Contour count differs.')
  let distance = 0
  for (const [ci, contour] of before.entries()) {
    const edges = after[ci].edges
    if (contour.edges.length !== edges.length) changed('Segment count differs at contour ' + ci)
    for (const [ei, a] of contour.edges.entries()) {
      const b = edges[ei]
      if (a.length !== b.length) changed('Segment kind differs at ' + ci + '/' + ei)
      for (let k = 0; k < a.length; k++) {
        const d = Math.hypot(a[k][0] - b[k][0], a[k][1] - b[k][1])
        if (!Number.isFinite(d) || d > limit)
          changed('Point ' + [ci, ei, k].join('/') + ' moved by ' + d + ' units, limit ' + limit)
        distance = Math.max(distance, d)
      }
    }
  }
  return distance
}
