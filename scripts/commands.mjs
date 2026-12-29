import { foundationId } from '../compose/foundation-names.mjs'
import {
  statSync,
  accessSync,
  mkdtempSync,
  rmSync,
  renameSync,
  copyFileSync,
  writeFileSync,
  constants,
  existsSync,
  mkdirSync,
  readFileSync,
} from 'node:fs'
import { spawnSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'
import { resolve, relative, sep, dirname } from 'node:path'
import { fontFace } from './web.mjs'
import { python, atomicWrite } from './compiler.mjs'

const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
export { version }

function builtAsset(file) {
  const url = new URL('../dist/' + file, import.meta.url)
  if (!existsSync(url))
    throw Error('Missing dist/' + file + '. Run npm run build in a checkout or reinstall the Runery package.')
  return url
}

const blankSettings = `# Settings for the whole font. Remove the first # on a line to use it.
# There are no letters here. Draw your own with: npx runery draw
# thick 100
# thin 40
`
const blankProgram = `// A blank design. It has no letters until you draw them.
// 1000 units to the em. The baseline is 0 and y goes up.
import { family } from 'runery-lang'

const font = family('Untitled', {})

// font.letter(key, (p) => yourShape, bearing)

export default { font }
`
const emit = (json, data, message) => console.log(json ? JSON.stringify(data) : message)
// All writes use a temporary file in the destination directory. Check any
// secondary destinations before compiling or replacing the primary artifact.
export function checkOutput(path) {
  if (!path) return
  const dir = dirname(resolve(path))
  if (!existsSync(dir) || !statSync(dir).isDirectory()) throw Error('Create the output directory first: ' + dir)
  accessSync(dir, constants.W_OK)
  if (existsSync(path) && !statSync(path).isFile()) throw Error('Expected a file destination: ' + path)
}

export function stylesheet(options, report) {
  if (!options.css) return
  const path = relative(dirname(resolve(options.css)), resolve(options.out))
  const url = path.split(sep).map(encodeURIComponent).join('/')
  report.web.css = fontFace(report.web, url)
  atomicWrite(options.css, report.web.css)
}
// Proof the compiled font in the shaper. The source SVG and the portable
// side-by-side proof intentionally use unshaped design keys.
export async function shapeRun(options, design, variable = false) {
  const {
    out,
    json,
    strict,
    features,
    at,
    language,
    script,
    direction,
    pos: [, , text],
  } = options
  const { compile, proofSVG, shape } = await import('./opentype.mjs')
  if (variable && (options.preset || options.fair || Object.keys(options.patch).length))
    throw Error('Use --at for variable coordinates. Presets, --fair and --set apply to static programs.')
  if (!variable && at) throw Error('Use --at for a variable design. Edit static controls with --set.')
  checkOutput(out)
  const built = variable
    ? (await import('./variable.mjs')).compileVariable(strict ? { ...design, strict: true } : design)
    : compile(design.font, { policy: design.policy, opentype: design.opentype, strict })
  const choices = Object.fromEntries(
    Object.entries({ features, variations: at, language, script, direction }).filter(
      ([, v]) => v !== undefined,
    ),
  )
  const svg = out && /\.svg$/i.test(out)
  const run = !svg || json ? shape(built, text, choices) : undefined
  if (out) atomicWrite(out, (svg ? proofSVG(built, text, choices) : JSON.stringify(run, null, 2)) + '\n')
  if (!out || json) console.log(JSON.stringify(run, null, 2))
  else console.log('Shaped ' + JSON.stringify(text) + ' · ' + out)
}

export async function command(options) {
  const {
    pos: [cmd, name, ...rest],
    json,
    out,
  } = options
  if (
    options.css &&
    (!['font', 'variable', 'generate'].includes(cmd) || !/\.woff2?$/i.test(out) || !/\.css$/i.test(options.css))
  )
    throw Error('Use --css file.css with a .woff2 or .woff output')
  if (cmd === 'scout') {
    if (rest.length) throw Error('Use scout [folder]')
    const { planFrom, structure } = await import('../compose/scout.mjs')
    const { letters } = await import('../compose/letters.mjs')
    const d = name ? letters(name) : null
    if (d?.errors.length) throw Error(d.errors.join('\n'))
    const plan = planFrom(d),
      issues = d ? structure(d) : []
    const message = issues.length
      ? issues.map((q) => q.key + ' ' + q.rule + ' ' + q.detail)
      : [
          'Optional reuse estimates for conventional Latin forms. Ignore links that conflict with the brief.',
          ...plan.candidates
            .slice(0, 5)
            .map((q) => q.key + ' ' + q.feature + ' · ' + q.priority + ' expected uses per token'),
          ...(plan.derive ? [plan.derive + ' (combine with existing derive keys)'] : []),
          ...plan.unknown,
        ]
    emit(json, { ...plan, issues }, message.join('\n') || 'No more parent suggestions')
    if (issues.length) process.exitCode = 1
    return true
  }
  if (['craft', 'audit', 'pack'].includes(cmd)) {
    const { craftCommand } = await import('./craft.mjs')
    await craftCommand(options)
    return true
  }
  if (cmd === 'shape') {
    if (rest.length !== 1 || !rest[0]) throw Error('Supply a design and one quoted sample for shape')
    if (out && !/\.(svg|json)$/i.test(out)) throw Error('Use --out proof.svg or --out run.json with shape')
  }
  checkOutput(options.css)
  checkOutput(options.report)
  if (!['studio', 'init', 'doctor', 'variable', 'compatibility', 'docs', 'agent'].includes(cmd)) return false
  if (rest.length && !(cmd === 'agent' && name === 'alphabet')) throw Error('Unexpected argument ' + rest[0])
  if (cmd === 'studio') {
    const editing =
      options.schema ||
      options.serve ||
      out ||
      options.preset ||
      options.axes ||
      options['no-open'] ||
      Object.keys(options.patch).length
    if (!name && editing) throw Error('Choose a design to edit.')
    if (
      name &&
      (editing ||
        existsSync(name) ||
        /\.(m?js|letters|runery\.json|otf|ttf|woff2?)$/i.test(name) ||
        Object.hasOwn((await import('../compose/foundation.mjs')).registry, foundationId(name)))
    ) {
      const { studio } = await import('./studio.mjs')
      await studio(name, options)
      return true
    }
    const destination = name ?? 'runery-studio'
    const folder = resolve(destination)
    if (existsSync(folder)) throw Error(destination + ' already exists. Choose a new folder for the studio.')
    const temp = mkdtempSync(resolve(dirname(folder), '.runery-studio-'))
    const files = ['Runery.html', 'Docs.html', 'LICENSE', 'OFL.txt', 'PATHKIT-LICENSE.txt']
    try {
      for (const file of files) {
        if (file === 'Runery.html') {
          const { studioPage } = await import('./studio.mjs')
          writeFileSync(resolve(temp, file), await studioPage(resolve(destination, file)), { flag: 'wx' })
          continue
        }
        const source = file.endsWith('.html') ? builtAsset(file) : new URL('../' + file, import.meta.url)
        copyFileSync(source, resolve(temp, file), constants.COPYFILE_EXCL)
      }
      if (existsSync(folder)) throw Error(destination + ' already exists. Choose a fresh destination.')
      renameSync(temp, folder)
    } finally {
      rmSync(temp, { recursive: true, force: true })
    }
    emit(
      json,
      { ok: true, destination, files },
      'Open ' + destination + '/Runery.html to begin. Docs.html is beside it.',
    )
    return true
  }
  if (cmd === 'agent') {
    if (name === 'alphabet') {
      if (rest.length > 1) throw Error('Use runery agent alphabet [folder]')
      const guide = readFileSync(new URL('../docs/alphabet.md', import.meta.url), 'utf8')
      const { stages, nextBatch } = await import('./alphabet-roadmap.mjs')
      const batches = stages(guide)
      const result = rest.length ? nextBatch(rest[0], batches) : { guide, batches }
      emit(json, { version, ...result }, result.guide)
      if (result.blocked) process.exitCode = 1
      return true
    }
    const guides = {
      quality: 'serif-review',
      full: options.scratch ? 'scratch' : 'start',
      parts: 'drawing-parts',
    }
    const construction = name && !Object.hasOwn(guides, name)
    const file = !name ? 'drawing-card' : construction ? 'drawing-parts' : guides[name]
    let guide = readFileSync(new URL('../docs/' + file + '.md', import.meta.url), 'utf8')
    if (construction) {
      const line = guide
        .split('\n')
        .find(
          (row) =>
            row.startsWith('| `' + name + '(') ||
            row.startsWith('- `' + name + '(') ||
            row.startsWith('- `' + name + ' '),
        )
      if (!line) throw Error('Unknown construction. Use runery agent parts')
      guide = line.startsWith('- ') ? line.slice(2) : line.slice(2, -2).replace('` | ', '`  ')
    }
    const { signatures } = await import('../compose/part-options.mjs')
    const schema =
      name === 'parts' ? signatures : Object.hasOwn(signatures, name) ? signatures[name] : undefined
    emit(json, { version, guide, signatures: schema }, guide)
    return true
  }
  if (cmd === 'docs') {
    const library = JSON.parse(readFileSync(builtAsset('reference.json'), 'utf8'))
    const q = name?.toLowerCase()
    // Prefer an exact spelling, then broaden the query only when no entry matches.
    let results = library
    if (q) {
      for (const matches of [
        (row) => row.name === name,
        (row) => row.name.toLowerCase() === q,
        (row) => row.name.toLowerCase().split('.').at(-1) === q,
        (row) => row.name.toLowerCase().startsWith(q),
        (row) => (row.name + ' ' + row.summary + ' ' + row.category).toLowerCase().includes(q),
      ]) {
        results = library.filter(matches)
        if (results.length) break
      }
    }
    if (!results.length) throw Error('No Docs entry for ' + name + '. Try runery docs without a name.')
    const compact = !name || results.length > 12
    const entries = compact ? results.map(({ name, entry, category }) => ({ name, entry, category })) : results
    emit(
      json,
      { version, entries },
      entries
        .map((row) =>
          compact
            ? row.name + '  ·  ' + row.entry
            : [row.name + '  ·  ' + row.entry, row.summary, row.signature, row.example]
                .filter(Boolean)
                .join('\n'),
        )
        .join(compact ? '\n' : '\n\n'),
    )
    return true
  }
  if (cmd === 'init') {
    // Always blank. Runery supplies no letter to start from.
    const target = name ?? 'myfont',
      program = target.endsWith('.mjs'),
      path = JSON.stringify(target)
    if (existsSync(target)) throw Error(target + ' already exists. Choose another name.')
    if (program) writeFileSync(target, blankProgram, { flag: 'wx' })
    else {
      mkdirSync(target)
      writeFileSync(resolve(target, 'settings.letters'), blankSettings, { flag: 'wx' })
    }
    const next = program
      ? [
          'npx runery docs Family.letter',
          'npx runery look ' + path + ' --out look.png',
          'npx runery check ' + path + ' --strict',
        ]
      : ['npx runery agent', 'npx runery show ' + path, 'npx runery draw ' + path + ' keys']
    emit(
      json,
      { ok: true, file: target, kind: program ? 'program' : 'letters', letters: 0, next },
      ['Created ' + target + '. It has no letters yet: every shape is yours.', ...next].join('\n  '),
    )
    return true
  }
  if (cmd === 'doctor') {
    if (name) throw Error('doctor takes no design argument')
    const geometry = await import('./runtime.mjs')
      .then(() => ({ ok: true }))
      .catch((err) => ({ ok: false, error: err.message }))
    const packages = readFileSync(new URL('../requirements.txt', import.meta.url), 'utf8')
      .trim()
      .split(/\r?\n/)
      .map((line) => line.split('=='))
    const probe = spawnSync(
      python,
      [
        '-c',
        `import json,sys,fontTools,pathops,uharfbuzz,brotli
from importlib.metadata import version
print(json.dumps(dict(python=sys.version.split()[0],packages={pkg:version(pkg) for pkg in sys.argv[1:]})))`,
        ...packages.map(([pkg]) => pkg),
      ],
      { encoding: 'utf8', timeout: 10000 },
    )
    const compiler = { ok: false, executable: python }
    try {
      if (probe.status !== 0) throw Error(probe.error?.message ?? probe.stderr.trim().split('\n').pop())
      Object.assign(compiler, JSON.parse(probe.stdout.trim().split('\n').pop()))
      compiler.ok = packages.every(([pkg, v]) => compiler.packages[pkg] === v)
      if (!compiler.ok) compiler.error = 'Compiler dependency versions differ from the tested set'
    } catch (e) {
      compiler.error = e.message
    }
    if (!compiler.ok)
      compiler.setup = [
        'python3 -m venv .venv',
        '.venv/bin/python -m pip install ' + packages.map((p) => p.join('==')).join(' '),
      ]
    const ok = geometry.ok && compiler.ok
    emit(
      json,
      { ok, version, node: process.versions.node, geometry, compiler },
      [
        'Runery ' + version + ' · Node ' + process.versions.node,
        'Vector checks  ' + (geometry.ok ? 'ready' : geometry.error),
        'Font export    ' + (compiler.ok ? 'ready · Python ' + compiler.python : compiler.error),
        ...(compiler.ok
          ? []
          : [
              'The compiler is optional for drawing and SVG. For a local Python environment on macOS/Linux:',
              ...compiler.setup,
              'On Windows use .venv\\Scripts\\python.exe, or set RUNERY_PYTHON.',
            ]),
      ].join('\n'),
    )
    if (!ok) process.exitCode = 1
    return true
  }
  if (!name || !/\.m?js$/i.test(name)) throw Error('Supply a variable design module')
  if (cmd === 'variable' && !out) throw Error('Choose the variable font output with --out')
  const { default: original } = await import(pathToFileURL(resolve(name)))
  if (original?.strict !== undefined && typeof original.strict !== 'boolean')
    throw Error('Expected a boolean for strict')
  const design = options.strict ? { ...original, strict: true } : original
  const { writeVariable, inspectVariable } = await import('./variable.mjs')
  if (cmd === 'variable') {
    const verification = writeVariable(out, design)
    stylesheet(options, verification)
    emit(json, { ok: true, verification }, 'Verified ' + out)
  } else {
    const result = inspectVariable(design)
    emit(json, result, result.ok ? 'Compatibility checks passed' : JSON.stringify(result.findings, null, 2))
    if (!result.ok) process.exitCode = 1
  }
  return true
}
