// A drawing proof reads only the requested recipes. It never asks the
// compiler to build the rest of the font or a shaper to substitute glyphs.
import { crc32, deflateSync } from 'node:zlib'
import { Family, layout, split } from '../dist/index.js'
import { axis } from './variable-plan.mjs'

export function source(design, { at, preset, patch, fair }) {
  if (design.font) {
    if (at) throw Error('Use --at for a variable design. Edit static controls with --set.')
    return { font: design.font, word: design.word }
  }
  if (preset || fair || Object.keys(patch).length)
    throw Error('Use --at for variable coordinates. Presets, --fair and --set apply to static programs.')
  // Resolve just this drawing. A draft can be useful before its master grid,
  // intermediate samples or named instances are ready to compile.
  const { axes, word } = design.variable
  if (!axes.length) throw Error('Provide one or more axes with axis(tag, min, default, max)')
  const location = {}
  for (const a of axes) {
    const { tag, min, max, default: base } = axis(a.tag, a.min, a.default, a.max)
    if (Object.hasOwn(location, tag)) throw Error('Duplicate axis tag ' + tag)
    const value = at?.[tag] ?? base
    if (value < min || value > max) throw Error(tag + ' must be in [' + min + ', ' + max + ']')
    location[tag] = value
  }
  for (const tag of Object.keys(at ?? {})) if (!Object.hasOwn(location, tag)) throw Error('Unknown axis ' + tag)
  const font = design.variable.draw(Object.freeze(location))
  if (!(font instanceof Family)) throw Error('draw(location) must return a Family, synchronously')
  return { font, word, at: location }
}

function samples(font, lines, word) {
  const keys = font.keys
  if (!lines.length && word != null) lines = [word]
  if (!lines.length) {
    // Keep named glyphs intact in the automatic contact sheet.
    const columns = Math.max(12, Math.ceil(Math.sqrt(2 * keys.length)))
    for (let i = 0; i < keys.length; i += columns) lines.push(keys.slice(i, i + columns))
  }
  const rows = lines.flatMap((line) => (typeof line === 'string' ? line.split(/\r\n?|\n/) : [line]))
  if (rows.length > 64) throw Error('Use at most 64 lines in a PNG proof')
  const runs = rows.map((row) => [...row])
  const count = runs.reduce((sum, row) => sum + row.length, 0)
  if (!count) throw Error('Supply a sample or register at least one glyph')
  if (count > 4096) throw Error('Use at most 4096 source keys in a PNG proof')
  const known = new Set(keys)
  for (const [i, row] of runs.entries()) {
    const missing = [...new Set(row.filter((key) => !known.has(key)))]
    if (missing.length) throw Error('Missing source keys on line ' + (i + 1) + ': ' + JSON.stringify(missing))
  }
  return runs.map((run) => layout(font, run, { metrics: 'otf' }))
}

// Use the same origin and baseline step on every line. Ink bounds protect
// overhangs. Logical advances keep spaces, including the ones at either end.
export function render(font, lines, word, requested) {
  if (requested != null && (!/^\d+$/.test(requested) || +requested < 8 || +requested > 2048))
    throw Error('Use --size with a whole number from 8 to 2048 pixels per em')
  const rows = samples(font, lines, word)
  const left = Math.min(...rows.map((r) => r.left))
  const right = Math.max(...rows.map((r) => r.right))
  const top = Math.max(...rows.map((r) => r.top))
  const bottom = Math.min(...rows.map((r) => r.bottom))
  const leading = Math.max(1000, top - bottom + 180)
  const w = right - left + 320
  const h = rows[0].top - rows.at(-1).bottom + leading * (rows.length - 1) + 320
  const size =
    requested == null
      ? Math.max(8, Math.min(512, Math.floor(1800000 / w), Math.floor(2048000 / h)))
      : +requested
  const scale = size / 1000
  const width = Math.ceil(w * scale),
    height = Math.ceil(h * scale)
  if (!(width > 0 && height > 0 && width <= 8192 && height <= 8192 && width * height <= 16777216))
    throw Error('PNG exceeds 8192 pixels per side or 16 megapixels. Lower --size or split the sample.')

  const ink = new Uint16Array(width * height)
  const paint = rasterizer(ink, width, height, scale)
  const origin = (160 - left) * scale
  const positions = rows.map(({ items, advance }, i) => {
    const baseline = (160 + rows[0].top + i * leading) * scale
    for (const { glyph, x } of items) {
      for (const layer of glyph.layers) paint(layer, origin + x * scale, baseline)
    }
    return { baseline, advance, keys: items.map(({ key }) => key), offsets: items.map(({ x }) => x) }
  })
  return { width, height, size, origin, lines: positions, png: encode(ink, width, height) }
}

