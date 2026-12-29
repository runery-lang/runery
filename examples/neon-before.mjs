// Intentionally too dark. See the seven perpendicular measurements in
// runery proof examples/neon.mjs NÉON --against examples/neon-before.mjs --out compare.html
import { path } from 'runery-lang'
import { sign } from './neon.mjs'

export function horizontalSpan(span) {
  return sign((width) =>
    path(0, 700)
      .line(span, 700)
      .line(width, 0)
      .line(width - span, 0)
      .close(),
  )
}

export default horizontalSpan(112)
