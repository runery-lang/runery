import { mkdirSync, writeFileSync } from 'node:fs'
import { svg } from '../dist/index.js'
import { foundationNames } from '../compose/foundation-names.mjs'
import { loadProject } from './studio.mjs'
import { writeFont } from './export.mjs'
mkdirSync('output', { recursive: true })
const results = {}
for (const name of Object.values(foundationNames)) {
  const { font, policy, opentype } = await loadProject(name)
  const word = 'Folio'
  const report = writeFont('output/' + name + '.otf', font, { policy, opentype, strict: true })
  results[name] = report
  writeFileSync('output/' + name + '.svg', svg(font, word, { fill: '#000', metrics: 'otf' }))
  writeFileSync('output/' + name + '.json', JSON.stringify(font.preset(), null, 2) + '\n')
  console.log(name, report)
}
writeFileSync('output/verification.json', JSON.stringify(results, null, 2) + '\n')
