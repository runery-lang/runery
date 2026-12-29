import { project } from './index.mjs'
import design from '../collection/aubade/design.mjs'
import { refineEditorial } from './editorial-details.mjs'

// The collection's drawing has its own native-unit repair pass, before the
// current design's pressure, optical refinements, size, and posture. Reuse
// those results only for an identical input to that pass.
const completed = new Map()
const historyPerGlyph = 8

function prepared(key, ink) {
  // The underside of u is still drawn in reverse until it joins the posts.
  // Fit that shoulder now so a later pass never has to rediscover it.
  if (key === 'u' && ink.length === 5)
    return [...ink.slice(0, 4), refineEditorial(key, ink[4].reverse()).reverse()]

  // Establish the short vertical approaches the repair pass used to find by
  // search every time. Only the original, unplaced figure has these handles.
  if (key === '2') return ink.map(([x, y]) => [x, x === 74 && y === 662 ? 654 : y])
  if (key === '3') return ink.map(([x, y]) => [x, x === 116 && y === 578 ? 586 : y])
  return ink
}

export function nativeEditorial(draw, prior) {
  const scene = project(design)
  if (prior) return scene.render({ art: draw }, {}, { unspaced: true }).font
  const fresh = new Map()
  const art = (pen) => {
    // Collect declarations first because link and smooth can follow their glyph.
    const queue = new Map(),
      intents = new Map()
    const G = (key, ink, ...args) => {
      if (queue.has(key)) throw Error('Duplicate drawing ' + key)
      queue.set(key, [prepared(key, ink), ...args])
    }
    const mark = (type) => (keys) => {
      for (const key of keys) intents.set(key, (intents.get(key) ?? '') + type)
      pen[type](keys)
    }
    draw({ ...pen, G, letter: G, link: mark('link'), lock: mark('lock'), smooth: mark('smooth') })
    for (const [key, args] of queue) {
      // Include every unrounded knot, layer, anchor, bearing and requested
      // join. Design-level settings are fixed by the original art module.
      const signature = JSON.stringify([intents.get(key), ...args])
      const previous = completed.get(key)?.get(signature)
      if (previous) {
        pen.G(key, previous)
        // Its full native repair pass is complete. Variable geometry and
        // final review still run on every new face.
        pen.lock(key)
      } else {
        pen.G(key, ...args)
        fresh.set(key, signature)
      }
    }
  }
  const result = scene.render({ art }, {}, { unspaced: true })
  for (const [key, signature] of fresh) {
    if (!completed.has(key)) completed.set(key, new Map())
    const history = completed.get(key)
    if (history.size >= historyPerGlyph) history.delete(history.keys().next().value)
    history.set(signature, result.font.get(key))
  }
  return result.font
}
