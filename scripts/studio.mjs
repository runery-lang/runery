import { foundationId, foundationNames } from '../compose/foundation-names.mjs'
import { execFileSync } from 'node:child_process'
import { python } from './compiler.mjs'
import { createServer } from 'node:http'
import { randomBytes, createHash } from 'node:crypto'
import { existsSync, statSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve, relative, extname } from 'node:path'
import { pathToFileURL, fileURLToPath } from 'node:url'
import { read } from '../compose/sources.mjs'
import { controlActive } from '../compose/foundation-controls.mjs'
import { directions } from '../compose/directions.mjs'
import { registry } from '../compose/foundation.mjs'
import { projectFormat as format } from '../compose/studio-model.mjs'
import { studioModel } from '../compose/studio.mjs'
import { openView, wordFor } from './view.mjs'
import { axis } from './variable-plan.mjs'

const foundation = (name) => Object.hasOwn(registry, name) && !existsSync(name)
const builtin = foundation
const readText = (path) => readFileSync(path, 'utf8')
const asset = (path) => readText(new URL('../apps/studio/' + path, import.meta.url))
const json = (data) => JSON.stringify(data).replaceAll('<', '\\u003c')
const hash = (text) => createHash('sha256').update(text).digest('hex')

function project(name) {
  if (!name.endsWith('.runery.json')) return { source: existsSync(name) ? name : foundationId(name) }
  const saved = JSON.parse(readText(name))
  if (saved.format !== format || typeof saved.source !== 'string') throw Error('Invalid Studio project')
  return { ...saved, source: builtin(saved.source) ? saved.source : resolve(dirname(name), saved.source) }
}

function snapshot(source) {
  if (foundation(source))
    return {
      revision: source,
      input: { text: 'foundation ' + source + '\n', name: foundationNames[source] ?? 'Old Style Serif' },
    }
  if (/\.m?js$/i.test(source)) return { revision: hash(readText(source)) }
  if (!source.endsWith('.letters') && !statSync(source).isDirectory())
    throw Error('Use a design or a folder of letters.')
  const { text, name } = read(source)
  return { revision: hash(text), input: { text, name } }
}
async function open(source, snap) {
  if (snap.input) return studioModel(snap.input)
  const module = await import(pathToFileURL(resolve(source)).href + '?studio=' + snap.revision)
  return studioModel(module.default ?? module)
}
export async function loadProject(name, patch = {}) {
  const saved = project(name)
  const model = await open(saved.source, snapshot(saved.source))
  return model.design({ ...saved, values: { ...saved.values, ...patch } })
}

export function variableDesign(model, state, mapping) {
  const fields = mapping.split(',').map((pair) => {
    const [key, tag, ...rest] = pair.split('=')
    const spec = Object.hasOwn(model.schema, key) && model.schema[key]
    if (!spec || spec.choices || !tag || rest.length)
      throw Error('Map a continuous control to an axis, for example stem=wght')
    return [key, axis(tag, spec.min, state.values[key], spec.max, { name: spec.label })]
  })
  if (new Set(fields.map(([k]) => k)).size !== fields.length) throw Error('Map each control once.')
  const at = (location) =>
    model.design({
      ...state,
      values: {
        ...state.values,
        ...Object.fromEntries(fields.map(([key, a]) => [key, location[a.tag]])),
      },
    })
  return {
    axes: fields.map(([, a]) => a),
    draw: (loc) => at(loc).font,
    policy: (loc) => at(loc).policy ?? {},
    strict: true,
    opentype: model.design(state).opentype,
  }
}

// Installed packages build from the shipped sources. Offline kits include the page.
let cached
export async function studioPage(output) {
  const url = new URL('../dist/Runery.html', import.meta.url)
  cached ??= existsSync(url) ? readText(url) : (await import('./bundle.mjs')).buildStudio()
  const html = await cached
  const home = fileURLToPath(new URL('../apps/home/index.html', import.meta.url))
  const root = fileURLToPath(new URL('../', import.meta.url))
  // Only link to local assets within the checkout. Portable files must not expose local paths.
  if (existsSync(home) && !output) return html
  const href =
    existsSync(home) && resolve(output).startsWith(root)
      ? relative(dirname(resolve(output)), home)
          .split('\\')
          .join('/')
      : JSON.parse(readText(new URL('../package.json', import.meta.url))).homepage
  return html.replace('href="../apps/home/index.html"', 'href="' + href + '"')
}
async function page(config, worker = '', output) {
  let html = await studioPage(output)
  const marker = '<script id="project-data" type="application/json">null</script>'
  if (!html.includes(marker)) throw Error('Rebuild Studio with npm run build before opening a project.')
  if (!worker) html = html.replace("connect-src 'none'", "connect-src 'self'")
  return html.replace(marker, () => marker.replace('null', () => json({ config, worker })))
}

