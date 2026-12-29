const changed = new Map()
const added = new Set()
const removed = new Set()
const pairChanges = new Set()
const linked = (g, name) => g?.trace.some((n) => n.kind === 'param' && n.name === name)
const pinned = (g, name) =>
  g?.trace.some((n) =>
    name === null ? Object.keys(n.bindings ?? {}).length > 0 : Object.hasOwn(n.bindings ?? {}, name),
  )
const json = (value) => JSON.stringify(value)
const names = allKeys('controls')
const controlValue = (face, key) => (face.controls.has(key) ? face.values[key] : null)
const controlEdits = names.filter(
  (key) =>
    before &&
    (controlValue(before, key) !== controlValue(after, key) ||
      json(before.controls.get(key)) !== json(after.controls.get(key))),
)
if (before) {
  for (const key of keys) {
    const a = before.drawings.get(key),
      b = after.drawings.get(key)
    if (!a || !b) {
      if (a) removed.add(key)
      else added.add(key)
      continue
    }
    const parts = []
    if (json(a.layers) !== json(b.layers)) parts.push('outline')
    if (a.advance !== b.advance) parts.push('advance')
    if (
      Object.keys(a.anchors).length !== Object.keys(b.anchors).length ||
      Object.entries(a.anchors).some(([name, pt]) => json(pt) !== json(b.anchors[name]))
    )
      parts.push('anchors')
    if (parts.length) changed.set(key, parts)
  }
  for (const pair of new Set([...before.pairs.keys(), ...after.pairs.keys()])) {
    if ((before.pairs.get(pair) ?? 0) !== (after.pairs.get(pair) ?? 0)) pairChanges.add(pair)
  }
}

const revised = (key) => changed.has(key) || added.has(key) || removed.has(key)
const firstEdit = source.sample.find(revised) ?? keys.find(revised)
function initialKey() {
  if (firstEdit) return firstEdit
  if (pairChanges.size) {
    const left = source.sample.find((key, i) => pairChanges.has(pairKey(key, source.sample[i + 1])))
    return left ?? JSON.parse(pairChanges.values().next().value)[0]
  }
  return source.sample.find((k) => after.drawings.has(k) || before?.drawings.has(k)) ?? keys[0]
}
const state = {
  phase: before ? 'overlay' : 'after',
  tab: !firstEdit && pairChanges.size ? 'spacing' : 'glyph',
  filter: 'all',
  control: null,
  kern: true,
  nodes: false,
  guides: false,
  sizes: false,
  sample: source.sample,
  valid: true,
  page: 0,
  selected: initialKey(),
}
const current = () => (state.phase === 'before' ? before : after)
const label = (key) => (key === ' ' ? 'space' : /^\s+$/u.test(key) ? json(key) : key)
const scalar = (key) => [...key].length === 1
const unicode = (key) =>
  scalar(key) ? 'U+' + key.codePointAt(0).toString(16).toUpperCase().padStart(4, '0') : 'Named key'
