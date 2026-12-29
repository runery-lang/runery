// Run independently, just like the individual test commands. Optional release
// checks use the exact files in the assembled kit.
import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { version } from './commands.mjs'

const options = process.argv.slice(2)
if (
  options.some((value) => !['--webkit', '--firefox', '--release'].includes(value)) ||
  (options.includes('--firefox') && options.includes('--webkit'))
)
  throw Error(
    'Select one browser with --webkit or --firefox, or omit both for Chromium. Add --release after building the local kit.',
  )
const kit = join('release', version, 'Runery')
if (options.includes('--release') && !existsSync(join(kit, 'Start.html')))
  throw Error('Build the kit first with npm run release:local. Expected ' + join(kit, 'Start.html'))
const engine = options.filter((a) => a !== '--release')
const run = (name, ...files) =>
  execFileSync(process.execPath, ['scripts/' + name + '-test.mjs', ...engine, ...files], { stdio: 'inherit' })
for (const name of ['reference', 'specimen', 'web', 'ui', 'editor']) run(name)
run('sheet', ...(options.includes('--release') ? [kit] : []))
if (options.includes('--release')) run('workshop', kit)
