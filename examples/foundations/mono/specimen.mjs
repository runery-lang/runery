// Compile the six presets and build an offline specimen page around the real fonts.
//   node examples/foundations/mono/specimen.mjs                  writes output/specimen
//   node examples/foundations/mono/specimen.mjs output/other     writes another folder
//   node examples/foundations/mono/specimen.mjs --draft          accepts export warnings, for unfinished drawings
// The folder gets index.html, with every font embedded, and fonts/RuneryMono-*.otf and .woff2.
// Drawings and presets are read fresh on each run. Any review finding, strict export
// failure or uneven advance stops the run before a file is written. With --draft, a style
// that has warnings but no errors is still built, and the page and the console label it.
// Test with: node --test tests/mono-specimen.test.mjs
import { createHash } from 'node:crypto'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { blanks, western } from '../../../compose/latin.mjs'
import { latin } from '../../../compose/letters.mjs'
import { monoRegistry } from '../../../compose/mono-foundation.mjs'
import { branded } from '../../../scripts/brand.mjs'
import { compile, shape } from '../../../scripts/opentype.mjs'
import { fontFace, saveFont, webfont } from '../../../scripts/web.mjs'
import { drawMono, preset } from './build.mjs'

const FAMILY = 'Runery Mono'
/** Preset file, style name and OS/2 weight class. */
export const styles = Object.freeze([
  ['light', 'Light', 300],
  ['regular', 'Regular', 400],
  ['bold', 'Bold', 700],
  ['terminal', 'Terminal', 400],
  ['typewriter', 'Typewriter', 400],
  ['plain', 'Plain', 400],
])

/** Draw, review, name and compile one preset, then measure every character in the result. */
export function compileStyle([id, style, weight], { draft = false } = {}) {
  const { recipe, L, findings } = drawMono(preset(id), { name: FAMILY })
  if (findings.length)
    throw Error(style + ' has review findings\n' + findings.map((f) => f.key + ' ' + f.rule + ' ' + JSON.stringify(f.evidence)).join('\n'))
  const set = latin(L)
  if (set.errors.length) throw Error(style + '\n' + set.errors.join('\n'))
  const psName = 'RuneryMono-' + style
  const metadata = { ...set.opentype.metadata, family: FAMILY, style, psName, weight }
  const save = (strict) => compile(set.font, { policy: set.policy, opentype: { ...set.opentype, metadata }, strict })
  let font,
    warnings = []
  try {
    font = save(true)
  } catch (e) {
    e.message = style + '. ' + e.message
    warnings = (e.findings ?? []).filter((f) => f.severity === 'warning')
    if (!draft || !warnings.length) throw e
    // Errors still stop this second pass.
    font = save(false)
  }
  const cell = metadata.fixedPitch,
    chars = [...western],
    { advances } = shape(font, western)
  const uneven = chars.filter((_, i) => advances[i] !== cell)
  if (font.verification.glyphs !== chars.length || advances.length !== chars.length || uneven.length)
    throw Error(style + ' needs ' + chars.length + ' characters on a ' + cell + ' unit cell. Check ' + uneven.join(' '))
  return { id, style, psName, cell, values: recipe.values, warnings, font, web: webfont(font, 'woff2') }
}

const samples = {
  Code: `// Keep the words that fit on one line.
export function fit(words, width = 80) {
  let used = 0, kept = []
  for (const word of words) {
    if (used + word.length > width) break
    used += word.length + 1
    kept.push(word)
  }
  return { kept, full: used >= width }
}`,
  Prose: `A fixed cell asks i to stand as wide as m. Feet, flags and long tails fill the room a narrow letter leaves, and crowded letters give up a little weight.

Zoë Šimková met François Müller in Łódź at 10:45.`,
  Table: `Item          Qty  Price   Total
Red ochre       3  12.50   37.50
Nib holder     12   4.25   51.00
Ruled paper   140   0.18   25.20
Total                     113.70`,
}
// Every letter and figure with an alternate drawing appears in this line.
const compareLine = 'Quartz glyph 01347*'
const compareCode = 'if (i !== 10) return list[i] + 1;'
const lookalikes = [
  ['0OoQ', 'zero, capital O, small o, Q'],
  ['1lI|', 'one, small l, capital I, bar'],
  ['2Z7', 'two, Z, seven'],
  ['5S$', 'five, S, dollar'],
  ['8B&', 'eight, B, ampersand'],
  ['9gq', 'nine, g, q'],
  ['rnm', 'r with n, m'],
  ['cld', 'c with l, d'],
  ['.,:;', 'period, comma, colon, semicolon'],
  ["'`´", 'quote, grave, acute'],
  ['-–—−', 'hyphen, en dash, em dash, minus'],
  ['({[<', 'parenthesis, brace, bracket, less'],
]
const columns = 20
const gridRows = ['i'.repeat(columns), 'M'.repeat(columns), 'Wil.j@|Wm,f!Il1r:%tM', 'ÆŒÅĚŮŹ…—€™≠↔¼æœßŁğűę']

