// Keep the hand-drawn terminals and spine. Expose paired handles at the
// horizontal tangencies in .letters, so a counter edit cannot move its
// landmarks, change stroke weight or break either tangent.
import { Shape } from '../dist/index.js'

const n = (x) => Number(x.toFixed(6))
const ramp = (x) => Math.max(0, Math.min(x, 1))

// At a horizontal cubic join the radius is proportional to the square
// of the tangent handle divided by the rise of the opposite handle.
// Solve for the incoming length after applying the paired outgoing pull.
function radiusPull(before, [a, b, c, d], amount) {
  const h = (a[0] - b[0]) * (1 + amount)
  const rise = c[1] - a[1] + amount * (c[1] - d[1])
  const target = h * Math.sqrt(Math.abs((before[1][1] - a[1]) / rise))
  return (Math.abs(target / (before[2][0] - a[0])) - 1) / amount
}

function curvedCapital(shape, params, draw, stroke) {
  const edges = shape.contours[0].edges
  const ink = edges.map((e) => e.map(([x, y]) => [n(x), n(y)]))
  const length = edges.length
  function pull(i, j, name, amount = 1, scale = 1) {
    const index = (i + length) % length
    const e = edges[index]
    if (e.length !== 4) return
    const pivot = e[j === 1 ? 0 : 3]
    ink[index][j] = e[j].map((control, axis) => {
      const span = (control - pivot[axis]) * scale
      const v = n(pivot[axis] + span)
      const delta = n(span * amount)
      return delta ? '$(' + v + (delta > 0 ? '+' : '') + delta + '*' + name + ')' : v
    })
  }
  for (let i = 0; i < length; i++) {
    const before = edges.at(i - 1),
      after = edges[i]
    if (stroke && after.length === 4) {
      const [y, h] = [after[0][1], after[3][1]]
      const sweep = (name, { elbow = false, horizontal = 1, balance = 0 } = {}) => {
        const first = after[0][1] === after[1][1]
        pull(i, 1, name, first ? horizontal : 1)
        pull(i, 2, name, first ? 1 : horizontal)
        if (elbow) pull(i + 1, 1, name, -1)
        if (balance && first && before.length === 4 && before[2][1] === y)
          pull(i - 1, 2, name, balance * radiusPull(before, after, params[name]))
      }
      stroke(y, h, sweep)
    }
    const y = after[0][1]
    if (!draw || before.length !== 4 || after.length !== 4 || before[2][1] !== y || after[1][1] !== y) continue
    draw(
      y,
      (name, a = 0, b = 0, incoming = 1) => {
        pull(i - 1, 2, name, incoming)
        pull(i, 1, name)
        if (typeof a === 'string') pull(i - 1, 1, a)
        else if (a) pull(i - 1, 1, name, a)
        if (b) pull(i, 2, name, b)
      },
      (name, elbow = 1) => {
        // The two sides of the S counter leave the same broad tangent.
        // Tighten the shorter approach into the spine progressively.
        pull(i, 1, name, 1, 0.98)
        pull(i - 1, 2, name, 1, 0.98)
        pull(i - 1, 1, name, -0.25, 0.96)
        pull(i - 2, 2, name, -0.25, 0.94 * elbow)
      },
    )
  }
  const controls = Object.entries(params)
    .map(([k, v]) => k + '=' + n(v))
    .join(' ')
  const path = ink.map((e) => (e.length === 4 ? 'C' : 'L') + e.slice(1).flat().join(' ')).join('')
  const holes = shape.contours
    .slice(1)
    .map((c) => Shape.from(c.edges, c.closed).d)
    .join('')
  return 'params ' + controls + '; ink=path M' + ink[0][0].join(' ') + path + 'Z' + holes
}

