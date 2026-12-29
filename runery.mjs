#!/usr/bin/env node
import { existsSync, readFileSync, statSync } from 'node:fs'
import { resolve, extname } from 'node:path'
import { pathToFileURL } from 'node:url'
import {
  checkpoint,
  changes,
  Family,
  reviewer,
  svg,
  snapshot,
  variations,
  suggest,
  fairing,
  restore,
} from './dist/index.js'

import { atomicWrite } from './scripts/compiler.mjs'
import { brief } from './dist/validation.js'
import { lettersCommand, causes, causeLines, choose, wanted } from './scripts/letters.mjs'
import { letters } from './compose/letters.mjs'
import { foundationId, foundationNames } from './compose/foundation-names.mjs'
import { command, version, stylesheet, shapeRun, checkOutput } from './scripts/commands.mjs'
import { origins, location, errorsFirst, diagnosticGroups, groupSummary } from './scripts/diagnostics.mjs'

import { flags, commands, showHelp } from './scripts/help.mjs'

function args(tokens) {
  const out = { patch: {}, pos: [] }
  for (let i = 0; i < tokens.length; i++) {
    const k = tokens[i]
    if (k === '--') {
      out.pos.push(...tokens.slice(i + 1))
      break
    }
    if (k === '-h') {
      out.help = true
      continue
    }
    if (!k.startsWith('--')) {
      out.pos.push(k)
      continue
    }
    const name = k.slice(2)
    if (!Object.hasOwn(flags, name))
      throw Error('Unknown option ' + k + '. Use runery --help to list commands.')
    if (flags[name][0] === null) {
      out[name] = true
      continue
    }
    const v = tokens[++i]
    if (!v || v.startsWith('--')) throw Error('Expected a value after ' + k)
    if (name !== 'set' && name !== 'features' && name !== 'at') {
      out[name] = v
      continue
    }
    const assignments = name === 'set' ? out.patch : (out[name] ??= {})
    for (const pair of v.split(',')) {
      const [key, raw, ...rest] = pair.split('=')
      const value = Number(raw)
      const numeric = Number.isFinite(value)
      const malformed = !raw?.trim() || rest.length
      if (name === 'set') {
        const choice = ['foundation', 'studio'].includes(out.pos[0]) && !numeric
        if (malformed || key === '__proto__' || (!choice && (!key || !numeric)))
          throw Error('Use --set control=number, for example --set reach=60')
        assignments[key] = choice ? raw : value
        continue
      }
      if (malformed || !numeric || !/^[A-Za-z][A-Za-z0-9]{3}$/.test(key))
        throw Error('Use ' + (name === 'at' ? '--at wght=640,wdth=96' : '--features liga=0,ss01=1'))
      if (name === 'features' && (!Number.isInteger(value) || value < 0 || value > 65535))
        throw Error('Use a feature value from 0 to 65535')
      if (Object.hasOwn(assignments, key)) throw Error('Repeated ' + key + ' for ' + k)
      assignments[key] = value
    }
  }
  return out
}
const drawn = (name) => /\.letters$/i.test(name) || (existsSync(name) && statSync(name).isDirectory())
async function load(name, cmd, options = {}) {
  const { style, latin: full } = options
  const plain = style || full || wanted(options) !== undefined
  if (name.endsWith('.runery.json')) {
    const { loadProject } = await import('./scripts/studio.mjs')
    const design = await loadProject(name,options.patch)
    options.patch = {}
    return design
  }
  const id = foundationId(name)
  const foundation = Object.hasOwn(foundationNames, id) && !existsSync(name)
  if (foundation || drawn(name)) {
    const values = options.patch
    options.patch = {}
    let drawing
    if (foundation) {
      const { program } = await import('./compose/foundation.mjs')
      drawing = letters(program({ name: id, values }), { style, name: foundationNames[id] })
    } else drawing = letters(name, { style, values })
    const kit = choose(drawing, options)
    if (kit.undrawn?.length) kit.errors.push('Still to draw for this: ' + kit.undrawn.join(' '))
    // A missing letter is no reason to hide the others, but it never ships.
    if (kit.errors.length && !['check', 'look'].includes(cmd))
      throw Error('Fix these first\n' + kit.errors.join('\n'))
    if (cmd === 'look') for (const e of kit.errors) console.error(e)
    return kit
  }
  if (plain) throw Error('Use --style, --latin, --chars and --text with a folder of letters')
  if (!/\.m?js$/i.test(name))
    throw Error(
      'Unknown design ' +
        name +
        '. Try ' +
        Object.values(foundationNames).join(' or ') +
        ' or a trusted .mjs file, or a folder of .letters files',
    )
  const module = await import(pathToFileURL(resolve(name)).href)
  const def = module.default ?? module
  if (Array.isArray(def?.axes) && typeof def.draw === 'function') {
    if (cmd === 'shape' || cmd === 'look') return { variable: def }
    throw Error('This is a variable design. Use compatibility, variable, look or shape with --at.')
  }
  const kit = def instanceof Family ? { font: def } : def
  if (!(kit.font instanceof Family)) throw Error('Export a Runery Family or an object with a font property')
  return kit
}
async function applyPreset(font, path) {
  if (!path) return
  const preset = JSON.parse(readFileSync(path, 'utf8'))
  if (preset?.finish !== undefined) {
    const { ops } = await import('./scripts/runtime.mjs')
    return restore(font, preset, ops)
  }
  font.load(preset)
}

