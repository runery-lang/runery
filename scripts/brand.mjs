// Keep the official two-tone lockup and app icon local. Generated proofs,
// Studio and Docs work from disk without external assets.
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
const artwork = (name) => readFileSync(new URL('../brand/' + name + '.svg', import.meta.url), 'utf8').trim()
const lockup = artwork('runery-two-tone').replace(
  '<svg ',
  '<svg class="runery-logo" role="img" aria-label="Runery" ',
)
// The circular ampersand is the first red path in the horizontal lockup.
const mark = lockup.match(/<path fill="#ff0000"[^>]*\/>/)[0]
const favicon = Buffer.from(artwork('runery-icon')).toString('base64')
export function branded(html) {
  return html
    .replaceAll('<!-- runery-logo -->', () => lockup)
    .replaceAll('<!-- runery-mark -->', () => mark)
    .replaceAll(
      '<!-- runery-icon -->',
      () => '<link rel="icon" type="image/svg+xml" href="data:image/svg+xml;base64,' + favicon + '">',
    )
}

// Python builders pipe their final template through this same transformation.
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url)
  process.stdout.write(branded(readFileSync(0, 'utf8')))