const num = (v) => {
  if (typeof v !== 'number') return v ?? '—'
  const rounded = +v.toFixed(3)
  return String(rounded === 0 && v !== 0 ? v : rounded)
}
const signed = (v) => (v > 0 ? '+' + num(v) : num(v))
const count = (n, unit) => n + ' ' + unit + (n === 1 ? '' : 's')
const changedCount = changed.size + added.size + removed.size
const missingKeys = (face) => [...new Set(state.sample.filter((key) => !face.drawings.has(key)))]
const available = (face, keys) => keys.every((key) => face.drawings.has(key))
const point = ([x, y]) => num(x) + ', ' + num(y)
const titleCase = (s) => s[0]?.toUpperCase() + s.slice(1).replaceAll('_', ' ')
function element(tag, cls = '', ...children) {
  const el = document.createElement(tag)
  if (cls) el.className = cls
  el.append(...children)
  return el
}
const div = (cls, ...children) => element('div', cls, ...children)
const span = (cls, ...children) => element('span', cls, ...children)
const hint = (text) => element('p', 'hint', text)
const heading = (text) => element('h3', '', text)
function button(text, action, cls = '') {
  const b = element('button', cls, text)
  b.type = 'button'
  b.addEventListener('click', action)
  return b
}
function smallButton(name, image, action) {
  const b = button(icon(image), action, 'small')
  b.title = name
  b.setAttribute('aria-label', name)
  return b
}
function disclosure(text, open = false) {
  const section = element('details', 'section', element('summary', '', text, icon('down')))
  section.open = open
  return section
}
function pressed(selector, test) {
  for (const node of $$(selector)) node.setAttribute('aria-pressed', test(node))
}
function row(key, value) {
  return div('pair', span('', key), span('value', value))
}
function comparison(first, second, format = num) {
  if (!before || json(first) === json(second)) return span('mono', format(second))
  return span(
    'compare',
    span(state.phase === 'before' ? 'emph' : '', format(first)),
    span('arrow', '→'),
    span(state.phase === 'before' ? '' : 'emph', format(second)),
  )
}
function field(name, read, format) {
  return row(name, comparison(before ? read(before) : null, read(after), format))
}
function file(name, content, mime = 'application/json') {
  const url = URL.createObjectURL(new Blob([content], { type: mime }))
  const a = element('a')
  a.href = url
  a.download = 'runery-' + name
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 30000)
  $('#downloads').open = false
  $('#downloads summary').focus()
}
const pretty = (obj) => JSON.stringify(obj, null, 2)
const mobile = () => matchMedia('(max-width: 880px)').matches
let drawDetail = null
let invalid = ''
function showMessage(message) {
  const bar = $('#message')
  bar.hidden = !message
  bar.textContent = message
}
function drawSample() {
  $('#hero').classList.toggle('sizes', state.sizes)
  if (state.sizes) {
    $('#hero').setAttribute('tabindex', '0')
    $('#hero').setAttribute('aria-label', 'Scroll through the sample at six sizes')
  } else {
    $('#hero').removeAttribute('tabindex')
    $('#hero').removeAttribute('aria-label')
  }
  const result = render($('#hero'), state.sample, {
    ...state,
    align: $('#align').checked,
    select: choose,
    label: 'Specimen of ' + $('#family').textContent + ' · ' + state.sample.map(label).join(' '),
  })
  const { active, a, b, shifted } = result
  const legend = $('#legend')
  legend.replaceChildren()
  $('#alignment').hidden = state.phase !== 'overlay'
  if (state.phase === 'overlay') {
    legend.append(span('old-label', 'Before'), span('new-label', 'After'), span('common-label', 'Both'))
    const same = shifted.filter(({ key, glyph }) => glyph?.layers.length && !revised(key)).length
    $('#shift-hint').textContent = !shifted.length
      ? 'Origins already match.'
      : $('#align').checked
        ? 'Totals keep actual spacing.'
        : same
          ? 'Spacing moved ' + count(same, 'unchanged glyph') + '.'
          : 'Compare shapes without spacing shifts.'
  } else legend.append(span('', '1000 units per em'))
  const notices = []
  const report = (plan, side) => {
    if (!plan.missing.length) return
    const list = plan.missing.slice(0, 8).map(label)
    if (plan.missing.length > 8) list.push('+' + (plan.missing.length - 8) + ' more')
    notices.push('Missing keys' + (side ? ' in ' + side : '') + ' · ' + list.join(' · '))
  }
  if (state.phase === 'overlay') {
    report(b, 'Before')
    report(a, 'After')
  } else report(active, before ? titleCase(state.phase) : '')
  state.valid = !invalid && !!state.sample.length
  showMessage(invalid || (!state.valid ? 'Enter sample text or add a glyph below.' : notices.join('\n')))
  // A proof can pass every source check and still lack a key in the sample.
  const review = current().snapshot.review
  const incomplete = source.strict && active.missing.length > 0
  const status = $('#status')
  status.textContent = incomplete && review.ok ? 'Missing keys' : verdict(review)
  status.className =
    'status ' + (!review.ok ? 'alert' : incomplete || review.summary.warnings ? 'caution' : 'good')
  if ($('#sample-coverage')) updateCoverage()
  $('#save-word').disabled = !state.valid || !!active.missing.length
  const measure = (plan) => (plan.missing.length ? null : plan.advance)
  $('#totals').replaceChildren()
  if (state.valid && (!active.missing.length || (state.phase === 'overlay' && !b.missing.length))) {
    const total =
      state.phase === 'overlay' ? comparison(measure(b), measure(a)) : span('mono', num(active.advance))
    $('#totals').append(total, ' units')
  }
}
function setSample(sample, scroll = false) {
  invalid = ''
  state.sample = [...sample]
  const keysMode = state.sample.some((k) => !scalar(k) || /[\n\r]/.test(k))
  $('#mode').value = keysMode ? 'keys' : 'text'
  $('#sample').value = keysMode ? json(state.sample) : state.sample.join('')
  $('#sample').placeholder = keysMode ? '["A","a.ss01"]' : 'Enter sample text'
  $('#sample').removeAttribute('aria-invalid')
  drawSample()
  if (state.tab === 'spacing') panel()
  if (scroll && mobile()) window.scrollTo(0, 0)
}
function parseSample() {
  const value = $('#sample').value
  invalid = ''
  try {
    const sample = $('#mode').value === 'keys' ? JSON.parse(value) : [...value]
    if (!Array.isArray(sample) || sample.some((key) => typeof key !== 'string' || !key)) throw Error()
    state.sample = sample
    $('#sample').removeAttribute('aria-invalid')
  } catch {
    $('#sample').setAttribute('aria-invalid', 'true')
    invalid = 'Keys need a JSON array such as ["A","a.ss01"]. Showing the last valid sample.'
  }
  drawSample()
  if (state.tab === 'spacing') panel()
}
$('#sample').addEventListener('input', parseSample)
$('#mode').onchange = () => {
  const keysMode = $('#mode').value === 'keys'
  $('#sample').value = keysMode ? json(state.sample) : state.sample.join('')
  $('#sample').placeholder = keysMode ? '["A","a.ss01"]' : 'Enter sample text'
  parseSample()
}
$('#reset').onclick = () => setSample(source.sample)

