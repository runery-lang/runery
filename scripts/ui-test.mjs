import { foundationNames } from '../compose/foundation-names.mjs'
import { engine, checkWhitePage } from './test-browser.mjs'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
const capture = process.env.RUNERY_SCREENSHOTS
if (capture) mkdirSync(capture, { recursive: true })
const browser = await engine.launch({ headless: true, executablePath: process.env.RUNERY_TEST_BROWSER })
try {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1050 },
    offline: true,
  })
  const page = await context.newPage()
  const errors = [],
    network = []
  page.setDefaultTimeout(30000)
  page.on('pageerror', (e) => {
    errors.push(e.message)
    console.log('Page error', e.message)
  })
  page.on('console', (m) => {
    if (m.type() === 'error') {
      errors.push(m.text())
      console.log(m.text().slice(0, 300))
    }
  })
  page.on('request', (r) => {
    if (/^https?:/.test(r.url())) network.push(r.url())
  })
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        async writeText(text) {
          if (window.deny) throw Error('Unavailable')
          window.studioCopy = text
        },
      },
    })
  })
  await page.goto(new URL('../dist/Runery.html', import.meta.url).href)
  await checkWhitePage(page)
  const $ = (s) => page.locator(s)
  const txt = (s) => $(s).innerText()
  const shot = async (name) => {
    if (!capture) return
    await page.mouse.move(0, 0)
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
    await page.screenshot({ path: capture + '/' + name + '.png', fullPage: false, animations: 'disabled' })
  }
  await page.waitForSelector('#family:enabled')
  assert.deepEqual(await $('#family option').allTextContents(), Object.values(foundationNames))
  assert.equal(await $('#word').inputValue(), 'Folio')
  assert.equal(await page.locator('nav,iframe,#exports,#code,#explore').count(), 0)
  assert.equal(await $('#project-parameters').isVisible(), false)
  await shot('Studio')
  for (const [id, name] of Object.entries(foundationNames)) {
    await $('#family').selectOption(id)
    await page.waitForFunction((id) => document.querySelector('#family').dataset.current === id, id)
    assert.ok((await $('#project-grid button').count()) >= 270, name)
    assert.equal(await $('#project-after path').count(), 5)
    assert.equal(await txt('#status'), 'Checks passed')
    console.log(name, await txt('#project-count'), await txt('#status'))
  }
  await $('#word').fill('Musgrove')
  assert.equal(await $('#project-after path').count(), 6)
  await $('[aria-label="Review H"]').click()
  assert.ok(await $('#revision').isVisible())
  assert.ok(await $('#customize').isVisible())
  assert.equal(await $('#feedback').isVisible(), false)
  assert.equal(await page.evaluate(() => window.studioCopy), undefined)
  await $('#copy').click()
  assert.match(
    await page.evaluate(() => window.studioCopy),
    /I don't like the glyph "H" in Musgrove.*regenerate it/,
  )
  await $('#customize').click()
  assert.ok(await $('#revision').isVisible())
  await $('#feedback').fill('Narrow the bar')
  await $('#copy').click()
  assert.match(await page.evaluate(() => window.studioCopy), /Musgrove.*\nNarrow the bar/)
  await $('#dismiss').click()
  await page.evaluate(() => {
    window.deny = true
  })
  await $('[aria-label="Review A"]').click()
  await $('#copy').click()
  await $('#manual-copy').waitFor()
  assert.match(await $('#manual-copy').inputValue(), /glyph "A" in Musgrove/)
  await $('#dismiss').click()
  await $('#adjust').click()
  assert.ok(await $('#project-parameters').isVisible())
  await $('#adjust').click()
  await page.click('.brand')
  await page.waitForURL('**/apps/home/index.html')
  assert.equal(await page.locator('.tips > ul > li').count(), 5)
  assert.deepEqual(errors, [])
  assert.deepEqual(network, [])
} finally {
  await browser.close()
}
