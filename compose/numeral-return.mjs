import { path } from '../dist/index.js'

// A cubic with orthogonal end tangents has endpoint radius
// 3 * handle² / (2 * remaining perpendicular distance). The two
// constraints share both handles. Solve in fractions of the available
// space, so the same construction works at any drawing scale.
function neck(width, height, floorRadius, neckRadius, x, y) {
  const a = (2 * floorRadius * height) / (3 * width ** 2)
  const b = (2 * neckRadius * width) / (3 * height ** 2)
  for (let i = 0; i < 20; i++) {
    const u = x * x - a * (1 - y)
    const v = y * y - b * (1 - x)
    if (Math.max(Math.abs(u), Math.abs(v)) < 1e-12) return [x, y]
    const det = 4 * x * y - a * b
    if (Math.abs(det) < 1e-12) break
    const dx = (2 * y * u - a * v) / det
    const dy = (2 * x * v - b * u) / det
    // Keep Newton steps inside the rectangle bounded by the tangents.
    let step = 1
    while (step > 1e-6 && [x - step * dx, y - step * dy].some((t) => !(t > 0 && t < 1))) step /= 2
    if (step <= 1e-6) break
    x -= step * dx
    y -= step * dy
  }
  throw Error('Scoop neckRadius and balance cannot fit this counter. Reduce the radius or the balance.')
}

// Two vertical strokes meet at a horizontal floor. A left or right join
// can be oblique, with independent interior and exterior landing heights.
// Each handle measures a fraction of its own horizontal or vertical run.
export function scoop(span, left, right, options = {}) {
  const {
    base = 0,
    center = span / 2,
    offset = 0,
    weight = span * 0.22,
    inset = weight,
    thin = 0.1 * (Math.min(left, right) - base),
    start = left,
    end = right,
    k = 0.56,
    inner = 0.58,
    lx = k,
    ly = k,
    rx = k,
    ry = k,
    ilx = inner,
    ily = inner,
    irx = inner,
    iry = inner,
  } = options
  for (const amount of [k, inner, lx, ly, rx, ry, ilx, ily, irx, iry])
    if (!Number.isFinite(amount) || amount < 0.01 || amount > 0.99)
      throw Error('Scoop handle fractions must be between 0.01 and 0.99')
  const x = center + offset,
    y = base + thin,
    rail = span - weight
  if (
    ![span, left, right, base, center, x, weight, inset, thin, start, end].every(Number.isFinite) ||
    !(
      weight > 0 &&
      inset > 0 &&
      thin > 0 &&
      inset < x &&
      x < rail &&
      0 < center &&
      center < span &&
      base < Math.min(left, right) &&
      y < Math.min(start, end)
    )
  )
    throw Error('A scoop needs positive strokes and a floor below both joins, with room for its counter')
  const { neckRadius, balance = 1, blend = 1 } = options
  let arm = ilx,
    rise = ily
  if (neckRadius === undefined) {
    if (options.balance !== undefined || options.blend !== undefined)
      throw Error('Scoop balance and blend need neckRadius')
  } else {
    if (!Number.isFinite(neckRadius) || neckRadius <= 0) throw Error('Scoop neckRadius must be positive')
    if (!Number.isFinite(balance) || balance <= 0) throw Error('Scoop balance must be positive')
    if (!Number.isFinite(blend) || blend < 0 || blend > 1) throw Error('Scoop blend must be between 0 and 1')
    if (blend > 0) {
      const radius = (1.5 * ((rail - x) * irx) ** 2) / ((end - y) * (1 - iry))
      const [h, v] = neck(x - inset, start - y, radius * balance, neckRadius, ilx, ily)
      arm += blend * (h - ilx)
      rise += blend * (v - ily)
      if ([arm, rise].some((t) => t < 0.01 || t > 0.99))
        throw Error('Scoop neckRadius and balance leave too little handle clearance')
    }
  }
  const landmarks = {
    left: [0, left],
    right: [span, right],
    floor: [center, base],
    start: [inset, start],
    end: [rail, end],
    inside: [x, y],
  }
  const ink = path(...landmarks.left)
    .cubic(0, left + (base - left) * ly, center * (1 - lx), base, ...landmarks.floor)
    .cubic(center + (span - center) * rx, base, span, right + (base - right) * ry, ...landmarks.right)
    .line(...landmarks.end)
    .cubic(rail, end + (y - end) * iry, x + (rail - x) * irx, y, ...landmarks.inside)
    .cubic(x + (inset - x) * arm, y, inset, start + (y - start) * rise, ...landmarks.start)
    .close()
  return { path: ink, landmarks }
}

// A ball terminal turns from a vertical neck through the side and tip,
// then meets the outer wall. Both landings share the scoop coordinate
// system. Reflect by putting the tip below both landings.
export function ball(span, left, start, top, options = {}) {
  const {
    inset = 0.68 * span,
    center = 0.5 * span,
    side = start + 0.58 * (top - start),
    neck = 0.28 * Math.abs(side - start),
    lead = 0.47 * Math.abs(side - start),
    rise = 0.56 * Math.abs(top - side),
    rx = 0.56 * (span - center),
    lx = 0.56 * center,
    fall = 0.6 * Math.abs(top - left),
  } = options
  const sign = Math.sign(top - start)
  if (
    ![span, left, start, top, inset, center, side].every(Number.isFinite) ||
    !(
      0 < inset &&
      inset < span &&
      0 < center &&
      center < span &&
      [left, side].every((y) => sign * (y - start) > 0 && sign * (top - y) > 0)
    )
  )
    throw Error(
      'A ball needs positive width, inset and center inside the span, and left and side between start and top',
    )
  const leg = Math.abs(side - start)
  const limits = [leg, leg, Math.abs(top - side), span - center, center, Math.abs(top - left)]
  if ([neck, lead, rise, rx, lx, fall].some((h, i) => !Number.isFinite(h) || !(h > 0 && h < limits[i])))
    throw Error('Ball handle lengths must be positive and shorter than their horizontal or vertical run')
  const landmarks = { left: [0, left], start: [inset, start], side: [span, side], tip: [center, top] }
  const ink = path(...landmarks.start)
    .cubic(inset, start + sign * neck, span, side - sign * lead, ...landmarks.side)
    .cubic(span, side + sign * rise, center + rx, top, ...landmarks.tip)
    .cubic(center - lx, top, 0, left + sign * fall, ...landmarks.left)
    .close()
  return { path: sign < 0 ? ink.reverse() : ink, landmarks }
}
