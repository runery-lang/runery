function index(snapshot) {
  const name = snapshot.name ?? source.name
  const controls = new Map(Object.entries(snapshot.controls ?? source.controls))
  const drawings = new Map(snapshot.drawings.map((g) => [g.key, g]))
  const pairs = new Map(snapshot.pairs.map(([a, b, n]) => [pairKey(a, b), n]))
  const reviews = new Map(snapshot.review.reports.map((r) => [r.key, r]))
  const values = snapshot.preset.values
  const affected = new Set(
    snapshot.review.findings.flatMap((issue) =>
      issue.left && issue.right ? [issue.left, issue.right] : [issue.key],
    ),
  )
  return { snapshot, name, controls, drawings, pairs, reviews, values, affected }
}
const before = source.before ? index(source.before) : null
const after = index(source.after)
const allKeys = (field) => [...new Set([...after[field].keys(), ...(before?.[field].keys() ?? [])])]
const keys = allKeys('drawings')
// Share the em scale across the grid. Unusually tall glyphs still fit their
// own cell without shrinking every other glyph in a mixed-script family.
const heights = [...after.drawings.values(), ...(before?.drawings.values() ?? [])]
  .map((g) => g.bounds)
  .filter(Boolean)
const gridTop = Math.min(
  1150,
  heights.reduce((t, b) => Math.max(t, b.top), 730),
)
const gridBottom = Math.max(
  -460,
  heights.reduce((t, b) => Math.min(t, b.bottom), -140),
)

function compose(face, sample, kern = true) {
  return composeLine(face, sample, kern, face === after ? before : after)
}

const rule = (a, b, cls) => vector('line', { x1: a[0], y1: a[1], x2: b[0], y2: b[1], class: cls })
const dot = ([cx, cy], r, cls) => vector('circle', { cx, cy, r, class: cls })
function handles(layer, plan, pixel) {
  const group = vector('g', { class: 'handles' })
  for (const { x, glyph } of plan.items) {
    if (!glyph) continue
    const local = vector('g', { transform: 'translate(' + x + ' 0)' })
    for (const shape of glyph.layers) {
      for (const contour of shape) {
        for (const [a, b, c, d] of contour) {
          if (d)
            local.append(
              rule(a, b, 'arm'),
              rule(c, d, 'arm'),
              dot(b, pixel * 2, 'handle'),
              dot(c, pixel * 2, 'handle'),
            )
          local.append(
            vector('rect', {
              x: a[0] - 2 * pixel,
              y: a[1] - 2 * pixel,
              width: 4 * pixel,
              height: 4 * pixel,
              class: 'knot',
            }),
          )
        }
      }
    }
    group.append(local)
  }
  layer.append(group)
}

