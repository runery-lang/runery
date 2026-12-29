import { commands, flags } from './help.mjs'
// Read the declarations npm consumers get, not private implementation names.
import { transformSync } from 'esbuild'
import { minifyStyle } from './browser-bundle.mjs'
import { branded } from './brand.mjs'
import ts from 'typescript'
import assert from 'node:assert/strict'
import { tmpdir } from 'node:os'
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs'
import { resolve } from 'node:path'
import { sections } from '../apps/reference/topics.mjs'
import { examples, illustrations } from '../apps/reference/examples.mjs'

const read = (file) => readFileSync(file, 'utf8')
const pkg = JSON.parse(read('package.json'))
const entries = Object.entries(pkg.exports).filter(([name]) => name !== './draw')
const project = ts.createProgram(
  entries.map(([, p]) => resolve(p.types)),
  {
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.NodeNext,
    strict: true,
    noEmit: true,
  },
)
const checker = project.getTypeChecker()
const all = new Map(),
  types = []
const clean = (text) =>
  text
    .replace(/\/\*\*[\s\S]*?\*\//g, '')
    .replace(/^export (?:declare )?/, '')
    .replace(/import\(["'][^"']+["']\)\./g, '')
    .replace(/\| undefined/g, '| undefined')
    .replace(/\n\s*\n/g, '\n')
    .replace(/^( +)/gm, (s) => ' '.repeat(s.length / 2))
    .trim()
const signature = (node) => {
  if (ts.isClassDeclaration(node))
    return (
      'class ' +
      node.name.text +
      (node.typeParameters ? '<' + node.typeParameters.map((x) => x.getText()).join(', ') + '>' : '')
    )
  return clean(node.getText())
}
const runtime = new Set()
for (const [path, definition] of entries) {
  const entry = 'runery-lang' + path.slice(1)
  const source = project.getSourceFile(resolve(definition.types))
  const m = await import(entry)
  const names = new Set(Object.keys(m))
  const declarations = new Set()
  for (const sym of checker.getExportsOfModule(checker.getSymbolAtLocation(source))) {
    const name = sym.name
    const original = sym.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(sym) : sym
    const nodes = original.getDeclarations()
    if (!nodes) continue
    const declaration = nodes[0]
    const summary = ts.displayPartsToString(original.getDocumentationComment(checker))
    const info = { name, entry, summary, signature: nodes.map(signature).join('\n') }
    if (original.flags & ts.SymbolFlags.Value) {
      declarations.add(name)
      if (ts.isClassDeclaration(declaration)) {
        for (const member of declaration.members) {
          if (!member.name || ts.isPrivateIdentifier(member.name)) continue
          const qualified = name + '.' + member.name.getText()
          const prev = all.get(qualified)
          all.set(qualified, { entry, signature: (prev ? prev.signature + '\n' : '') + signature(member) })
        }
      }
      if (!all.has(name)) {
        if (name !== original.name) info.signature = info.signature.replace(original.name, name)
        all.set(name, info)
      }
      runtime.add(name)
    } else if (!types.some((row) => row.name === name)) {
      types.push({
        ...info,
        category: 'TypeScript',
        kind: 'type',
        summary: summary || 'Type definition in ' + entry + '.',
      })
    }
  }
  assert.deepEqual(declarations, names, entry + ' runtime and declarations disagree')
}
for (const [name, signature] of Object.entries({
  'Part.with': "part.with(patch, options?: { scope?: 'tree' | 'self' })",
  'Part.replace': 'part.replace((p, args) => Shape | Glyph | number)',
}))
  all.set(name, { entry: 'runery-lang', signature })
const rows = []
for (const [category, collection] of Object.entries(sections))
  for (const [name, summary] of Object.entries(collection)) {
    const info = all.get(name)
    if (!info) throw Error('Missing reference declaration: ' + name)
    rows.push({
      name,
      category,
      entry: info.entry,
      kind: name.includes('.') ? 'member' : 'value',
      summary,
      signature: info.signature,
      example: examples[name],
    })
    runtime.delete(name)
  }
assert.equal(runtime.size, 0, 'Add descriptions for ' + [...runtime])
rows.push(...types.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0)))
// Execute the trusted examples in an isolated directory. Examples that create
// fonts or UFOs can use the same relative paths shown to readers.
const previews = {},
  here = process.cwd()
