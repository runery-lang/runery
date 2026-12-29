// Cache the checked script specimen at build time. Its contextual alternates
// make a full pair review too slow for the first selection in a browser.
import { studioModel } from '../compose/studio.mjs'
import { foundationNames } from '../compose/foundation-names.mjs'
import { writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
const model = studioModel({ text: 'foundation script', name: foundationNames.script })
const view = model.preview({})
if (view.findings.length) throw Error(JSON.stringify(view.findings.slice(0, 5)))
const keys = Object.keys(view.glyphs)
const indices = new Map(keys.map((k, i) => [k, i]))
const pairs = new Int16Array(keys.length ** 2)
for (const [a, b, value] of view.pairs) {
  const index = indices.get(a) * keys.length + indices.get(b)
  pairs[index] = value
  if (pairs[index] !== value) throw Error('Unrepresentable kerning')
}
view.pairs = Buffer.from(pairs.buffer).toString('base64')
writeFileSync('dist/studio-script.gz', gzipSync(JSON.stringify(view), { level: 9 }))
