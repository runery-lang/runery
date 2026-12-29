// Test what a recipient unzips, in a path with spaces and an empty npm cache.
// The only external prerequisites here are Node, npm and the Python compiler.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { readFileSync, readdirSync, existsSync, mkdtempSync, rmSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { python } from './compiler.mjs'

const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url)))
const source = resolve(process.argv[2] ?? join('release', version))
const downloads = readFileSync(join(source, 'SHA256SUMS'), 'utf8').trim().split('\n')
const expected = ['runery-lang-' + version + '.tgz', 'Runery-' + version + '.zip']
assert.equal(downloads.length, expected.length)
for (const [i, row] of downloads.entries()) {
  const [digest, file] = row.split('  ')
  assert.equal(file, expected[i])
  assert.equal(
    createHash('sha256')
      .update(readFileSync(join(source, file)))
      .digest('hex'),
    digest,
    file,
  )
}
const folder = mkdtempSync(join(tmpdir(), 'Runery offline check '))
const kit = join(folder, 'Runery')
const project = join(kit, 'Design')
const env = {
  ...process.env,
  RUNERY_PYTHON: python,
  npm_config_offline: 'true',
  npm_config_cache: join(folder, 'Empty cache'),
}
delete env.NODE_PATH
const npm = env.npm_execpath
if (!npm) throw Error('Use npm run test:release')
function run(...args) {
  return execFileSync(process.execPath, args, {
    cwd: project,
    env,
    encoding: 'utf8',
    maxBuffer: 16e6,
    timeout: 120000,
  })
}
const read = (path) => readFileSync(join(project, path))
const cli = (...args) => run('node_modules/runery-lang/runery.mjs', ...args)
try {
  execFileSync(
    python,
    [
      '-B',
      '-c',
      `
from pathlib import Path
from sys import argv
from zipfile import ZipFile
import json
import tarfile

root = Path(argv[1])
for file in argv[3:]:
    name = 'Runery'
    with ZipFile(file) as archive:
        assert archive.testzip() is None
        assert len(archive.namelist()) == len(set(archive.namelist()))
        for path in archive.namelist():
            assert path.startswith(name + '/') and '..' not in Path(path).parts and '\\\\' not in path
            assert not {'node_modules','.venv','.DS_Store'}.intersection(Path(path).parts)
        archive.extractall(root)

# The offline package substitutes a prebuilt page for the native bundler.
# Require every other file and manifest field to match the npm distribution.
def contents(path):
    with tarfile.open(path) as package:
        return {entry.name: package.extractfile(entry).read() for entry in package if entry.isfile()}

public = Path(argv[2])
standard = contents(public)
offline = contents(root / 'Runery' / 'Design' / public.name)
manifest = json.loads(standard.pop('package/package.json'))
del manifest['dependencies']['esbuild']
manifest['files'].append('dist/Runery.html')
assert json.loads(offline.pop('package/package.json')) == manifest
page = offline.pop('package/dist/Runery.html')
assert page.replace(b'href="../apps/home/index.html"', b'href="Start.html"') == (root / 'Runery' / 'Runery.html').read_bytes()
assert standard.keys() == offline.keys()
for path in standard:
    assert standard[path] == offline[path], path
`,
      folder,
      ...expected.map((name) => join(source, name)),
    ],
    { env: { ...env, PYTHONOPTIMIZE: '' } },
  )
  for (const name of ['Start', 'Runery', 'Docs', 'Review', 'Diagonal', 'Compare', 'Annesley']) {
    const html = readFileSync(join(kit, name + '.html'), 'utf8')
    if (name === 'Runery' || name === 'Annesley')
      assert.ok(html.includes('<a class="brand" href="Start.html"'), name)
    assert.match(html, /class="runery-logo"/, name)
    assert.match(html, /image\/svg\+xml/, name)
  }
  for (const name of ['README.md', 'AGENTS.md', '../LICENSING.md']) {
    for (const link of read(name)
      .toString()
      .matchAll(/\]\(([^)]+)\)/g)) {
      if (!link[1].includes('://'))
        assert.ok(existsSync(resolve(project, name, '..', link[1])), name + ' ' + link[1])
    }
  }
  run(npm, 'ci', '--offline', '--no-audit', '--no-fund')
  assert.equal(cli('--version').trim(), version)
  assert.equal(JSON.parse(cli('doctor', '--json')).ok, true)
  assert.match(run(npm, 'run', 'check'), /PASS/)
  assert.deepEqual(JSON.parse(cli('brief', 'examples/portico.mjs')).controls.reach.users, ['H'])
  assert.ok(JSON.parse(cli('trace', 'examples/portico.mjs', 'I')).nodes.length > 1)
  run(npm, 'run', 'compare')
  assert.deepEqual(read('compare.html'), read('../Compare.html'))
  const { trials } = JSON.parse(read('trials.json'))
  assert.deepEqual(
    trials.map((t) => t.ok),
    [false, false, true, true],
  )
  assert.deepEqual(trials[2].changed, ['reach'])
  run(npm, 'run', 'proof')
  assert.deepEqual(read('proof.html'), read('../Review.html'))
  run(npm, 'run', 'diagonal')
  assert.deepEqual(read('diagonal.html'), read('../Diagonal.html'))
  run(npm, 'run', 'web')
  assert.equal(read('Portico.woff2').subarray(0, 4).toString(), 'wOF2')
  assert.match(read('fonts.css').toString(), /url\("Portico.woff2"\) format\("woff2"\)/)
  const pick = JSON.parse(
    cli(
      'generate',
      'examples/portico.mjs',
      '--lock',
      'stem,hair',
      '--proposals',
      'choices.json',
      '--out',
      'choice.woff2',
      '--json',
    ),
  )
  assert.equal(pick.selected, 2)
  assert.deepEqual(read('choice.woff2'), read('Portico.woff2'))
  // Draw a foundation and export it using only the unzipped project.
  assert.deepEqual(read('OFL.txt'), read('../OFL.txt'))
  assert.match(readFileSync(join(kit, 'Runery.html'), 'utf8'), /octavo/)
  const names = Object.keys(JSON.parse(cli('foundation', '--schema', '--json')))
  assert.deepEqual(names.sort(), [
    'editorial',
    'geometric',
    'harville',
    'mono',
    'octavo',
    'roman',
    'script',
    'woodhouse',
  ])
  for (const name of [...names, 'oldstyle', 'humanist']) {
    // Mono and Humanist Sans also draw some signs of their own.
    assert.ok(JSON.parse(cli('foundation', 'my-' + name, name, '--json')).drawn >= 72, name)
    cli('family', 'my-' + name, '--out', 'fonts-' + name)
    assert.ok(
      readdirSync(join(project, 'fonts-' + name)).some((file) => file.endsWith('.otf')),
      name,
    )
    cli('font', 'my-' + name, '--out', name + '.woff2', '--css', name + '.css')
    assert.equal(
      read(name + '.woff2')
        .subarray(0, 4)
        .toString(),
      'wOF2',
    )
  }
  console.log(
    'Verified checksums, the download, a cold offline install, the worked brief, identical proof, selected WOFF2 and all eight foundations drawn and exported.',
  )
} finally {
  rmSync(folder, { recursive: true, force: true })
}
