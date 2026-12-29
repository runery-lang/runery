import { Shape, glyph } from '../dist/index.js'
import { repairGlyph } from './finish.mjs'
import { proportion } from './vertical-metrics.mjs'
import { drawings } from './foundation-drawings.mjs'
import { foundationNames } from './foundation-names.mjs'

function fraction(value, axis) {
  if (!axis) return 0
  const offset = value - axis.default
  return offset / (offset < 0 ? axis.default - axis.min : axis.max - axis.default)
}

// The saved masters have matching command order. Move handles and knots
// together, including the interior Bold stop in Tilney.
function locations(values, fields, family) {
  const width = fraction(values.width, fields.width)
  const axis = fields.weight ? 'weight' : 'stem'
  const weight = fraction(values[axis], fields[axis])
  const axes = [[width < 0 ? 'min' : 'max', Math.abs(width)]]
  if (family === 'Tilney' && values.weight > 104) {
    const t = Math.max(0, (values.weight - 104) / 28)
    axes.push(['bold', Math.min(1, (values.weight - 86) / 18) - t], ['black', t])
  } else axes.push([weight < 0 ? 'light' : 'bold', family === 'Tilney' && weight > 0
    ? (values.weight - 86) / 18 : Math.abs(weight)])
  return axes
}

function interpolate(drawing, axes, key, values, family) {
  let i = 0
  function coordinate() {
    let v = drawing.regular[i]
    for (const [side, amount] of axes) {
      if (drawing[side]) v += amount * drawing[side][i]
    }
    if (family === 'Ferrars' && i % 2 && 'bhmnqu'.includes(key)) {
      // Stem masters include a coordinated hairline. Drive the vertical
      // component from the independent hair setting instead.
      const [side, amount] = axes[1]
      const offset = values.hair - 28
      const vertical = offset < 0 ? 'light' : 'bold'
      v -= amount * drawing[side][i]
      v += Math.abs(offset) / (offset < 0 ? 11 : 12) * drawing[vertical][i]
    }
    // Raise both vertical shoulder handles together, leaving the on-curve
    // points fixed. The second arch of m repeats the same sequence.
    if (family === 'Ferrars' && 'hmn'.includes(key) && drawing.regular[17] === 247 &&
        (i === 19 || i === 27 || (key === 'm' && (i === 69 || i === 77)))) {
      v += (values.shoulder - .6) * 100
    }
    // Open the inside of the turned u with the return stroke as it gains weight.
    if (family === 'Ferrars' && key === 'u' && drawing.commands === '-MLLCCLLLCCLCCLLLCCLCCL') {
      // The inverted heel and both raised flags share the same lip.
      // Move the complete bracket with its terminal to preserve both tangents.
      if (i % 2) {
        const delta = (values.lip - 1) * (10 + .48 * values.hair)
        if (i >= 5 && i <= 17) v += delta
        if ((i >= 23 && i <= 35) || (i >= 55 && i <= 67)) v -= delta
      }
      if (i === 40) v -= Math.max(0, values.stem - 94) * .5 + Math.max(0, values.hair - 28) * .5
    }
    // Angle the two short end cuts into the inclined post.
    if (family === 'Ferrars' && values.slant > 0) {
      if (key === 'b' && i === 13 && drawing.commands.startsWith('-MLCLLL')) v += values.slant * .32
      if (key === 'q' && i === 53 && drawing.commands.startsWith('-MCCCCLCLCLC')) v -= values.slant * .32
    }
    i++
    return v
  }
  const point = () => [coordinate(), coordinate()]
  const contours = drawing.commands.match(/[-+]M[LC]*/g).map(commands => {
    const start = point()
    let p = start
    const edges = []
    for (const op of commands.slice(2)) {
      const edge = op === 'C' ? [p, point(), point(), point()] : [p, point()]
      edges.push(edge)
      p = edge.at(-1)
    }
    if (Math.hypot(p[0] - start[0], p[1] - start[1]) > .001) edges.push([p, start])
    return Shape.from(edges, true)
  })
  if (i !== drawing.regular.length) throw Error('Invalid foundation drawing')
  return contours[0].compound(...contours.slice(1))
}