function choose(key) {
  state.selected = key
  $('#save-key').disabled = !current().drawings.has(key)
  state.tab = 'glyph'
  panel()
  markSelection()
  if (mobile()) $('#inspect').scrollIntoView()
}
function traceFor(g) {
  const tree = element('ol', 'trace')
  const seen = new Set()
  function walk(i, parent) {
    const n = g.trace[i]
    const item = element('li')
    const title = div(
      'callsite',
      span('kind', n.kind === 'param' ? 'control' : n.kind),
      span('node-name', n.name),
    )
    if (n.value !== undefined) title.append(span('mono', num(n.value)))
    item.append(title)
    parent.append(item)
    if (seen.has(i)) {
      title.append(span('repeated', 'reused'))
      return
    }
    seen.add(i)
    if (n.source) {
      const { file, line, column } = n.source
      item.append(span('origin', file + ':' + line + ':' + column))
    }
    if (n.owner) item.append(span('origin', 'Group ' + n.owner))
    for (const [name, value] of Object.entries(n.args ?? {})) {
      item.append(span('argument', name + ' = ' + (typeof value === 'number' ? num(value) : json(value))))
    }
    for (const [name, value] of Object.entries(n.bindings ?? {})) {
      item.append(span('local', icon('pin'), name + ' = ' + num(value)))
    }
    if (n.reads.length) {
      const children = element('ol')
      item.append(children)
      for (const j of n.reads) walk(j, children)
    }
  }
  walk(0, tree)
  return tree
}

const detail = $('#panel')
function preview(sample, options = {}) {
  const target = div('detail-image')
  detail.append(target)
  drawDetail = () =>
    render(target, sample, { phase: state.phase, guides: true, nodes: state.nodes, ...options })
  drawDetail()
}
function glyphPanel() {
  const key = state.selected
  if (!key) {
    detail.append(heading('No glyphs'), hint('Open Checks to see the review.'))
    return
  }
  const face = current(),
    g = face.drawings.get(key)
  const index = keys.indexOf(key)
  const cycle = (delta) => {
    choose(keys[(index + delta + keys.length) % keys.length])
    detail.querySelectorAll('.arrows button')[delta > 0 ? 1 : 0].focus({ preventScroll: true })
  }
  const nav = div(
    'arrows',
    smallButton('Previous glyph', 'left', () => cycle(-1)),
    smallButton('Next glyph', 'right', () => cycle(1)),
  )
  const title = element('h2', 'key-title', label(key), span('unicode', unicode(key)))
  detail.append(div('line', title, nav))
  preview([key], { anchors: true, label: 'Drawing of ' + label(key) })
  const append = button('Add to sample', () => setSample([...state.sample, key], true), 'text')
  append.prepend(icon('plus'))
  const change = changed.get(key)
  const summary = added.has(key)
    ? 'Added in After'
    : removed.has(key)
      ? 'Removed in After'
      : change
        ? 'Changed ' + change.join(', ')
        : 'Unchanged'
  detail.append(div('line below', span('', before ? summary : count(g.layers.length, 'layer')), append))
  const measured = (name, read) =>
    field(name, (side) => (side.drawings.has(key) ? read(side.drawings.get(key), side.reviews.get(key)) : null))
  detail.append(
    measured('Advance', (glyph) => glyph.advance),
    measured('Left bearing', (glyph) => glyph.bounds?.left),
    measured('Right bearing', (glyph) => glyph.bounds && glyph.advance - glyph.bounds.right),
    measured('Ink height', (glyph) => glyph.bounds && glyph.bounds.top - glyph.bounds.bottom),
    measured('Counters', (glyph, report) => report.counters),
  )
  const anchors = new Set([
    ...Object.keys(before?.drawings.get(key)?.anchors ?? {}),
    ...Object.keys(after.drawings.get(key)?.anchors ?? {}),
  ])
  for (const name of anchors) {
    detail.append(
      field(
        'Anchor · ' + name,
        (face) => {
          const anchors = face.drawings.get(key)?.anchors ?? {}
          return Object.hasOwn(anchors, name) ? anchors[name] : null
        },
        (pt) => (pt ? point(pt) : '—'),
      ),
    )
  }
  if (!g) {
    const side = added.has(key) ? 'after' : 'before'
    detail.append(button('Inspect in ' + titleCase(side), () => showPhase(side), 'text'))
    return
  }
  const locals = new Set(
    g.trace.flatMap((n) => Object.entries(n.bindings ?? {}).map(([key, value]) => key + ' = ' + num(value))),
  )
  const used = g.trace.filter((n) => n.kind === 'param')
  if (locals.size || used.length) {
    const group = div('bindings')
    for (const pair of locals) group.append(span('local', icon('pin'), pair))
    for (const n of used) group.append(span('binding', n.name + ' ' + num(n.value)))
    detail.append(heading('Local and shared values'), group)
  }
  if (face.affected.has(key)) {
    detail.append(
      button(
        'View findings for ' + label(key),
        () => {
          state.issueKey = key
          state.tab = 'checks'
          panel()
        },
        'text alert',
      ),
    )
  }
  const trace = disclosure('Construction trace', !mobile())
  trace.append(traceFor(g))
  detail.append(trace)
}