export function editorialTurns(drawings, p, part, substitutions) {
  const lean = Math.tan((p.slant * Math.PI) / 180) / p.width
  const pressure = (112 - p.stem) / 112
  const hair = (p.hair - 16) / 16
  const build = (key, params, draw, stroke) => {
    const source = curvedCapital(drawings.get(key), params, draw, stroke)
    const name = { Æ: 'AE', Œ: 'OE' }[key] ?? key
    substitutions.set(key, part('capital' + name, source))
  }

  // The head of T reflects the same open turn as E. Its horizontal
  // arm and the two faces of the middle spur share a single pull. In a
  // condensed cut preserve the absolute inset on the shortened arm.
  const inset = 1 / Math.min(1, p.width)
  for (const key of 'EFTÆŒ') {
    build(key, { spur: -0.07 }, null, (y, h, sweep) => {
      const run = Math.abs(y - h)
      const level = (y + h) / 2
      if (Math.min(y, h) > p.capHeight * 0.6 && run > 120) sweep('spur', { horizontal: inset })
      if (key !== 'T' && Math.abs(level - p.capHeight / 2) < 100 && run > 60)
        sweep('spur', { horizontal: inset })
    })
  }

  // Transfer some turn from the R leg to its elbow without shifting
  // the contact or either end of the exit stroke.
  if (p.legForm === 'swept') {
    // With forward lean the rising leg approaches vertical (the original
    // tangent runs one unit left per four up). Pull the short horizontal
    // handle with it to keep the radius even across the foot.
    const t = ramp((lean - 0.15) * 10)
    const upright = t * t * (3 - 2 * t)
    // Ease the two radii together first. The elbow only needs the
    // additional pull as its tangent gets close to vertical.
    const leg = -0.1 - 0.04 * upright * upright
    build('R', { leg }, null, (y, h, sweep) => {
      if (y === 18 && h > 110) sweep('leg', { elbow: true, balance: upright })
    })
  }

  // A thinner wall opens out the upper counter of S. Carry half that
  // extra span into both crown handles as the oblique opens the bend.
  // The wider lower curve needs less compensation for the same travel.
  const width = Math.max(0, 0.48 * pressure + 0.012 * hair + 0.08 * lean)
  const crown = Math.min(0.092, width * ramp(10 * lean))
  build('S', { crown, floor: 0.7 * crown }, (y, _, wall) => {
    const side = y > p.capHeight - 26 && y < p.capHeight ? 'crown' : y > 0 && y < 30 ? 'floor' : null
    if (!side) return
    wall(side, side === 'crown' ? 1 - 0.01 * ramp((p.hair - 17) / 8) : 1)
  })

  // C and G share the short fold into the upper spur. The lower curve
  // of G continues into the counter. C has a free terminal instead.
  const light = ramp(pressure * 7)
  // A strongly inclined spur projects farther than one fifth of its
  // height across this turn. Take part of that extension out of both
  // handles so the short transition stays clear of the broad crown.
  const extension = Math.max(0, lean - 0.2)
  for (const key of 'CG') {
    const tip = -(key === 'C' ? 0.2 : 0.175) * ramp(8 * lean) - 0.1 * extension
    const floor = (key === 'C' ? -0.04 : -0.032) * light
    build(key, { tip, floor }, (y, pair) => {
      if (Math.abs(p.capHeight - y - 33) < 0.01) pair('tip', 0, 0.25)
      if (y < (key === 'C' ? 0 : 32)) pair('floor')
    })
  }
  // In reverse italics the hook turns back under the stem. Give the
  // long entry more room than the short exit. As the hairline rises,
  // lift the approach to the floor, easing off on compressed cuts.
  const returnLean = ramp(-9 * lean)
  const hook = 0.04 * returnLean
  const lift = Math.max(0, p.hair - 16) * ramp((p.width - 0.88) / 0.14) * returnLean
  const spread = ((p.width - 1) / 0.13) * returnLean
  const throat = (1 - 0.4 * hook) * (1 - lift / 69) * (1 - 0.03 * spread) - 1
  build('J', { hook, throat, floor: 0.75 * hook }, (y, pair) => {
    if (y > 0 && y < 28) pair('hook', 'throat', 0, 1.5)
    if (y < 0) pair('floor')
  })
}
