// The live view. A page beside the letters that shows them the moment they are drawn.
// It needs no server: the page asks for one small file again and again, and every draw
// writes that file before anything is checked.
import { spawn } from 'node:child_process'
import { createServer } from 'node:http'
import { existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { files } from '../compose/sources.mjs'

// Words to set while the alphabet is still short, best first.
const words =
  'Handsome Strangers,Harbor Nights,Hamburg Orange,Rainstorm,Shoreline,Horseshoe,Orchestra,Hot Sauce,Sandstorm,Night Shift,Handmade,Seaside,Roadside,Harbor,Orange,Season,Honest,Banana,Sonora,Rosa,Hanna,Soon,Roan,Hoop,Noon,Nora,Oslo,Rio,anon,noon,soon,moon,HORSESHOE,SHORE,NORTH,HORSE,OHIO,SOHO,HERO,ROSE,SOS,OHO,HO,no,on'.split(
    ',',
  )
const lines = [
  'The lazy dog vexed Jack Quimby with blowzy figs',
  'Sphinx of Black Quartz Judge My Vow',
  'Pack my box with five dozen jugs',
]
const spells = (has, text) => [...text].every((k) => k === ' ' || has.has(k))
/** The longest word on the list that these letters can spell, or the letters themselves. */
export function wordFor(keys) {
  const has = new Set(keys)
  return (
    words.find((w) => spells(has, w)) ??
    keys
      .filter((k) => k !== ' ')
      .slice(0, 12)
      .join('')
  )
}
/** Sample lines that need nothing but these letters. */
export const linesFor = (keys) => {
  const has = new Set(keys)
  return lines.filter((l) => spells(has, l))
}

const r1 = (v) => +v.toFixed(1)
const path = (shape) => shape.d.replace(/-?\d+\.\d+(?:e-?\d+)?/g, (v) => r1(+v))
const rank = (k) => (/^[A-Z]$/.test(k) ? 0 : /^[a-z]$/.test(k) ? 1 : /^\d$/.test(k) ? 2 : 3)
export function viewData(L, word, at) {
  const ink = L.keys
      .filter((k) => L.font.get(k)?.layers.length)
      .sort((a, b) => rank(a) - rank(b) || (a < b ? -1 : a > b ? 1 : 0)),
    all = [...ink, ...L.alternates.values()],
    kern = {}
  for (const [a, b, v] of L.font.pairs) if (v) (kern[a] ??= {})[b] = Math.round(v)
  return {
    at,
    name: L.name,
    word: word || wordFor(ink),
    lines: linesFor(ink),
    keys: ink,
    space: L.font.get(' ').advance,
    glyphs: Object.fromEntries(
      [...new Set(all)].map((k) => {
        const g = L.font.get(k),
          b = g.bounds
        return [
          k,
          [
            Math.round(g.advance),
            g.layers.map(path).join(''),
            r1(b.left),
            r1(b.right),
            r1(b.bottom),
            r1(b.top),
          ],
        ]
      }),
    ),
    kern,
    // In a joined script the letter after a high exit starts high.
    high: Object.fromEntries(L.alternates),
    leaves: [...L.joins].filter(([, j]) => j.out === 'high').map(([k]) => k),
  }
}

/** When the letters last changed. Read it before drawing them. */
export const stamp = (folder) =>
  existsSync(folder) ? Math.max(0, ...files(folder).map((f) => statSync(join(folder, f)).mtimeMs)) : 0
const home = (folder) => {
  const dir = join(folder, '.runery')
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, '.gitignore'), '*\n')
  }
  return dir
}
const swap = (file, text) => {
  const temp = file + '.' + process.pid + '.tmp'
  writeFileSync(temp, text)
  renameSync(temp, file)
}
const wish = (folder) => {
  try {
    return JSON.parse(readFileSync(join(folder, '.runery', 'word.json'), 'utf8'))
  } catch {
    return ''
  }
}
const lastAt = (file) => {
  try {
    return +readFileSync(file, 'utf8').match(/"at":([\d.]+)/)[1]
  } catch {
    return -1
  }
}
/** Put these letters in the view, unless a teammate's newer drawing is already there. */
export function updateView(folder, L, at) {
  const file = join(home(folder), 'view.js')
  if (lastAt(file) > at) return false
  swap(file, 'runery(' + JSON.stringify(viewData(L, wish(folder), at)) + ')\n')
  return true
}
/** Write the page and return its path. */
export function createView(folder, word) {
  const dir = home(folder)
  if (word !== undefined) writeFileSync(join(dir, 'word.json'), JSON.stringify(word))
  const file = join(folder, 'view.html')
  writeFileSync(file, page())
  return file
}
/** The same page with the letters inside, for sending to someone. */
export const standalone = (L, word) => page(viewData(L, word, 1))