const facePass = (face) => !!face?.snapshot.preset.finish
function controlPanel() {
  if (before) {
    detail.append(element('h2', '', 'Edit summary'))
    if (before.name !== after.name) detail.append(field('Family', (f) => f.name))
    detail.append(field('Glyphs', (f) => f.drawings.size))
    if (added.size) detail.append(row('Added glyphs', added.size))
    if (removed.size) detail.append(row('Removed glyphs', removed.size))
    detail.append(
      row('Changed drawings or metrics', changed.size),
      row('Changed pair adjustments', pairChanges.size),
    )
  }
  if (facePass(before) || facePass(after)) {
    detail.append(field('Handle adjustments', (f) => (facePass(f) ? 'On' : 'Off')))
  }
  if (!names.length) {
    detail.append(heading('Fixed drawing'), hint('This family has no shared controls.'))
    return
  }
  detail.append(
    heading('Shared controls'),
    hint(
      'Select a count to filter the glyphs' +
        (before ? ' in ' + (current() === before ? 'Before' : 'After') : '') +
        '. A local binding can coexist with a shared read.',
    ),
  )
  const face = current()
  for (const key of new Set([...controlEdits, ...names])) {
    const head = field(key, (f) => controlValue(f, key))
    const block = div('control', head)
    detail.append(block)
    const spec = face.controls.get(key)
    const prior = before?.controls.get(key)
    const next = after.controls.get(key)
    if (before && (!prior || !next)) {
      const side = prior ? 'before' : 'after'
      const note = span('domain', prior ? 'Removed in After' : 'Added in After')
      if (!spec) {
        block.append(
          div(
            'line',
            note,
            button('Inspect in ' + titleCase(side), () => showPhase(side), 'text'),
          ),
        )
        continue
      }
      block.append(note)
    }
    if (prior && next) {
      if (prior.value !== next.value) block.append(field('Default', (f) => f.controls.get(key).value))
      if (prior.min !== next.min || prior.max !== next.max)
        block.append(field('Range', (f) => domain(f.controls.get(key))))
      if (prior.step !== next.step) block.append(field('Step', (f) => f.controls.get(key).step))
    }
    const reads = keys.filter((k) => linked(face.drawings.get(k), key)).length
    const overrides = keys.filter((k) => pinned(face.drawings.get(k), key)).length
    const inspect = button(reads + ' linked', () => filterBy('linked', key), 'text')
    inspect.disabled = !reads
    const local = button(overrides + ' local', () => filterBy('pinned', key), 'text')
    local.disabled = !overrides
    block.append(
      div(
        'line',
        span('domain', prior && next && domain(prior) !== domain(next) ? '' : domain(spec)),
        div('selectors', inspect, local),
      ),
    )
  }
}
function domain(spec) {
  return Number.isFinite(spec.max - spec.min) ? num(spec.min) + ' – ' + num(spec.max) : 'Unbounded'
}

function batch(target, items, create) {
  let cursor = 0
  const more = button('Show more', add, 'text more')
  function add() {
    more.remove()
    const end = Math.min(cursor + 40, items.length)
    while (cursor < end) target.append(create(items[cursor++]))
    if (cursor < items.length) target.append(more)
  }
  add()
}
function spelling(pair) {
  return pair.map(label).join('  ·  ')
}
function pairButton(pair) {
  const b = button(span('', spelling(pair)), () => setSample(pair, true), 'pair pair-button')
  const read = (face) => (face && available(face, pair) ? adjustment(face, ...pair) : null)
  b.append(comparison(read(before), read(after), signed))
  return b
}
function spacingPanel() {
  const read = (face, property, kern = true) =>
    available(face, state.sample) ? compose(face, state.sample, kern)[property] : null
  detail.append(element('h2', '', 'Pair adjustments'))
  if (state.valid) {
    detail.append(
      field('Unkerned advance', (f) => read(f, 'advance', false)),
      field('Pair total', (f) => read(f, 'total'), signed),
      field('Kerned advance', (f) => read(f, 'advance')),
    )
    if (!available(after, state.sample) || (before && !available(before, state.sample)))
      detail.append(hint('A dash marks an unavailable measurement. The sample includes a missing key.'))
  }
  detail.append(
    hint(
      (state.kern ? 'Kerning is on. ' : 'Kerning is off in the sample. ') +
        'Negative values bring letters together. Choose a pair to proof it.',
    ),
  )
  const active = new Set(state.sample.slice(1).map((key, i) => pairKey(state.sample[i], key)))
  if (active.size && state.valid) {
    const sample = div('pairs')
    detail.append(heading('In this sample'), sample)
    batch(sample, [...active], (id) => pairButton(JSON.parse(id)))
  }
  if (pairChanges.size) {
    const revisions = div('pairs')
    detail.append(heading('Changed · ' + pairChanges.size), revisions)
    batch(revisions, [...pairChanges], (id) => pairButton(JSON.parse(id)))
  }
  const all = current().snapshot.pairs
  const set = disclosure('Nonzero pairs · ' + all.length, !pairChanges.size)
  const allRows = div('pairs')
  detail.append(set)
  if (all.length) {
    const search = element('input', 'pair-search')
    search.type = 'search'
    search.placeholder = 'Filter by glyph key'
    search.setAttribute('aria-label', 'Filter pairs by glyph key')
    const update = () => {
      allRows.replaceChildren()
      const filtered = all.filter(([a, b]) => a.includes(search.value) || b.includes(search.value))
      if (!filtered.length) allRows.append(hint('No matching pair.'))
      batch(allRows, filtered, ([a, b]) => pairButton([a, b]))
    }
    search.oninput = update
    update()
    set.append(search, allRows)
  } else set.append(hint('All effective adjustments are zero.'))
}

