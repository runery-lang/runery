import assert from 'node:assert/strict'
import { engine, checkWhitePage } from './test-browser.mjs'
import { readFileSync } from 'node:fs'

const entries = JSON.parse(readFileSync(new URL('../dist/reference.json', import.meta.url)))
const browser = await engine.launch({ headless: true, executablePath: process.env.RUNERY_TEST_BROWSER })
try {
  const page = await browser.newPage({ viewport: { width: 1380, height: 920 } })
  const errors = []
  page.setDefaultTimeout(4000)
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('request', (r) => {
    if (/^https?:/.test(r.url())) errors.push(r.url())
  })
  await page.context().setOffline(true)
  await page.goto(new URL('../dist/Docs.html', import.meta.url).href)
  await checkWhitePage(page)
  assert.equal(await page.locator('#results a').count(), entries.length)
  assert.equal(await page.locator('h1').innerText(), 'family')
  await page.locator('#drawing').evaluate((image) => image.decode())
  assert.equal(await page.locator('#drawing').getAttribute('alt'), 'Port at weight 110')
  assert.equal(await page.locator('#download').getAttribute('download'), 'family.svg')
  if (process.argv.includes('--preview')) await page.screenshot({ path: '/private/tmp/runery-reference.png' })
  await page.keyboard.press('/')
  await page.keyboard.type('part')
  assert.equal(await page.locator('#results a').first().textContent(), 'part')
  await page.locator('#q').fill('Part')
  assert.equal(await page.locator('#results a').first().textContent(), 'Part')
  await page.locator('#q').fill('Family.part')
  await page.keyboard.press('Enter')
  await page.getByRole('heading', { level: 1, name: 'Family.part' }).waitFor()
  await page.locator('#sample summary').click()
  assert.match(await page.locator('#output').innerText(), /bindings/)
  await page.keyboard.press('Escape')
  await page.locator('#related a[href="#Part.with"]').click()
  await page.getByRole('heading', { name: 'Part.with', level: 1 }).waitFor()
  await page.setViewportSize({ width: 380, height: 806 })
  await page.locator('#menu').click()
  assert.equal(await page.locator('.mobile-links a[href="Runery.html"]').isVisible(), true)
  await page.locator('#q').fill('runery studio')
  await page.keyboard.press('Enter')
  await page.getByRole('heading', { name: 'runery studio', level: 1 }).waitFor()
  assert.match(await page.locator('#sig').innerText(), /--serve/)
  assert.equal(await page.locator('#code').innerText(), 'runery studio annesley')
  await page.locator('#menu').click()
  await page.locator('#q').fill('OpenTypeMetadata')
  await page.locator('a[href="#OpenTypeMetadata"]').first().click()
  await page.getByRole('heading', { name: 'OpenTypeMetadata', level: 1 }).waitFor()
  const overflows = await page.evaluate(() => {
    const bad = []
    for (const { name } of rows) {
      location.hash = name
      window.dispatchEvent(new HashChangeEvent('hashchange'))
      const view = document.querySelector('#view')
      if (document.body.scrollWidth > innerWidth || view.scrollWidth > view.clientWidth) bad.push(name)
    }
    return bad
  })
  assert.deepEqual(overflows, [])
  assert.deepEqual(errors, [])
  console.log(
    'Offline Docs · ' +
      entries.length +
      ' entries · keyboard search, output, deep links and mobile checked',
  )
} finally {
  await browser.close()
}
