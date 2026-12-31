import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { branded } from '../scripts/brand.mjs'

test('standalone pages use the same two-tone Runery artwork and favicon', () => {
  const logo = branded('<!-- runery-logo -->')
  const icon = branded('<!-- runery-icon -->')
  assert.match(logo, /fill="#ff0000"/i)
  assert.match(logo, /aria-label="Runery"/)
  for (const file of [
    'Runery.html',
    'Docs.html',
  ]) {
    const html = readFileSync(new URL('../dist/' + file, import.meta.url), 'utf8')
    assert.ok(html.includes(logo), file + ' lockup')
    assert.ok(html.includes(icon), file + ' icon')
  }
})