function verdict(review) {
  return review.ok ? (review.summary.warnings ? 'Passed with warnings' : 'Checks passed') : 'Blocked'
}
function updateCoverage() {
  const note = $('#sample-coverage')
  const missing = missingKeys(current())
  note.hidden = !missing.length
  note.textContent =
    count(missing.length, 'sample key') +
    (missing.length === 1 ? ' is' : ' are') +
    ' missing' +
    (before ? ' in ' + (current() === before ? 'Before' : 'After') : '') +
    '. ' +
    (source.strict ? 'Strict proofs require a complete sample. ' : '') +
    'The source review is independent of sample coverage.'
}
function checksPanel() {
  const {
    snapshot: { review },
    drawings,
  } = current()
  const { summary, findings, observations } = review
  const title = element('h2', review.ok ? 'good' : 'alert', verdict(review))
  const range = [
    count(summary.glyphs, 'glyph'),
    count(summary.pairs, 'pair'),
    count(summary.measurements, 'measurement'),
  ]
  if (summary.connected) range.push(count(summary.connected, 'connection'))
  if (before) range.unshift(current() === before ? 'Before' : 'After')
  detail.append(title, hint((source.strict ? 'Strict review' : 'Source review') + ' · ' + range.join(' · ')))
  const coverage = element('p', 'hint alert')
  coverage.id = 'sample-coverage'
  detail.append(coverage)
  updateCoverage()
  if (before) {
    detail.append(
      field('Errors', (f) => f.snapshot.review.summary.errors),
      field('Warnings', (f) => f.snapshot.review.summary.warnings),
    )
  }
  if (!review.ok && source.strict && !summary.errors && summary.warnings)
    detail.append(hint('Strict review blocks warnings unless the policy marks them advisory.'))
  const download = button('Save review JSON', saveReview, 'text')
  download.prepend(icon('download'))
  detail.append(download)
  const selected = state.issueKey
  const has = (row) => !selected || [row.key, row.left, row.right].includes(selected)
  const issues = findings.filter(has)
  if (selected) {
    detail.append(
      button(
        'Show all findings',
        () => {
          state.issueKey = null
          panel()
        },
        'text',
      ),
    )
  }
  if (issues.length) {
    detail.append(heading('Findings · ' + issues.length))
    const rows = div('issues')
    detail.append(rows)
    batch(rows, issues, (issue) => {
      const { key, severity, rule, detail: description, evidence, at, other, left, right } = issue
      const pair = left && right
      const keys = pair ? [left, right] : [key]
      const rowTitle = span(
        'issue-title',
        span('badge ' + severity, severity),
        label(key) + ' · ' + titleCase(rule),
      )
      const item = disclosure(rowTitle, issue === issues[0])
      const location = [point(at), other ? point(other) : '', 'contour ' + issue.contour]
      if (issue.layer !== undefined) location.push('layer ' + issue.layer)
      if (issue.edge !== undefined) location.push('edge ' + issue.edge)
      item.append(element('p', '', description), span('where', location.filter(Boolean).join(' · ')))
      if (keys.every((k) => drawings.has(k))) {
        const preview = div('detail-image')
        let focus = false
        const zoom = button(
          'Zoom to point',
          () => {
            focus = !focus
            zoom.textContent = focus ? 'Show full drawing' : 'Zoom to point'
            show()
          },
          'text',
        )
        item.append(preview)
        const show = () => {
          if (item.open)
            render(preview, keys, {
              phase: state.phase === 'before' ? 'before' : 'after',
              guides: true,
              focus,
              marks: other ? [at, other] : [at],
              label: titleCase(rule) + ' on ' + label(key),
            })
          else preview.replaceChildren()
        }
        item.ontoggle = show
        show()
        item.append(
          div(
            'line issue-actions',
            button(
              pair ? 'Proof this pair' : 'Inspect ' + label(key),
              () => (pair ? setSample(keys, true) : choose(key)),
              'text',
            ),
            zoom,
          ),
        )
      }
      for (const [key, value] of Object.entries(evidence))
        item.append(row(key, typeof value === 'object' && value ? json(value) : num(value)))
      return item
    })
  } else detail.append(hint(selected ? 'No findings here.' : 'The supplied checks produced no findings.'))
  if (observations.length) {
    const measurements = disclosure('Measurements · ' + observations.length)
    measurements.append(
      hint('Measured value and allowed interval. Expand a row to see a recorded cross section.'),
    )
    detail.append(measurements)
    const list = div('readings')
    measurements.append(list)
    batch(list, observations, (item) => {
      const { key, rule, min, max, actual, pass, section } = item
      const reading = disclosure(
        span('measure-title', label(key) + ' · ' + titleCase(rule), span(pass ? 'mono' : 'alert', num(actual))),
      )
      reading.append(row('Allowed', num(min) + ' – ' + num(max)))
      if (section && drawings.has(key)) {
        const target = div('detail-image')
        reading.append(target)
        reading.ontoggle = () => {
          if (reading.open)
            render(target, [key], { phase: state.phase === 'before' ? 'before' : 'after', segments: [section] })
          else target.replaceChildren()
        }
      }
      return reading
    })
  }
  detail.append(
    hint(
      'The result covers the supplied source checks. It cannot judge taste, readability or a compiled font.',
    ),
  )
}

