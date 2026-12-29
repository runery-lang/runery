import { coverage } from '../dist/coverage.js'
import { metricRound } from '../dist/metrics.js'

// Minkowski disk, bounded using analytic extrema in horizontal bands.
// Each band's left and right extremes bound all the ink inside that band.
// Project the right side into neighboring bands as well as its own.
// The true vertical separation of two bands is at least dy, so supplying
// sqrt(d²-dy²) horizontally proves the requested Euclidean separation.
export function diskClearance(minimum = 26, step = 4, except) {
  if (
    !Number.isFinite(minimum) ||
    minimum < 0 ||
    minimum > 1000 ||
    !Number.isFinite(step) ||
    step < 1 ||
    step > 1000
  )
    throw Error('Use a finite distance in [0,1000] and a band height in [1,1000]')
  const memo = new WeakMap(),
    radius = Math.ceil(minimum / step) + 1
  const dilation = Array.from({ length: radius + 1 }, (_, n) => {
    const dy = Math.max(0, n - 1) * step
    return dy <= minimum ? Math.sqrt(minimum ** 2 - dy ** 2) : -1
  })
  function profile(g) {
    if (!memo.has(g)) {
      const rows = coverage(g.layers, step),
        expanded = new Map(),
        left = []
      for (const [y, { l, r }] of rows) {
        left.push([y, l])
        for (let j = -radius; j <= radius; j++) {
          const pad = dilation[Math.abs(j)]
          if (pad < 0) continue
          if (r + pad > (expanded.get(y + j) ?? -Infinity)) expanded.set(y + j, r + pad)
        }
      }
      memo.set(g, { left, expanded, pairs: new WeakMap() })
    }
    return memo.get(g)
  }
  return (a, b, x, y) => {
    if (!a.bounds || !b.bounds || except?.(x, y)) return
    const A = profile(a)
    if (A.pairs.has(b)) return A.pairs.get(b)
    let extent = -Infinity,
      row = 0
    for (const [i, l] of profile(b).left) {
      const v = A.expanded.get(i)
      if (v !== undefined && v - l > extent) {
        extent = v - l
        row = (i + 0.5) * step
      }
    }
    if (!Number.isFinite(extent)) return
    const gap = a.advance - extent + minimum
    const result = Object.freeze({
      minimum,
      gap,
      y: row,
      required: Math.ceil(extent - Math.min(a.advance, metricRound(a.advance)) - 1e-7),
    })
    A.pairs.set(b, result)
    return result
  }
}
