// Load actual exported CFF and CFF2 web fonts using the emitted CSS. A canvas
// witness distinguishes a moving variable outline from a cached fallback.
import { engine } from './test-browser.mjs'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import { compile } from 'runery-lang/export'
import { compileVariable, axis } from 'runery-lang/variable'
import { family, rect, glyph, layout } from 'runery-lang'
import { fontFace, webfont } from 'runery-lang/web'
import portico from '../examples/portico.mjs'

const fixed = compile(portico.font, { strict: true, policy: portico.policy })
const variable = compileVariable({
  axes: [axis('wght', 100, 400, 900)],
  draw: ({ wght }) => family('Beam', {}).glyph('I', () => glyph(300, rect(30, 0, 30 + wght / 10, 700))),
})
const dir = mkdtempSync(join(tmpdir(), 'runery-web-'))
let browser
try {
  const css = []
  for (const format of ['woff2', 'woff'])
    for (const [name, source] of [
      ['static', fixed],
      ['variable', variable],
    ]) {
      const { bytes, web } = webfont(source, format)
      const file = name + '.' + format
      writeFileSync(join(dir, file), bytes)
      css.push(fontFace(web, file, { family: name + format }))
    }
  writeFileSync(
    join(dir, 'index.html'),
    '<!doctype html><style>' + css.join('\n') + '</style><canvas width="1200" height="200"></canvas>',
  )
  browser = await engine.launch({ headless: true, executablePath: process.env.RUNERY_TEST_BROWSER })
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') errors.push(m.text())
  })
  await page.goto(pathToFileURL(join(dir, 'index.html')).href)
  const result = await page.evaluate(async () => {
    const canvas = document.querySelector('canvas')
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    async function ink(weight, name, text) {
      const font = weight + ' 200px ' + name
      const loaded = await document.fonts.load(font, text)
      if (loaded.length !== 1 || loaded[0].status !== 'loaded') throw Error('Could not load ' + font)
      ctx.clearRect(0, 0, 1200, 200)
      ctx.font = font
      ctx.textRendering = 'auto'
      ctx.fillText(text, 10, 160)
      // Keep the raster witness at 200 px. Measure separately at 1 px per
      // design unit so platform hinting can't round a fractional advance.
      ctx.font = weight + ' 1000px ' + name
      ctx.textRendering = 'geometricPrecision'
      ctx.fontKerning = 'normal'
      return [
        ctx.measureText(text).width,
        ctx.getImageData(0, 0, 1200, 200).data.reduce((a, n, i) => (i % 4 === 3 ? a + n : a), 0) / 255,
      ]
    }
    const values = []
    for (const format of ['woff2', 'woff']) {
      values.push({
        fixed: await ink(400, 'static' + format, 'OHIO'),
        thin: await ink(100, 'variable' + format, 'I'),
        bold: await ink(900, 'variable' + format, 'I'),
      })
    }
    return values
  })
  assert.deepEqual(errors, [])
  assert.deepEqual(result[0], result[1])
  const {
    fixed: [advance, area],
    thin,
    bold,
  } = result[0]
  const sourceAdvance = layout(portico.font, 'OHIO', { metrics: 'otf' }).advance
  assert.ok(Math.abs(advance - sourceAdvance) < 0.1 && area > 1000, JSON.stringify(result))
  assert.ok(
    Math.abs(thin[0] - 300) < 0.1 && Math.abs(bold[0] - 300) < 0.1 && bold[1] > 2.8 * thin[1],
    JSON.stringify(result),
  )
  console.log(engine.name() + ' rendered both formats with matching metrics and variable outlines', result)
} finally {
  await browser?.close()
  rmSync(dir, { recursive: true, force: true })
}
