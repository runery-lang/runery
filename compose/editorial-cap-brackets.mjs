// Editorial's post, arm and bowl are still independent here. Leave a
// horizontal landing between each interior bracket and the start of its
// lobe. Otherwise a wide bracket can clip the first few units of a bowl
// before its hairline changes weight.
import { Shape } from '../dist/index.js'
import { bracketProfile } from './ends.mjs'

export function fitCounterPost(post, stem, upper, lower) {
  const tips = post.contours[0].edges.map((e) => e[0])
  const mid = (post.bounds.top + post.bounds.bottom) / 2
  function inset(bowl, top) {
    if (!bowl) return 1
    // Both entries of a lobe terminate in horizontal tangents. The inner
    // one is nearer the stem. Read the actual shoulder of the drawing.
    const rails = bowl.contours[0].edges.filter((e) => e.length === 4).flatMap((e) => [e[0], e[3]])
    const room = Math.min(...rails.map(([x]) => x)) - stem
    // Keep the reach control responsive as room gets tight. For the last
    // quarter of the opening, ease the projection towards the bowl.
    const span = Math.max(...tips.filter(([, y]) => (top ? y > mid : y <= mid)).map(([x]) => x)) - stem
    const free = room * 0.72
    if (span <= free) return 1
    const t = span - free,
      reserve = room * 0.2
    return (free + (reserve * t) / (reserve + t)) / span
  }
  const head = inset(upper, true),
    foot = inset(lower, false)
  if (head === 1 && foot === 1) return post
  return post.map(([x, y]) => [x > stem ? stem + (x - stem) * (y > mid ? head : foot) : x, y])
}

const angled = 'AKRVWYk'
const stems = 'ABDEFGHIJKLMNPRTUVWYÆÐŒÞ'
const close = (a, b) => Math.abs(a - b) < 0.001

