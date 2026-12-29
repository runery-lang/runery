import { path } from '../dist/index.js'

// A free o is a ring. On a stem we need the same overshoot and outside
// stroke but a deeper notch where the shoulder leaves the upright.
export function joinedBowls({ width, w, h, x, roundness, serif, slant }, historical = false) {
  if (historical) return { definitions: '', leftBowl: 'o.bowl', rightBowl: 'o.bowl' }
  const bowl = joinedProfile(440 * width, x, { w, h, roundness, serif, slant, legacy: true })
  return {
    definitions:
      '_leftBowl: bowl=path ' +
      bowl.d +
      '\n_rightBowl: bowl=path ' +
      bowl.scale(-1, 1).translate(440 * width, 0).d +
      '\n',
    leftBowl: '_leftBowl.bowl',
    rightBowl: '_rightBowl.bowl',
  }
}

export function joinedProfile(
  distance,
  x,
  { w, h, roundness, serif, slant, notch = 0, inner, peak = 0, legacy = false },
) {
  // The post is either a sheared serif outline or a pen stroke already
  // laid along the slant. Match its actual width across a horizontal cut.
  const normal = Math.cos((slant * Math.PI) / 180)
  const span = serif ? w : (h + (w - h) * normal ** 1.4) / normal
  const rail = span / 2
  const mid = x / 2
  const right = distance + rail
  const crown = distance * 0.53
  const inside = distance * 0.505
  const ry = mid + 10
  const t = ry - h
  const k =
    0.552285 +
    (roundness - 1) *
      (legacy
        ? 0.24
        : roundness > 1
          ? 0.188 - 0.42 * Math.abs(notch) - 1.95 * Math.max(0, -notch)
          : 0.24 - 0.86 * Math.max(0, notch))
  // The counter has a shorter radius than the outside. Reduce the
  // flattening at its diagonals as the outer drawing gets rounder.
  const innerK = inner ?? (legacy ? k : k + 0.22 * Math.max(0, 0.552285 - k))
  const side = right - span
  const turn = (right - crown) * k
  const reach = (crown - rail) * (legacy ? 0.56 : 0.53 - Math.max(0, roundness - 1) * 0.22)
  // At a horizontal tangent, curvature is proportional to the vertical
  // control offset divided by the squared horizontal handle length.
  // Match curvature on either side of the outside crest.
  const lift = ry - ry * (1 - k) * (reach / turn) ** 2
  const entry = x * (0.275 + notch)
  const shoulder = rail + (crown - rail) * 0.14
  // Hide the ends inside the post. Leave a two-unit run of its inner
  // edge exposed at mid-height, tangent to the counter on both sides.
  // A point contact here risks a self-touching outline after rounding.
  const overlap = rail - 8

  // A deliberate corner has equal and opposite tangent slopes. Adjust
  // the two handles by their own reaches so asymmetric joins stay balanced.
  const near=ry-peak*reach, far=ry-peak*turn, shoulderY=lift-peak*reach
  const bowl = path(overlap, entry - 7)
    .cubic(shoulder, shoulderY, crown - reach, near, crown, ry)
    .cubic(crown + turn, far, right, ry * k, right, 0)
    .cubic(right, -ry * k, crown + turn, -far, crown, -ry)
    .cubic(crown - reach, -near, shoulder, -shoulderY, overlap, 7 - entry)
    .line(overlap, -1)
    .line(rail, -1)
    .cubic(rail, -t * innerK, inside - (inside - rail) * innerK, -t, inside, -t)
    .cubic(inside + (side - inside) * innerK, -t, side, -t * innerK, side, 0)
    .cubic(side, t * innerK, inside + (side - inside) * innerK, t, inside, t)
    .cubic(inside - (inside - rail) * innerK, t, rail, t * innerK, rail, 1)
    .line(overlap, 1)
    .close()
    .translate(0, mid)
  return bowl
}