function lockedControls({ patch, lock }) {
  return [...new Set([...Object.keys(patch), ...(lock?.split(',') ?? [])])]
}

function overlaps(path, ...others) {
  return path && others.some((other) => other && resolve(path) === resolve(other))
}

async function main() {
  const tokens = process.argv.slice(2)
  if (
    ['--version', '-v'].includes(tokens[0]) &&
    (tokens.length === 1 || (tokens.length === 2 && tokens[1] === '--json'))
  )
    return console.log(tokens.length === 1 ? version : JSON.stringify({ version }))
  const opts = args(tokens)
  const [cmd, name = 'Tilney', key, ...extra] = opts.pos
  if (opts.help || !cmd || cmd === 'help') {
    return showHelp(version, Object.values(foundationNames), cmd === 'help' ? opts.pos[1] : cmd, opts.json)
  }
  if (!Object.hasOwn(commands, cmd)) throw Error('Unknown command ' + cmd + '. Use --help for examples')
  for (const key of Object.keys(opts)) {
    if (key === 'pos' || (key === 'patch' && !Object.keys(opts.patch).length)) continue
    const flag = key === 'patch' ? 'set' : key
    if (!commands[cmd].options.includes(flag)) {
      const uses =
        flag === 'against'
          ? ['proof', 'diff']
          : Object.keys(commands)
              .filter((name) => commands[name].options.includes(flag))
              .sort()
      const hint =
        uses.length <= 3 ? 'Use --' + flag + ' with ' + uses.join(' or ') : 'See runery ' + cmd + ' --help'
      throw Error('Unexpected --' + flag + ' for ' + cmd + '. ' + hint)
    }
  }
  if (cmd === 'smooth-joins') {
    if (opts.pos.length !== 2 || !name.endsWith('.letters')) throw Error('Use runery smooth-joins file.letters')
    const { smoothJoins } = await import('./compose/smooth-joins.mjs')
    const result = smoothJoins(readFileSync(name,'utf8'))
    return process.stdout.write(opts.json ? JSON.stringify(result) + '\n' : result.source)
  }
  if (cmd === 'fmt') {
    if (opts.pos.length !== 2 || !name.endsWith('.letters')) throw Error('Use runery fmt file.letters')
    const { formatLetters } = await import('./compose/language.mjs')
    const { readFileSync } = await import('node:fs')
    const formatted = formatLetters(readFileSync(name,'utf8'))
    return process.stdout.write(opts.json ? JSON.stringify({formatted}) + '\n' : formatted)
  }
  if (await lettersCommand(opts)) return
  if (await command(opts)) return
  if (opts.sheet) {
    if (!/\.html$/i.test(opts.sheet)) throw Error('Use --sheet choices.html with explore')
    if (overlaps(opts.sheet, opts.proposals, opts.preset, opts.out))
      throw Error('Keep the sheet separate from the inputs and report')
    checkOutput(opts.sheet)
    checkOutput(opts.out)
  }
  if (cmd === 'check' && key !== undefined) throw Error('check evaluates a complete family. Omit sample text')
  if (
    key !== undefined &&
    !opts.sheet &&
    !['users', 'trace', 'explain', 'proof', 'svg', 'shape', 'look'].includes(cmd)
  )
    throw Error('Unexpected argument ' + key + '. See runery ' + cmd + ' --help')
  if (extra.length && cmd !== 'look') throw Error('Put sample text in quotes')
  if (opts.report && (cmd !== 'generate' || extname(opts.report).toLowerCase() !== '.json'))
    throw Error('Use --report name.json with generate')
  if (['font', 'generate'].includes(cmd) && !opts.out) throw Error('Choose an output file with --out name.otf')
  if (cmd === 'proof' && !opts.out) throw Error('Choose an output file with --out proof.html')
  if (cmd === 'look' && !opts.out) throw Error('Choose an output file with --out look.png')
  if (cmd === 'ufo' && !opts.out) throw Error('Choose an output directory with --out name.ufo')
  if (opts.proposals && (opts.count || opts.amount || opts.seed))
    throw Error('Use --proposals alone, without count, amount or seed')
  if (overlaps(opts.proposals, opts.out, opts.report))
    throw Error('Keep the proposals file separate from the output and report')
  if (opts.strict && opts.fast) throw Error('A strict review needs full checks. Omit --fast.')
  if (opts.fast && opts.fair) throw Error('A handle repair requires full checks. Omit --fast.')
  if (overlaps(opts.preset, opts.out, opts.report))
    throw Error('Keep the preset separate from the output and report')
  if (opts.out && cmd !== 'shape') {
    const format = extname(opts.out).toLowerCase()
    const allowed = {
      proof: ['.html'],
      look: ['.png'],
      ufo: ['.ufo'],
      svg: ['.svg'],
      font: ['.otf', '.woff2', '.woff'],
      generate: ['.otf', '.woff2', '.woff'],
      check: [opts.json ? '.json' : '.txt'],
    }[cmd] ?? ['.json']
    if (!allowed.includes(format)) throw Error('Choose a filename ending in ' + allowed.join(' or '))
  }
  if (['explain', 'trace', 'users'].includes(cmd) && key === undefined)
    throw Error('Specify a ' + (cmd === 'users' ? 'part or control name' : 'glyph key') + ' after the design')
  if (cmd === 'brief' && opts.lock && !opts.schema) throw Error('Use --lock with brief --schema')
  let against
  if (opts.against) {
    // Capture first. A second program can import and redraw the same instance.
    const earlier = await load(opts.against, cmd, opts)
    await applyPreset(earlier.font, opts.preset)
    if (cmd === 'diff') against = checkpoint(earlier.font)
    else {
      const { captureDesign } = await import('./scripts/specimen-page.mjs')
      against = captureDesign(earlier, opts.strict)
    }
  }
  const look = cmd === 'look' ? await import('./scripts/look.mjs') : null
  if (look) checkOutput(opts.out)
  const loaded = await load(name, cmd, opts)
  const design = look ? look.source(loaded, opts) : loaded
  if (cmd === 'shape' && design.variable && !design.font) return shapeRun(opts, design.variable, true)
  const { font: f, word, policy = {}, opentype = {} } = design
  brief(policy)
  if (opts.fast && policy.strict) throw Error('The design requests strict review. Omit --fast.')
  const strict = opts.strict ?? policy.strict ?? false
  let pass = await applyPreset(f, opts.preset)
  if (!['suggest', 'diff', 'proof'].includes(cmd)) f.set(opts.patch)
  if (opts.fair && !pass) {
    const { ops } = await import('./scripts/runtime.mjs')
    pass = fairing(ops, { limit: 8, budget: 140 })
    f.finish(pass)
  }
  const edits = () =>
    pass
      ? Object.fromEntries(f.keys.map((k) => [k, pass.describe(f.get(k))]).filter(([, v]) => v?.changes.length))
      : undefined
  const output = (v) => {
    const text = (typeof v === 'string' ? v : JSON.stringify(v, null, 2)) + '\n'
    if (opts.out) atomicWrite(opts.out, text)
    else process.stdout.write(text)
  }
  if (look) {
    const { png, ...report } = look.render(f, opts.pos.slice(2), word, opts.size)
    atomicWrite(opts.out, png)
    if (opts.json)
      console.log(JSON.stringify({ ok: true, file: opts.out, family: f.name, at: design.at, ...report }))
    else console.log('Saved ' + opts.out + ' · ' + report.width + ' × ' + report.height + ' px')
    return
  }
  if (cmd === 'shape') return shapeRun(opts, { font: f, policy, opentype })
  if (cmd === 'brief') {
    const { designBrief, proposalSchema } = await import('./scripts/agent.mjs')
    return output(opts.schema ? proposalSchema(f, { locked: lockedControls(opts) }) : designBrief(f))
  }
  if (cmd === 'proof') {
    const { specimenPage } = await import('./scripts/specimen-page.mjs')
    const { html, ...report } = specimenPage(f, {
      word: key ?? word,
      policy,
      strict: opts.strict,
      patch: opts.patch,
      against,
    })
    atomicWrite(opts.out, html)
    if (opts.json) console.log(JSON.stringify({ ...report, file: opts.out }))
    else {
      console.log('Saved ' + opts.out + (report.reviewOk ? '' : ' · checks blocked'))
      if (!report.sampleComplete)
        console.error(
          'Missing sample keys: ' +
            JSON.stringify(report.missingKeys) +
            (strict ? ' · strict proof blocked' : ''),
        )
    }
    if (!report.ok) process.exitCode = 1
    return
  }
  if (cmd === 'trace') return output(f.trace(key))
  if (cmd === 'diff') {
    if (against) return output(against.compare(f.set(opts.patch)))
    if (!Object.keys(opts.patch).length)
      throw Error('Supply at least one --set control=value or --against module.mjs to compare')
    return output(changes(f, opts.patch))
  }
  if (cmd === 'ufo') {
    const { writeUFO } = await import('./scripts/ufo.mjs')
    const result = writeUFO(opts.out, f, { policy, strict: opts.strict, opentype })
    console.log(opts.json ? JSON.stringify(result) : 'Verified ' + opts.out + ' · ' + result.glyphs + ' glyphs')
    return
  }
  if (cmd === 'suggest') {
    const { ops } = await import('./scripts/runtime.mjs')
    const result = suggest(f, opts.patch, { ...policy, ops, strict: true }, { locked: opts.lock?.split(',') })
    if (!result.preset) {
      console.error(JSON.stringify(result))
      process.exitCode = 1
      return
    }
    if (opts.out) atomicWrite(opts.out, JSON.stringify(result.preset, null, 2) + '\n')
    console.log(JSON.stringify(result, null, 2))
    return
  }
  if (cmd === 'generate' || cmd === 'explore') {
    const { checkLocks, selectFont, trialsFor } = await import('./scripts/generate.mjs')
    const locked = lockedControls(opts)
    checkLocks(f.controls, locked)
    const draw = {
      seed: Number(opts.seed ?? 1),
      amount: Number(opts.amount ?? 0.45),
      count: Number(opts.count ?? 12),
    }
    const candidates = opts.proposals
      ? JSON.parse(readFileSync(opts.proposals, 'utf8'))
      : variations(f, {
          ...draw,
          only: Object.keys(f.controls).filter((k) => !locked.includes(k)),
        })
    const batch = opts.proposals ? { mode: 'proposals', count: candidates?.length } : draw
    if (cmd === 'generate') {
      const report = {
        ...selectFont(f, policy, candidates, opts.out, {
          opentype,
          locked,
          describe: pass ? edits : undefined,
        }),
        draw: batch,
        base: f.preset(),
      }
      if (report.ok) stylesheet(opts, report.verification)
      if (opts.report) atomicWrite(opts.report, JSON.stringify(report, null, 2) + '\n')
      if (opts.json) console.log(JSON.stringify(report))
      else if (report.ok) {
        console.log(
          'Verified ' +
            opts.out +
            ' · candidate ' +
            (report.selected + 1) +
            ' of ' +
            batch.count +
            ' · ' +
            report.verification.glyphs +
            ' glyphs · ' +
            report.verification.warnings.length +
            ' warnings',
        )
        console.log(
          'Locked ' + (locked.join(', ') || 'none') + ' · changed ' + (report.changed.join(', ') || 'none'),
        )
        if (opts.report) console.log('Replay with --preset ' + opts.report)
      } else {
        const cause = report.trials.find((t) => t.error || t.findings?.length)
        const detail = cause?.error ?? cause?.findings?.map((h) => h.key + ' ' + h.rule).join(', ')
        console.error('No passing candidate. The output font is unchanged. ' + (detail ?? ''))
      }
      if (!report.ok) process.exitCode = 1
      return
    }
    const sheet = opts.sheet ? (await import('./scripts/sheet.mjs')).createSheet(f, key ?? word) : null
    const reviewStrict = opts.strict ?? policy.strict ?? true
    const r = trialsFor(f, policy, candidates, {
      locked,
      strict: reviewStrict,
      onAccepted: sheet?.record,
      describe: pass ? edits : undefined,
    })
    if (sheet) atomicWrite(opts.sheet, sheet.finish(r, reviewStrict))
    output({
      ...r,
      ...(sheet ? { sheet: opts.sheet } : {}),
      draw: batch,
      base: f.preset(),
      trials: r.trials.map(({ proposal, ...record }) => ({ ...record, patch: proposal })),
    })
    if (!r.ok) process.exitCode = 1
    return
  }
  if (cmd === 'users') return output(f.users(key, opts.kind))
  if (cmd === 'explain') return output(f.explain(key))
  if (cmd === 'info') return output({ family: f.name, keys: f.keys, controls: f.controls, values: f.values })
  if (cmd === 'preset') return output(f.preset())
  if (cmd === 'snapshot') return output(snapshot(f))
  if (cmd === 'svg') {
    let review
    if (strict) {
      const { ops } = await import('./scripts/runtime.mjs')
      const { pitchPolicy } = await import('./scripts/export.mjs')
      const {
        ok,
        findings: all,
        summary,
      } = reviewer(pitchPolicy({ ...policy, ops, strict: true }, opentype, f))(f)
      const findings = errorsFirst(all)
      review = { ok, findings, summary, sources: origins(f, findings) }
      if (!ok) {
        if (opts.json) console.log(JSON.stringify(review))
        else
          console.error(
            'SVG blocked by strict review. ' +
              findings
                .slice(0, 5)
                .map((h) => h.key + ' ' + h.rule)
                .join(', ') +
              '. Use proof for an interactive report.',
          )
        process.exitCode = 1
        return
      }
    }
    const image = svg(f, key ?? word ?? f.keys, { fill: '#000', metrics: 'otf' })
    if (opts.out || !opts.json) output(image)
    if (opts.json)
      console.log(JSON.stringify({ ok: true, ...review, ...(opts.out ? { file: opts.out } : { svg: image }) }))
    return
  }
  if (cmd === 'check') {
    const { ops } = await import('./scripts/runtime.mjs')
    const { pitchPolicy } = await import('./scripts/export.mjs')
    const evaluate = reviewer(
      pitchPolicy(
        {
          ...policy,
          ops,
          strict,
          notes: opts.notes ?? policy.notes,
          deep: !opts.fast,
          ...(opts.fast ? { separated: false, connections: undefined } : {}),
        },
        opentype,
        f,
      ),
    )
    const report = evaluate(f)
    const findings = errorsFirst(report.findings)
    const { errors, warnings, pairs, connected, glyphs } = report.summary
    const count = (value, unit) => value + ' ' + unit + (value === 1 ? '' : 's')
    const sources = origins(f, findings)
    const groups = opts.group ? diagnosticGroups(f, report, sources) : undefined
    const broken = design.errors ?? [],
      ok = report.ok && !broken.length,
      causing = design.origin ? causes(design, findings) : undefined
    const fairness = {}
    if (opts.measure && design.measureFairness)
      for (const key of ['&', 'S']) {
        const measured = design.measureFairness(key)
        if (measured) fairness[key] = measured
      }
    const detail = {
      sources,
      ...(design.diagnostics?.length && { diagnostics: design.diagnostics }),
      ...(opts.measure && design.joinJumps && !broken.length ? {
        joinJumps:Object.fromEntries(design.keys.map(k=>[k,design.joinJumps(k)])),
        ...(word && [...word].every(k=>f.keys.includes(k)) ? {stemRhythm:design.stemRhythm(word)}:{})
      }:{}),
      ...(Object.keys(fairness).length ? { fairness } : {}),
      ok,
      ...(design.origin ? { drawingErrors: broken, causes: causing } : {}),
      edits: edits(),
      mode: opts.fast ? 'fast' : 'full',
      preset: f.preset(),
      summary: report.summary,
      findings,
      ...(groups ? { groups } : {}),
      ...(opts.measure && design.penReports && Object.keys(design.penReports).length ? { penReports: design.penReports } : {}),
      ...(opts.measure && design.fairReports && Object.keys(design.fairReports).length ? { fairReports: design.fairReports } : {}),
      ...(opts.measure && design.ampReport ? { ampReport: design.ampReport } : {}),
      ...(opts.measure ? { reports: report.reports, observations: report.observations } : {}),
    }
    output(
      opts.json
        ? detail
        : [
            [
              f.name,
              count(glyphs, 'glyph'),
              count(pairs, 'separated pair'),
              count(connected, 'join'),
              count(errors, 'error'),
              count(warnings, 'warning'),
            ].join(' · '),
            ...(pass ? ['Local handle edits in ' + (Object.keys(detail.edits).join(' ') || 'no glyphs')] : []),
            ...broken,
            ...(design.diagnostics ?? []).filter(d=>d.severity==='warning').map(d=>d.message+' at '+(d.file??'line')+':'+d.line),
            ...(causing
              ? causeLines(causing, opts.group ? Infinity : 24)
              : groups
                ? groupSummary(groups, sources)
                : []),
            ...(groups || causing ? findings.filter((h) => h.severity === 'note') : findings).map(
              (h) =>
                h.severity +
                '  ' +
                h.key +
                '  ' +
                h.rule +
                ' (' +
                h.at.join(', ') +
                ')  ' +
                h.detail +
                (sources[h.key]?.source ? '  ' + location(sources[h.key].source) : ''),
            ),
            ok ? 'PASS' : 'BLOCKED',
          ].join('\n'),
    )
    if (!ok) process.exitCode = 1
    return
  }
  if (cmd === 'font') {
    const { writeFont } = await import('./scripts/export.mjs')
    const report = writeFont(opts.out, f, { policy, opentype, strict: opts.strict })
    stylesheet(opts, report)
    console.log(
      opts.json
        ? JSON.stringify({ ...report, edits: edits() })
        : 'Verified ' +
            opts.out +
            ' · ' +
            report.glyphs +
            ' glyphs · ' +
            report.pairs +
            ' kerning pairs · ' +
            report.warnings.length +
            ' warnings',
    )
    return
  }
  throw Error('Unknown command ' + cmd + '. Use --help for examples')
}
main().catch((e) => {
  const args = process.argv.slice(2)
  if (args.slice(0, args.includes('--') ? args.indexOf('--') : args.length).includes('--json'))
    console.error(
      JSON.stringify({
        ok: false,
        error: e.message ?? String(e),
        stage: e.stage,
        findings: e.findings,
        sources: e.origins,
      }),
    )
  else console.error('Runery — ' + (e.message ?? String(e)))
  process.exitCode = 2
})