async function portable(source, snap) {
  const { bundle } = await import('./browser-bundle.mjs').catch(() => {
    throw Error('Install esbuild in your project to bundle an offline Studio specimen.')
  })
  const binary = readFileSync(new URL(import.meta.resolve('pathkit-wasm/bin/pathkit.wasm'))).toString('base64')
  const kit = readText(new URL(import.meta.resolve('pathkit-wasm/bin/pathkit.js')))
  const entry = snap.input
    ? 'const input = ' + json(snap.input)
    : 'import * as mod from ' + json(resolve(source)) + ';const input=mod.default ?? mod'
  const code = await bundle(null, {
    stdin: {
      contents: entry + '\n' + asset('editor-worker.js'),
      resolveDir: fileURLToPath(new URL('../', import.meta.url)),
    },
    define: { WASM: json(binary) },
    alias: {
      'runery-lang/variable': './apps/studio/axis.js',
      'runery-lang/draw': './compose/draw.mjs',
      'runery-lang/letters': './compose/letters.mjs',
      'runery-lang/foundation': './compose/foundation.mjs',
      'runery-lang/compose': './compose/index.mjs',
      'runery-lang': './compose/draw.mjs',
    },
  })
  return '/*' + readText(new URL(import.meta.resolve('pathkit-wasm/LICENSE'))) + '*/\n' + kit + '\n' + code
}

async function serve(port, config, model, source) {
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw Error('Use a port from 0 to 65535.')
  const token = randomBytes(24).toString('hex')
  const server = createServer(async (req, res) => {
    const host = '127.0.0.1:' + server.address().port
    const send = (status, body, type = 'application/json') => {
      res.writeHead(status, {
        'Content-Type': type + '; charset=utf-8',
        'Cache-Control': 'no-store',
        'Referrer-Policy': 'no-referrer',
        'X-Frame-Options': 'DENY',
      })
      res.end(type === 'application/json' ? JSON.stringify(body) : body)
    }
    try {
      if (req.headers.host !== host || (req.headers.origin && req.headers.origin !== 'http://' + host))
        return send(403, {})
      // Only serve the public homepage assets alongside a live project.
      if (req.method === 'GET') {
        const path = req.url.split('?')[0]
        if (
          /^\/(?:apps\/home\/(?:index\.html|(?:gallery\/)?[\w-]+\.(?:js|css|svg|woff2|webp|png))|brand\/runery-(?:icon|two-tone)\.svg)$/.test(
            path,
          )
        ) {
          const file = new URL('..' + path, import.meta.url)
          if (!existsSync(file)) return send(404, {})
          const types = {
            html: 'text/html',
            js: 'text/javascript',
            css: 'text/css',
            woff2: 'font/woff2',
            svg: 'image/svg+xml',
            webp: 'image/webp',
            png: 'image/png',
          }
          return send(200, readFileSync(file), types[path.split('.').pop()])
        }
        if (path === '/dist/Docs.html')
          return send(200, readText(new URL('../dist/Docs.html', import.meta.url)), 'text/html')
        if (path === '/dist/Runery.html') return send(200, await page(config), 'text/html')
      }
      if (req.method === 'GET' && ['/Runery.html', '/Docs.html'].includes(req.url))
        return send(
          200,
          req.url === '/Runery.html'
            ? await studioPage()
            : readText(new URL('../dist' + req.url, import.meta.url)),
          'text/html',
        )
      if (req.method === 'GET' && req.url === '/' + token) return send(200, await page(config), 'text/html')
      if (
        config.readOnly ||
        req.method !== 'POST' ||
        req.url !== '/' + token ||
        req.headers['content-type'] !== 'application/json'
      )
        return send(404, {})
      let body = ''
      req.setEncoding('utf8')
      for await (const chunk of req) {
        body += chunk
        if (body.length > 1e6) throw Error('Studio request too large')
      }
      const { action, state, revision, word } = JSON.parse(body)
      const snap = snapshot(source)
      if (action === 'sync') {
        if (snap.revision !== config.revision) {
          const next = await open(source, snap)
          const initial = next.preview({})
          model = next
          Object.assign(config, {
            revision: snap.revision,
            schema: model.schema,
            initial,
            state: { values: model.defaults, pins: {} },
          })
        }
        return send(200, revision === config.revision ? {} : config)
      }
      if (revision !== snap.revision || revision !== config.revision)
        throw Error('Source changed. Wait for Studio to reload.')
      if (action === 'draft') return send(200, model.draft(state, word))
      if (action === 'preview') return send(200, model.preview(state))
      throw Error('Unknown Studio request')
    } catch (e) {
      send(400, { error: e.message })
    }
  })
  await new Promise((ok, fail) => server.once('error', fail).listen(port, '127.0.0.1', ok))
  return 'http://127.0.0.1:' + server.address().port + '/' + token
}