function panel() {
  drawDetail = null
  detail.replaceChildren()
  for (const tab of $$('[data-view]')) {
    if (tab.dataset.view === state.tab) tab.setAttribute('aria-current', 'page')
    else tab.removeAttribute('aria-current')
  }
  const populate = { glyph: glyphPanel, controls: controlPanel, spacing: spacingPanel, checks: checksPanel }
  populate[state.tab]()
  detail.scrollTop = 0
}

const pageSize = 96
function markSelection() {
  for (const tile of $$('.tile'))
    tile.setAttribute('aria-pressed', keys[+tile.dataset.index] === state.selected)
}
function matches(key) {
  const q = $('#find').value.toLowerCase()
  if (q && ![key, label(key), unicode(key)].some((s) => s.toLowerCase().includes(q))) return false
  const face = current()
  const matches = {
    all: () => true,
    changed: () => revised(key),
    added: () => added.has(key),
    removed: () => removed.has(key),
    linked: () => linked(face.drawings.get(key), state.control),
    pinned: () => pinned(face.drawings.get(key), state.control),
    findings: () => face.affected.has(key),
  }
  return matches[state.filter]()
}
function filterBy(mode, control = null) {
  state.filter = mode
  state.control = control
  state.page = 0
  if (control !== null) $('#find').value = ''
  catalog()
  if (control !== null && !$('#catalog').matches(':focus-within'))
    $('#catalog').scrollIntoView({ block: 'nearest' })
}
function tile(key, i) {
  const preview = div('miniature')
  const b = button(preview, () => choose(key), 'tile')
  b.dataset.index = i
  b.title = label(key) + ' · ' + unicode(key)
  b.setAttribute('aria-label', 'Inspect ' + label(key))
  const active = current()
  const glyph = active.drawings.get(key)
  const flags = []
  if (active.affected.has(key)) flags.push('finding')
  if (changed.has(key)) flags.push('changed')
  if (added.has(key)) flags.push('added')
  if (removed.has(key)) flags.push('removed')
  if (pinned(glyph, null)) flags.push('pinned')
  if (flags.length) {
    const marks = div('flags')
    for (const name of flags) {
      const marker = span('flag ' + name)
      if (name === 'pinned') marker.append(icon('pin'))
      if (name === 'added') marker.append('+')
      if (name === 'removed') marker.append('−')
      marks.append(marker)
    }
    b.append(marks)
    b.title += ' · ' + flags.join(', ')
    b.setAttribute('aria-description', flags.join(', '))
  }
  const present = glyph ?? (state.phase === 'overlay' && before.drawings.get(key))
  const blank =
    !present?.layers?.length && !(state.phase === 'overlay' && before.drawings.get(key)?.layers.length)
  if (!present) preview.append(span('unavailable', state.phase === 'before' ? 'After only' : 'Before only'))
  else if (blank) preview.append(span('blank', '∅'))
  else render(preview, [key], { phase: state.phase, compact: true })
  b.append(span('key-name', label(key)))
  b.setAttribute('aria-pressed', key === state.selected)
  return b
}
function catalog() {
  const active = current()
  const selected = keys.filter(matches)
  $('#count').textContent =
    selected.length === keys.length ? keys.length : selected.length + ' / ' + keys.length
  $('[data-filter=changed]').hidden = !before
  $('[data-filter=added]').hidden = !added.size
  $('[data-filter=removed]').hidden = !removed.size
  $('[data-filter=added]').textContent = 'Added ' + added.size
  $('[data-filter=removed]').textContent = 'Removed ' + removed.size
  $('#catalog-hint').hidden = !!(added.size || removed.size)
  $('[data-filter=pinned]').hidden =
    !keys.some((key) => pinned(active.drawings.get(key), null)) && state.filter !== 'pinned'
  $('[data-filter=findings]').hidden = active.affected.size === 0 && state.filter !== 'findings'
  $('[data-filter=linked]').hidden = state.filter !== 'linked'
  $('[data-filter=linked]').textContent = 'Linked · ' + state.control
  $('[data-filter=pinned]').replaceChildren(
    icon('pin'),
    state.filter === 'pinned' && state.control !== null ? 'Local · ' + state.control : 'Pinned',
  )
  pressed('[data-filter]', (b) => b.dataset.filter === state.filter)
  const last = Math.max(0, Math.ceil(selected.length / pageSize) - 1)
  state.page = Math.min(state.page, last)
  const from = state.page * pageSize
  const tiles = selected.slice(from, from + pageSize).map((key) => tile(key, keys.indexOf(key)))
  if (tiles.length) {
    const active = Math.max(
      0,
      tiles.findIndex((b) => b.getAttribute('aria-pressed') === 'true'),
    )
    tiles.forEach((b, i) => {
      b.tabIndex = i === active ? 0 : -1
    })
    $('#tiles').replaceChildren(...tiles)
  } else $('#tiles').replaceChildren(hint(keys.length ? 'No glyphs match.' : 'The family has no glyphs.'))
  $('#pages').hidden = !last
  $('#prev-page').disabled = state.page === 0
  $('#next-page').disabled = state.page === last
  $('#page-number').textContent = state.page + 1 + ' / ' + (last + 1)
}
$('#tiles').onkeydown = (e) => {
  const tiles = $$('.tile'),
    i = tiles.indexOf(e.target)
  if (i < 0) return
  const wrap = tiles.findIndex((b) => b.offsetTop !== tiles[0].offsetTop)
  const n = wrap === -1 ? tiles.length : wrap
  const next = {
    ArrowRight: i + 1,
    ArrowLeft: i - 1,
    ArrowDown: i + n,
    ArrowUp: i - n,
    Home: 0,
    End: tiles.length - 1,
  }
  if (!Object.hasOwn(next, e.key)) return
  e.preventDefault()
  const tile = tiles[Math.min(tiles.length - 1, Math.max(0, next[e.key]))]
  e.target.tabIndex = -1
  tile.tabIndex = 0
  tile.focus()
}
for (const [selector, delta] of [
  ['#prev-page', -1],
  ['#next-page', 1],
]) {
  $(selector).onclick = () => {
    state.page += delta
    catalog()
    $('#catalog').scrollIntoView()
  }
}
$('#find').oninput = () => {
  state.page = 0
  catalog()
}
for (const b of $$('[data-filter]'))
  b.onclick = () => filterBy(b.dataset.filter, b.dataset.filter === 'linked' ? state.control : null)