const escape = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const each = (list, draw) => list.map(draw).join('\n')
const face = (s) => FAMILY + ' ' + s.style
const unfinished = (s) => 'Draft, review ' + [...new Set(s.warnings.map((f) => f.key))].join(' ')

const css = `
*{box-sizing:border-box}
:root{color-scheme:light;--face:"${FAMILY} Regular";--cell:.6;--ink:#000;--muted:#616161;--line:#d4d4d4;--red:#c42d12;color:var(--ink);background:#fff;font:14px/1.55 "${FAMILY} Regular",monospace;font-synthesis:none;-webkit-text-size-adjust:100%}
body{margin:0 auto;max-width:1400px;padding:0 clamp(18px,4vw,60px) 96px}
h1,h2,h3,p,dl,dd{margin:0;font-weight:400}
.live{font-family:var(--face),monospace}
.runery-logo{display:block;height:24px;width:auto}
header{padding-top:28px;container-type:inline-size}
h1{font-size:14.2cqw;line-height:1.15;margin:clamp(28px,6vw,72px) 0 0 -.065em;white-space:nowrap}
header p{max-width:62ch;margin:clamp(12px,2vw,24px) 0 clamp(28px,4vw,48px)}
.styles{position:sticky;top:0;z-index:1;display:flex;flex-wrap:wrap;gap:4px;margin:0;padding:12px 0;border:0;border-bottom:1px solid var(--line);background:#fff}
.styles label,.samples button{padding:7px 12px;border-radius:3px;cursor:pointer;white-space:nowrap}
.styles label:not(:has(:checked)):hover,.samples button:not([aria-pressed=true]):hover{background:#fff}
.styles label:has(:checked),.samples [aria-pressed=true]{background:var(--ink);color:#fff}
.styles input{position:absolute;opacity:0;pointer-events:none}
.styles label:has(:focus-visible),button:focus-visible,textarea:focus-visible,input:focus-visible{outline:2px solid var(--red);outline-offset:2px}
section{padding-top:clamp(56px,8vw,104px);scroll-margin-top:48px}
.try{padding-top:28px}
h2{font-size:22px;line-height:1.3}
.note{color:var(--muted);max-width:68ch;margin:6px 0 28px}
.tools{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px 32px;margin-bottom:14px}
.samples{display:flex;gap:4px}
button{font:inherit;color:inherit;border:0;background:none}
.size{display:flex;align-items:center;gap:12px}
.size input{width:clamp(130px,20vw,260px);accent-color:var(--ink)}
.size output{min-width:5ch;text-align:right}
textarea{display:block;width:100%;min-height:220px;padding:clamp(16px,2.4vw,32px);border:1px solid var(--line);border-radius:3px;background:none;color:inherit;font-size:24px;line-height:1.45;resize:none;overflow-x:auto;overflow-y:hidden;tab-size:2}
#missing{min-height:1.55em;margin-top:8px;color:var(--red)}
.compare{border-top:1px solid var(--line)}
.compare article{display:grid;grid-template-columns:200px minmax(0,1fr);align-items:center;padding:20px 0 22px;border-bottom:1px solid var(--line)}
.compare h3{font-size:16px}
.compare article>div:first-child p{color:var(--muted);font-size:13px}
.compare article>div:first-child .draft{color:var(--red)}
.proof{container-type:inline-size;min-width:0}
.proof .big{font-size:min(8.2cqw,84px);line-height:1.3;white-space:nowrap}
.proof .code{font-size:15px}
.alike{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,256px),1fr));gap:36px 24px}
.alike .live{font-size:92px;line-height:1.3;margin-left:-.08em;white-space:nowrap}
.alike p:last-child{color:var(--muted);font-size:13px}
.fit{container-type:inline-size}
.cells{position:relative;overflow:hidden;font-size:calc(99.9cqw / (${columns} * var(--cell)));line-height:1.4;border-top:1px solid #c4c4c4}
.cells p{white-space:pre;border-bottom:1px solid #c4c4c4}
.cells i{position:absolute;top:0;bottom:0;width:1px;background:#c4c4c4}
.cells i:last-child{margin-left:-1px}
.set{display:grid;grid-template-columns:repeat(auto-fill,minmax(46px,1fr));font-size:28px;line-height:1.75;text-align:center}
.set small{font:12px/1 "${FAMILY} Regular",monospace;color:var(--muted)}
.key{columns:3 340px;column-gap:48px}
.key div.group{break-inside:avoid;padding-bottom:28px}
.key h3{padding-bottom:6px;border-bottom:1px solid var(--ink)}
.key dl div{display:grid;grid-template-columns:minmax(0,1fr) 9ch 14ch;gap:12px;padding:5px 0;border-bottom:1px solid var(--line);font-size:13px}
.key .range{color:var(--muted)}
.key .changed{font-family:"${FAMILY} Bold",monospace;font-weight:700;color:var(--red)}
.command{margin-top:8px;padding:16px 18px;background:#fff;border-radius:3px;overflow-wrap:anywhere}
@media(max-width:760px){
.styles{position:static;display:grid;grid-template-columns:repeat(3,1fr);text-align:center}
.styles label{padding-inline:4px}
.compare article{grid-template-columns:minmax(0,1fr);gap:8px}
.compare article>div:first-child{display:flex;flex-wrap:wrap;align-items:baseline;gap:0 14px}
.set{grid-template-columns:repeat(auto-fill,minmax(38px,1fr));font-size:24px}
.alike{grid-template-columns:repeat(2,minmax(0,1fr));gap:28px 16px}
.alike .live{font-size:clamp(50px,16vw,92px)}
}`