const scratch = mkdtempSync(resolve(tmpdir(), 'runery-reference-'))
const library = JSON.stringify(import.meta.resolve('runery-lang'))
const helpers = `
import * as __draw from ${library}
const __ink = shape => __draw.svg(__draw.family('Example').letter('X',()=>shape,0),'X')
export const lines=[]
const console={log(...args){lines.push(args.map(x=>typeof x==='string'?x:JSON.stringify(x,null,2)).join(' '))}}`
for (const key of Object.keys(examples))
  assert.ok(
    rows.some((row) => row.name === key),
    'Unknown example ' + key,
  )
try {
  process.chdir(scratch)
  for (const code of new Set(Object.values(examples))) {
    const source = code.replace(
      /from '(runery-lang[^']*)'/g,
      (_, name) => 'from ' + JSON.stringify(import.meta.resolve(name)),
    )
    const [illustration, caption] = illustrations.get(code) ?? ['null']
    const body = helpers + '\n' + source + '\nexport const image=' + illustration
    try {
      const { lines, image } = await import(
        'data:text/javascript;base64,' + Buffer.from(body).toString('base64')
      )
      const output = lines.join('\n')
      assert.ok(output && !output.includes(scratch) && !output.includes(here), 'Show portable example output')
      for (const row of rows)
        if (row.example === code) {
          row.output = output
          if (image) {
            assert.match(image, /^<svg /)
            previews[row.name] = { image, caption }
          }
        }
    } catch (err) {
      throw Error('Example for ' + rows.find((row) => row.example === code).name + ' failed. ' + err.message)
    }
  }
} finally {
  process.chdir(here)
  rmSync(scratch, { recursive: true, force: true })
}
// Keep browser and terminal docs aligned with the CLI parser.
const apiCount = rows.length - types.length
for (const [name, command] of Object.entries(commands)) {
  const usage = ('runery ' + name + ' ' + command.usage).trim()
  const options = command.options.map(option => {
    const [argument, description] = flags[option]
    return '--' + option + (argument ? ' ' + argument : '') + '  ' + description
  })
  rows.push({
    name: 'runery ' + name,
    category: 'Command line',
    kind: 'Command',
    entry: 'Runery CLI',
    summary: command.summary,
    signature: [usage, '', ...options].join('\n'),
    example: command.examples.length ? 'runery ' + command.examples[0] : undefined,
  })
}
const data = JSON.stringify(rows)
writeFileSync('dist/reference.json', data + '\n')
const template = branded(read('apps/reference/index.html')).replace('/*__IMAGES__*/', () =>
  JSON.stringify(previews).replaceAll('<', '\\u003c'),
)
writeFileSync(
  'dist/Docs.html',
  template
    .replace(/<style>([\s\S]*?)<\/style>/, (_, css) => '<style>' + minifyStyle(css) + '</style>')
    .replace(/<script>([\s\S]*?)<\/script>/g, (tag, code) => {
      if (code.includes('/*__INDEX__*/')) return tag
      const js = transformSync(code, { minify: true, target: 'es2022' }).code
      return '<script>' + js.replaceAll('</script', '<\\/script') + '</script>'
    })
    .replace('/*__INDEX__*/', () => data.replaceAll('<', '\\u003c'))
    .replace('/*__VERSION__*/', pkg.version),
)
console.log(
  'Indexed ' +
    apiCount +
    ' operations and members, ' +
    types.length +
    ' types and ' + Object.keys(commands).length + ' commands. Ran ' +
    new Set(Object.values(examples)).size +
    ' examples.',
)