function refresh() {
  const status = $('#status')
  status.title = before ? 'Source checks for ' + (current() === before ? 'Before' : 'After') : 'Source checks'
  $('#family').textContent =
    state.phase === 'overlay' && before.name !== after.name ? before.name + ' → ' + after.name : current().name
  pressed('[data-phase]', (b) => b.dataset.phase === state.phase)
  updateEditLabel()
  $('#download-hint').textContent =
    state.phase === 'overlay'
      ? 'Exports use After. Proof data includes both drawings.'
      : 'SVG uses the source outlines and the displayed kerning setting.'
  $('#save-key').disabled = !current().drawings.has(state.selected)
  drawSample()
  catalog()
  panel()
}
function showPhase(phase) {
  state.phase = phase
  state.issueKey = null
  if (state.control !== null && !current().controls.has(state.control)) {
    state.control = null
    state.filter = 'all'
    state.page = 0
  }
  refresh()
}
for (const b of $$('[data-phase]')) b.onclick = () => showPhase(b.dataset.phase)
$('#align').onchange = drawSample
$('#sizes').onclick = () => {
  state.sizes = !state.sizes
  $('#sizes').setAttribute('aria-pressed', state.sizes)
  $('#guides').disabled = $('#nodes').disabled = state.sizes
  drawSample()
}
for (const id of ['guides', 'nodes', 'kern']) {
  const item = $('#' + id)
  item.onclick = () => {
    state[id] = !state[id]
    item.setAttribute('aria-pressed', state[id])
    drawSample()
    drawDetail?.()
    if (state.tab === 'spacing') panel()
  }
}
for (const b of $$('[data-view]'))
  b.onclick = () => {
    state.tab = b.dataset.view
    state.issueKey = null
    panel()
  }
$('#status').onclick = () => {
  state.tab = 'checks'
  state.issueKey = null
  panel()
  if (mobile()) $('#inspect').scrollIntoView()
}
const downloads = $('#downloads')
function saveReview() {
  file('review.json', pretty(current().snapshot.review))
}
$('#save-agent').onclick = () => file('handoff.json', pretty(handoff()))
$('#save-review').onclick = saveReview
$('#save-preset').onclick = () => file('settings.json', pretty(current().snapshot.preset))
$('#save-proof').onclick = () => file('proof.json', pretty({ ...source, sample: state.sample }))
$('#save-word').onclick = () =>
  file('word.svg', exportSvg(current(), state.sample, state.kern), 'image/svg+xml')
$('#save-key').onclick = () => file('glyph.svg', exportSvg(current(), [state.selected], false), 'image/svg+xml')
document.addEventListener('click', (e) => {
  if (!downloads.contains(e.target)) downloads.open = false
})
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && downloads.open) {
    downloads.open = false
    $('#downloads summary').focus()
  }
})