export async function studio(name, options) {
  if (options.schema && (options.out || options.axes || options.serve))
    throw Error('Use --schema without --out, --axes or --serve.')
  if (options.serve && options.out) throw Error('Choose a live session or a file output.')
  if (/\.(otf|ttf|woff2?)$/i.test(name)) {
    if (options.schema || options.axes || options.preset || Object.keys(options.patch).length)
      throw Error('Compiled fonts are read-only. Open the source project to edit parameters.')
    const initial = JSON.parse(
      execFileSync(python, ['-B', fileURLToPath(new URL('./import-font.py', import.meta.url)), resolve(name)], {
        encoding: 'utf8',
        maxBuffer: 128 * 1024 * 1024,
      }),
    )
    const config = {
      initial,
      readOnly: true,
      source: name,
      schema: {},
      cuts: {},
      state: { values: {}, pins: {} },
      word: [...'Folio'].every((k) => Object.hasOwn(initial.glyphs, k))
        ? 'Folio'
        : Object.keys(initial.glyphs)
            .filter((k) => [...k].length === 1)
            .slice(0, 5)
            .join(''),
    }
    if (options.out) {
      if (extname(options.out) !== '.html') throw Error('Choose a new .html specimen.')
      writeFileSync(options.out, await page(config, '', options.out), { flag: 'wx' })
      console.log(options.json ? JSON.stringify({ file: options.out }) : options.out)
    } else {
      const url = await serve(Number(options.serve ?? 0), config)
      console.log(options.json ? JSON.stringify({ url }) : url)
      if (!options['no-open']) openView(url)
    }
    return
  }
  const saved = project(name)
  const { source } = saved
  const snap = snapshot(source)
  const model = await open(source, snap)
  const preset = options.preset ? JSON.parse(readText(options.preset)) : saved
  const state = { values: { ...model.defaults, ...preset.values, ...options.patch }, pins: preset.pins ?? {} }
  const initial = model.preview(state)
  const cuts = foundation(source) ? Object.fromEntries(directions[source]) : {}
  const config = {
    format,
    source: builtin(source) ? source : relative(process.cwd(), resolve(source)),
    storageName: foundation(source) ? source[0].toUpperCase() + source.slice(1) : undefined,
    revision: snap.revision,
    schema: model.schema,
    cuts,
    state,
    initial,
    word: [...'Folio'].every((k) => Object.hasOwn(initial.glyphs, k))
      ? 'Folio'
      : initial.word || wordFor(Object.keys(initial.glyphs)).split(' ')[0],
  }
  const emit = (data) =>
    console.log(options.json ? JSON.stringify(data) : (data.url ?? data.file ?? JSON.stringify(data, null, 2)))
  if (options.schema) {
    const users = initial.users ?? {}
    const notes = [],
      inactive = []
    for (const [key, spec] of Object.entries(model.schema)) {
      if (!controlActive(spec, state.values)) {
        inactive.push(key)
        continue
      }
      if (!initial.users) {
        const touched = new Set()
        for (const value of spec.choices ?? [spec.min, spec.max]) {
          if (value === state.values[key]) continue
          try {
            const sample = model.preview({ ...state, values: { ...state.values, [key]: value } })
            for (const [k, g] of Object.entries(sample.glyphs))
              if (JSON.stringify(initial.glyphs[k]) !== JSON.stringify(g)) touched.add(k)
            if (sample.findings.length) notes.push({ key, value, findings: sample.findings })
          } catch (e) {
            notes.push({ key, value, error: e.message })
          }
        }
        users[key] = [...touched]
      }
      if (!users[key].length)
        notes.push({ key, detail: 'No glyph change observed. Check links, conditions and spacing.' })
    }
    if (snap.input) {
      const repeated = new Map()
      for (const line of snap.input.text.split('\n').filter((l) => /^\S+:/.test(l)))
        for (const n of new Set(line.match(/(?<![$\w.])-?\d{2,}(?:\.\d+)?\b/g) ?? []))
          repeated.set(n, (repeated.get(n) ?? 0) + 1)
      for (const [n, count] of repeated)
        if (count >= 3)
          notes.push({
            value: Number(n),
            count,
            detail: 'Repeated literal. Consider a linked measurement if intentional.',
          })
    }
    return emit({
      name: initial.name,
      controls: model.schema,
      users,
      notes,
      inactive,
      findings: initial.findings,
    })
  }
  if (options.axes) {
    if (!/\.(otf|woff2?)$/i.test(options.out ?? '') || existsSync(options.out))
      throw Error('Choose a new .otf, .woff or .woff2 output.')
    const { writeVariable } = await import('./variable.mjs')
    writeVariable(options.out, variableDesign(model, state, options.axes))
    return emit({ file: options.out })
  }
  if (options.out) {
    if (initial.findings.length)
      throw Error('Fix findings before sharing a specimen: ' + JSON.stringify(initial.findings))
    if (extname(options.out) !== '.html') throw Error('Choose a new .html specimen.')
    writeFileSync(options.out, await page(config, await portable(source, snap), options.out), { flag: 'wx' })
    return emit({ file: options.out })
  }
  const url = await serve(Number(options.serve ?? 0), config, model, source)
  emit({ url })
  if (!options['no-open']) openView(url)
}
