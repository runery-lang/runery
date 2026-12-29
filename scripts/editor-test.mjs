import assert from 'node:assert/strict'
import { once } from 'node:events'
import { spawn, execFileSync } from 'node:child_process'
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { engine, checkWhitePage } from './test-browser.mjs'

const browser = await engine.launch({ headless: true, executablePath: process.env.RUNERY_TEST_BROWSER })
const dir = mkdtempSync(join(tmpdir(), 'Runery project '))
const file = join(dir, 'study.letters')
const source = '# @control span {"min":50,"max":130}\nlet span=90\nI: path M0 0 H$span V700 H0 Z\n'
writeFileSync(file, source)
const server = spawn(process.execPath, ['runery.mjs', 'studio', file, '--no-open', '--json'], {
  stdio: ['ignore', 'pipe', 'inherit'],
})
try {
  const [data] = await once(server.stdout, 'data')
  const { url } = JSON.parse(data)
  const page = await browser.newPage()
  await page.addInitScript(() =>
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        async writeText(text) {
          window.studioCopy = text
        },
      },
    }),
  )
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.setDefaultTimeout(10000)
  const check = () =>
    page.waitForFunction(() => document.querySelector('#status').textContent === 'Checks passed')
  const set = async (key, value) => {
    const input = page.locator('#field-' + key)
    await input.fill(String(value))
    await input.press('Tab')
    await check()
  }
  await page.goto(url)
  await checkWhitePage(page)
  assert.equal(await page.locator('header svg.runery-logo').count(), 1)
  const ink = page.locator('#project-after path').first()
  const first = await ink.getAttribute('d')
  await page.click('#adjust')
  await set('span', 120)
  const changed = await ink.getAttribute('d')
  assert.notEqual(first, changed)
  await page.click('#adjust')
  await page.click('#adjust')
  assert.equal(await ink.getAttribute('d'), changed)
  assert.equal(await page.inputValue('#field-span'), '120')
  await page.selectOption('#family', 'geometric')
  await page.waitForFunction(() => document.querySelector('#family').dataset.current === 'geometric')
  await page.selectOption('#family', 'project')
  assert.equal(await page.inputValue('#field-span'), '120')
  await page.click('#project-undo')
  await check()
  assert.equal(await ink.getAttribute('d'), first)
  await page.click('#redo')
  await check()
  await page.click('#compare')
  assert.equal(await page.locator('#project-before path').first().getAttribute('d'), first)
  await page.click('#project-reset')
  await check()
  await page.click('#project-undo')
  await check()
  assert.equal(await ink.getAttribute('d'), changed)
  writeFileSync(file, source.replace('V700', 'V680'))
  await page.waitForFunction(() =>
    document.querySelector('#project-after path').getAttribute('d').includes('680'),
  )
  assert.equal(await page.inputValue('#field-span'), '120')
  await page.click('.brand')
  await page.waitForURL('**/apps/home/index.html')
  await page.click('a[href="../../dist/Runery.html"]')
  await check()
  assert.equal(await page.inputValue('#field-span'), '90')
  const output = join(dir, 'specimen.html')
  execFileSync(process.execPath, ['runery.mjs', 'studio', 'examples/portico.mjs', '--out', output])
  await page.goto(pathToFileURL(output).href)
  await checkWhitePage(page)
  await page.click('[aria-label="Review H"]')
  await page.click('#dismiss')
  await page.click('#adjust')
  const h = page.locator('[aria-label="Review H"] path')
  const old = await h.getAttribute('d')
  await page.locator('summary').filter({ hasText: 'Details' }).click()
  await set('reach', 74)
  assert.notEqual(await h.getAttribute('d'), old)
  await page.setViewportSize({ width: 390, height: 844 })
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await page.setViewportSize({ width: 1280, height: 800 })
  execFileSync(process.execPath, ['runery.mjs', 'studio', 'annesley', '--out', join(dir, 'Annesley.html')])
  await page.goto(pathToFileURL(join(dir, 'Annesley.html')).href)
  assert.equal(await page.locator('header svg.runery-logo').count(), 1)
  await page.click('#adjust')
  assert.match(await page.title(), /Annesley/)
  const word = page.locator('#word')
  const opening = await word.inputValue()
  assert.equal(opening, 'Folio')
  await word.fill('!@#$%')
  assert.equal(await page.locator('#project-after path').count(), 5)
  assert.equal(await page.locator('#project-grid button').count(), 271)
  await word.fill(opening)
  const original = await ink.getAttribute('d')
  const initialCap = await ink.evaluate((path) => path.getBoundingClientRect().toJSON())
  const frames = await page.evaluate(async () => {
    const range = document.querySelector('input[aria-label="Width"]')
    const seen = new Set()
    // A cold draft worker can take longer than one sweep on shared runners.
    // Keep dragging until we observe live outlines, always ending at 1.07.
    const deadline = performance.now() + 5000
    do {
      for (let i = 0; i < 45; i++) {
        await new Promise(requestAnimationFrame)
        range.value = 0.85 + i * 0.005
        range.dispatchEvent(new Event('input'))
        seen.add(document.querySelector('#project-after path').getAttribute('d'))
      }
    } while (seen.size <= 2 && performance.now() < deadline)
    range.dispatchEvent(new Event('change'))
    return seen.size
  })
  assert.ok(frames > 2, 'Expected intermediate outlines before release')
  await check()
  assert.notEqual(await ink.getAttribute('d'), original)
  const wider = await ink.boundingBox()
  assert.ok(wider.width > initialCap.width)
  assert.ok(Math.abs(wider.height - initialCap.height) < 0.1)
  await page.click('#compare')
  const comparison = await page.locator('#project-before path').first().boundingBox()
  assert.ok(Math.abs(comparison.height - wider.height) < 0.1)
  await page.click('#project-undo')
  await check()
  assert.equal(await ink.getAttribute('d'), original)
  await page.setViewportSize({ width: 390, height: 844 })
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await page.click('#adjust')
  await page.click('[aria-label="Review A"]')
  await page.click('#customize')
  assert.ok(await page.isVisible('#revision'))
  await page.click('#dismiss')
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto(new URL('../dist/Runery.html', import.meta.url).href)
  await page.waitForSelector('#family:enabled', { timeout: 60000 })
  await check()
  assert.equal(await word.inputValue(), 'Folio')
  assert.equal(await page.locator('#download, #exports').count(), 0)
  assert.deepEqual(errors, [])
  console.log('Verified review, live changes, home navigation, history, comparisons and offline controls.')
} finally {
  server.kill()
  await browser.close()
  rmSync(dir, { recursive: true, force: true })
}
