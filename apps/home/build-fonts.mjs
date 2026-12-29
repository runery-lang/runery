// Local desktop exports are optional in a source checkout.
import { existsSync, writeFileSync } from 'node:fs'

const faces = [
  ['Tilney', 'Tilney-Variable.woff2', 'font-weight:300 900; font-stretch:78% 115%;'],
  ['Buttercup', 'Buttercup.woff2'],
  ['Annesley', 'Annesley.woff2'],
  ['Dreadful Pirate', 'DreadfulPirate.woff2'],
]
const css = faces
  .filter(([, file]) => existsSync(new URL(file, import.meta.url)))
  .map(
    ([family, file, axes = '']) =>
      `@font-face { font-family:"${family}"; src:url("${file}") format("woff2"); font-display:swap; ${axes} }\n`,
  )
  .join('')
writeFileSync(new URL('fonts.css', import.meta.url), css)
