const promptButton = document.querySelector('.agent-prompt')
const promptDialog = document.querySelector('#prompt-dialog')
const promptText = promptDialog.querySelector('textarea')
let copyTimer
promptButton.addEventListener('click', async () => {
  clearTimeout(copyTimer)
  try {
    await navigator.clipboard.writeText(promptText.value)
    promptButton.classList.add('copied')
    copyTimer = setTimeout(() => promptButton.classList.remove('copied'), 2500)
  } catch {
    promptButton.classList.remove('copied')
    promptDialog.showModal()
    promptText.focus()
    promptText.select()
  }
})

const faces = Object.keys(specimens)
let current = 0

// Show the anchors and long control handles of the compiled R outlines.
function draw() {
  const name = faces[current]
  const [[left, , right, top], path] = specimens[name]
  const center = (left + right) / 2
  const handles = []
  const anchors = []
  let x = 0, y = 0

  function handle(a, b, cx, cy) {
    if (Math.hypot(a - cx, b - cy) < 65) return
    handles.push(`<path d="M${a} ${b}L${cx} ${cy}"/><circle cx="${cx}" cy="${cy}" r="5" fill="red"/>`)
  }

  // The specimen paths use absolute M, L, C, H, V and Z commands.
  for (const [, cmd, args] of path.matchAll(/([MLCHV])([^A-Z]*)/g)) {
    const values = args.trim().split(/ +/).map(Number)
    if (cmd === 'C') {
      handle(x, y, values[0], values[1])
      handle(values[4], values[5], values[2], values[3])
    }
    if (cmd === 'H') x = values[0]
    else if (cmd === 'V') y = values[0]
    else [x, y] = values.slice(-2)
    anchors.push(`<rect x="${x-6}" y="${y-6}" width="12" height="12"/>`)
  }

  document.querySelector('#letter').innerHTML = `
    <g transform="translate(${480-center} 770) scale(1 -1)">
      <path stroke="#ccc" stroke-width="1.5" d="M${center-480} 0h960M${center-480} ${top}h960M${left} -55v880M${right} -55v880"/>
      <path stroke="#ccc" stroke-width="1.5" stroke-dasharray="8 8" d="M${center-480} 340h960"/>
      <path fill="#101010" d="${path}"/>
      <g stroke="red" stroke-width="2.4" fill="white">${handles.join('')}${anchors.join('')}</g>
    </g>`
  document.querySelector('output').textContent = name
}

for (const button of document.querySelectorAll('[data-step]')) {
  button.addEventListener('click', () => {
    current = (current + Number(button.dataset.step) + faces.length) % faces.length
    draw()
  })
}
draw()

const word = document.querySelector('#word')
const reach = document.querySelector('#reach')
const svgSource = document.querySelector('#svg-source')
const drawing = document.querySelector('#drawing')
const copies = document.querySelectorAll('.copy')

function updateSerifs() {
  const { image, drawing: code } = examples[reach.value]
  word.innerHTML = image
  svgSource.textContent = image
  drawing.replaceChildren()
  for (const part of code.split(/(\bpost\b|reach: \d+)/)) {
    if (part === 'post' || part.startsWith('reach:')) {
      const mark = document.createElement(part === 'post' ? 'strong' : 'b')
      mark.textContent = part
      drawing.append(mark)
    } else drawing.append(part)
  }
  for (const button of copies) button.textContent = button.dataset.label
  document.querySelector('.demo output').value = reach.value
}
reach.addEventListener('input', updateSerifs)
for (const button of copies) {
  button.dataset.label = button.textContent
  button.addEventListener('click', async () => {
    const target = document.getElementById(button.dataset.target)
    try {
      await navigator.clipboard.writeText(target.textContent)
      button.textContent = 'Copied'
    } catch {
      window.getSelection().selectAllChildren(target)
      button.textContent = document.execCommand('copy') ? 'Copied' : 'Selected'
    }
  })
}
updateSerifs()

