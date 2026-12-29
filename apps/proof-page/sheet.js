// The sheet is a set of evaluated drawings, never a design program.
const { base, choices, rejected, sample, keys, locked } = source
const known = new Set(keys)
const pagesize = 6
const number = (v) => String(v + 1)
const label = (c) => 'Proposal ' + number(c.index)
const fmt = (value) => String(Math.round(value * 1000) / 1000)
const pressed = (name, value) => $(name).setAttribute('aria-pressed', String(value))
const node = (tag, text, cls) => {
  const e = document.createElement(tag)
  if (text !== undefined) e.textContent = text
  if (cls) e.className = cls
  return e
}
const many = (count, noun) => count + ' ' + noun + (count === 1 ? '' : 's')
const kept = []
let selection = choices[0],
  text = sample,
  overlay = false,
  guides = false,
  filter = false
let bounds,
  scale,
  valid = true
const visible = () => (filter ? kept : choices)
const slot = () => visible().indexOf(selection)
const page = () => Math.max(0, Math.floor(slot() / pagesize))
const group = () => visible().slice(page() * pagesize, (page() + 1) * pagesize)
const missing = () => [...new Set(text.filter((k) => !known.has(k)))]
const rows = $('#rows')
const stage = $('#viewport')
const input = $('#sample')
const mode = $('#mode')
const setting = $('#size')

function prepare(d) {
  d.drawings = new Map(
    d.drawings.map((g, i) => [keys[i], { ...g, layers: g.layers.map((n) => source.paths[n]) }]),
  )
  d.pairs = new Map(d.pairs.map(([a, b, k]) => [pairKey(a, b), k]))
}
function measure() {
  // Measure the entire set, including proposals on other pages. The type must
  // stay at the same size and origin as the reader moves between options.
  let left = 0,
    right = 0,
    top = 700,
    bottom = 0
  for (const face of [base, ...choices]) {
    const plan = composeLine(face, text)
    face.plan = plan
    top = Math.max(top, plan.top)
    bottom = Math.min(bottom, plan.bottom)
    left = Math.min(left, plan.left)
    right = Math.max(right, plan.right)
  }
  if (overlay && $('#align').checked) {
    // Separate an outline edit from a preceding glyph's advance. Share one
    // origin per position. The metrics shown in the inspector stay authored.
    const faces = [base, ...choices]
    let x = 0
    for (let i = 0; i < text.length; i++) {
      let step = -Infinity
      for (const { plan } of faces) {
        const item = plan.items[i]
        const next = plan.items[i + 1]?.x ?? plan.advance
        step = Math.max(step, next - item.x)
        item.x = x
        const b = item.glyph?.bounds
        left = Math.min(left, x, x + (b?.left ?? 0))
        right = Math.max(right, x + item.width, x + (b?.right ?? 0))
      }
      x += step
    }
  }
  bounds = { left: left - 30, top: top + 65, w: Math.max(1, right - left) + 60, h: top - bottom + 130 }
}

function draw(target, face) {
  const { left, top, w, h } = bounds
  const plane = vector('g', { transform: 'scale(1 -1)' })
  if (guides)
    for (const y of [0, 700])
      plane.append(vector('line', { class: 'guide', x1: left, x2: left + w, y1: y, y2: y }))
  composeInk(plane, face.plan, base.plan, overlay && face !== base ? 'overlay' : 'after')
  const svg = vector('svg', {
    'aria-hidden': true,
    width: w * scale,
    height: h * scale,
    viewBox: [left, -top, w, h].join(' '),
  })
  svg.append(plane)
  target.replaceChildren(svg)
}

