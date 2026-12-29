// tsc leaves outputs behind when a source is deleted or renamed.
import { existsSync, readdirSync } from 'node:fs'

for (const file of readdirSync('dist')) {
  if (!/\.(js|d\.ts)$/.test(file)) continue
  const source = 'src/' + file.replace(/\.(js|d\.ts)$/, '.ts')
  if (!existsSync(source))
    throw Error(`dist/${file} would ship without ${source}. Move the stale output outside dist and rebuild.`)
}