/** Serve the view on this computer only, for app panes that can't read a local file. */
export function serveView(folder, port = 0) {
  const files = {
      '/': ['view.html', 'text/html'],
      '/.runery/view.js': [join('.runery', 'view.js'), 'text/javascript'],
    },
    server = createServer((ask, answer) => {
      const [name, type] = files[ask.url.split('?')[0]] ?? []
      if (!name || !existsSync(join(folder, name))) return answer.writeHead(404).end()
      answer.writeHead(200, { 'content-type': type + '; charset=utf-8', 'cache-control': 'no-store' })
      answer.end(readFileSync(join(folder, name)))
    })
  return new Promise((done, fail) => {
    server.once('error', fail)
    server.listen(port, '127.0.0.1', () => done('http://127.0.0.1:' + server.address().port + '/'))
  })
}
export function openView(file) {
  const [cmd, args] =
    process.platform === 'darwin'
      ? ['open', [file]]
      : process.platform === 'win32'
        ? ['cmd', ['/c', 'start', '', file]]
        : ['xdg-open', [file]]
  try {
    const child = spawn(cmd, args, { detached: true, stdio: 'ignore' })
    child.on('error', () => {})
    child.unref()
  } catch {}
}

function page(data) {
  const start = data
    ? 'runery(' + JSON.stringify(data).replace(/</g, '\\u003c') + ')'
    : `const ask = () => {
  if (!document.hidden) {
    const s = document.createElement('script')
    s.src = '.runery/view.js?' + Date.now()
    s.onload = s.onerror = () => s.remove()
    document.head.append(s)
  }
  setTimeout(ask, 350)
}
ask()`
  return `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Letters</title>
<style>
:root { color-scheme: light; --paper: #fff; --ink: #111; --quiet: #767676; --line: #e4e4e4 }
* { box-sizing: border-box }
body { margin: 0; padding: clamp(20px, 4vw, 56px); background: var(--paper); color: var(--ink); font: 15px/1.4 system-ui, sans-serif }
[hidden] { display: none !important }
svg { display: block; fill: currentColor; overflow: visible }
#word { height: 46vh; display: grid; place-items: center }
#word svg { width: 100%; height: 100% }
#word p { color: var(--quiet) }
#type { display: block; width: 100%; margin: 2vh 0 5vh; padding: 10px 0; border: 0; border-bottom: 1px solid var(--line); background: none; color: inherit; font: inherit }
#type:focus-visible { outline: 0; border-color: currentColor }
#type::placeholder { color: var(--quiet); opacity: 1 }
#all { display: flex; flex-wrap: wrap; gap: 26px 22px }
#all svg { height: 84px; width: auto }
#lines { margin-top: 6vh; display: grid; gap: 22px }
#lines svg { width: 100%; max-height: 54px }
.new { animation: in .5s ease-out }
@keyframes in { from { opacity: 0 } }
@media (prefers-reduced-motion: reduce) { .new { animation: none } }
</style>
<main>
<div id="word" role="img" aria-live="off"><p>The first letters appear here.</p></div>
<input id="type" aria-label="Your own words" placeholder="Type your own words" autocomplete="off" spellcheck="false" hidden>
<div id="all"></div>
<div id="lines"></div>
</main>
<script>
let D, seen = {}
const $ = (id) => document.getElementById(id)
const mark = (k) => (seen[k] === undefined ? ' class="new"' : '')
function set(text, mid) {
  let x = 0, last, l = Infinity, r = -Infinity, b = 0, t = 0, out = ''
  for (const c of text.normalize('NFC')) {
    const k = (last && D.leaves.includes(last) && D.high[c]) || c, g = D.glyphs[k]
    if (last) x += D.kern[last]?.[k] ?? 0
    if (g) {
      out += '<path' + mark(k) + ' transform="translate(' + x + ' 0)" d="' + g[1] + '"/>'
      l = Math.min(l, x + g[2]); r = Math.max(r, x + g[3]); b = Math.min(b, g[4]); t = Math.max(t, g[5])
      x += g[0]
    } else x += D.space
    last = g || c === ' ' ? k : undefined
  }
  if (!out) return ''
  return '<svg aria-hidden="true" viewBox="' + [l, -t, r - l, t - b].join(' ') + '" preserveAspectRatio="' + (mid ? 'xMidYMid' : 'xMinYMid') + '"><g transform="scale(1 -1)">' + out + '</g></svg>'
}
function word() {
  const text = $('type').value.trim() || D.word
  $('word').innerHTML = set(text, true) || '<p>' + (D.keys.length ? 'Those letters aren’t drawn yet.' : 'The first letters appear here.') + '</p>'
  $('word').setAttribute('aria-label', text)
}
function runery(next) {
  if (D && next.at === D.at) return
  D = next
  document.title = D.name
  $('type').hidden = !D.keys.length
  word()
  const low = Math.min(0, ...D.keys.map((k) => D.glyphs[k][4])), high = Math.max(0, ...D.keys.map((k) => D.glyphs[k][5]))
  $('all').innerHTML = D.keys.map((k) => {
    const g = D.glyphs[k]
    return '<svg' + mark(k) + ' aria-hidden="true" viewBox="' + [g[2], -high, g[3] - g[2], high - low].join(' ') + '"><path transform="scale(1 -1)" d="' + g[1] + '"/></svg>'
  }).join('')
  $('lines').innerHTML = D.lines.map((l) => set(l)).join('')
  for (const k in D.glyphs) seen[k] = 1
}
$('type').addEventListener('input', word)
${start}
</script>
</html>
`
}
