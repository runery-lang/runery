// Define a set of four cuts around the same crossing. The inner handles
// point along each other across the hidden portion of the stroke. Supply the
// two outer handles and the end of a segment independently for every arm.
export function crossing(cx, cy, rx, ry, reach = 0.44) {
  const make =
    (x, y, u, v) =>
    (a, b, end, amount = reach) => [
      [...a, x + amount * u, y + amount * v, x, y],
      [x + amount * (x === cx ? -u : u), y + amount * (y === cy ? -v : v), ...b, ...end],
    ]
  return {
    top: make(cx, cy + ry, -rx, ry),
    right: make(cx + rx, cy, rx, ry),
    bottom: make(cx, cy - ry, rx, -ry),
    left: make(cx - rx, cy, -rx, -ry),
  }
}