// Move each pair together while keeping all the other pair spacings intact.
function showKerning({ word, glyphs, shifts }) {
  const stage = document.querySelector('.kern-stage')
  const svg = stage.querySelector('svg')
  const chars = [...word]
  const width = chars.reduce((sum, key) => sum + glyphs[key].advance, 0) + 64
  svg.setAttribute('viewBox', `0 -750 ${width} 800`)
  svg.innerHTML = `
    <path d="M0 -700H${width} M0 0H${width}" stroke="#ccc" vector-effect="non-scaling-stroke"/>
    ${shifts.map(() => `<g>
      <rect y="-750" height="800" fill="red" opacity=".08"/>
      <line y1="-750" y2="50"/><line y1="-750" y2="50"/>
    </g>`).join('')}
    ${chars.map(key => `<path fill="#101010" d="${glyphs[key].path}"/>`).join('')}`
  const letters = svg.querySelectorAll('path[fill]')
  const bands = [...svg.querySelectorAll('g')].map(group => {
    const label = document.createElement('span')
    label.setAttribute('aria-hidden', 'true')
    stage.append(label)
    const [area, left, right] = group.children
    return { area, left, right, label }
  })

  function drawFrame(ms, strength = 1) {
    const offsets = shifts.map((shift, i) => {
      const t = Math.min(1, Math.max(0, (ms - 650 - i * 930) / 780))
      return shift * t * t * (3 - 2 * t) * strength
    })
    let x = 32 - offsets.reduce((sum, delta) => sum + delta, 0) / 2
    letters.forEach((letter, i) => {
      letter.setAttribute('transform', `translate(${x} 0) scale(1 -1)`)
      x += glyphs[chars[i]].advance
      if (!bands[i]) return
      const { area, left, right, label } = bands[i]
      const delta = offsets[i]
      area.setAttribute('x', x + delta)
      area.setAttribute('width', -delta)
      left.setAttribute('transform', `translate(${x + delta} 0)`)
      right.setAttribute('transform', `translate(${x} 0)`)
      label.style.left = (x + delta / 2) / width * 100 + '%'
      label.textContent = Math.round(delta).toString().replace('-', '−')
      x += delta
    })
  }

  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
  const duration = 3400
  let visible = false
  let frame, hold
  function stop() {
    cancelAnimationFrame(frame)
    clearTimeout(hold)
  }
  function play() {
    stop()
    const start = performance.now()
    function tick(now) {
      drawFrame(now - start)
      if (now - start < duration) frame = requestAnimationFrame(tick)
      else if (visible && !reducedMotion.matches) hold = setTimeout(reset, 1800)
    }
    function reset() {
      const end = performance.now()
      function release(now) {
        const t = Math.min(1, Math.max(0, (now - end) / 500))
        drawFrame(duration, 1 - t * t * (3 - 2 * t))
        if (t < 1) frame = requestAnimationFrame(release)
        else play()
      }
      frame = requestAnimationFrame(release)
    }
    tick(start)
  }
  function updatePlayback() {
    if (visible && !reducedMotion.matches) return play()
    stop()
    drawFrame(duration)
  }
  const observer = new IntersectionObserver(entries => {
    visible = entries.at(-1).isIntersecting
    updatePlayback()
  })
  drawFrame(duration)
  observer.observe(stage)
  reducedMotion.addEventListener('change', updatePlayback)
  document.querySelector('.kerning button').addEventListener('click', play)
}
showKerning(kerningDemo)

function showMotion({ axes, template, masters }) {
  const section = document.querySelector('.parametric')
  const ink = section.querySelector('.motion-ink')
  const guide = section.querySelector('.motion-height')
  const sliders = section.querySelector('.motion-sliders')
  const names = { stem: 'Weight', width: 'Width', xHeight: 'X-height', slant: 'Slant' }
  const units = { width: '%', slant: '°' }
  const controls = axes.map(({ key, min, max, initial }) => {
    const label = document.createElement('label')
    const input = document.createElement('input')
    const value = document.createElement('output')
    Object.assign(input, { type: 'range', id: 'motion-' + key, min, max, value: initial })
    input.setAttribute('aria-label', names[key])
    value.setAttribute('for', input.id)
    label.append(names[key], value, input)
    sliders.append(label)
    input.addEventListener('input', redraw)
    return { input, value, key, initial, min, max }
  })

  function redraw() {
    const normalized = controls.map(({ input, value, key, min, max }) => {
      const fraction = (input.valueAsNumber - min) / (max - min)
      input.style.setProperty('--fill', fraction * 100 + '%')
      value.value = input.value + (units[key] || '')
      return fraction
    })
    // Interpolate corresponding Bézier points, including the kerned origins.
    const weights = masters.map((_, mask) => normalized.slice(0, 3).reduce(
      (w, t, i) => w * (mask & (1 << i) ? t : 1 - t), 1))
    let index = 0
    function coordinate() {
      let position = 0
      for (let i = 0; i < masters.length; i++) position += weights[i] * masters[i][index]
      index++
      return position.toFixed(2)
    }
    const rise = controls[2].input.valueAsNumber
    const angle = controls[3].input.valueAsNumber
    const center = -350 * Math.tan(angle * Math.PI / 180)
    guide.setAttribute('transform', 'translate(0 ' + -rise + ')')
    ink.setAttribute('transform', 'translate(' + center + ' 0) scale(1 -1) skewX(' + angle + ')')
    ink.setAttribute('d', template.replaceAll('#', () => coordinate() + ' ' + coordinate()))
  }

  section.querySelector('button').addEventListener('click', () => {
    for (const { input, initial } of controls) input.value = initial
    redraw()
  })
  redraw()
}
showMotion(motionDemo)
