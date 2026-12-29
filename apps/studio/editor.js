import { scriptShaper } from '../../compose/connector-sweep.mjs'
import { $ } from './draw.js'

export function mountProject(config, workerCode, resume) {
  const el = (tag, text) => {
    const n = document.createElement(tag)
    if (text !== undefined) n.textContent = text
    return n
  }
  const entries = Object.entries
  const undo = resume?.undo ?? [],
    redo = resume?.redo ?? []
  const clone = structuredClone
  let disposed = false,
    poll,
    original = resume?.original ?? config.initial,
    state = resume?.state ?? clone(config.state),
    live = resume?.live ?? config.initial,
    sequence = 0,
    timer,
    busy = false,
    pending = false,
    scope = ''
  // A full optical fit can still be running when another drag starts.
  const workerURL = workerCode && URL.createObjectURL(new Blob([workerCode], { type: 'text/javascript' }))
  const workers = []
  function channel() {
    if (!workerURL) return
    const worker = new Worker(workerURL)
    workers.push(worker)
    const callbacks = new Map()
    worker.onmessage = ({ data: { id, result, error } }) => {
      const call = callbacks.get(id)
      callbacks.delete(id)
      if (error) call.reject(Error(error))
      else call.resolve(result)
    }
    return (word) =>
      new Promise((resolve, reject) => {
        callbacks.set(sequence, { resolve, reject })
        worker.postMessage({ id: sequence, state, word, family: config.source })
      })
  }
  const worker = channel()
  const drafts = channel()
  const notify = (message) => ($('notice').textContent = message)
  async function request(action, word) {
    if (worker) return action === 'draft' ? drafts(word) : worker()
    const response = await fetch(location.href, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        action,
        word,
        revision: config.revision,
        state: action === 'sync' ? undefined : state,
      }),
    })
    const data = await response.json()
    if (data.error) throw Error(data.error)
    return data
  }
  function draw(face, word, size) {
    const svg = elSVG('svg'),
      pairs = size && (face.kerning ??= new Map(face.pairs.map(([a, b, v]) => [a + '\0' + b, v])))
    let x = 0,
      previous = ''
    const keys = !size
      ? [word]
      : face.joins
        ? scriptShaper(new Map(face.joins), new Map(face.alternates), { keys: Object.keys(face.glyphs) })(word)
        : word
    for (const k of keys) {
      if (!Object.hasOwn(face.glyphs, k)) {
        x += 300
        previous = ''
        continue
      }
      const g = face.glyphs[k]
      if (pairs) x += pairs.get(previous + '\0' + k) ?? 0
      const path = elSVG('path')
      path.setAttribute('transform', 'translate(' + (x + (g.shift ?? 0)) + ' 0) scale(1 -1)')
      path.setAttribute('d', g.d)
      svg.append(path)
      x += g.a
      previous = k
    }
    if (size) {
      const top = Math.max(850, (face.cap ?? 0) + 90)
      const bottom = Math.max(140, ...[...word].map((k) => 32 - (face.glyphs[k]?.bottom ?? 0)))
      svg.setAttribute('viewBox', [-50, -top, Math.max(100, x + 100), top + bottom].join(' '))
      svg.setAttribute('width', (Math.max(100, x + 100) * size) / 1000)
    } else svg.setAttribute('viewBox', [-(Math.max(1100, x) - x) / 2, -950, Math.max(1100, x), 1250].join(' '))
    return svg
  }
  function elSVG(tag) {
    return document.createElementNS('http://www.w3.org/2000/svg', tag)
  }
  let frame
  function proof() {
    for (const [id, label, face] of [
      ['project-before', 'Original', original],
      ['project-after', 'Current', frame ?? live],
    ]) {
      const missing = [
        ...new Set([...$('word').value].filter((k) => k !== ' ' && !Object.hasOwn(face.glyphs, k))),
      ]
      const heading = el('small', label + (missing.length ? ' · Missing ' + missing.join(' ') : ''))
      heading.hidden = $('project-before').hidden && !missing.length
      $(id).replaceChildren(heading, draw(face, $('word').value, $('size').value))
    }
  }
  function paint() {
    if (disposed) return
    proof()
    const grid = $('project-grid')
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'
    const order = (k) => (alphabet.includes(k) ? alphabet.indexOf(k) : alphabet.length)
    const keys = Object.keys(live.glyphs).sort((a, b) => order(a) - order(b))
    grid.style.setProperty('--n', Math.max(1, keys.length))
    $('project-count').textContent = keys.length
    const rebuild =
      grid.children.length !== keys.length || keys.some((key, i) => grid.children[i].title !== key)
    if (rebuild) grid.replaceChildren()
    keys.forEach((key, i) => {
      const b = rebuild ? el('button') : grid.children[i]
      b.classList.add('cell')
      b.title = key
      b.setAttribute('aria-label', 'Review ' + (key === ' ' ? 'Space' : key))
      b.onclick = () => review(key)
      const glyph = live.glyphs[key]
      if (b.ink !== glyph.d || b.advance !== glyph.a) {
        b.replaceChildren(draw(live, key))
        b.ink = glyph.d
        b.advance = glyph.a
      }
      if (rebuild) grid.append(b)
    })
    if (checking) return
    const count = live.findings.length
    $('project-issues').hidden = !count
    $('status').textContent = count ? count + ' findings' : 'Checks passed'
    $('status').classList.toggle('warn', !!count)
    $('project-issues').open = !!count
    $('project-issues').querySelector('pre').textContent =
      live.findings
        .map((f) => [f.key ?? f.left, f.right, f.rule, f.detail].filter(Boolean).join(' '))
        .join('\n') || 'No findings at this setting.'
  }
  // One in-flight draft and one replaceable target. Paint intermediate
  // responses during a drag, but never let them replace a checked result.
  let checking = false,
    awaitingDraft = false,
    drawing = false,
    epoch = 0
  async function dragFrame() {
    if (drawing) return
    drawing = true
    awaitingDraft = false
    const start = epoch
    const word = $('word').value + scope
    try {
      const glyphs = await request('draft', word)
      if (disposed || start !== epoch || !checking || word !== $('word').value + scope) return
      for (const [key, g] of entries(glyphs)) {
        const fitted = live.glyphs[key]
        g.shift = fitted?.dx ?? 0
        g.a += fitted?.da ?? 0
      }
      frame = { ...live, glyphs: { ...live.glyphs, ...glyphs } }
      proof()
    } catch {
      // The checked request reports errors and restores the last valid proof.
    } finally {
      drawing = false
      if (checking && awaitingDraft) dragFrame()
    }
  }
  async function update() {
    timer = undefined
    if (busy) {
      pending = true
      return
    }
    pending = false
    busy = true
    const id = sequence
    try {
      const next = await request('preview')
      if (disposed) return
      if (id === sequence) {
        checking = false
        frame = undefined
        live = next
        paint()
      }
    } catch (e) {
      if (id === sequence) {
        epoch++
        awaitingDraft = false
        frame = undefined
        paint()
        notify(e.message)
        $('status').textContent = 'Showing last valid drawing'
      }
    } finally {
      busy = false
      if (pending && !timer) {
        pending = false
        update()
      }
    }
  }
  function queue(drag = false) {
    checking = true
    awaitingDraft = drag
    if (!drag) {
      epoch++
      frame = undefined
    }
    notify('')
    $('project-issues').hidden = true
    $('status').textContent = 'Checking…'
    sequence++
    clearTimeout(timer)
    if (drag) {
      timer = setTimeout(update, 175)
      dragFrame()
    } else update()
    $('project-undo').disabled = !undo.length
    $('redo').disabled = !redo.length
  }
  function settle() {
    if (!timer) return
    clearTimeout(timer)
    update()
  }
  function edit(fn, refresh = true, drag = false) {
    if (!drag || !timer) undo.push(clone(state))
    if (undo.length > 100) undo.shift()
    redo.length = 0
    fn()
    if (refresh) controls()
    queue(drag)
  }
  function controls() {
    const current = { ...state.values }
    const groups = new Map()
    const root = $('project-controls')
    root.replaceChildren()
    const fields = new Map()
    function change(patch, drag = false) {
      edit(() => Object.assign(state.values, patch), false, drag)
      Object.assign(current, patch)
      refresh()
    }
    function refresh() {
      for (const [k, refreshField] of fields) refreshField(current[k])
    }
    for (const [key, spec] of entries(config.schema)) {
      const { label, group, choices, min, max, step, description, unit, dependsOn, when, pair } = spec
      if (!groups.has(group)) {
        const d = el('details')
        d.open = groups.size === 0
        d.className = 'control-group'
        const heading = el('summary', group)
        heading.className = 'group-title'
        d.append(heading)
        groups.set(group, d)
        root.append(d)
      }
      const row = el('div')
      row.className = 'control field'
      const caption = el('label', label + (unit ? ' · ' + unit : ''))
      const input = el(choices ? 'select' : 'input')
      input.id = 'field-' + key
      caption.htmlFor = input.id
      row.append(caption, input)
      let slider, pad
      if (choices) {
        choices.forEach((choice, i) => input.add(new Option(spec.labels?.[i] ?? String(choice), i)))
        input.onchange = () => change({ [key]: choices[input.selectedIndex] })
      } else if (spec.toggle) {
        input.type = 'checkbox'
        input.onchange = () => change({ [key]: input.checked ? max : min })
      } else {
        input.type = 'number'
        const ranged = Math.abs(max) < Number.MAX_VALUE && Math.abs(min) < Number.MAX_VALUE
        Object.assign(input, { min, max, step: 'any' })
        input.onchange = () => {
          if (input.value !== '' && input.checkValidity()) change({ [key]: input.valueAsNumber })
          else refresh()
        }
        if (ranged) {
          slider = el('input')
          Object.assign(slider, { type: 'range', min, max, step })
          slider.setAttribute('aria-label', label)
          slider.oninput = () => change({ [key]: slider.valueAsNumber }, true)
          slider.onchange = settle
          row.append(slider)
        }
        if (pair && Object.hasOwn(config.schema, pair)) {
          pad = el('div')
          pad.className = 'pad'
          row.append(pad)
          const other = config.schema[pair]
          const at = (s, r) =>
            Math.max(
              s.min,
              Math.min(s.max, +(s.min + Math.round((r * (s.max - s.min)) / s.step) * s.step).toFixed(8)),
            )
          pad.onpointerdown = (e) => {
            pad.setPointerCapture(e.pointerId)
            move(e)
          }
          pad.onlostpointercapture = settle
          function move(e) {
            const r = pad.getBoundingClientRect()
            change(
              {
                [key]: at(spec, (e.clientX - r.left) / r.width),
                [pair]: at(other, 1 - (e.clientY - r.top) / r.height),
              },
              true,
            )
          }
          pad.onpointermove = (e) => {
            if (pad.hasPointerCapture(e.pointerId)) move(e)
          }
        }
      }
      if (description) caption.title = description
      if (live.users?.[key]) row.title = 'Affects ' + live.users[key].join(' ')
      groups.get(group).append(row)
      fields.set(key, (v) => {
        row.hidden =
          !!dependsOn &&
          !(when === undefined ? !!current[dependsOn] : [when].flat().includes(current[dependsOn]))
        if (choices) input.selectedIndex = choices.indexOf(v)
        else if (spec.toggle) input.checked = v === max
        else if (input.valueAsNumber !== v) input.value = v
        if (slider) {
          if (slider.valueAsNumber !== v) slider.value = v
          progress(slider)
        }
        if (pad) {
          const other = config.schema[pair]
          pad.style.setProperty('--x', (100 * (v - min)) / (max - min) + '%')
          pad.style.setProperty('--y', (100 * (other.max - current[pair])) / (other.max - other.min) + '%')
        }
      })
    }
    refresh()
  }
  function init() {
    document.title = config.initial.name + ' · Runery Studio'
    $('adjust').hidden = config.readOnly || !Object.keys(config.schema).length
    if ($('adjust').hidden) {
      $('project-parameters').hidden = true
      $('adjust').setAttribute('aria-expanded', 'false')
    }
    controls()
    paint()
  }
  $('project-undo').onclick = () => {
    redo.push(state)
    state = undo.pop()
    controls()
    queue()
  }
  $('redo').onclick = () => {
    undo.push(state)
    state = redo.pop()
    controls()
    queue()
  }
  $('project-reset').onclick = () =>
    edit(() => {
      state = clone(config.state)
    })
  $('word').value = resume?.word ?? config.word
  function progress(input) {
    input.style.setProperty(
      '--progress',
      (100 * (input.valueAsNumber - input.min)) / (input.max - input.min) + '%',
    )
  }
  let manualSize = false,
    lastWidth,
    resizeFrame
  $('word').oninput = () => {
    manualSize = false
    proof()
    fitWord()
  }
  $('size').oninput = () => {
    manualSize = true
    progress($('size'))
    proof()
  }
  $('compare').onclick = () => {
    $('project-before').hidden = !$('project-before').hidden
    $('compare').setAttribute('aria-pressed', String(!$('project-before').hidden))
    proof()
  }
  const saved = $('saved')
  const cuts = Object.keys(config.cuts)
  saved.hidden = !cuts.length
  saved.replaceChildren(new Option('Try a preset…', ''), ...cuts.map((k) => new Option(k, k)))
  saved.onchange = () => {
    if (!saved.value) return
    edit(() => {
      state = { values: { ...config.state.values, ...config.cuts[saved.value] }, pins: {} }
    })
    saved.value = ''
  }
  $('project-undo').disabled = $('redo').disabled = true
  $('project-before').hidden = true
  $('compare').setAttribute('aria-pressed', 'false')
  $('notice').textContent = ''
  init()
  // Fit only when the sample or viewport changes. Geometry edits and both
  // comparison panes retain a common scale, so width changes stay visible.
  function fitWord() {
    const panel = $('project-after')
    if (manualSize || !panel.clientWidth) return
    cancelAnimationFrame(resizeFrame)
    lastWidth = panel.clientWidth
    const width = panel.querySelector('svg').viewBox.baseVal.width
    const fit = Math.floor((panel.clientWidth * 920) / width)
    $('size').value = Math.min(fit, Math.floor(window.innerHeight * 0.44), 480)
    progress($('size'))
    proof()
  }
  fitWord()
  const observer = new ResizeObserver(() => {
    const width = $('project-after').clientWidth
    if (width && width !== lastWidth) {
      lastWidth = width
      // Changing the SVG height during observer delivery causes a resize loop in WebKit.
      cancelAnimationFrame(resizeFrame)
      resizeFrame = requestAnimationFrame(fitWord)
    }
  })
  observer.observe($('project-after'))
  let syncing = false
  if (!worker && !config.readOnly)
    poll = setInterval(async () => {
      if (busy || syncing || timer || $('revision').open) return
      syncing = true
      try {
        const next = await request('sync')
        if (disposed || !next.revision) return
        original = live
        const changes = entries(state.values).filter(([k, v]) => v !== config.state.values[k])
        const removed = changes.filter(([k]) => !Object.hasOwn(next.schema, k))
        state.values = {
          ...next.state.values,
          ...Object.fromEntries(changes.filter(([k]) => Object.hasOwn(next.schema, k))),
        }
        Object.assign(config, next)
        undo.length = redo.length = 0
        checking = false
        frame = undefined
        live = next.initial
        init()
        queue()
        notify(
          removed.length
            ? 'Source changed. Removed controls: ' + removed.map(([k]) => k).join(', ')
            : 'Source updated. Local edits retained.',
        )
      } catch (e) {
        notify(e.message)
      } finally {
        syncing = false
      }
    }, 1200)

  let copyId = 0
  function promptFor(key, feedback) {
    return [
      "I don't like the glyph " +
        JSON.stringify(key) +
        ' in ' +
        live.name +
        ' (' +
        config.source +
        '). Please regenerate it to fit the rest of the typeface.',
      ...(feedback ? [feedback] : []),
      'Proof text: ' + $('word').value,
      ...([...key].length === 1
        ? ['Unicode: U+' + key.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')]
        : []),
      'Advance: ' +
        live.glyphs[key].a +
        ' units. Controls: ' +
        JSON.stringify({ ...state.values, ...state.pins[key] }),
      ...live.findings.filter((f) => f.key === key).map((f) => f.rule + ' ' + f.detail),
      ...(config.readOnly
        ? ['Use the editable project source if available. This preview is from a compiled font.']
        : []),
      'Preserve the other glyphs. Check the glyph and its dependents, then show the revision in Studio.',
    ].join('\n')
  }
  function manualCopy(prompt) {
    $('manual-copy').hidden = false
    $('manual-copy').value = prompt
    $('manual-copy').select()
    $('copied').textContent = 'Copy the selected text'
  }
  function clearConfirmation() {
    copyId++
    $('manual-copy').hidden = true
    $('copied').textContent = ''
  }
  function setCustom(open) {
    clearConfirmation()
    $('details').hidden = !open
    $('customize').setAttribute('aria-expanded', String(open))
    $('customize').textContent = open ? 'Use default prompt' : 'Add feedback'
    $('copy').textContent = open ? 'Copy prompt with feedback' : 'Copy regeneration prompt'
    $('copy').disabled = open && !$('feedback').value.trim()
  }
  function review(key) {
    scope = key
    $('revision-heading').textContent = live.name + ' · ' + (key === ' ' ? 'Space' : key)
    $('zoom').replaceChildren(draw(live, key))
    $('feedback').value = ''
    setCustom(false)
    $('revision').showModal()
  }
  $('revision').onclose = () => {
    copyId++
    scope = ''
  }
  $('dismiss').onclick = () => $('revision').close()
  $('customize').onclick = () => {
    setCustom($('details').hidden)
    $($('details').hidden ? 'copy' : 'feedback').focus()
  }
  $('feedback').oninput = () => {
    clearConfirmation()
    $('copy').disabled = !$('feedback').value.trim()
  }
  $('copy').onclick = async () => {
    const id = ++copyId
    const prompt = promptFor(scope, $('details').hidden ? '' : $('feedback').value.trim())
    try {
      await navigator.clipboard.writeText(prompt)
      if (id !== copyId) return
      $('manual-copy').hidden = true
      $('copied').textContent = 'Copied. Paste into your agent chat.'
    } catch {
      if (id === copyId) manualCopy(prompt)
    }
  }
  if (resume && !config.readOnly) {
    $('project-undo').disabled = !undo.length
    $('redo').disabled = !redo.length
    if (resume.unsettled) queue()
  }
  return () => {
    disposed = true
    copyId++
    observer.disconnect()
    cancelAnimationFrame(resizeFrame)
    clearInterval(poll)
    clearTimeout(timer)
    workers.forEach((w) => w.terminate())
    if (workerURL) URL.revokeObjectURL(workerURL)
    return {
      config,
      worker: workerCode,
      resume: { state, live, original, undo, redo, unsettled: checking, word: $('word').value },
    }
  }
}