function updateEditLabel() {
  if (!before) return
  const label = $('#edit-label')
  label.hidden = false
  label.replaceChildren()
  const first = controlEdits[0]
  if (
    first &&
    before.controls.has(first) &&
    after.controls.has(first) &&
    before.values[first] !== after.values[first]
  ) {
    label.append(first, comparison(before.values[first], after.values[first]))
    if (controlEdits.length > 1) label.append('+' + (controlEdits.length - 1))
  } else if (controlEdits.length) label.textContent = count(controlEdits.length, 'control change')
  else if (facePass(before) !== facePass(after)) label.textContent = 'Handle adjustments'
  else if (changedCount) label.textContent = count(changedCount, 'glyph change')
  else if (pairChanges.size) label.textContent = count(pairChanges.size, 'pair change')
  else label.textContent = 'No control changes'
  label.onclick = () => {
    state.tab = 'controls'
    panel()
    if (mobile()) $('#inspect').scrollIntoView()
  }
}
document.title =
  (before && before.name !== after.name ? before.name + ' → ' : '') + after.name + ' · Runery proof'
$('#compare').hidden = !before
state.page = Math.max(0, Math.floor(keys.indexOf(state.selected) / pageSize))
$('main').hidden = false
setSample(source.sample)
refresh()
const observer = new ResizeObserver(() => {
  drawSample()
  drawDetail?.()
})
observer.observe($('#hero'))
observer.observe($('#panel'))

// A compact diagnostic packet for a collaborator. Leave raw outlines and
// thousands of successful measurements in the separate, full proof data.
function handoff() {
  const face = current()
  const { review, preset } = face.snapshot
  const hits = review.findings.slice(0, 32)
  const coverage = (face) => {
    const missing = missingKeys(face)
    return {
      sampleComplete: !!state.sample.length && !missing.length,
      missingKeys: missing.slice(0, 64),
      missingKeysTotal: missing.length,
    }
  }
  const active = coverage(face)
  const focus = new Set([
    state.selected,
    ...hits.flatMap((f) => (f.left && f.right ? [f.left, f.right] : [f.key])),
    ...changed.keys(),
    ...(face === after ? added : removed),
  ])
  const targets = [...focus]
    .filter((key) => face.drawings.has(key))
    .slice(0, 12)
    .map((key) => {
      const { advance, bounds, trace } = face.drawings.get(key)
      const controls = trace.filter((n) => n.kind === 'param').map((n) => n.name)
      const parts = new Map(),
        sites = []
      for (const n of trace) {
        if (n.kind === 'glyph') sites.push({ key: n.name, owner: n.owner, source: n.source })
        if (n.kind === 'part') {
          const name = json([n.name, n.bindings])
          if (!parts.has(name)) parts.set(name, { part: n.name, local: n.bindings, source: n.source })
        }
      }
      return { key, advance, bounds, controls, sites, parts: [...parts.values()] }
    })
  const edits = controlEdits.slice(0, 64).map((key) => ({
    control: key,
    before: controlValue(before, key),
    after: controlValue(after, key),
    ...(json(before.controls.get(key)) !== json(after.controls.get(key))
      ? { beforeSpec: before.controls.get(key) ?? null, afterSpec: after.controls.get(key) ?? null }
      : {}),
  }))
  const raw = {
    format: 'runery-handoff/1',
    family: face.name,
    strict: source.strict,
    ok: review.ok && (!source.strict || active.sampleComplete),
    reviewOk: review.ok,
    ...active,
    preset,
    sample: state.sample.slice(0, 64),
    sampleLength: state.sample.length,
    kern: state.kern,
    selected: state.selected,
    summary: review.summary,
    comparison: before
      ? {
          showing: state.phase === 'before' ? 'before' : 'after',
          before: { family: before.name, reviewOk: before.snapshot.review.ok, ...coverage(before) },
          after: { family: after.name, reviewOk: after.snapshot.review.ok, ...coverage(after) },
          edits,
          editsTotal: controlEdits.length,
          changedDrawings: changed.size,
          changedKeys: [...changed.keys()].slice(0, 64),
          addedDrawings: added.size,
          addedKeys: [...added].slice(0, 64),
          removedDrawings: removed.size,
          removedKeys: [...removed].slice(0, 64),
          changedPairs: pairChanges.size,
        }
      : undefined,
    findings: hits,
    findingsTotal: review.findings.length,
    targets,
  }
  // Authored diagnostics can contain arbitrary prose. Keep the brief bounded
  // and remove path-like strings, including absolute paths in custom messages.
  const clean = (v) => {
    if (Array.isArray(v)) return v.map(clean)
    if (v && typeof v === 'object')
      return Object.fromEntries(Object.entries(v).map(([k, x]) => [clean(k), clean(x)]))
    if (typeof v !== 'string') return v
    if (/(?:file:|[A-Za-z]:[\\/]|\\\\|\/(?:[^/\s]+)\/)/i.test(v)) return '[path omitted]'
    return v.length > 512 ? v.slice(0, 511) + '…' : v
  }
  return clean(raw)
}
