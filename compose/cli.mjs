#!/usr/bin/env node
// A local design can have any set of glyph keys, controls and drawing groups.
// The shared design and its modules are ordinary, trusted JavaScript.
import { dirname, resolve, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { checkOutput, stylesheet } from '../scripts/commands.mjs'
import { project } from './index.mjs'
import { writeFont } from '../scripts/export.mjs'
const help = [
  'Runery  ·  modular type design',
  'runery-compose plan examples/print-room/design.mjs',
  'runery-compose check examples/print-room/design.mjs --group straight',
  'runery-compose check examples/print-room/design.mjs --set reach=74 --pair H O --json',
  'runery-compose build examples/print-room/design.mjs --out PrintRoom.otf',
  'runery-compose build examples/print-room/design.mjs --out PrintRoom.woff2 --css fonts.css',
  'Use --raw to inspect the original curves before any authorized repair.',
  'A partial check loads just that module. A build always checks all groups and the final file.',
].join('\n')
const [verb, name, ...args] = process.argv.slice(2)
const json = args.includes('--json')
async function main() {
  if (!verb || ['--help', '-h', 'help'].includes(verb)) {
    console.log(help)
    return
  }
  if (!name || !['plan', 'check', 'build'].includes(verb)) throw Error(help)
  const file = resolve(name)
  const value = (opt) => {
    const v = args.shift()
    if (!v || v.startsWith('--')) throw Error('Missing value for ' + opt)
    return v
  }
  let lane,
    out,
    css,
    pair,
    raw = false
  const values = Object.create(null)
  while (args.length) {
    const opt = args.shift()
    if (opt === '--group') lane = value(opt)
    else if (opt === '--json') continue
    else if (opt === '--raw') raw = true
    else if (opt === '--css') css = value(opt)
    else if (opt === '--out') out = value(opt)
    else if (opt === '--pair') pair = [value(opt), value(opt)]
    else if (opt === '--set') {
      const text = value(opt)
      for (const part of text.split(',')) {
        const [k, v, ...extra] = part.split('=')
        if (!k || !v?.trim() || extra.length || !Number.isFinite(Number(v)))
          throw Error('Use --set name=number')
        values[k] = Number(v)
      }
    } else throw Error('Unknown option ' + opt)
  }
  if ((verb === 'build') !== !!out || (out && !/\.(otf|woff2?)$/i.test(out)))
    throw Error('Use build with --out name.otf, name.woff2 or name.woff')
  if (css && (!/\.woff2?$/i.test(out) || !/\.css$/i.test(css)))
    throw Error('Use --css file.css with .woff2 or .woff')
  if (css) checkOutput(css)
  if (lane && verb !== 'check') throw Error('Use --group only on check. A build needs every drawing.')
  if (pair && (lane || verb === 'plan')) throw Error('A pair explanation needs a full check or build')
  const { default: design } = await import(pathToFileURL(file))
  if (!design?.groups) throw Error('Export a project definition with groups')
  const groups = Object.fromEntries(Object.entries(design.groups).map(([k, v]) => [k, [...v]]))
  const rig = project({ ...design, groups, ...(raw ? { repair: false } : {}) })
  const lanes = Object.keys(groups)
  for (const k of lanes) if (!/^[a-zA-Z][\w-]*$/.test(k)) throw Error('Use a simple module name for group ' + k)
  if (lane && !Object.hasOwn(groups, lane)) throw Error('Choose ' + lanes.join(', '))
  if (verb === 'plan') {
    if (raw || Object.keys(values).length) throw Error('Use check or build for changes')
    const plan = {
      name: design.name,
      keys: rig.keys,
      groups,
      controls: design.controls ?? {},
      repair: !!design.repair,
    }
    console.log(
      json
        ? JSON.stringify(plan)
        : [
            design.name + ' · ' + rig.keys.length + ' glyphs',
            ...lanes.map((k) => k + '.mjs  ' + groups[k].join(' ')),
            'Controls  ' +
              Object.keys(rig.defaults)
                .map((k) => k + '=' + rig.defaults[k])
                .join('  '),
          ].join('\n'),
    )
    return
  }
  const modules = Object.fromEntries(
    await Promise.all(
      (lane ? [lane] : lanes).map(async (k) => {
        const module = await import(pathToFileURL(join(dirname(file), k + '.mjs')))
        if (typeof module.default !== 'function') throw Error('Export the drawing function from ' + k + '.mjs')
        return [k, module.default]
      }),
    ),
  )
  const result = rig.render(modules, values, { partial: !!lane, unspaced: !!lane })
  const report = result.review()
  const detail = {
    name: design.name,
    ok: report.ok,
    group: lane ?? null,
    controls: result.values,
    summary: report.summary,
    findings: report.findings,
    groups: report.groups,
    repairs: result.repairs,
    unresolved: result.attempts,
    repair: result.repair,
    spacing: result.spacing,
  }
  if (pair) {
    if (!result.explain) throw Error('Enable a spacing method to explain pairs')
    detail.pair = result.explain(...pair)
  }
  if (!report.ok) process.exitCode = 1
  else if (out)
    detail.verified = writeFont(out, result.font, {
      policy: result.policy,
      strict: true,
      opentype: design.opentype ?? {},
    })
  if (detail.verified && css) stylesheet({ css, out }, detail.verified)
  if (json) {
    console.log(JSON.stringify(detail))
    return
  }
  console.log(
    design.name +
      (lane ? ' / ' + lane : '') +
      ' · ' +
      report.summary.glyphs +
      ' glyphs · ' +
      report.summary.pairs +
      ' pair checks · ' +
      result.repairs.length +
      ' repairs',
  )
  const { ms, fixed, unfixed, slowest } = result.repair
  if (fixed + unfixed)
    console.log(
      `Automatic repair: ${ms} ms, fixed ${fixed}, could not fix ${unfixed}` +
        (unfixed
          ? ` (slowest ${slowest
              .filter((r) => !r.accepted)
              .map((r) => r.key)
              .join(' ')}). Correct those drawings, or set repair: false to skip it.`
          : '.'),
    )
  if (report.brief) console.log(report.brief)
  if (detail.pair) console.log(JSON.stringify(detail.pair))
  if (report.ok)
    console.log(
      out
        ? 'Verified and saved ' + out
        : lane
          ? 'Group passed. Check all groups for final spacing.'
          : 'Checks passed.',
    )
}
main().catch((e) => {
  if (json) console.log(JSON.stringify({ ok: false, error: e.message || String(e) }))
  else console.error(e.message || String(e))
  process.exitCode = 2
})
