import { path } from '../dist/index.js'

// Local coordinates put the upright at x=0..width and the crown at y=0.
// The drop belongs to the top contour. It never subtracts from lip weight.
export function flag(width, reach, options = {}) {
  const {
    lip = 15,
    drop = 17,
    rise = 29,
    depth = drop + lip + rise + 37,
    top = 'curved',
    tension = 0.8,
    u = (54 / 61) * (tension / 0.8),
    v = (23 / 29) * (tension / 0.8),
  } = options
  function range(name, value, min, max = 100000) {
    if (!Number.isFinite(value) || value < min || value > max)
      throw Error('Flag ' + name + ' must be between ' + min + ' and ' + max)
  }
  range('width', width, 0.01)
  range('reach', reach, 0.01)
  range('lip', lip, 0.01)
  range('drop', drop, 0)
  range('rise', rise, 0)
  range('tension', tension, 0.15, 0.9)
  // At full tension the default horizontal handle nearly spans the run.
  if (options.u !== undefined) range('u', u, 0.01, 0.99)
  if (options.v !== undefined) range('v', v, 0.01, 0.99)
  if (top !== 'curved' && top !== 'straight') throw Error('Flag top must be curved or straight')
  if (!Number.isFinite(depth) || depth < drop + lip + rise || depth > 100000)
    throw Error('Flag depth must cover drop, lip and rise and be at most 100000')
  const tip = [-reach, -drop],
    lower = [-reach, -drop - lip]
  const join = [0, -drop - lip - rise],
    stem = [width / 2, -depth],
    crown = [width, 0]
  const across = [-reach * (1 - u), lower[1]],
    vertical = [0, join[1] + v * rise]
  const frame = path(...tip)
  if (top === 'straight') {
    frame
      .line(...crown)
      .line(width, -depth)
      .line(0, -depth)
    if (depth > -join[1]) frame.line(...join)
    if (rise) frame.cubic(...vertical, ...across, ...lower)
    else frame.line(...lower)
  } else {
    frame.line(...lower)
    if (rise) frame.cubic(...across, ...vertical, ...join)
    else frame.line(...join)
    if (depth > -join[1]) frame.line(0, -depth)
    frame.line(width, -depth).line(...crown)
    if (drop) frame.cubic((width * 48) / 94, (-drop * 12) / 17, (-reach * 14) / 61, -drop, ...tip)
  }
  return { path: frame.close(), landmarks: { tip, lip: lower, join, stem, crown } }
}