// Runs in the page. DATA holds the styles, samples and the drawn characters.
const js = `
const $ = (s) => document.querySelector(s), all = (s) => [...document.querySelectorAll(s)]
const root = document.documentElement, area = $('textarea'), size = $('#size'), drawn = new Set(DATA.chars)
function grow() {
  const y = scrollY
  area.style.height = 'auto'
  area.style.height = area.scrollHeight + 2 + 'px'
  scrollTo(scrollX, y)
}
function check() {
  const lost = [...new Set(area.value.normalize('NFC'))].filter((c) => !drawn.has(c) && !/[\\n\\t]/.test(c))
  $('#missing').textContent = lost.length ? 'Not in this font, shown in a fallback: ' + lost.join(' ') : ''
}
function pick(id) {
  const s = DATA.styles.find((s) => s.id === id)
  root.style.setProperty('--face', '"' + s.face + '"')
  root.style.setProperty('--cell', s.cell / 1000)
  for (const node of all('[data-control]')) {
    const v = s.values[node.dataset.control]
    node.textContent = v
    node.classList.toggle('changed', v !== DATA.defaults[node.dataset.control])
    const choices = DATA.choices[node.dataset.control]
    if (choices) node.nextElementSibling.textContent = choices.filter((c) => c !== v).join(', ')
  }
  for (const node of all('[data-name]')) node.textContent = s.style
  for (const node of all('[data-cell]')) node.textContent = s.cell
  for (const node of all('[data-id]')) node.textContent = s.id
  grow()
}
function resize() {
  area.style.fontSize = size.value + 'px'
  $('#px').textContent = size.value + ' px'
  grow()
}
function mark(name) {
  if (name) {
    area.wrap = name === 'Prose' ? 'soft' : 'off'
    area.scrollLeft = 0
  }
  for (const b of all('[data-sample]')) b.setAttribute('aria-pressed', b.dataset.sample === name)
}
function show(name) {
  area.value = DATA.samples[name]
  mark(name)
  check()
  grow()
}
for (const r of all('[name=style]')) r.addEventListener('change', () => pick(r.value))
for (const b of all('[data-sample]')) b.addEventListener('click', () => show(b.dataset.sample))
area.addEventListener('input', () => { mark(); check(); grow() })
size.addEventListener('input', resize)
addEventListener('resize', grow)
if (innerWidth < 760) size.value = 15
// A reload can restore the chosen style and typed text.
pick($('[name=style]:checked').value)
mark(Object.keys(DATA.samples).find((k) => DATA.samples[k] === area.value))
grow()
check()
resize()
document.fonts.ready.then(grow)
`