function row(face) {
  const original = face === base
  const box = node(original ? 'div' : 'button', undefined, 'sample-row')
  const entry = node('div', undefined, 'entry')
  entry.append(box)
  const name = original ? 'Original' : number(face.index)
  const place = node('span', undefined, 'drawing')
  box.append(node('span', name, 'id'), place)
  if (!original) {
    box.dataset.index = face.index
    const bookmark = node('button', undefined, 'bookmark')
    const mark = vector('svg', {
      width: 18,
      height: 18,
      viewBox: '0 0 24 24',
      fill: 'none',
      stroke: 'currentColor',
      'stroke-linejoin': 'round',
      'stroke-width': 1.65,
      'aria-hidden': true,
    })
    mark.append(vector('path', { d: 'M5 3H19V21L12 16L5 21Z' }))
    bookmark.append(mark, node('span'))
    bookmark.addEventListener('click', () => {
      const redraw = filter
      toggle(face)
      if (redraw) rows.querySelector('.sample-row[aria-pressed=true]')?.focus()
    })
    entry.append(bookmark)
    box.addEventListener('click', () => select(face))
    box.addEventListener('keydown', (e) => {
      const direction = ['ArrowDown', 'ArrowRight'].includes(e.key)
        ? 1
        : ['ArrowUp', 'ArrowLeft'].includes(e.key)
          ? -1
          : 0
      if (direction) {
        e.preventDefault()
        select(visible()[slot() + direction], true)
      }
    })
  } else box.setAttribute('role', 'img')
  return entry
}
function resize() {
  const box = rows.querySelector('.drawing')
  if (!box) return
  const pos = stage.scrollLeft
  const full = stage.clientWidth
  rows.style.width = full + 'px'
  const area = Math.max(1, box.getBoundingClientRect().width)
  scale = Number(setting.value) / 1000 || Math.min(area / bounds.w, 184 / bounds.h)
  const width = Math.max(full, Math.ceil(full - area + scale * bounds.w))
  rows.style.width = width + 'px'
  stage.tabIndex = width > full ? 0 : -1
  $('#scale').textContent = 'All rows · ' + (Math.round(scale * 10000) / 10 || '<0.1') + ' px/em'
  const faces = [base, ...group()]
  for (const [i, item] of [...rows.children].entries()) draw(item.querySelector('.drawing'), faces[i])
  stage.scrollLeft = pos
}
function render() {
  rows.replaceChildren(row(base), ...group().map(row))
  $('#pages').hidden = visible().length <= pagesize
  $('#page').textContent = page() + 1 + ' / ' + Math.ceil(visible().length / pagesize)
  $('#back').disabled = page() === 0
  $('#more').disabled = (page() + 1) * pagesize >= visible().length
  resize()
  update()
}
function select(face, focus = false) {
  if (!face) return
  const prior = page()
  selection = face
  if (page() !== prior) render()
  else update()
  if (focus) rows.querySelector('.sample-row[aria-pressed=true]')?.focus()
}
function detail(key, value) {
  $('#data').append(node('dt', key), node('dd', value))
}
function update() {
  const active = selection && kept.includes(selection)
  const current = group()
  for (const [i, entry] of [...rows.children].entries()) {
    const box = entry.querySelector('.sample-row')
    const face = current[i - 1]
    const rank = kept.indexOf(face)
    const badge = rank < 0 ? '' : 'Kept ' + (rank + 1)
    if (i) {
      box.setAttribute('aria-pressed', String(face === selection))
      const mark = entry.querySelector('.bookmark')
      mark.setAttribute('aria-pressed', String(rank >= 0))
      mark.setAttribute('aria-label', 'Keep ' + label(face))
      mark.title = (rank >= 0 ? 'Remove from shortlist' : 'Keep') + ' · ' + label(face)
      mark.querySelector('span').textContent = rank >= 0 ? rank + 1 : ''
    }
    box.setAttribute(
      'aria-label',
      [i ? label(face) : 'Original', text.join(''), badge].filter(Boolean).join(' · '),
    )
  }
  $('#preset').disabled = !selection
  $('#prev').disabled = slot() <= 0
  $('#next').disabled = slot() >= visible().length - 1
  $('#filter').disabled = !kept.length
  $('#filter').textContent = 'Kept (' + kept.length + ')'
  pressed('#filter', filter)
  $('#keep').hidden = !selection
  $('#order').disabled = !kept.length
  $('#favorites').hidden = !choices.length
  $('#title').textContent = selection ? label(selection) : 'No passing proposals'
  $('#review').textContent = selection
    ? source.strict
      ? 'Strict source checks passed'
      : 'Source checks passed'
    : 'Inspect the excluded proposals below.'
  $('#controls').hidden = !selection
  $('#controls').replaceChildren()
  $('#data').replaceChildren()
  if (!selection) return
  pressed('#keep', !!active)
  $('#keep').textContent = active ? 'Kept ✓' : '+ Keep'
  for (const key of selection.changed) {
    const line = node('div', undefined, 'line')
    const values = node('span', fmt(base.preset.values[key]) + ' → ')
    values.append(node('b', fmt(selection.preset.values[key])))
    line.append(node('span', key), values)
    $('#controls').append(line)
  }
  if (!selection.changed.length) $('#controls').textContent = 'Original settings'
  if (locked.length) detail('Locked', locked.join(', '))
  if (selection.glyphs.length > 8) {
    const details = node('details', undefined, 'names')
    details.append(
      node('summary', selection.glyphs.length + ' of ' + keys.length),
      node('span', selection.glyphs.join(' ')),
    )
    const body = node('dd')
    body.append(details)
    $('#data').append(node('dt', 'Changed glyphs'), body)
  } else detail('Changed glyphs', selection.glyphs.map((k) => (k === ' ' ? 'space' : k)).join(' ') || 'None')
  detail('Changed pairs', String(selection.pairCount))
  if (valid && !missing().length && text.length) {
    const a = base.plan.advance,
      b = selection.plan.advance
    detail('Sample advance', fmt(a) + ' → ' + fmt(b))
  }
  $('#note').textContent = selection.warnings.length
    ? 'Warnings · ' + selection.warnings.map((pair) => pair.join(' ')).join(', ')
    : ''
}
function favorites() {
  const list = $('#shortlist')
  list.replaceChildren()
  for (const face of kept) {
    const chip = node('div')
    const pick = node('button', number(face.index))
    pick.setAttribute('aria-label', 'Inspect ' + label(face))
    pick.onclick = () => select(face)
    const remove = node('button', '×')
    remove.setAttribute('aria-label', 'Remove ' + label(face))
    remove.onclick = () => {
      toggle(face)
      $('#keep').focus()
    }
    chip.append(pick, remove)
    list.append(chip)
  }
}
function toggle(face) {
  const wasFiltered = filter
  const i = kept.indexOf(face)
  if (i < 0) kept.push(face)
  else kept.splice(i, 1)
  if (!kept.length) filter = false
  if (filter && !kept.includes(selection)) selection = kept[Math.min(i, kept.length - 1)]
  favorites()
  if (wasFiltered) render()
  else update()
  $('#status').textContent = many(kept.length, 'proposal') + ' kept'
}
function save(suffix, data) {
  const name = source.name.replace(/[^\p{L}\p{N}_-]+/gu, '-').slice(0, 90) || 'Runery'
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2) + '\n'], { type: 'application/json' }),
  )
  const link = node('a')
  link.href = url
  link.download = name + '-' + suffix + '.json'
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 30000)
  $('#status').textContent = 'Requested ' + link.download
}
function drawMode(value) {
  overlay = value
  pressed('#ink', !overlay)
  pressed('#overlay', overlay)
  $('.legend').hidden = !overlay
  $('#alignment').hidden = !overlay
  measure()
  resize()
}
function display() {
  const bad = missing()
  const message = !valid
    ? 'Enter a JSON array of glyph names. Showing the last valid sample.'
    : bad.length
      ? 'Missing keys · ' + JSON.stringify(bad)
      : text.length
        ? ''
        : 'Enter a sample.'
  $('#message').textContent = message
  $('#message').hidden = !message
  input.setAttribute('aria-invalid', String(!valid || !!bad.length))
  measure()
  resize()
  update()
}
function fill(reset) {
  if (reset) {
    text = sample
    mode.value = text.every((k) => [...k].length === 1) ? 'text' : 'keys'
  }
  valid = true
  if (mode.value === 'text') text = [...text.join('')]
  input.value = mode.value === 'text' ? text.join('') : JSON.stringify(text)
  display()
}
input.oninput = () => {
  try {
    const next = mode.value === 'text' ? [...input.value] : JSON.parse(input.value)
    valid = Array.isArray(next) && next.every((k) => typeof k === 'string' && k.length)
    if (valid) text = next
  } catch {
    valid = false
  }
  display()
}
mode.onchange = () => fill(false)
$('#reset').onclick = () => fill(true)
setting.onchange = resize
$('#guides').onclick = () => {
  guides = !guides
  pressed('#guides', guides)
  resize()
}
$('#align').onchange = () => drawMode(overlay)
$('#ink').onclick = () => drawMode(false)
$('#overlay').onclick = () => drawMode(true)
$('#prev').onclick = () => select(visible()[slot() - 1])
$('#next').onclick = () => select(visible()[slot() + 1])
$('#back').onclick = () => select(visible()[(page() - 1) * pagesize], true)
$('#more').onclick = () => select(visible()[(page() + 1) * pagesize], true)
$('#keep').onclick = () => toggle(selection)
$('#filter').onclick = () => {
  filter = !filter
  if (filter && !kept.includes(selection)) selection = kept[0]
  render()
}
$('#focus').onclick = () => {
  const focus = $('main').classList.toggle('focus')
  $('#details').hidden = focus
  $('#focus').textContent = focus ? 'Show details' : 'Hide details'
  pressed('#focus', focus)
  resize()
}
$('#order').onclick = () =>
  save(
    'choices',
    kept.map((c) => c.preset.values),
  )
$('#preset').onclick = () => save(number(selection.index), selection.preset)

for (const face of [base, ...choices]) prepare(face)
document.title = source.name + ' · Runery Explore'
$('#family').textContent = source.name
$('#total').textContent =
  choices.length + ' of ' + many(choices.length + rejected.length, 'proposal') + ' passed'
$('#blocked').hidden = !rejected.length
$('#blocked summary').textContent = 'Excluded proposals (' + rejected.length + ')'
$('#blocked').open = !choices.length
for (const item of rejected) {
  const li = node('li')
  li.append(node('b', label(item)), node('span', item.reason))
  $('#blocked ol').append(li)
}
$('main').hidden = false
measure()
render()
fill(true)
let priorWidth = stage.clientWidth
new ResizeObserver(() => {
  if (stage.clientWidth !== priorWidth) {
    priorWidth = stage.clientWidth
    // Changing the row scale also changes the viewport height. Lay out
    // outside the observer callback so both dimensions can settle.
    requestAnimationFrame(resize)
  }
}).observe(stage)
