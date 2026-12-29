// Check the entry page from disk. Launch with a built kit and optional --webkit.
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL, fileURLToPath } from 'node:url'
import { engine, checkWhitePage } from './test-browser.mjs'
const args = process.argv.slice(2)
const version = JSON.parse(readFileSync(new URL('../package.json', import.meta.url))).version
const kit = resolve(args.find((a) => !a.startsWith('--')) ?? join('release', version, 'Runery'))
const start = pathToFileURL(join(kit, 'Start.html'))
const browser = await engine.launch({ headless: true, executablePath: process.env.RUNERY_TEST_BROWSER })
const capture = process.env.RUNERY_WORKSHOP_SNAPSHOTS
if (capture) mkdirSync(capture, { recursive: true })
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 950 }, offline: true })
  const errors = []
  page.setDefaultTimeout(6000)
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text())
  })
  page.on('request', (r) => {
    if (/^https?:/.test(r.url())) errors.push(r.url())
  })
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        async writeText(text) {
          if (window.deny) throw Error('Declined')
          window.copied = text
        },
      },
    })
  })
  await page.goto(start.href)
  await checkWhitePage(page)
  const $ = (s) => page.locator(s)
  await page.evaluate(async () => {
    await document.fonts.ready
  })
  assert.equal(await $('.runery-logo').count(), 1)
  assert.ok(
    await page.evaluate(() =>
      [...document.fonts].some((f) => f.family.replaceAll('"', '') === 'Tilney Study' && f.status === 'loaded'),
    ),
  )
  const settle = () =>
    page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))))
  for (const href of await page
    .locator('a,link[rel=stylesheet]')
    .evaluateAll((items) => items.map((el) => el.href))) {
    const target = new URL(href)
    assert.equal(target.protocol, 'file:')
    assert.ok(existsSync(fileURLToPath(target)), href)
    if (target.pathname === start.pathname && target.hash) assert.equal(await $(target.hash).count(), 1)
  }
  const shot = async (name) => {
    if (capture)
      await page.screenshot({ path: join(capture, engine.name() + '-' + name + '.png'), fullPage: true })
  }
  // Only the crossbars move, so compare the painted letters themselves.
  const painted = async () => {
    await settle()
    return (await $('.sample').screenshot()).toString('base64')
  }
  await shot('welcome')
  const initial = await painted()
  await $('#crossbar').focus()
  await page.keyboard.press('Home')
  const low = await painted()
  assert.equal(await $('output[for=crossbar]').innerText(), '310')
  await page.keyboard.press('End')
  const high = await painted()
  assert.equal(await $('output[for=crossbar]').innerText(), '370')
  assert.equal(new Set([initial, low, high]).size, 3, 'Crossbar axis did not affect the letters')
  assert.ok(
    await $('#ink').evaluate((ink) => {
      const { x, width } = ink.getBBox()
      return x > -1910 && x + width < 1910
    }),
  )
  await $('#guides').click()
  assert.equal(await $('#rules').isVisible(), false)
  await $('#reset').click()
  await settle()
  assert.equal(await $('output[for=crossbar]').innerText(), '342')
  assert.equal(await painted(), initial)
  assert.equal(await $('#rules').isVisible(), true)
  await $('.copy button').first().click()
  assert.equal(await page.evaluate(() => window.copied), 'npm ci --offline\nnpx runery agent\nnpx runery show myfont')
  await page.evaluate(() => {
    window.deny = true
  })
  await $('.copy button').nth(1).click()
  assert.match(await page.evaluate(() => window.getSelection().toString()), /npm run compare/)
  for (const pixels of [320, 390, 700, 851, 1080, 1300, 1920]) {
    await page.setViewportSize({ width: pixels, height: 820 })
    await page.evaluate(() => window.scrollTo(0, 0))
    await settle()
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
      0,
      'Overflow at ' + pixels,
    )
    if (pixels === 390 || pixels === 851) await shot(String(pixels))
  }
  assert.deepEqual(errors, [])
  console.log(
    engine.name() +
      ' verified the offline start page, links, variable ink, controls and clipboard fallback at eight widths.',
  )
} finally {
  await browser.close()
}
