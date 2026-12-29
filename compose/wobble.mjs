// On open pen strokes, measure a turn and return between three successive
// inflections. Excluding incomplete end lobes keeps terminals out of the test.
import { section } from '../dist/index.js'

const degrees = 180 / Math.PI
export function reversals(samples) {
  const zeros = []
  let prev,
    theta = samples[0]?.g ?? 0,
    last,
    zero
  for (const a of samples) {
    if (last) theta += Math.atan2(Math.sin(a.g - last.g), Math.cos(a.g - last.g))
    last = a
    if (!a.k) {
      zero = { s: a.s, p: a.p, angle: theta }
      continue
    }
    if (prev && prev.k * a.k < 0) {
      const t = prev.k / (prev.k - a.k)
      const mix = (x, y) => x + t * (y - x)
      zeros.push(
        zero ?? {
          s: mix(prev.s, a.s),
          angle: mix(prev.theta, theta),
          p: a.p.map((x, i) => mix(prev.p[i], x)),
        },
      )
    }
    zero = undefined
    prev = { ...a, theta }
  }
  const pairs = []
  let j = 0
  for (let i = 2; i < zeros.length; i++) {
    const [a, b, c] = zeros.slice(i - 2, i + 1)
    const dx = c.p[0] - a.p[0],
      dy = c.p[1] - a.p[1],
      L = Math.hypot(dx, dy)
    if (L < 1e-6) continue
    const turns = [(b.angle - a.angle) * degrees, (c.angle - b.angle) * degrees]
    if (turns[0] * turns[1] >= 0) continue
    let low = 0,
      high = 0
    while (j < samples.length && samples[j].s < a.s) j++
    for (let k = j; k < samples.length && samples[k].s < c.s; k++) {
      const { p } = samples[k]
      const h = ((p[1] - a.p[1]) * dx - (p[0] - a.p[0]) * dy) / L
      low = Math.min(low, h)
      high = Math.max(high, h)
    }
    pairs.push({
      at: b.p,
      heading: b.angle,
      start: a.s,
      end: c.s,
      turns,
      excess: 2 * Math.min(...turns.map(Math.abs)),
      excursion: high - low,
    })
  }
  return pairs
}

// Advisory, not a score or an instruction to alter deliberate waves.
export function penWobbles(samples, shape) {
  const hits = []
  for (const a of reversals(samples)) {
    if (a.excess < 12 || Math.max(...a.turns.map(Math.abs)) > 45) continue
    const hit = section(shape, a.at, [-Math.sin(a.heading), Math.cos(a.heading)]).ink.find(
      ([l, r]) => l <= 0 && r >= 0,
    )
    if (!hit) continue
    const width = hit[1] - hit[0],
      span = a.end - a.start
    if (width > 0 && span >= 4 * width && a.excursion >= 0.2 * width)
      hits.push({ at: a.at, start: a.start, excess: a.excess, span, width, excursion: a.excursion })
  }
  return hits
}