function gComparison() {
  const base = preset('typewriter')
  return ['book', 'open', 'square', 'tilt'].map(gForm => {
    const { L, findings } = drawMono({ ...base, values: { ...base.values, gForm } })
    if (findings.some(f => f.key === 'g')) throw Error('Check the ' + gForm + ' g')
    const path = L.outline('g').split('outline=path ')[1].split(';')[0]
    return `<div><svg viewBox="0 -650 630 970" aria-label="${gForm} g"><path transform="scale(1,-1)" d="${path}" fill="currentColor"/></svg><code>gForm=${gForm}</code></div>`
  }).join('')
}

/** One HTML file with the compiled fonts inside. It makes no requests. */
export function specimenHTML(list) {
  const chars = [...western],
    first = list.find((s) => s.id === 'regular'),
    defaults = Object.fromEntries(Object.entries(monoRegistry).map(([key, f]) => [key, f.default]))
  const shown = [...Object.values(samples), compareLine, compareCode, ...lookalikes.map(([set]) => set), ...gridRows].join('')
  const undrawn = [...new Set(shown)].filter((c) => c !== '\n' && !chars.includes(c))
  if (undrawn.length) throw Error('The specimen uses characters outside the set: ' + undrawn.join(' '))
  const data = {
    styles: list.map((s) => ({ id: s.id, style: s.style, face: face(s), cell: s.cell, values: s.values })),
    defaults,
    choices: Object.fromEntries(Object.entries(monoRegistry).flatMap(([key, f]) => (f.choices ? [[key, f.choices]] : []))),
    samples,
    chars: western,
  }
  const script = 'const DATA = ' + JSON.stringify(data).replace(/</g, '\\u003c') + js
  const faces = each(list, (s) =>
    fontFace(s.web.web, 'data:font/woff2;base64,' + Buffer.from(s.web.bytes).toString('base64'), {
      family: face(s),
      display: 'block',
    }),
  )
  const groups = Object.entries(Object.groupBy(Object.entries(monoRegistry), ([, f]) => f.group))
  const range = (key, f) => (f.choices ? f.choices.filter((c) => c !== first.values[key]).join(', ') : f.min + ' to ' + f.max)
  const hash = createHash('sha256').update(script).digest('base64')
  return branded(`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; font-src data:; img-src data:; style-src 'unsafe-inline'; script-src 'sha256-${hash}'">
<!-- runery-icon -->
<title>${FAMILY} specimen</title>
<style>
${faces}${css}
.gforms{display:grid;grid-template-columns:repeat(4,1fr);gap:1rem;text-align:center}
.gforms svg{display:block;width:68%;max-width:180px;margin:auto}
@media(max-width:640px){.gforms{grid-template-columns:repeat(2,1fr)}}
</style>
</head>
<body>
<header>
<!-- runery-logo -->
<h1 class="live">${FAMILY}</h1>
<p>A fixed-pitch family for code, tables and plain text. Six styles from one set of drawings, each with ${chars.length} characters on a single cell width.</p>
</header>
<fieldset class="styles" aria-label="Style">
${each(list, (s) => `<label style="font-family:'${face(s)}'"><input type="radio" name="style" value="${s.id}"${s === first ? ' checked' : ''}>${s.style}</label>`)}
</fieldset>
<main>
<section class="try" aria-label="Try it">
<div class="tools">
<div class="samples" role="group" aria-label="Sample text">
${each(Object.keys(samples), (name, i) => `<button type="button" data-sample="${name}" aria-pressed="${!i}">${name}</button>`)}
</div>
<label class="size">Size <input id="size" type="range" min="10" max="120" value="24"><output id="px" for="size">24 px</output></label>
</div>
<textarea class="live" aria-label="Sample, type to edit" spellcheck="false" autocapitalize="off" autocomplete="off" rows="10">
${escape(samples.Code)}</textarea>
<p id="missing" role="status"></p>
</section>
<section id="g">
<h2>Typewriter · Double-storey g</h2>
<p class="note">Choose a form with <code>--set</code> when building a style. Typewriter uses book by default.</p>
<div class="gforms">${gComparison()}</div>
</section>
<section>
<h2>Six styles</h2>
<p class="note">The same line at the same size. It includes every letter and figure that has an alternate drawing.</p>
<div class="compare">
${each(
  list,
  (s) => `<article>
<div><h3>${s.style}</h3><p>Stem ${s.values.weight}, cell ${s.cell}</p>${s.warnings.length ? `<p class="draft">${escape(unfinished(s))}</p>` : ''}</div>
<div class="proof" style="font-family:'${face(s)}'"><p class="big">${escape(compareLine)}</p><p class="code">${escape(compareCode)}</p></div>
</article>`,
)}
</div>
</section>
<section>
<h2>Look-alikes</h2>
<p class="note">Characters that are easily confused, in <span data-name>${first.style}</span>.</p>
<div class="alike">
${each(lookalikes, ([set, label]) => `<div><p class="live">${escape(set)}</p><p>${label}</p></div>`)}
</div>
</section>
<section>
<h2>One cell</h2>
<p class="note">Every character in <span data-name>${first.style}</span> advances <span data-cell>${first.cell}</span> units. The text below is live, and the rules mark each step.</p>
<div class="fit"><div class="cells live">
${each(gridRows, (row) => `<p>${escape(row)}</p>`)}
${Array.from({ length: columns + 1 }, (_, i) => `<i style="left:${i}ch"></i>`).join('')}
</div></div>
</section>
<section>
<h2>${chars.length} characters</h2>
<p class="note">The complete set in <span data-name>${first.style}</span>, including the space and the no-break space.</p>
<div class="set live">
${chars.map((c) => '<span>' + (blanks.includes(c) ? `<small>${c === ' ' ? 'sp' : 'nbsp'}</small>` : escape(c)) + '</span>').join('')}
</div>
</section>
<section>
<h2>Controls</h2>
<p class="note">The ${Object.keys(monoRegistry).length} settings behind <span data-name>${first.style}</span>, with the range or the other choices beside each. Bold red marks a value that differs from the default.</p>
<div class="key">
${each(
  groups,
  ([group, fields]) => `<div class="group"><h3>${group}</h3><dl>
${each(
  fields,
  ([key, f]) =>
    `<div title="${escape(f.description)}"><dt>${escape(f.label)}</dt><dd data-control="${key}"${first.values[key] !== f.default ? ' class="changed"' : ''}>${first.values[key]}</dd><dd class="range">${escape(range(key, f))}</dd></div>`,
)}
</dl></div>`,
)}
</div>
<p class="command">node examples/foundations/mono/build.mjs output/mono/mine --preset <span data-id>${first.id}</span> --set weight=92 --latin</p>
</section>
</main>
<script>${script}</script>
</body>
</html>
`)
}

/** Compile everything first, so a failure leaves the previous specimen untouched. */
export function buildSpecimen(folder, options) {
  const list = styles.map((s) => compileStyle(s, options)),
    html = specimenHTML(list),
    dir = resolve(folder)
  mkdirSync(join(dir, 'fonts'), { recursive: true })
  for (const s of list) {
    saveFont(join(dir, 'fonts', s.psName + '.otf'), s.font)
    writeFileSync(join(dir, 'fonts', s.psName + '.woff2'), s.web.bytes)
  }
  writeFileSync(join(dir, 'index.html'), html)
  return list
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2),
    draft = args.includes('--draft'),
    [folder = 'output/specimen', extra] = args.filter((a) => a !== '--draft')
  if (extra || folder.startsWith('-')) throw Error('Name one output folder')
  for (const s of buildSpecimen(folder, { draft }))
    console.log(s.psName.padEnd(24) + s.font.verification.glyphs + ' characters, cell ' + s.cell + (s.warnings.length ? '  ' + unfinished(s) : ''))
  console.log(join(folder, 'index.html'))
}