function draw(key, drawing, axes, defaults, values, family) {
  const slope = Math.tan((values.slant ?? 0) * Math.PI / 180)
  let ink
  // Keep the diagonal through the crossing straight in the heavy master.
  if (family === 'Tilney' && axes.length === 3 && '6&'.includes(key)) {
    const black = axes.pop()[1]
    axes[1][1] += black * 1.8
  }
  // Constrain excursions at crowded crossings. Only accept a fitted
  // candidate after the same contour checks used for an ordinary drawing.
  for (const extent of [1, .875, .75, .625, .5]) {
    const sample = axes.map(([side,t]) => [side, side === 'bold' && axes.length === 3
      ? 1 - axes[2][1] * extent : t * extent])
    const native = interpolate(drawing, sample, key, values, family)
    ink = proportion(key, native, defaults, values)
    if (ink === native && !slope && !axes.some(([,t]) => t)) break
    const tilted = slope ? ink.transform([1,0,slope,1,0,0]) : ink
    const result = repairGlyph(key, glyph(drawing.advance, tilted), { link: true, smooth: true })
    if (!result.record) break
    if (result.record.accepted) {
      ink = result.glyph.layers[0].transform([1,0,-slope,1,0,0])
      break
    }
    if (!axes.some(([,t]) => t)) break
  }
  if (family === 'Yates') {
    // The cell moves with width. Keep the authored optical offset wherever it fits.
    const { left, right } = ink.bounds
    const cell = Math.round(drawing.advance * values.width)
    const shift = Math.max(6 - left, Math.min(0, cell - 6 - right))
    if (shift) ink = ink.transform([1, 0, 0, 1, shift, 0])
  }
  const commands = drawing.commands.replace(/[MLC]/g, '')
  const parts = ink.contours.map(({edges}, i) =>
    (commands[i] === '+' ? 'cut ' : '') + 'path ' + Shape.from(edges, true).d)
  const id = key.codePointAt(0)
  const row = '_ink' + id + ': ' + parts.join('; ') + '\n' + key + ': body=_ink' + id
  if (family === 'Yates') return row
  const {left,right} = interpolate(drawing, []).bounds
  const scale = values.width ?? 1
  return 'sides ' + key + '=' + +(left*scale).toFixed(3) + ',' +
    +((drawing.advance-right)*scale).toFixed(3) + '\n' + row
}

export function foundationInk(text, name, values, fields, parts) {
  const family = foundationNames[name] ?? (name === 'oldstyle' ? 'Old Style' : name)
  const glyphs = drawings[family]
  if (!glyphs) return text
  const axes = locations(values, fields, family)
  const defaults = Object.fromEntries(Object.entries(fields).map(([k,v]) => [k, v.default]))
  if (glyphs[' ']) {
    const setting = 'space ' + glyphs[' '].advance
    text = /\bspace [\d.]+/.test(text) ? text.replace(/\bspace [\d.]+/, setting) : text + '\n' + setting
  }
  const source = new Map(text.split('\n').filter(r => r.includes(': ')).map(r => r.split(': ')))
  const edits = new Set(Object.keys(parts ?? {}).map(id => id.split('.')[0]))
  const shared = new Set()
  // A redrawn letter can still supply named parts to its neighbours (n.stem in m).
  const linked = text.replace(/(^|[ ;=&])([a-zA-Z])(?=\.[a-zA-Z_])/gm, (match, sep, key) => {
    if (!Object.hasOwn(glyphs, key) || !source.has(key)) return match
    shared.add(key)
    return sep + '_construction' + key.codePointAt(0)
  })
  const render = key => draw(key, glyphs[key], axes.map(pair => [...pair]), defaults, values, family)
  const lines = linked.split('\n').map(row => {
    const key = row.split(': ', 1)[0]
    if (!Object.hasOwn(glyphs, key) || (key === 'u' && values.uForm === 'round')) return row
    // The serif spine carries its own terminals and named attachment points.
    if (family === 'Tilney' && values.serif && 'Ss'.includes(key)) return row
    // The desktop masters describe bracketed serifs. Other serif constructions
    // have their own feet, flags and bevels.
    if (family === 'Ferrars' && values.serifStyle !== 'bracketed' && 'bhmnquY'.includes(key)) return row
    if (family === 'Ferrars' && 'bq'.includes(key) && (values.aForm === 'single' || values.gForm === 'single')) return row
    // A named edit to a construction explicitly requests its live parts.
    const original = source.get(key)
    const template = original?.startsWith('body=_') ? original : null
    if (template && usesEditedPiece(template, source, edits)) return row
    const prefix = template || shared.has(key) ? '_construction' + key.codePointAt(0) + ': ' + row.slice(3) + '\n' : ''
    return prefix + render(key)
  })
  // Western signs and accented letters may previously have been generated.
  for (const key of Object.keys(glyphs)) {
    if (key !== ' ' && !source.has(key)) lines.push(render(key))
  }
  return lines.join('\n')
}

function usesEditedPiece(body, source, edited, seen = new Set()) {
  if (!edited.size) return false
  for (const piece of body.match(/_[a-zA-Z0-9_]+/g) ?? []) {
    if (edited.has(piece)) return true
    if (seen.has(piece) || !source.has(piece)) continue
    seen.add(piece)
    if (usesEditedPiece(source.get(piece), source, edited, seen)) return true
  }
  return false
}

export function hasDrawing(source, key) {
  return source.get(key) === 'body=_ink' + key.codePointAt(0)
}

export function selectEditedConstructions(source, edits) {
  if (!edits.size) return
  const edited = new Set([...edits.values()].filter(e => e.expression !== 'default').map(e => e.key))
  for (const key of source.keys()) {
    if (!hasDrawing(source, key)) continue
    const original = source.get('_construction' + key.codePointAt(0))
    if (original && usesEditedPiece(original, source, edited)) source.set(key, original)
  }
}
