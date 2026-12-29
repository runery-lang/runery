// Package the language site from a checked build and the four licensed web specimens.
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import '../apps/home/build-fonts.mjs'

const target = 'dist/site'
const read = (path) => readFileSync(path, 'utf8')
const home = read('apps/home/index.html')
  .replaceAll('../../brand/', 'brand/')
  .replace('../../dist/Docs.html', 'docs/')
  .replace('../../dist/Runery.html', 'studio/')
  .replace(
    '<title>',
    '<meta name="description" content="Draw original typefaces with Runery, an open-source language for parametric lettering, geometry checks, kerning and font export.">\n  <title>',
  )
const docs = read('dist/Docs.html')
  .replaceAll('href="Runery.html"', 'href="../studio/"')
  .replace('<div><b>', '<div><a href="../" aria-label="Runery home"><b>')
  .replace('</b><span class="title">Docs', '</b></a><span class="title">Docs')
const studio = read('dist/Runery.html').replace('href="../apps/home/index.html"', 'href="../"')
const fonts = ['Annesley', 'Buttercup', 'DreadfulPirate', 'Tilney-Variable'].map((n) => n + '.woff2')
const css = read('apps/home/fonts.css')
for (const font of fonts) {
  if (!css.includes(font) || readFileSync('apps/home/' + font).toString('ascii', 0, 4) !== 'wOF2')
    throw Error('Missing web specimen ' + font)
}
const assets = new Set(
  [...home.matchAll(/(?:href|src|srcset)="([^"?#]+)(?:\?[^"]*)?"/g)]
    .map((m) => m[1])
    .filter((path) => /^(?:gallery\/|brand\/)?[\w.-]+\.(?:js|css|svg|webp|png)$/.test(path)),
)
rmSync(target, { recursive: true, force: true })
for (const dir of ['docs', 'studio', 'gallery', 'brand']) mkdirSync(join(target, dir), { recursive: true })
for (const path of [...assets, ...fonts, 'runery-social.png', 'OFL.txt', 'LICENSE', 'PATHKIT-LICENSE.txt']) {
  const source =
    path.startsWith('brand/') || path.endsWith('.txt') || path === 'LICENSE' ? path : 'apps/home/' + path
  copyFileSync(source, join(target, path))
}
for (const [path, content] of [
  ['index.html', home],
  ['docs/index.html', docs],
  ['studio/index.html', studio],
]) {
  if (/file:\/\/\/|\/Users\/|\/private\/tmp\//.test(content)) throw Error('Local path in ' + path)
  writeFileSync(join(target, path), content)
}
writeFileSync(
  join(target, 'llms.txt'),
  read('llms.txt').replace(/\]\((?!https?:|#)/g, '](https://github.com/runery-lang/runery/blob/main/'),
)
