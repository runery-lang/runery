import { type Edge, type Shape, extrema } from './geometry.js'

type Row = { l: number; r: number }
/** Split at all coordinate extrema first. On each monotonic piece, the two
 * endpoints bound x inside a horizontal band. No point sampling or rasterization. */
export function coverage(shapes: readonly Shape[], step: number) {
  const rows = new Map<number, Row>()
  const include = (i: number, a: number, b: number) => {
    const row = rows.get(i)
    if (row) {
      row.l = Math.min(row.l, a, b)
      row.r = Math.max(row.r, a, b)
    } else rows.set(i, { l: Math.min(a, b), r: Math.max(a, b) })
  }
  function walk(e: Edge) {
    function coord(t: number, i: number) {
      const u = 1 - t
      if (e.length === 2) return e[0][i] * u + e[1][i] * t
      return u * u * (u * e[0][i] + 3 * t * e[1][i]) + t * t * (3 * u * e[2][i] + t * e[3][i])
    }
    const cuts = [0, ...extrema(e), 1]
    for (let j = 1; j < cuts.length; j++) {
      const start = cuts[j - 1],
        end = cuts[j]
      const ya = coord(start, 1),
        yb = coord(end, 1)
      const low = Math.min(ya, yb),
        high = Math.max(ya, yb)
      if (high - low > 50000) throw Error('Use 1000-unit design space for pair checks')
      const up = ya <= yb
      const t0 = up ? start : end,
        t1 = up ? end : start
      let x = coord(t0, 0)
      // Include edges exactly on a boundary in both touching rows.
      if (low % step === 0) include(Math.floor(low / step) - 1, x, x)
      for (let i = Math.floor(low / step); i <= Math.floor(high / step); i++) {
        const y = Math.min(high, (i + 1) * step)
        let z: number
        if (y === high) z = coord(t1, 0)
        else if (e.length === 2) z = coord((y - ya) / (yb - ya), 0)
        else {
          let a = t0,
            b = t1
          for (let k = 0; k < 32; k++) {
            const m = (a + b) / 2
            if (coord(m, 1) < y) a = m
            else b = m
          }
          z = coord((a + b) / 2, 0)
        }
        include(i, x, z)
        x = z
      }
    }
  }
  for (const s of shapes) for (const c of s.contours) for (const e of c.edges) walk(e)
  return rows
}
