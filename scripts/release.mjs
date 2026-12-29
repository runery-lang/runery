// Build a local, unpublished release. Stage everything outside the destination
// so failed checks cannot replace anyone's edited work or an earlier drop.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { branded } from './brand.mjs'
import { python } from './compiler.mjs'
import { compileVariable } from './variable.mjs'
import { webfont } from './web.mjs'
import { crossbar } from '../examples/foundations/crossbar.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const read = (file) => readFileSync(join(root, file), 'utf8')
const { name, version, dependencies } = JSON.parse(read('package.json'))
const args = process.argv.slice(2)
if (args.length && (args.length !== 2 || args[0] !== '--out' || !args[1]))
  throw Error('Use npm run release:local -- --out new-folder')
const destination = args.length ? resolve(args[1]) : join(root, 'release', version)
function fresh() {
  if (existsSync(destination))
    throw Error('Keep the existing release at ' + destination + '. Choose a new path with --out.')
}
function npm(cwd, ...args) {
  if (!process.env.npm_execpath) throw Error('Run with npm run release:local')
  return execFileSync(
    process.execPath,
    [process.env.npm_execpath, ...args, '--offline', '--ignore-scripts', '--no-audit', '--no-fund'],
    { cwd, encoding: 'utf8' },
  )
}
function pack(where, source) {
  const [record] = JSON.parse(npm(root, 'pack', source, '--json', '--pack-destination', where))
  return record
}
// The start page embeds one live font, drawn by the Tilney foundation.
function specimenFont() {
  const { bytes } = webfont(compileVariable(crossbar('geometric')), 'woff2')
  return (
    '@font-face{font-family:"Tilney Study";src:url(data:font/woff2;base64,' +
    Buffer.from(bytes).toString('base64') +
    ') format("woff2")}\n'
  )
}
function launchpad() {
  const slot = {
    CSS: specimenFont() + read('apps/workshop/start.css'),
    JS: read('apps/workshop/start.js'),
    VERSION: version,
  }
  return branded(read('apps/workshop/index.html').replace(/{{(CSS|JS|VERSION)}}/g, (_, name) => slot[name]))
}

