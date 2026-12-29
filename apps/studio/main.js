import { mountProject } from './editor.js'
import { foundationNames } from '../../compose/foundation-names.mjs'
import { $, icon } from './draw.js'
let closeProject, hideToast, study
const sessions = new Map()
const project = JSON.parse($('project-data').textContent)
function toast(message) {
  clearTimeout(hideToast)
  $('toast').hidden = false
  $('toast').textContent = message
  hideToast = setTimeout(() => ($('toast').hidden = true), 4600)
}
const adjust = $('adjust')
function toggleControls(open) {
  adjust.setAttribute('aria-expanded', String(open))
  $('project-parameters').hidden = !open
}
adjust.onclick = () => toggleControls($('project-parameters').hidden)
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !$('revision').open && !$('project-parameters').hidden) {
    toggleControls(false)
    adjust.focus()
  }
})
const workerCode = __FOUNDATIONS__
async function openFamily(id) {
  const picker = $('family')
  picker.disabled = true
  $('family').setAttribute('aria-busy', 'true')
  const previous = picker.dataset.current
  const loader = $('boot')
  loader.querySelector('span').textContent = 'Loading ' + picker.selectedOptions[0].textContent + '…'
  loader.hidden = false
  $('app').inert = true
  adjust.disabled = true
  try {
    let session = sessions.get(id)
    if (!session) {
      if (id === 'project') session = project
      else {
        const url = URL.createObjectURL(new Blob([workerCode], { type: 'text/javascript' }))
        const worker = new Worker(url)
        try {
          const config = await new Promise((resolve, reject) => {
            worker.onmessage = ({ data }) => (data.error ? reject(Error(data.error)) : resolve(data.result))
            worker.onerror = (e) => reject(Error(e.message))
            worker.postMessage({ init: true, family: id, study })
            study = undefined
          })
          session = { config, worker: workerCode }
        } finally {
          worker.terminate()
          URL.revokeObjectURL(url)
        }
      }
    }
    if (closeProject) sessions.set(previous, closeProject())
    $('notice').textContent = ''
    closeProject = mountProject(session.config, session.worker, session.resume)
    picker.dataset.current = picker.value = id
  } catch (e) {
    if (!previous) throw e
    $('notice').textContent = ''
    picker.value = previous
    toast(e.message)
  } finally {
    loader.hidden = true
    $('app').inert = false
    adjust.disabled = false
    picker.disabled = false
    picker.removeAttribute('aria-busy')
  }
}
async function start() {
  const picker = $('family')
  if (project) picker.add(new Option(project.config.initial.name + ' · Project', 'project'))
  for (const [id, name] of Object.entries(foundationNames)) picker.add(new Option(name, id))
  picker.onchange = () => openFamily(picker.value)
  document
    .querySelectorAll('[data-icon]')
    .forEach((el) => (el.innerHTML = icon(el.dataset.icon, el.classList.contains('icon') ? 18 : 16)))
  if (!project && location.hash.startsWith('#study=')) {
    try {
      const { design, sample } = JSON.parse(decodeURIComponent(location.hash.slice(7)))
      if (!Object.hasOwn(foundationNames, design.name) || design.parts)
        throw Error('Open this custom drawing from its source project.')
      picker.value = design.name
      study = { values: design.values, word: sample }
    } catch (e) {
      toast(e.message)
    }
  }
  await openFamily(picker.value)
  $('app').hidden = false
}
start().catch((e) => {
  $('app').hidden = true
  $('boot').hidden = false
  $('boot').textContent = 'Could not start the workbench. ' + e.message
  console.error(e)
})
