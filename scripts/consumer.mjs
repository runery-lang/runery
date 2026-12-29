// Black-box release test. The only package under test is the tarball and its
// production dependencies. No parent node_modules or symlink to this checkout.
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, writeFileSync, rmSync, realpathSync, existsSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import { python } from './compiler.mjs'
import { checkLinks } from './check-links.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const dir = mkdtempSync(join(tmpdir(), 'runery-client-'))
const env = { ...process.env, RUNERY_PYTHON: python }
delete env.NODE_PATH
const run = (args, { cwd = dir, status = 0, environment = env } = {}) => {
  const proc = spawnSync(process.execPath, args, {
    cwd,
    env: environment,
    encoding: 'utf8',
    timeout: 180000,
    maxBuffer: 16e6,
  })
  if (proc.error) throw proc.error
  assert.equal(proc.status, status, args.join(' ') + '\n' + proc.stderr + '\n' + proc.stdout.slice(0, 1500))
  return proc.stdout
}
const npm = process.env.npm_execpath
if (!npm) throw Error('Run with npm run test:package')
try {
  const [pack] = JSON.parse(
    run([npm, 'pack', '--json', '--ignore-scripts', '--pack-destination', dir], { cwd: root }),
  )
  assert.ok(pack.size < 1500000, 'Check package contents, compressed bytes ' + pack.size)
  assert.deepEqual(
    pack.files.filter(
      (f) =>
        !/^collection\/(?:repertoire|aubade\/(?:art|capitals|design|figures|lowercase))\.mjs$/.test(f.path) &&
        /^(?:Fonts|output|collection|tests|research|benchmarks?|experiments|node_modules)\//.test(f.path),
    ),
    [],
  )
  for (const name of [
    'LICENSE',
    'LICENSING.md',
    'CONTRIBUTING.md',
    'CHANGELOG.md',
    'scripts/bundle.mjs',
    'apps/studio/foundations.js',
    'Docs.html',
    'PATHKIT-LICENSE.txt',
    'OFL.txt',
    'requirements.txt',
  ])
    assert.ok(
      pack.files.some((f) => f.path === (name.endsWith('.html') ? 'dist/' + name : name)),
      name,
    )
  writeFileSync(
    join(dir, 'package.json'),
    JSON.stringify({ name: 'runery-client', version: '1.0.0', private: true, type: 'module' }),
  )
  run([npm, 'install', '--omit=dev', '--ignore-scripts', '--no-fund', '--no-audit', './' + pack.filename])
  const lib = join(dir, 'node_modules/runery-lang')
  assert.ok(realpathSync(lib).startsWith(realpathSync(dir)))
  const links = checkLinks(
    lib,
    pack.files.map((f) => f.path).filter((file) => file.endsWith('.md') || file === 'llms.txt'),
  )
  assert.ok(links > 50)
  const cli = (...args) => run([join(lib, 'runery.mjs'), ...args])
  if (process.platform !== 'win32')
    assert.equal(realpathSync(join(dir, 'node_modules/.bin/runery')), realpathSync(join(lib, 'runery.mjs')))
  assert.equal(cli('--version').trim(), pack.version)
  const catalog = JSON.parse(cli('--help', '--json'))
  assert.equal(catalog.version, pack.version)
  assert.ok(catalog.commands.proof.options.includes('against'))
  assert.ok(catalog.commands.variable.options.includes('css'))
  assert.match(cli('help', 'brief'), /--schema/)
  // A browser application should be able to draw installed-package ink without
  // polyfills, a Node backend or copying anything out of this repository.
  const { outputFiles } = await build({
    stdin: {
      contents: `
        import {family, rect, svg} from 'runery-lang'
        import {range} from 'runery-lang/draw'
        const face = family('First', { w: range(60, 40, 120) })
        face.letter('I', p => rect(0, 0, p.w, 700))
        face.redraw('I', p => rect(0, 0, p.w, 600), [32, 42])
        if (face.get('I').advance !== 134 || !svg(face, 'I').includes('<path')) throw Error('Unexpected drawing')
      `,
      resolveDir: dir,
    },
    bundle: true,
    platform: 'browser',
    write: false,
  })
  run(['--input-type=module', '-e', outputFiles[0].text])
  const manifest = JSON.parse(readFileSync(join(lib, 'package.json')))
  // Resolve lazy imports as well as the commands exercised below.
  await build({
    absWorkingDir: lib,
    entryPoints: [...new Set(Object.values(manifest.bin)), ...Object.values(manifest.exports).map((e) => e.default)],
    bundle: true,
    platform: 'node',
    format: 'esm',
    packages: 'external',
    outdir: 'out',
    write: false,
  })
  for (const family of ['mono', 'humanist', 'oldstyle'])
    run([join(lib, 'examples/foundations', family, 'embed.mjs'), '--check'])
  const entrypoints = Object.keys(manifest.exports).map((k) => 'runery-lang' + k.slice(1))
  run([
    '--input-type=module',
    '-e',
    `
    import assert from 'node:assert/strict'
    const events=['uncaughtException','unhandledRejection']
    const capture=()=>events.map(k=>process.rawListeners(k))
    const before=capture()
    for(const name of ${JSON.stringify(entrypoints)}) await import(name)
    assert.deepEqual(capture(),before)
    const {family,rect}=await import('runery-lang')
    const {review}=await import('runery-lang/compose')
    assert.equal(review(family('One',{}).letter('I',()=>rect(0,0,72,700))).ok,true)
  `,
  ])
  const foundationControls = JSON.parse(cli('foundation', '--schema', '--json'))
  assert.deepEqual(foundationControls.geometric.aForm.choices, ['single', 'double'])
  assert.equal(foundationControls.roman.stem.default, 94)
  assert.equal(foundationControls.woodhouse.smile.default, 20)
  assert.equal(JSON.parse(cli('foundation', 'sample-woodhouse', 'Woodhouse', '--json')).drawn, 120)
  for (const name of ['geometric', 'editorial', 'roman']) {
    const result = JSON.parse(cli('foundation', join(dir, 'sample-' + name), name, '--json'))
    assert.equal(result.drawn, 72)
  }
  // Init hands out no letters, and never replaces anyone's work.
  for (const target of ['myfont', 'type.mjs']) {
    assert.equal(JSON.parse(cli('init', target, '--json')).letters, 0)
    run([join(lib, 'runery.mjs'), 'init', target], { status: 2 })
  }
  assert.deepEqual(JSON.parse(cli('info', 'type.mjs')).keys, [])
  // The path most people take, from the installed package.
  assert.match(cli('show', 'myfont', '--no-open'), /Live view/)
  assert.ok(existsSync(join(dir, 'myfont/view.html')))
  assert.match(cli('sheet', 'myfont'), /PASS/)
  // The guides use the packaged examples in place.
  for (const [name, source] of [
    ['type', 'examples/portico'],
    ['opentype', 'examples/opentype'],
    ['variable', 'examples/variable'],
  ])
    writeFileSync(
      join(dir, name + '.mjs'),
      `export { default } from './node_modules/runery-lang/${source}.mjs'\n`,
    )
  // Complete a foundation's 72 letters in JavaScript, as the Latin guide does.
  const editable = JSON.parse(cli('studio', 'type.mjs', '--schema', '--json'))
  assert.deepEqual(editable.users.reach, ['H'])
  assert.equal(editable.controls.reach.label, 'Serif reach')
  const latin = (weight) =>
    writeFileSync(
      join(dir, 'latin.mjs'),
      `import { foundation } from 'runery-lang/foundation'
import { letters } from 'runery-lang/letters'
import { completeLatin } from 'runery-lang/latin'

const { font: core } = letters(await foundation('geometric', { weight: ${weight} }), { cache: false })
const theme = { cap: 700, x: 500, stem: ${weight}, hair: ${Math.round(weight * 0.92)}, slant: 0, mark: 'round', word: 236 }
const { font, policy } = completeLatin(core, theme)
export default { font, policy, word: 'Café' }
`,
    )
  latin(86)
  assert.equal(JSON.parse(cli('doctor', '--json')).ok, true)
  const copy = JSON.parse(cli('studio', 'Local Studio', '--json'))
  for (const page of ['Runery.html', 'Docs.html']) {
    assert.ok(copy.files.includes(page))
    const built = readFileSync(join(root, 'dist', page), 'utf8')
    const expected =
      page === 'Runery.html'
        ? built.replace('href="../apps/home/index.html"', 'href="' + manifest.homepage + '"')
        : built
    if (page === 'Runery.html') assert.ok(expected.includes('href="' + manifest.homepage + '"'))
    assert.ok(
      readFileSync(join(dir, 'Local Studio', page)).equals(Buffer.from(expected)),
      page + ' differs from the built page',
    )
  }
  run([join(lib, 'runery.mjs'), 'studio', 'Local Studio'], { status: 2 })
  assert.match(cli('agent'), /Runery/)
  assert.match(cli('docs', 'pen'), /Pen/)
  assert.match(cli('docs', 'Family.part'), /part/)
  assert.equal(JSON.parse(cli('docs', 'designBrief', '--json')).entries[0].entry, 'runery-lang/agent')
  assert.deepEqual(JSON.parse(cli('brief', 'type.mjs')).groups.straight, ['H', 'I'])
  for (const name of ['latin', 'opentype', 'variable']) {
    const verb = name === 'variable' ? 'compatibility' : 'check'
    assert.equal(JSON.parse(cli(verb, name + '.mjs', '--strict', '--json')).ok, true, name)
  }
  // A shared edit. The ogonek must stay attached to a heavier stem.
  latin(100)
  assert.equal(JSON.parse(cli('check', 'latin.mjs', '--strict', '--json')).ok, true)
  cli('look', 'latin.mjs', 'San Sebastián', '“Café” 0123 aą', '--out', 'latin.png')
  assert.equal(readFileSync(join(dir, 'latin.png')).subarray(1, 4).toString(), 'PNG')
  const proof = JSON.parse(
    cli('proof', 'type.mjs', 'OHIO', '--set', 'reach=73', '--strict', '--out', 'type.html', '--json'),
  )
  assert.equal(proof.ok, true)
  assert.match(readFileSync(join(dir, 'type.html'), 'utf8'), /runery-proof/)
  writeFileSync(join(dir, 'choices.json'), JSON.stringify([{ stem: 500 }, { reach: 74 }]))
  const selection = JSON.parse(
    cli(
      'generate',
      'type.mjs',
      '--proposals',
      'choices.json',
      '--out',
      'choice.woff2',
      '--css',
      'choice.css',
      '--report',
      'choice.json',
      '--json',
    ),
  )
  assert.equal(selection.selected, 1)
  cli('font', 'type.mjs', '--preset', 'choice.json', '--out', 'replay.woff2')
  assert.deepEqual(readFileSync(join(dir, 'choice.woff2')), readFileSync(join(dir, 'replay.woff2')))
  const controls = JSON.parse(cli('brief', 'type.mjs', '--schema', '--lock', 'stem')).items.properties
  assert.equal(controls.stem.const, 86)
  assert.deepEqual(JSON.parse(cli('shape', 'opentype.mjs', 'office', '--out', 'office.svg', '--json')).glyphs, [
    'o',
    'f_f_i',
    'c',
    'e',
  ])
  assert.match(readFileSync(join(dir, 'office.svg'), 'utf8'), /data-glyph="f_f_i"/)
  const neon = join(lib, 'examples/neon.mjs'),
    initial = join(lib, 'examples/neon-before.mjs')
  assert.deepEqual(
    JSON.parse(cli('diff', neon, '--against', initial)).glyphs.map((g) => g.key),
    ['N'],
  )
  assert.equal(
    JSON.parse(cli('proof', neon, 'NÉON', '--against', initial, '--strict', '--json', '--out', 'diagonal.html'))
      .ok,
    true,
  )
  const report = JSON.parse(cli('check', 'type.mjs', '--strict', '--json'))
  assert.equal(report.ok, true)
  assert.equal(report.summary.glyphs, 3)
  assert.equal(JSON.parse(cli('trace', 'type.mjs', 'I')).nodes[0].owner, 'straight')
  assert.deepEqual(
    JSON.parse(cli('diff', 'type.mjs', '--set', 'reach=73')).glyphs.map((g) => g.key),
    ['H'],
  )
  assert.match(
    run([join(lib, 'runery.mjs'), 'svg', 'type.mjs'], {
      environment: { ...env, RUNERY_PYTHON: '/not-installed' },
    }),
    /<path/,
  )
  cli('font', 'type.mjs', '--out', 'type.otf', '--strict')
  cli('font', 'type.mjs', '--out', 'type.woff2', '--css', 'type.css', '--strict')
  cli('variable', 'variable.mjs', '--out', 'variable.woff2', '--css', 'variable.css')
  assert.match(readFileSync(join(dir, 'variable.css'), 'utf8'), /font-weight: \d+ \d+/)
  assert.match(readFileSync(join(dir, 'type.css'), 'utf8'), /url\("type.woff2"\)/)
  cli('ufo', 'type.mjs', '--out', 'type.ufo', '--strict')
  assert.ok(existsSync(join(dir, 'type.ufo/metainfo.plist')))
  assert.equal(
    JSON.parse(
      run([join(lib, 'compose/cli.mjs'), 'check', join(lib, 'examples/print-room/design.mjs'), '--json']),
    ).ok,
    true,
  )
  const sourceBlock = (file, lang = 'js', idx = 0) => {
    const raw = readFileSync(join(lib, file), 'utf8')
    const blocks = Array.from(raw.matchAll(/\x60{3}(\w+)\r?\n([\s\S]*?)\r?\n\x60{3}/g))
    const snippet = blocks.filter((m) => m[1] === lang)[idx]?.[2]
    assert.ok(snippet, file + ' example ' + idx)
    return snippet
  }
  const example = (target, file, idx = 0) => {
    writeFileSync(join(dir, target), sourceBlock(file, 'js', idx))
    return run([target])
  }
  example('frame.mjs', 'README.md')
  assert.match(cli('svg', 'frame.mjs', 'HI'), /^<svg /)
  example('paper.mjs', 'docs/author.md')
  cli('check', 'paper.mjs', '--strict', '--set', 'weight=120')
  example('publish.mjs', 'docs/web.md')
  assert.match(readFileSync(join(dir, 'fonts.css'), 'utf8'), /Portico.woff"/)
  example('post.mjs', 'docs/variable.md')
  example('position.mjs', 'docs/variable.md', 1)
  assert.ok(existsSync(join(dir, 'Post.woff2')))
  example('anchor.mjs', 'docs/opentype.md', 2)
  cli('ufo', 'type.mjs', '--set', 'reach=78', '--strict', '--out', 'Portico.ufo')
  example('edited.mjs', 'docs/ufo.md')
  cli('font', 'edited.mjs', '--strict', '--out', 'Edited.otf')
  assert.match(example('propose.mjs', 'docs/agents.md'), /ink_area/)
  writeFileSync(join(dir, 'sample.json'), sourceBlock('docs/agents.md', 'json'))
  const trials = JSON.parse(
    cli(
      'explore',
      'type.mjs',
      'OHIO',
      '--lock',
      'stem,hair',
      '--proposals',
      'sample.json',
      '--strict',
      '--sheet',
      'compare.html',
    ),
  )
  assert.deepEqual(
    trials.accepted.map((p) => p.values.reach),
    [78, 70],
  )
  assert.match(readFileSync(join(dir, 'compare.html'), 'utf8'), /runery-sheet\/1/)
  const demo = JSON.parse(
    cli(
      'explore',
      'type.mjs',
      'OHIO',
      '--lock',
      'stem,hair,bowl',
      '--count',
      '3',
      '--amount',
      '1',
      '--seed',
      '1735',
      '--sheet',
      'demo.html',
    ),
  )
  assert.deepEqual(
    demo.accepted.map((p) => p.values.reach),
    [78, 68, 74],
  )
  const delta = JSON.parse(cli('diff', 'type.mjs', '--set', 'reach=78'))
  const changed = delta.glyphs[0].advance
  assert.equal(changed.after - changed.before, 32)
  const compose = join(lib, 'compose/cli.mjs')
  run([
    compose,
    'build',
    join(lib, 'examples/print-room/design.mjs'),
    '--out',
    'PrintRoom.woff2',
    '--css',
    'room.css',
  ])
  assert.match(readFileSync(join(dir, 'room.css'), 'utf8'), /PrintRoom.woff2/)
  const fixtures = ['usage.mts', 'public-usage.mts', 'opentype-usage.mts', 'variable-usage.mts']
  const available = fixtures.filter((file) => existsSync(join(root, 'tests', file)))
  for (const file of available) writeFileSync(join(dir, file), readFileSync(join(root, 'tests', file)))
  run([
    resolve(root, 'node_modules/typescript/bin/tsc'),
    '--noEmit',
    '--strict',
    '--target',
    'ES2022',
    '--module',
    'NodeNext',
    ...available,
  ])
  console.log(
    'Verified ' +
      pack.filename +
      ' in an empty project · ' +
      pack.entryCount +
      ' files · ' +
      pack.size +
      ' bytes · ' +
      entrypoints.length +
      ' public entries',
  )
} finally {
  rmSync(dir, { recursive: true, force: true })
}