async function build(dir) {
  const kit = join(dir, 'Runery'),
    design = join(kit, 'Design')
  mkdirSync(design, { recursive: true })
  const release = pack(dir, '.')
  if (release.name !== name || release.version !== version) throw Error('Unexpected Runery archive metadata')
  // Ship prebuilt Studio in the offline ZIP so no platform-specific bundler
  // binaries or registry access are required on the recipient's machine.
  const offline = join(dir, 'offline')
  for (const { path } of release.files) {
    mkdirSync(dirname(join(offline, path)), { recursive: true })
    copyFileSync(join(root, path), join(offline, path))
  }
  const manifest = JSON.parse(read('package.json'))
  delete manifest.dependencies.esbuild
  manifest.files.push('dist/Runery.html')
  writeFileSync(join(offline, 'package.json'), JSON.stringify(manifest, null, 2))
  copyFileSync(join(root, 'dist/Runery.html'), join(offline, 'dist/Runery.html'))
  pack(design, offline)
  rmSync(offline, { recursive: true, force: true })
  const local = { [name]: 'file:' + release.filename }
  for (const [dependency, expected] of Object.entries(manifest.dependencies)) {
    const archive = pack(design, './node_modules/' + dependency)
    if (archive.name !== dependency || archive.version !== expected)
      throw Error('Unexpected ' + dependency + ' archive metadata. Run npm ci first.')
    local[dependency] = 'file:' + archive.filename
  }
  const project = {
    name: 'runery-design',
    private: true,
    version,
    type: 'module',
    scripts: {
      check: 'runery check examples/portico.mjs --strict',
      proof: 'runery proof examples/portico.mjs OHIO --strict --set reach=78 --out proof.html',
      diagonal:
        'runery proof examples/neon.mjs NÉON --against examples/neon-before.mjs --strict --out diagonal.html',
      compare:
        'runery explore examples/portico.mjs OHIO --lock stem,hair --proposals choices.json --strict --out trials.json --sheet compare.html',
      web: 'runery font examples/portico.mjs --set reach=78 --strict --out Portico.woff2 --css fonts.css',
    },
    dependencies: local,
  }
  writeFileSync(join(design, 'package.json'), JSON.stringify(project, null, 2) + '\n')
  npm(design, 'install', '--package-lock-only')
  const lock = JSON.parse(readFileSync(join(design, 'package-lock.json'), 'utf8'))
  if (
    Object.keys(lock.packages).length !== Object.keys(local).length + 1 ||
    Object.values(lock.packages).some((item) => item.resolved && !item.resolved.startsWith('file:'))
  )
    throw Error('Unexpected external dependency in release project')
  for (const [source, target] of [
    ['apps/workshop/readme.md', 'README.md'],
    ['apps/workshop/agent.md', 'AGENTS.md'],
    ['requirements.txt', 'requirements.txt'],
  ])
    copyFileSync(join(root, source), join(design, target))
  for (const folder of ['examples', 'docs']) mkdirSync(join(design, folder))
  for (const file of [
    'examples/portico.mjs',
    'examples/neon.mjs',
    'examples/neon-before.mjs',
    'examples/neon-quick.mjs',
    'docs/diagonal.md',
  ])
    copyFileSync(join(root, file), join(design, file))
  copyFileSync(join(root, 'OFL.txt'), join(design, 'OFL.txt'))
  const choices = read('docs/agents.md').split('```json\n')[1].split('\n```')[0]
  JSON.parse(choices)
  writeFileSync(join(design, 'choices.json'), choices + '\n')
  for (const file of ['Runery.html', 'Docs.html', 'LICENSE', 'OFL.txt', 'LICENSING.md', 'PATHKIT-LICENSE.txt'])
    copyFileSync(join(root, file.endsWith('.html') ? 'dist' : '.', file), join(kit, file))
  // Run the installed CLI against the delivered source. The locations in the
  // proof now refer to the copy inside the project.
  npm(design, 'ci')
  execFileSync(
    process.execPath,
    [
      'node_modules/runery-lang/runery.mjs',
      'proof',
      'examples/portico.mjs',
      'OHIO',
      '--strict',
      '--set',
      'reach=78',
      '--out',
      '../Review.html',
    ],
    { cwd: design },
  )
  execFileSync(
    process.execPath,
    [
      'node_modules/runery-lang/runery.mjs',
      'proof',
      'examples/neon.mjs',
      'NÉON',
      '--against',
      'examples/neon-before.mjs',
      '--strict',
      '--out',
      '../Diagonal.html',
    ],
    { cwd: design },
  )
  execFileSync(
    process.execPath,
    [
      'node_modules/runery-lang/runery.mjs',
      'explore',
      'examples/portico.mjs',
      'OHIO',
      '--lock',
      'stem,hair',
      '--proposals',
      'choices.json',
      '--strict',
      '--sheet',
      '../Compare.html',
    ],
    { cwd: design },
  )
  rmSync(join(design, 'node_modules'), { recursive: true, force: true })
  execFileSync(
    process.execPath,
    [join(root, 'runery.mjs'), 'studio', 'annesley', '--out', join(kit, 'Annesley.html')],
    { cwd: root },
  )
  writeFileSync(join(kit, 'Start.html'), launchpad())
  for (const name of ['Runery.html', 'Annesley.html']) {
    const file = join(kit, name)
    const html = readFileSync(file, 'utf8')
    const linked = html.replace(/(<a class="brand" href=")[^"]+(" aria-label="Runery home")/, '$1Start.html$2')
    if (!linked.includes('<a class="brand" href="Start.html"')) throw Error('Missing home link in ' + name)
    writeFileSync(file, linked)
  }
  execFileSync(python, ['-B', join(root, 'scripts/archive.py'), dir, version])
  const files = [release.filename, 'Runery-' + version + '.zip']
  const hashes = files.map(
    (file) =>
      createHash('sha256')
        .update(readFileSync(join(dir, file)))
        .digest('hex') +
      '  ' +
      file,
  )
  writeFileSync(join(dir, 'SHA256SUMS'), hashes.join('\n') + '\n')
  console.log(hashes.join('\n'))
}

fresh()
mkdirSync(dirname(destination), { recursive: true })
const staging = mkdtempSync(join(dirname(destination), '.runery-release-'))
try {
  await build(staging)
  fresh()
  renameSync(staging, destination)
  console.log('Open ' + join(destination, 'Runery', 'Start.html'))
} finally {
  rmSync(staging, { recursive: true, force: true })
}
