import assert from 'node:assert/strict'
import { chromium, webkit, firefox } from 'playwright-core'

export const engine = process.argv.includes('--webkit')
  ? webkit
  : process.argv.includes('--firefox')
    ? firefox
    : chromium

export async function checkWhitePage(page) {
  const colors = await page.evaluate(() => {
    const color = (node) => getComputedStyle(node).backgroundColor
    const clear = 'rgba(0, 0, 0, 0)'
    return [document.body, document.documentElement].map(color).filter((c) => c !== clear)
  })
  assert.ok(
    colors.length && colors.every((c) => c === 'rgb(255, 255, 255)'),
    page.url() + ' background ' + colors,
  )
}