// Bound each cubic by the distance of its controls from the finite chord.
// Clamping also catches collinear handles that overshoot the endpoints.
function distanceSquared([x, y], [x0, y0], [x1, y1]) {
  const dx = x1 - x0,
    dy = y1 - y0
  const t = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy || 1)))
  return (x - x0 - t * dx) ** 2 + (y - y0 - t * dy) ** 2
}

export function rasterizer(ink, width, height, scale) {
  const tolerance = (0.05 / scale) ** 2
  // Pixel limits alone cannot bound a stack of coincident, zero-advance glyphs.
  let segments = 1000000,
    crossings = 8000000,
    coverage = 512000000
  const tooComplex = () => {
    throw Error('PNG proof too complex. Reduce --size or split the sample.')
  }

  // Each pixel is a 4 × 4 mask. Union spans before averaging so layers and
  // adjacent glyphs may overlap, regardless of their individual windings.
  function span(y, left, right) {
    const row = (y >> 2) * width
    const end = Math.min(width * 4, Math.ceil(right - 0.5))
    let x = Math.max(0, Math.ceil(left - 0.5))
    if (x >= end) return
    coverage -= end - x
    if (coverage < 0) tooComplex()
    while (x < end) {
      const start = x & 3,
        count = Math.min(4 - start, end - x)
      ink[row + (x >> 2)] |= ((1 << count) - 1) << ((y & 3) * 4 + start)
      x += count
    }
  }

  return function paint(layer, origin, baseline) {
    const edges = []
    function add(edge, depth = 0) {
      const a = edge[0],
        b = edge.at(-1)
      if (
        edge.length === 4 &&
        (distanceSquared(edge[1], a, b) > tolerance || distanceSquared(edge[2], a, b) > tolerance)
      ) {
        if (depth >= 20) tooComplex()
        for (const half of split(edge)) add(half, depth + 1)
        return
      }
      if (--segments < 0 || edges.length >= 100000) tooComplex()
      const y0 = (baseline - a[1] * scale) * 4,
        y1 = (baseline - b[1] * scale) * 4
      // Count a shared vertex once by using a half-open interval at sample centers.
      const first = Math.max(0, Math.ceil(Math.min(y0, y1) - 0.5))
      const end = Math.min(height * 4, Math.ceil(Math.max(y0, y1) - 0.5))
      if (first >= end) return
      const slope = ((b[0] - a[0]) * scale * 4) / (y1 - y0)
      const x = (origin + a[0] * scale) * 4 + (first + 0.5 - y0) * slope
      if (!Number.isFinite(x + slope)) throw Error('Invalid PNG edge coordinates')
      edges.push({ first, end, x, slope, direction: y1 > y0 ? 1 : -1 })
    }
    for (const contour of layer.contours) for (const edge of contour.edges) add(edge)
    if (!edges.length) return
    edges.sort((a, b) => a.first - b.first)
    let active = [],
      next = 0
    for (let y = edges[0].first; next < edges.length || active.length; y++) {
      if (!active.length) y = edges[next].first
      while (edges[next]?.first === y) active.push(edges[next++])
      crossings -= active.length
      if (crossings < 0) tooComplex()
      active.sort((a, b) => a.x - b.x)
      let winding = 0,
        left = 0
      for (const edge of active) {
        if (!winding) left = edge.x
        winding += edge.direction
        if (!winding) span(y, left, edge.x)
        edge.x += edge.slope
      }
      active = active.filter((edge) => edge.end > y + 1)
    }
  }
}

function chunk(name, data) {
  const out = Buffer.alloc(data.length + 12)
  out.writeUInt32BE(data.length)
  out.write(name, 4, 'ascii')
  data.copy(out, 8)
  out.writeUInt32BE(crc32(out.subarray(4, -4)), out.length - 4)
  return out
}

export function encode(ink, width, height, guides) {
  const bits = new Uint8Array(256)
  for (let i = 1; i < bits.length; i++) bits[i] = bits[i >> 1] + (i & 1)
  // Each grayscale row begins with filter byte 0.
  const pixels = Buffer.alloc((width + 1) * height)
  let i = 0,
    offset = 0
  for (let y = 0; y < height; y++) {
    offset++
    // A guide is a gray row that ink covers.
    const paper = guides?.get(y) ?? 255
    for (let x = 0; x < width; x++) {
      const mask = ink[i++]
      pixels[offset++] = Math.round((paper * (16 - bits[mask >> 8] - bits[mask & 255])) / 16)
    }
  }
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width)
  header.writeUInt32BE(height, 4)
  header[8] = 8
  return Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(pixels)),
    chunk('IEND', Buffer.alloc(0)),
  ])
}
