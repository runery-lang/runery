// Only the fixed viewer is executable. Every string from a proof, including
// glyph names, evidence, sample text and call sites, stays in a text node or
// a non-executable DOM attribute. No user strings become markup or selectors.
const $ = (selector) => document.querySelector(selector)
const $$ = (selector) => [...document.querySelectorAll(selector)]
const namespace = 'http://www.w3.org/2000/svg'
function vector(tag, attrs = {}) {
  const element = document.createElementNS(namespace, tag)
  for (const [key, value] of Object.entries(attrs)) element.setAttribute(key, value)
  return element
}
const icons = {
  down: 'm6 9 6 6 6-6',
  right: 'M4 12h16m-7-7 7 7-7 7',
  left: 'M20 12H4m7-7-7 7 7 7',
  sizes: 'M2 18l3.5-9L9 18m-5.5-3h4M10 18l5.5-14L21 18m-9-4h7',
  plus: 'M12 4v16M4 12h16',
  guides: 'M2 5h20M2 19h20M3 12h2m4 0h2m4 0h2m4 0h1',
  nodes: 'M3 17v4h4v-4ZM17 3v4h4V3ZM5 17C5 9 10 5 17 5M17 5H4M5 17V5M2.5 5a1.5 1.5 0 1 1 3 0 1.5 1.5 0 1 1-3 0',
  download: 'M12 3v12M6.5 9.5L12 15l5.5-5.5M3 15v5h18v-5',
  reset: 'M4 4v6h6M4.5 9.5a8 8 0 1 1 1.1 8',
  search: 'M16 16l5 5M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0',
  kern: 'M3 4v16M21 4v16M7 12h10m-7-3-3 3 3 3m4 0 3-3-3-3',
  pin: 'M9 3h6v6l3 4v2H6v-2l3-4ZM12 15v6',
}
function icon(name) {
  const el = vector('svg', {
    'aria-hidden': true,
    width: 17,
    height: 17,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    'stroke-width': 1.75,
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
  })
  el.append(vector('path', { d: icons[name] }))
  return el
}
for (const el of $$('[data-icon]')) el.append(icon(el.dataset.icon))

const source = JSON.parse($('#drawing-data').textContent)
const pairKey = (a, b) => JSON.stringify([a, b])
const paths = new WeakMap()
function pathFor(layer) {
  if (typeof layer === 'string') return layer
  if (!paths.has(layer)) {
    const data = layer.map(
      (edges) =>
        'M' +
        edges[0][0].join(' ') +
        edges
          .map(
            (edge) =>
              (edge.length === 2 ? 'L' : 'C') +
              edge
                .slice(1)
                .map((p) => p.join(' '))
                .join(' '),
          )
          .join('') +
        'Z',
    )
    paths.set(layer, data.join(''))
  }
  return paths.get(layer)
}
let clipCount = 0
const adjustment = (face, a, b) => face.pairs.get(pairKey(a, b)) ?? 0

// The same origin and same scale for both instances, even when only one is visible.
function composeLine(face, sample, kern = true, other) {
  let advance = 0,
    total = 0,
    left = 0,
    right = 0,
    top = 0,
    bottom = 0
  const missing = new Set()
  const items = sample.map((key, i) => {
    const glyph = face.drawings.get(key)
    if (!glyph) missing.add(key)
    // Borrow only the width for a missing slot. This keeps the next glyph
    // aligned in an overlay without inventing a measurable source advance.
    const width = glyph?.advance ?? other?.drawings.get(key)?.advance ?? 520
    const amount =
      i && kern && glyph && face.drawings.has(sample[i - 1]) ? adjustment(face, sample[i - 1], key) : 0
    total += amount
    const x = advance + amount
    advance = x + width
    // A nonspacing mark may have zero advance. Include the placeholder in
    // the viewport even then, without moving the following glyph.
    const b = glyph ? glyph.bounds : { left: 0, right: width || 520, top: 700, bottom: 0 }
    left = Math.min(left, x, x + (b?.left ?? 0))
    right = Math.max(right, advance, x + (b?.right ?? 0))
    top = Math.max(top, b?.top ?? 0)
    bottom = Math.min(bottom, b?.bottom ?? 0)
    return { key, glyph, x, width }
  })
  return { left, right, top, bottom, advance, total, items, missing: [...missing] }
}

function ink(layer, className, { items }, select) {
  const group = vector('g', { class: className })
  for (const { key, glyph, x, width } of items) {
    const item = vector('g', { transform: 'translate(' + x + ' 0)' })
    if (glyph) {
      for (const l of glyph.layers) item.append(vector('path', { d: pathFor(l) }))
      if (select) {
        item.setAttribute('class', 'selectable')
        item.addEventListener('click', () => select(key))
      }
    } else {
      item.append(
        vector('path', {
          class: 'missing',
          d: 'M35 0H485V700H35ZM35 0L485 700M35 700L485 0',
          transform: 'scale(' + (width || 520) / 520 + ' 1)',
        }),
      )
    }
    group.append(item)
  }
  layer.append(group)
}

// Clip the second drawing to the union of the first one's paths for a
// crisp third ink. Keep each additive layer separate so holes retain winding.
function overlap(artwork, plan, next) {
  const id = 'overlap' + ++clipCount
  const clip = vector('clipPath', { id })
  for (const { x, glyph } of plan.items)
    for (const layer of glyph?.layers ?? [])
      clip.append(vector('path', { d: pathFor(layer), transform: 'translate(' + x + ' 0)' }))
  artwork.append(clip)
  const intersection = vector('g', { 'clip-path': 'url(#' + id + ')', 'pointer-events': 'none' })
  ink(intersection, 'common', next)
  artwork.append(intersection)
}

function composeInk(plane, a, b, phase, select, nodes = false) {
  const artwork = vector('g', { class: 'artwork' })
  if (phase === 'overlay') {
    // Paint unchanged glyphs only once. Repeated antialiased edges otherwise
    // pick up a coloured fringe at small sizes, even when all points agree.
    const common = [],
      prior = [],
      revision = []
    for (const [i, next] of a.items.entries()) {
      const prev = b.items[i]
      const left = prev.glyph?.layers,
        right = next.glyph?.layers
      if (
        prev.x === next.x &&
        left &&
        right &&
        left.length === right.length &&
        left.every((shape, n) => pathFor(shape) === pathFor(right[n]))
      )
        common.push(next)
      else if (!left && !right) common.push(next)
      else {
        // A one-sided glyph is already marked by its ink colour. Do not
        // cover that ink with a crossed box from the side missing the key.
        if (left) prior.push(prev)
        if (right) revision.push(next)
      }
    }
    if (prior.length || revision.length) {
      ink(artwork, 'prior', { items: prior }, select)
      ink(artwork, 'revision', { items: revision }, select)
      if (!nodes && prior.length && revision.length) overlap(artwork, { items: prior }, { items: revision })
    }
    if (common.length) ink(artwork, 'single', { items: common }, select)
  } else ink(artwork, 'single', phase === 'before' ? b : a, select)
  plane.append(artwork)
}