function render(target, sample, options = {}) {
  const {
    phase = 'after',
    guides = false,
    nodes = false,
    kern = true,
    select,
    marks = [],
    segments = [],
    anchors = false,
    label,
    compact = false,
  } = options
  const a = compose(after, sample, kern)
  const b = before ? compose(before, sample, kern) : a
  const active = phase === 'before' ? b : a
  const shifted = phase === 'overlay' ? a.items.filter((item, i) => item.x !== b.items[i].x) : []
  let left = Math.min(a.left, b.left),
    right = Math.max(a.right, b.right)
  let bottom = Math.min(a.bottom, b.bottom),
    top = Math.max(a.top, b.top)
  let end = active.advance
  if (options.align && shifted.length) {
    // Share an origin at every position, allowing the wider of the two
    // steps (including kerning). Only move ink in these temporary plans.
    // Measurements, exports and the two source faces keep their actual spacing.
    end = 0
    for (let i = 0; i < sample.length; i++) {
      let step = -Infinity
      for (const plan of [a, b]) {
        const item = plan.items[i]
        const next = plan.items[i + 1]?.x ?? plan.advance
        step = Math.max(step, next - item.x)
        item.x = end
        const bounds = item.glyph?.bounds
        left = Math.min(left, end, end + (bounds?.left ?? 0))
        const edge = item.glyph ? (bounds?.right ?? 0) : item.width || 520
        right = Math.max(right, end + item.width, end + edge)
      }
      end += step
    }
  }
  if (options.sizes) {
    const stack = document.createDocumentFragment()
    const box = [left - 12, -top - 10, right - left + 24, Math.max(720, top - bottom) + 20]
    for (const size of [12, 16, 24, 36, 54, 80]) {
      const row = document.createElement('div')
      row.className = 'size-row'
      const legend = document.createElement('span')
      legend.textContent = size + ' px'
      const svg = vector('svg', {
        viewBox: box.join(' '),
        width: (box[2] * size) / 1000,
        height: (box[3] * size) / 1000,
        role: 'img',
        'aria-label': label + ' at ' + size + ' pixels',
      })
      const plane = vector('g', { transform: 'scale(1 -1)' })
      composeInk(plane, a, b, phase, select)
      svg.append(plane)
      row.append(legend, svg)
      stack.append(row)
    }
    target.replaceChildren(stack)
    return { active, a, b, shifted }
  }
  for (const [x, y] of marks) {
    left = Math.min(left, x)
    right = Math.max(right, x)
    bottom = Math.min(bottom, y)
    top = Math.max(top, y)
  }
  if (anchors) {
    for (const plan of [a, b]) {
      for (const [x, y] of Object.values(plan.items[0]?.glyph?.anchors ?? {})) {
        left = Math.min(left, x)
        right = Math.max(right, x)
        bottom = Math.min(bottom, y)
        top = Math.max(top, y)
      }
    }
  }
  if (options.focus && marks.length) {
    const [x, y] = marks[0]
    const radius = Math.max(32, (top - bottom) / 8)
    left = x - radius
    right = x + radius
    bottom = y - radius
    top = y + radius
  }
  if (compact) {
    top = Math.max(top, gridTop)
    bottom = Math.min(bottom, gridBottom)
  }
  if (bottom === top) top += 700
  if (left === right) {
    right += 270
    left -= 270
  }
  const width = right - left,
    height = top - bottom
  const pad = compact ? 0 : 14
  const w = Math.max(1, target.clientWidth || 280)
  const h = Math.max(1, target.clientHeight || 200)
  const pixel = Math.max(width / Math.max(1, w - 2 * pad), height / Math.max(1, h - 2 * pad))
  const dx = compact ? width * 0.05 : (w * pixel - width) / 2
  const dy = compact ? height * 0.06 : (h * pixel - height) / 2
  const box = [left - dx, -top - dy, width + 2 * dx, height + 2 * dy]
  const svg = vector('svg', {
    width: '100%',
    height: '100%',
    viewBox: box.join(' '),
    role: 'img',
    'aria-label': label ?? sample.join(''),
    class: nodes ? 'drawing outline' : 'drawing',
  })
  const plane = vector('g', { transform: 'scale(1 -1)' })
  if (guides) {
    plane.append(rule([left - dx, 0], [right + dx, 0], 'baseline'))
    for (const x of [...active.items.map((i) => i.x), end])
      plane.append(rule([x, bottom - dy], [x, top + dy], 'advance'))
  }
  composeInk(plane, a, b, phase, select, nodes)
  if (nodes) handles(plane, active, pixel)
  if (anchors && active.items.length === 1) {
    for (const [name, at] of Object.entries(active.items[0].glyph?.anchors ?? {})) {
      const marker = dot(at, 4 * pixel, 'anchor')
      const title = vector('title')
      title.textContent = name
      marker.append(title)
      plane.append(marker)
    }
  }
  for (const { a, b } of segments)
    plane.append(rule(a, b, 'section'), dot(a, 2.5 * pixel, 'witness'), dot(b, 2.5 * pixel, 'witness'))
  for (const p of marks) plane.append(dot(p, 8 * pixel, 'location'), dot(p, 2.5 * pixel, 'witness'))
  svg.append(plane)
  target.replaceChildren(svg)
  return { active, a, b, shifted }
}

// Produce an independent, transparent SVG from just the requested sample.
// Do not serialize the interactive DOM, annotations or review metadata.
function exportSvg(face, sample, kern) {
  const plan = compose(face, sample, kern)
  const { left, right, top, bottom } = plan
  const svg = vector('svg', {
    viewBox: [left - 48, -top - 48, right - left + 96, top - bottom + 96].join(' '),
    role: 'img',
  })
  const title = vector('title')
  title.textContent = face.name + ' / ' + sample.join('')
  const plane = vector('g', { transform: 'scale(1 -1)', fill: '#000' })
  ink(plane, 'single', plan)
  svg.append(title, plane)
  return new XMLSerializer().serializeToString(svg)
}
