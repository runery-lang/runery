// Run from a local folder. Keep the links and all commands accessible
// even if the browser blocks clipboard access or disables scripting.
const byId = (id) => document.getElementById(id)
const crossbar = byId('crossbar')
const ink = byId('ink')
function draw() {
  const { value, min, max } = crossbar
  ink.style.fontVariationSettings = '"XBAR" ' + value
  crossbar.previousElementSibling.value = value
  crossbar.setAttribute('aria-valuetext', value)
  crossbar.style.setProperty('--percent', (100 * (value - min)) / (max - min) + '%')
}
const guides = byId('guides')
function showGuides(visible) {
  byId('rules').style.display = visible ? '' : 'none'
  guides.setAttribute('aria-pressed', String(visible))
}
guides.addEventListener('click', () => showGuides(guides.getAttribute('aria-pressed') !== 'true'))
byId('reset').addEventListener('click', () => {
  crossbar.value = crossbar.defaultValue
  draw()
  showGuides(true)
})
crossbar.addEventListener('input', draw)
crossbar.parentElement.hidden = false
document.querySelector('.tools').hidden = false
draw()

for (const pre of document.querySelectorAll('pre')) {
  const box = document.createElement('div')
  const button = document.createElement('button')
  box.className = 'copy'
  button.type = 'button'
  button.textContent = 'Copy'
  const heading = pre.parentNode.querySelector('h3').textContent
  button.setAttribute('aria-label', 'Copy commands for ' + heading)
  const status = document.createElement('span')
  status.className = 'status'
  status.setAttribute('role', 'status')
  pre.replaceWith(box)
  box.append(pre, button, status)
  let timer
  button.addEventListener('click', async () => {
    clearTimeout(timer)
    try {
      await navigator.clipboard.writeText(pre.textContent)
      button.textContent = '✓'
      button.dataset.ok = ''
      status.textContent = 'Copied commands'
    } catch {
      const range = document.createRange()
      range.selectNodeContents(pre)
      const selection = window.getSelection()
      selection.removeAllRanges()
      selection.addRange(range)
      button.textContent = '⌘/Ctrl C'
      status.textContent = 'Commands selected. Use your keyboard to copy.'
    }
    timer = setTimeout(() => {
      button.textContent = 'Copy'
      delete button.dataset.ok
      status.textContent = ''
    }, 2600)
  })
}
