// This is a shareable source module. Each family gets independent parameter values.
// All parts work in a local coordinate system. (0,0) is the left edge of a stem.
import { path, rect, oval, range } from '../dist/index.js'

export const romanControls = {
  stem: range(94, 56, 134),
  hair: range(28, 16, 54),
  reach: range(61, 23, 88),
  bracket: range(42, 6, 76),
  tension: range(0.65, 0.22, 0.92, 0.01),
  cup: range(2, 0, 10, 0.5),
  roundness: range(0.553, 0.49, 0.64, 0.001),
  shoulder: range(0.6, 0.43, 0.78, 0.01),
  crossbar: range(320, 270, 408),
  accent: range(0, -45, 45),
}

// Return a live collection rather than a single flattened drawing.
export function romanParts(font) {
  const lip = font.part('lip', (p) => Math.round(10 + p.hair * 0.48))
  // One open edge. Its horizontal span changes while the scoop depth stays in units.
  const underside = font.part('underside', (p) =>
    path(0, 0)
      .cubic(0.28, (p.cup * 4) / 3, 0.72, (p.cup * 4) / 3, 1, 0)
      .open(),
  )
  // Drop in a new curve with bracket.replace(...). No edits to any glyph.
  const bracket = font.part('bracketEdge', (p, { run, intoBar = false }) => {
    const h = p.bracket,
      ratio = Math.max(h / run, run / h)
    // A bar has a long incoming flat. On a free lip the turn can start earlier.
    const q = (p.tension - 0.22) / 0.7
    const t = intoBar ? 0.74 + 0.21 * q : 0.55 + 0.4 * q
    const bias = ratio ** (intoBar ? 0.12 : 0.075)
    const short = Math.min(0.95, t * bias),
      long = Math.min(t / bias, (short * 10.5) / ratio)
    const u = run > h ? long : short,
      v = run > h ? short : long
    return path(0, 0)
      .cubic(run * u, 0, run, h * (1 - v), run, h)
      .open()
  })
  const foot = font.part('foot', (p, { width = p.stem, left = 1, right = 1, thickness = 0, both = false }) => {
    const l = p.reach * left,
      r = p.reach * right,
      t = thickness || lip(),
      h = t + p.bracket
    const a = -l,
      b = width + r
    // A three-unit overlap at the top keeps adjacent ink joined on export.
    const body = path(a, 0)
    if (thickness) body.line(b, 0)
    else body.append(underside().fit([a, 0], [b, 0]))
    return body
      .line(b, t)
      .append(bracket({ run: r, intoBar: !!thickness }).scale(-1, 1).translate(b, t))
      .line(width, h + 3)
      .line(0, h + 3)
      .line(0, h)
      .append(bracket({ run: l, intoBar: both }).reverse().translate(a, t))
      .close()
      .anchor('stem', 0, 0)
  })
  const head = font.part('head', (p, { width = p.stem }) => {
    const r = p.reach * 0.95,
      t = lip(),
      h = p.bracket
    return path(-r, -10)
      .line(width, 9)
      .line(width, -t - h - 6)
      .line(0, -t - h - 6)
      .line(0, -t - h)
      .append(bracket({ run: r }).scale(1, -1).reverse().translate(-r, -t))
      .close()
  })
  const bowl = font.part('bowl', (p, { w, h, stem = p.stem, hair = p.hair, tilt = 0 }) => {
    // Independent controls on the counter keep the sides full at display weights.
    const outside = oval(w / 2, h / 2, w / 2, h / 2, p.roundness)
    const inside = oval(w / 2, h / 2, w / 2 - stem, h / 2 - hair, Math.min(0.67, p.roundness + 0.037))
    const body = outside.compound(inside.reverse())
    return tilt ? body.transform([1, 0, tilt, 1, (-h / 2) * tilt, 0]) : body
  })
  const acute = font.part('acute', (p) =>
    path(-54 + p.accent, 0)
      .line(8 + p.accent, 112)
      .line(94 + p.accent, 112)
      .line(-20 + p.accent, 0)
      .close()
      .anchor('base', 0, 0),
  )
  const stem = font.part('upright', (p, { width = p.stem, h = 700 }) => rect(0, 0, width, h))
  return { lip, underside, bracket, foot, head, bowl, acute, stem }
}

// Affine motion along a diagonal. Ends remain horizontal. Pass horizontal thickness.
export function diagonal(x0, y0, x1, y1, w) {
  return path(x0 - w / 2, y0)
    .line(x0 + w / 2, y0)
    .line(x1 + w / 2, y1)
    .line(x1 - w / 2, y1)
    .close()
}
export function polygon(...p) {
  const pen = path(...p[0])
  for (const q of p.slice(1)) pen.line(...q)
  return pen.close()
}
