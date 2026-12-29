import { section } from '../dist/index.js'

const round = (n) => Math.round(n * 100) / 100
const edges = (s, y) => {
  const row = section(s, [0, y]).ink
  if (row.length) return [row[0][0], row.at(-1)[1]]
}

// The diagonals join an upright on M and N. Compare *each* rail with H
// over the full bracket, so a left bump cannot cancel a right indentation.
export function reviewRails({ drawing, cap, measurements, fail }) {
  const reference = drawing('H')
  if (reference) {
    const mid = edges(reference, cap / 2)
    for (const key of 'MN') {
      const shape = drawing(key)
      if (!shape) continue
      const center = edges(shape, cap / 2)
      if (!mid || !center) {
        fail(key, 'missing_rail', { at: cap / 2 })
        continue
      }
      let worst = { overhang: 0 }
      for (const inset of [1, 3, 6, 12, 24, 48, 80, 112]) {
        for (const y of [cap - inset, inset]) {
          const h = edges(reference, y)
          const actual = edges(shape, y)
          if (!h || !actual) {
            fail(key, 'missing_rail', { at: y })
            break
          }
          for (const side of [0, 1]) {
            const expected = center[side] + h[side] - mid[side]
            const overhang = round((actual[side] - expected) * (side ? 1 : -1))
            if (overhang > worst.overhang) worst = { overhang, side: side ? 'right' : 'left', at: y }
          }
        }
      }
      measurements[key] = worst
      if (worst.overhang > 1) fail(key, 'diagonal_overhang', { ...worst, limit: 1 })
    }
  }
  for (const key of '14') {
    const shape = drawing(key)
    if (!shape) continue
    const start = edges(shape, cap - 1)
    const finish = edges(shape, cap - 6)
    const slopeRun = start && finish ? round(start[0] - finish[0]) : 0
    measurements[key] = { slopeRun }
    if (slopeRun < 1) fail(key, 'stepped_flag', { slopeRun, min: 1 })
    if (key === '4') {
      const bar = edges(shape, (cap * 220) / 700)
      const inset = bar && round(bar[0] - shape.bounds.left)
      measurements[key].barInset = inset
      if (!bar || inset > 1) fail(key, 'bar_overhang', { inset, limit: 1 })
    }
  }
}

// Detect tiny steps when the two arms meet. The outside of the right
// stroke continues straight through the fork. A deliberately curved return
// starts farther below the baseline. Allow for the change in slope at left.
export function reviewFork(shape, arm, fail, key = 'y', level = 0) {
  const [lo, hi] = [-0.05, 0.05].map((y) => section(shape, [0, level + y]).ink)
  if (lo.length !== 1 || hi.length !== 1) {
    fail(key, 'split_junction', { below: lo.length, above: hi.length })
    return
  }
  const step = round(Math.max(...lo[0].map((u, i) => Math.abs(u - hi[0][i]))))
  arm.step = step
  if (step > 1) fail(key, 'fork_step', { step, limit: 1 })
}

// Only compare straight runs of a designed pair. A normal probe close to
// the crotch can cross the *other* arm. Project a short strip of the final
// ink instead. This also works for a leg and arm at different heights.
function leanWeight(shape, y, i) {
  const rows = [-3, 0, 3].map((dy) => section(shape, [0, y + dy]).ink)
  if (rows.some((row) => row.length !== 2)) return
  const mid = ([a, b]) => (a + b) / 2
  const slope = (mid(rows[2][i]) - mid(rows[0][i])) / 6
  const [a, b] = rows[1][i]
  return round((b - a) / Math.hypot(1, slope))
}

export function reviewBranches({ drawing, settings, measurements, fail, forkHeight = 317 }) {
  const { cap, x, reach, lip, rise } = settings
  const inset = (reach ? lip + rise : 0) + 9
  for (const key of 'YKk') {
    const shape = drawing(key, false)
    if (!shape) continue
    const high = (key === 'k' ? x : cap) - inset
    const a = leanWeight(shape, high, key === 'Y' ? 0 : 1)
    const b = leanWeight(shape, key === 'Y' ? high : inset, 1)
    if (!a || !b) {
      fail(key, 'arm_count', { levels: key === 'Y' ? [high] : [inset, high], expected: 2 })
      continue
    }
    const arms = key === 'Y' ? { left: a, right: b } : { arm: a, leg: b }
    arms.disparity = round((100 * Math.abs(a - b)) / Math.max(a, b))
    measurements[key] = arms
    if (arms.disparity > 8) fail(key, 'arm_imbalance', { ...arms, limit: 8 })
    if (key === 'Y') reviewFork(shape, arms, fail, key, (cap * forkHeight) / 700)
  }
}
