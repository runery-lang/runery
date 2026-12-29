// A recipient can choose by eye, then send the exact preferred order back to an agent.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { family, rect, range, layout } from 'runery-lang'
import portico from '../examples/portico.mjs'
import { createSheet } from './sheet.mjs'
import { trialsFor } from './generate.mjs'
import { engine, checkWhitePage } from './test-browser.mjs'

const dir = mkdtempSync(join(tmpdir(), 'runery-sheet-'))
const file = (name) => join(dir, name)
const release = process.argv.slice(2).find((v) => !v.startsWith('--'))
const cli = (...args) => execFileSync(process.execPath, ['runery.mjs', ...args], { encoding: 'utf8' })
function sheet(name, { font, policy = {} }, batch, locked = [], sample = 'OHIO') {
  const view = createSheet(font, sample)
  const result = trialsFor(font, policy, batch, { onAccepted: view.record, locked })
  const html = view.finish(result, true)
  writeFileSync(file(name + '.html'), html)
  return result
}
const browser = await engine.launch({ headless: true, executablePath: process.env.RUNERY_TEST_BROWSER })
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    acceptDownloads: true,
    offline: true,
  })
  page.setDefaultTimeout(7000)
  const errors = []
  page.on('pageerror', (err) => errors.push(err.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  page.on('request', (req) => {
    if (/^https?:/.test(req.url())) errors.push(req.url())
  })
  const $ = (s) => page.locator(s)
  const click = (s) => $(s).click()
  const settle = () =>
    page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
  const open = async (path) => {
    await page.goto(pathToFileURL(resolve(path)).href)
    await checkWhitePage(page)
    await $('#rows .drawing svg').first().waitFor()
    await settle()
  }
  async function download(id) {
    const [dl] = await Promise.all([page.waitForEvent('download'), click('#' + id)])
    const path = file(dl.suggestedFilename())
    await dl.saveAs(path)
    return { path, data: JSON.parse(readFileSync(path, 'utf8')) }
  }
  const choices = [{ stem: 104, reach: 76 }, { reach: 95 }, { reach: 78 }, { reach: 70 }]
  const r = sheet('Portico', portico, choices, ['stem', 'hair'])
  if (release) assert.deepEqual(readFileSync(file('Portico.html')), readFileSync(join(release, 'Compare.html')))
  await open(release ? join(release, 'Compare.html') : file('Portico.html'))
  assert.equal(await $('.runery-logo').count(), 1)
  assert.equal(await $('.sample-row').count(), 3)
  assert.equal(await $('#title').textContent(), 'Proposal 3')
  assert.match(await $('#blocked').textContent(), /locked control stem/)
  assert.equal(await $('#data dd').last().textContent(), '2258 → 2290')
  assert.equal(layout(portico.font, 'OHIO').advance, 2258)
  await click('#overlay')
  await click('#guides')
  const red = () => $('.sample-row[aria-pressed=true] .revision > g').count()
  assert.equal(await red(), 3)
  await click('#align')
  assert.equal(await red(), 1)
  assert.equal(await $('#data dd').last().textContent(), '2258 → 2290')
  assert.equal(await $('.guide').count(), 6)
  await click('#focus')
  assert.ok(await $('#details').isHidden())
  await $('.bookmark').last().click()
  await $('.bookmark').first().click()
  await click('#filter')
  assert.deepEqual(await $('.id').allTextContents(), ['Original', '4', '3'])
  await click('#focus')
  await click('[data-index="3"]')
  const saved = await download('preset'),
    order = await download('order')
  assert.deepEqual(saved.data, r.accepted[1])
  assert.deepEqual(order.data, [r.accepted[1].values, r.accepted[0].values])
  const design = 'examples/portico.mjs'
  assert.deepEqual(JSON.parse(cli('preset', design, '--preset', saved.path)), saved.data)
  const next = JSON.parse(cli('explore', design, '--proposals', order.path, '--lock', 'stem,hair', '--strict'))
  assert.deepEqual(next.accepted, [r.accepted[1], r.accepted[0]])
  if (release) {
    cli('font', design, '--preset', saved.path, '--strict', '--out', file('saved.woff2'))
    cli('generate', design, '--proposals', order.path, '--lock', 'stem,hair', '--out', file('ranked.woff2'))
    assert.deepEqual(readFileSync(file('saved.woff2')), readFileSync(file('ranked.woff2')))
  }
  await click('#keep')
  assert.equal(await $('.sample-row').count(), 2)
  await click('#keep')
  assert.equal(await $('.sample-row').count(), 3)
  assert.ok(await $('#filter').isDisabled())
  await $('#sample').fill('HIJ')
  assert.match(await $('#message').textContent(), /Missing keys.*J/)
  assert.ok(!(await $('#data').textContent()).includes('Sample advance'))
  await $('#mode').selectOption('keys')
  await $('#sample').fill('[null]')
  assert.match(await $('#message').textContent(), /array/)
  await $('#sample').fill('["I","O"]')
  assert.ok(await $('#message').isHidden())
  await click('#reset')
  assert.equal(await $('#sample').inputValue(), 'OHIO')
  for (const width of [1560, 1200, 952, 820, 760, 600, 390, 320]) {
    await page.setViewportSize({ width, height: 850 })
    await settle()
    assert.deepEqual(
      await page.evaluate(() => {
        const broken = []
        for (const el of document.querySelectorAll('html,#stage,#viewport,#details,.drawing,.id'))
          if (el.scrollWidth > el.clientWidth + 1) broken.push(el.className || el.id || el.localName)
        if (
          new Set([...document.querySelectorAll('.drawing svg')].map((svg) => svg.getAttribute('viewBox')))
            .size !== 1
        )
          broken.push('mismatched scales')
        return broken
      }),
      [],
      engine.name() + ' / ' + width,
    )
  }
  await $('#size').selectOption('160')
  await $('#sample').fill('OHIOOHIO')
  assert.ok(await $('#viewport').evaluate((el) => el.scrollWidth > el.clientWidth))
  await click('#ink')
  assert.ok(await $('#align').isHidden())
  await $('#size').selectOption('0')
  await click('#reset')
  await page.setViewportSize({ width: 1300, height: 850 })
  sheet(
    'many',
    portico,
    Array.from({ length: 14 }, (_, i) => ({ reach: 44 + i * 2 })),
  )
  await open(file('many.html'))
  const box = () => $('.drawing svg').first().getAttribute('viewBox')
  const original = await box()
  await click('#more')
  assert.equal(await $('#title').textContent(), 'Proposal 7')
  assert.equal(await box(), original)
  await page.keyboard.press('ArrowUp')
  assert.equal(await $('#title').textContent(), 'Proposal 6')
  await page.keyboard.press('ArrowDown')
  assert.equal(await $('#title').textContent(), 'Proposal 7')
  await click('#more')
  assert.equal(await $('.sample-row').count(), 3)
  assert.ok(await $('#more').isDisabled())
  const attack =
    '</script><script>window.tampered=true</script><img src="https://example.invalid/file.png">%%DATA%%'
  const font = family(attack, { w: range(60, 40, 80) })
  for (const k of [attack, 'constructor', '__proto__', 'A.alt', '𐌀'])
    font.letter(k, (p) => rect(0, 0, p.w, 700))
  sheet('special', { font }, [{ w: 61 }, { w: 61 }], [], ['A.alt', '𐌀', 'constructor'])
  await open(file('special.html'))
  assert.equal(await $('#family').textContent(), attack)
  assert.equal(await $('#mode').inputValue(), 'keys')
  assert.equal(await page.evaluate(() => window.tampered), undefined)
  assert.match(await $('#blocked').textContent(), /Same values as proposal 1/)
  await $('#sample').fill(JSON.stringify([attack, '__proto__']))
  assert.ok(await $('#message').isHidden())
  sheet('none', portico, [{ reach: 111 }])
  await open(file('none.html'))
  assert.equal(await $('.sample-row').count(), 1)
  assert.ok(await $('#preset').isDisabled())
  assert.ok(await $('#blocked ol').isVisible())
  assert.deepEqual(errors, [])
  console.log(
    engine.name() +
      ' checked offline sheets, shared scales, alignment, keyboard navigation, ordered downloads and preset replay' +
      (release ? ' with identical WOFF2.' : '.'),
  )
} finally {
  await browser.close()
  rmSync(dir, { recursive: true, force: true })
}
