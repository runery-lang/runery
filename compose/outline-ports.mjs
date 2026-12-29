// A join's angle is given in the upright drawing frame. Width is measured
// perpendicular to the final, slanted stroke. Transform the normal back
// before emitting coordinates so the renderer applies the shear just once.
export function portCoordinates(path, join, slant) {
  if (!/(?:entry|exit)(?:High)?\(/.test(path)) return path
  if (!join) throw Error('Declare join height@angle,width before using entry or exit')
  if (/(entry|exit)High\(/.test(path)) {
    if (!join.high) throw Error('Declare high= on the join line before using high ports')
    path = path.replace(/(entry|exit)High(\([^()]*\))/g, (_, name, args) =>
      portCoordinates(name + args, { ...join.high, w: join.w }, slant))
    if (!/(?:entry|exit)\(/.test(path)) return path
  }
  const angle = (join.d * Math.PI) / 180
  const slope = Math.tan((slant * Math.PI) / 180)
  const x = Math.cos(angle),
    y = Math.sin(angle),
    leanX = x + slope * y
  const radius = join.w / (2 * Math.hypot(leanX, y))
  const nx = (-y - slope * leanX) * radius,
    ny = leanX * radius
  return path.replace(/(entry|exit)\(([^()]*)\)/g, (_, which, raw) => {
    const [side, ...args] = raw.split(',')
    const input = which === 'entry'
    const origin = input ? 0 : Number(args.shift())
    const reach = args.length ? Number(args.shift()) : 0
    if (
      !['top', 'bottom'].includes(side) ||
      !(origin >= 0) ||
      !Number.isFinite(origin) ||
      !(reach >= 0) ||
      !Number.isFinite(reach) ||
      args.length ||
      raw.includes(',,') ||
      raw.endsWith(',')
    )
      throw Error('Use entry(top) or exit(bottom,advance) with an optional tangent handle length')
    const sign = side === 'top' ? 1 : -1
    // Let both halves extend just past the seam to keep ink continuous.
    const distance = (input ? -1 : 1) * (Math.SQRT2 * 2 - reach)
    const point = [origin + distance * x + sign * nx, join.y + distance * y + sign * ny]
    return point.map((v) => v.toFixed(7)).join(' ')
  })
}