// Work in the local frame of the lip and the receiving rail. The rail's
// tangent determines the two distances available to a bracket.
function turn(key, p, edges, i) {
  const edge = edges[i]
  if (edge.length !== 4) return
  const horizontal = close(edge[0][1], edge[1][1]),
    reverse = close(edge[2][1], edge[3][1])
  if (horizontal === reverse) return
  const [a, , c, d] = reverse ? edge.slice().reverse() : edge
  const step = reverse ? -1 : 1
  const index = (n) => (i + n * step + edges.length) % edges.length
  const rail = edges[index(1)]
  const front = edges[index(-1)]
  // A bowl or J hook can share the lip's height, but a serif always
  // has a straight ledge or a cut end on its exposed side.
  if (rail.length !== 2 || front.length !== 2) return
  const y = a[1],
    dy = d[1] - y
  const crosspiece = key === 'G' && Math.abs(y - p.capHeight * 0.365) < 32
  const lip = Math.min(y, (key === 'k' ? p.xHeight : p.capHeight) - y)
  if (!crosspiece && !close(lip, p.lip + (p.serifStyle === 'slab' ? 8 : 0)) && !close(lip, p.hair)) return
  if (Math.abs(dy) < 1 || Math.abs(dy) > 140 || Math.abs(d[1] - c[1]) < 0.1) return
  const slope = (d[0] - c[0]) / (d[1] - c[1])
  const run = d[0] - a[0] - dy * slope
  if (Math.abs(run) < 2 || Math.abs(slope) > 1.3) return
  const diagonal = Math.abs(slope) > 0.01
  if (diagonal && (!angled.includes(key) || (key === 'R' && p.legForm !== 'straight'))) return
  const side = slope * Math.sign(run * dy)
  const set = (v) => (edges[i] = reverse ? v.reverse() : v)
  const t = (p.tension - 0.55) / 0.33

  if (p.serifStyle === 'slab') {
    // On an acute join the default sheared quarter circle is flattened
    // along the whole serif. Use a true tangent fillet for that corner,
    // retaining the short approach along the arm.
    if (!diagonal) return
    if (key !== 'k' && ((key !== 'Y' && (side < 0.45 || key !== 'K')) || y < p.capHeight / 2)) return
    const split = Math.hypot(rail[1][0] - rail[0][0], rail[1][1] - rail[0][1]) < 45
    const flat = edges[index(-1)],
      arm = edges[index(split ? 2 : 1)]
    if (flat.length !== 2 || arm.length !== 2 || !close(flat[0][1], flat[1][1])) return
    const [inside, outside] = reverse ? arm.slice().reverse() : arm
    const x = outside[0] - inside[0],
      h = outside[1] - inside[1]
    const length = Math.hypot(x, h)
    if (length < 80 || Math.sign(h) !== Math.sign(dy)) return
    const dir = [x / length, h / length],
      sign = Math.sign(run)
    const axis = [inside[0] + ((y - inside[1]) * x) / h, y]
    const span = Math.abs(axis[0] - flat[reverse ? 1 : 0][0])
    const angle = Math.acos(sign * dir[0]),
      coefficient = ((4 / 3) * Math.tan(angle / 4)) / Math.tan(angle / 2)
    const reach = key === 'k' ? 0.5 * span : key === 'Y' ? 0.63 * span : Math.min(0.65 * span, 16 + 0.48 * (p.lip + 8) + 0.15 * p.bracket)
    const point = (l) => [axis[0] + l * dir[0], axis[1] + l * dir[1]]
    const start = [axis[0] - sign * reach, y],
      end = point(reach)
    const shoulder = point(reach + Math.hypot(d[0] - inside[0], d[1] - inside[1]))
    set([start, [axis[0] - sign * reach * (1 - coefficient), y], point(reach * (1 - coefficient)), end])
    edges[index(-1)] = reverse ? [start, flat[1]] : [flat[0], start]
    if (split) edges[index(1)] = reverse ? [shoulder, end] : [end, shoulder]
    const startArm = split ? shoulder : end
    edges[index(split ? 2 : 1)] = reverse ? [outside, startArm] : [startArm, outside]
    return
  }

  const handles = (tx, ty, rise = Math.abs(dy)) => {
    // Move the landing along the actual rail. Never tilt the straight
    // stem to compensate for the changed depth of its bracket.
    const h = Math.sign(dy) * rise
    const end = [d[0] + (h - dy) * slope, y + h]
    edges[index(1)] = reverse ? [rail[0], end] : [end, rail[1]]
    set([a, [a[0] + run * tx, y], [end[0] - h * slope * ty, end[1] - h * ty], end])
  }
  if (diagonal) {
    // Project the shoulder onto the rail. A long, thin serif needs
    // a longer run into the stem than a short one at the same angle.
    const flare = p.serifStyle === 'flare'
    const rise = flare
      ? Math.hypot(0.58 * dy, 0.38 * run)
      : Math.hypot((p.serifStyle === 'wedge' ? 1 : 0.84) * dy, 0.42 * run)
    if (flare) {
      // An oblique can shorten the inside shoulder of Y as the fork
      // projects towards vertical. Retain its original length along
      // the arm, with the end of the lip and the rail angle fixed.
      const rail = slope * p.width
      const projected = rail + Math.tan((p.slant * Math.PI) / 180)
      const support = key === 'Y' && side < 0 ? Math.max(1, Math.hypot(1, rail) / Math.hypot(1, projected)) : 1
      return handles(0.59 + 0.1 * t, 0.34 + 0.08 * t, rise * support)
    }
    if (p.serifStyle === 'wedge' && !'KY'.includes(key)) {
      const bevel = 0.465 + 0.28 * (p.tension - 0.71)
      return handles(bevel, bevel + 0.045, rise)
    }
    if (p.serifStyle === 'wedge') {
      const bevel = Math.hypot(0.9 * dy, (key === 'K' ? 0.45 : 0.42) * run)
      // Carry the shoulder a little farther along the left fork as
      // its acute angle opens towards vertical in an oblique.
      const open = key === 'Y' && slope < 0 ? Math.min(1, Math.max(0, p.slant / 12)) : 0
      return side > 0
        ? handles((0.6 + 0.1 * t) * (1 - 0.03 * open), 0.7 + 0.05 * t, bevel * (1 + 0.05 * open))
        : handles(0.5 + 0.08 * t, 0.67 - 0.08 * t, bevel)
    }
    const [, [across], [, height]] = bracketProfile('bracketed', p.tension)(1, 1).contours[0].edges[0]
    return handles(across, 1 - height, rise)
  }
  // At the G bar the whole width of a bracket meets an extended flat.
  // A short, round shoulder keeps the lower opening clear.
  if (crosspiece && (p.serifStyle === 'wedge' || p.serifStyle === 'flare')) {
    const pull = 0.75 + 0.1 * t
    return handles(pull, pull, Math.abs(dy) * (p.serifStyle === 'flare' ? 0.66 : 0.6))
  }
  if (p.serifStyle === 'wedge') {
    const bevel = 0.465 + 0.28 * (p.tension - 0.71)
    return handles(bevel, bevel + 0.045, 0.75 * Math.abs(dy))
  }
  if (p.serifStyle === 'bracketed' && Math.abs(dy) > 25 && !crosspiece) {
    const depth = Math.abs(dy)
    const ease = Math.min(1, (depth - 25) / 6)
    const pull = p.tension + 0.72 * (1 - p.tension) * ease * ease * (3 - 2 * ease)
    return handles(pull, pull, depth - Math.max(depth - 31, 0) * 0.65)
  }
  if (close(front[0][1], front[1][1])) {
    // A bracket that lands on a bar or counter has no exposed tip.
    // Match the shorter turn to the room below the interior rail.
    if (p.serifStyle === 'flare') {
      const pull = 0.55 + 0.13 * t
      return handles(pull, pull, 0.66 * Math.abs(dy))
    }
    return
  }
  // On the long free flares keep the stem approach nearly vertical
  // and the lip approach nearly level. Between them one rounded turn
  // replaces the triangular swelling where the stem starts to widen.
  if (p.serifStyle === 'flare') return handles(0.929 + 0.046 * t, 0.915 + 0.061 * t, 0.7 * Math.abs(dy))
}
// An oblique to the left turns the right wall of a short lobe into
// an extended diagonal. Its two vertical handles give back a quarter
// of the sweep introduced by the shear. The side and the horizontal
// extremities remain fixed, keeping the selected width and pressure.
function lobeWall(edge, lean, inset) {
  if (edge.length !== 4) return edge
  const [a, b, c, d] = edge
  if (Math.abs(a[0] - d[0]) < 90 || Math.abs(a[1] - d[1]) < 90) return edge
  const pull = (v, point) => [v[0], v[1] + (point[1] - v[1]) * lean * 0.25]
  const side = (v, point) => [v[0] + (point[0] - v[0]) * inset, v[1]]
  if (a[0] === b[0] && c[1] === d[1]) return [a, pull(b, a), side(c, d), d]
  if (a[1] === b[1] && c[0] === d[0]) return [a, side(b, a), pull(c, d), d]
  return edge
}

export function capitalBrackets(key, shape, p) {
  if (!stems.includes(key) && !(key === 'k' && p.serifStyle === 'slab')) return shape
  const backslant = 'BPRÞ'.includes(key) && p.slant < 0 ? -Math.tan((p.slant * Math.PI) / 180) / p.width : 0
  const contours = shape.contours.map((c, i) => {
    // Match the width of the top and bottom turns to the height left
    // between the two bars of B as those bars gain weight.
    const inset = key === 'B' && i > 0 ? Math.max(0, p.hair - 16) / 200 : 0
    const edges = backslant || inset ? c.edges.map((e) => lobeWall(e, backslant, inset)) : c.edges.slice()
    for (let i = 0; i < edges.length; i++) turn(key, p, edges, i)
    return Shape.from(edges, c.closed)
  })
  let result = contours[0].compound(...contours.slice(1))
  for (const [name, point] of Object.entries(shape.anchors)) result = result.anchor(name, ...point)
  return result
}
