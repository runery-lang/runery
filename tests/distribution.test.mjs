import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { readFileSync, readdirSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { checkLinks } from '../scripts/check-links.mjs'
import { branded } from '../scripts/brand.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8')
test('public documentation connects to real guides and headings', () => {
  const docs = ['README.md', 'LICENSING.md', 'llms.txt', 'CONTRIBUTING.md', 'CHANGELOG.md']
  for (const dir of ['docs', 'compose'])
    for (const name of readdirSync(root + dir)) if (name.endsWith('.md')) docs.push(dir + '/' + name)
  assert.ok(checkLinks(root, docs) > 100)
})

for (const family of ['mono', 'humanist', 'oldstyle']) {
  test(family + ' embeds the current editable drawings', async () => {
    const { embedded } = await import('../examples/foundations/' + family + '/embed.mjs')
    assert.equal(read('compose/' + family + '-source.mjs'), embedded())
  })
}

test('standalone pages use the same two-tone Runery artwork and favicon', () => {
  const logo = branded('<!-- runery-logo -->')
  const icon = branded('<!-- runery-icon -->')
  assert.match(logo, /fill="#ff0000"/i)
  assert.match(logo, /aria-label="Runery"/)
  for (const file of [
    'Runery.html',
    'Docs.html',
  ]) {
    const html = read('dist/' + file)
    assert.ok(html.includes(logo), file + ' lockup')
    assert.ok(html.includes(icon), file + ' icon')
  }
})

test('package and lock file agree about runtime requirements and license', () => {
  const pkg = JSON.parse(read('package.json'))
  const root = JSON.parse(read('package-lock.json')).packages['']
  for (const key of ['name', 'version', 'license', 'engines', 'dependencies', 'devDependencies', 'bin'])
    assert.deepEqual(pkg[key], root[key], key)
  assert.equal(read('PATHKIT-LICENSE.txt'), read('node_modules/pathkit-wasm/LICENSE'))
})

test('npm leaves local proofs and research out of the archive', (t) => {
  const cwd = mkdtempSync(join(tmpdir(), 'runery-pack-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  const samples = [
    'examples/foundations/mono/test.otf',
    'examples/foundations/humanist/specimen.html',
    'examples/assets/research.zip',
    'scripts/export-notes.md',
    'apps/proof-page/notes.txt',
  ]
  const control = 'examples/foundations/mono/0-metrics.letters'
  // npm 10 runs prepare even for pack --ignore-scripts. This fixture tests
  // the real file list without a compiler or sources. test:package builds the full project.
  const manifest = JSON.parse(read('package.json'))
  delete manifest.scripts
  writeFileSync(join(cwd, 'package.json'), JSON.stringify(manifest))
  for (const file of [...samples, control]) {
    mkdirSync(dirname(join(cwd, file)), { recursive: true })
    writeFileSync(join(cwd, file), '')
  }
  const args = ['pack', '--ignore-scripts', '--offline', '--dry-run', '--json', '--cache', join(cwd, 'cache')]
  const npm = process.env.npm_execpath
  const [pack] = JSON.parse(npm ? execFileSync(process.execPath, [npm, ...args], { cwd }) : execFileSync('npm', args, { cwd }))
  const paths = pack.files.map((file) => file.path)
  assert.ok(paths.includes(control))
  assert.deepEqual(samples.filter((path) => paths.includes(path)), [])
})
