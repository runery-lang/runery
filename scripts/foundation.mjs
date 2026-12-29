import { foundationId, foundationNames } from '../compose/foundation-names.mjs'
// Managed rows can be retuned. "draw" moves an edited row out of this file.
// Never overwrite a manually edited row or a design made from scratch.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join, basename } from 'node:path'
import { files } from '../compose/sources.mjs'
import { geometric } from '../compose/geometric.mjs'
import { reviewFoundation } from '../compose/base-review.mjs'
import { selectVariation } from '../compose/variation.mjs'
import { namedParts, parameters, recipe, renderRecipe, registry } from '../compose/foundation.mjs'
import { bases } from '../compose/latin.mjs'
import { letters } from '../compose/letters.mjs'
import { parse } from '../compose/notation.mjs'
import { createView, stamp, updateView } from './view.mjs'

const header = '# Runery foundation v1 '
const file = 'foundation.letters'
const lines = (text) => text.split('\n').filter((row) => row.trim())
export async function generate(
  dir,
  args,
  { patch, preset, randomize, vary, lock },
  say,
  { locked, owner, picture, inspectKeys, causes, causeLines },
) {
  const start = performance.now()
  if (args.length > 1) throw Error('Choose one foundation per folder')
  const target = join(dir, file)
  const read = () => (existsSync(target) ? readFileSync(target, 'utf8') : undefined)
  const old = read()
  if (old !== undefined && !old.startsWith(header))
    throw Error('Existing foundation.letters is hand drawn. Choose a new folder.')
  const config = old === undefined ? undefined : JSON.parse(old.split('\n')[0].slice(header.length))
  if (config?.generator !== undefined && ![3, 4, 5, 6].includes(config.generator))
    throw Error('Unsupported foundation generator')
  const migrating = !!config && config.generator !== 6
  const input = preset ? JSON.parse(readFileSync(preset, 'utf8')) : undefined
  const saved = preset ? recipe(input) : undefined
  const name = foundationId(args[0]) ?? saved?.name ?? config?.name
  if (saved && name !== saved.name) throw Error('Preset and foundation must match.')
  if (config && name !== config.name) throw Error('Choose a new folder for a different foundation.')
  const startRecipe = recipe({
    name,
    values: { ...(saved ?? config)?.values, ...(patch.serif === 0 ? { cup: 0 } : {}), ...patch },
    parts: saved && Object.hasOwn(input, 'parts') ? saved.parts : config?.parts,
  })
  if(vary && randomize) throw Error('Choose --randomize or --vary')
  if(lock && !vary && !randomize) throw Error('Use --lock with --randomize or --vary')
  const variation = (vary||randomize) && {
    mode: vary?'vary':'randomize',
    seed:Number(vary??randomize),
    locks:[...new Set([...(lock?.split(',')??[]),...Object.keys(patch)])],
  }
  const chosen=variation && await selectVariation(registry[name],startRecipe,variation,renderRecipe)
  const active=chosen?.recipe??startRecipe
  const { values } = active
  // Match previous managed rows against the generator that actually wrote them.
  // Otherwise a change in the renderer looks like a hand edit and pins the old row.
  const prior = !config
    ? ''
    : name === 'geometric' && !Object.hasOwn(config, 'version')
      ? geometric(parameters(name, config.values), { legacy: true })
      : await renderRecipe(config, {
          previous: !config.generator,
          beforeShoulders: config.generator === 3,
          beforeAnatomy: config.generator === 4,
          beforeRefinement: config.generator === 5,
        })
  const fresh = chosen?.source ?? await renderRecipe(active)
  mkdirSync(dir, { recursive: true })
  return locked(dir, () => {
    if (read() !== old) throw Error('The source changed during generation. Retry to keep those changes.')
    const other = files(dir).filter((f) => f !== file)
    const user = other.map((f) => readFileSync(join(dir, f), 'utf8')).join('\n')
    if (
      !config &&
      (user.split('\n').some((l) => l.trim() && !l.trim().startsWith('#')) ||
        existsSync(join(dir, 'view.html')) ||
        existsSync(join(dir, 'foundation.png')))
    )
      throw Error('Choose a new folder. This one already has a design or proof.')
    const previous = new Set(lines(prior))
    const manual = lines(old ?? '').filter((line) => !line.startsWith(header) && !previous.has(line))
    const all = parse([user, ...manual].join('\n'))
    const pinned = new Set(all.source.keys())
    const managed = lines(fresh).flatMap((row) => {
      const key = owner(row)
      if (key) return pinned.has(key) ? [] : [row]
      if (row.startsWith('join ')) return all.join ? [] : [row]
      if (row.startsWith('sides ')) {
        const sides = row
          .slice(6)
          .split(/\s+/)
          .filter((t) => !Object.hasOwn(all.sides, t.split('=')[0]))
        return sides.length ? ['sides ' + sides.join(' ')] : []
      }
      if (row.startsWith('let ')) {
        const retained=Object.entries(parse(row).inputs).filter(([name])=>!Object.hasOwn(all.inputs,name))
        return retained.length ? ['let '+retained.map(parts=>parts.join('=')).join(' ')] : []
      }
      // A manually set metric takes precedence even on a multi-setting line.
      const settings = Object.entries(parse(row).bindings).filter(([k]) => !Object.hasOwn(all.bindings, k))
      return settings.length ? [settings.flat().join(' ')] : []
    })
    const text = [header + JSON.stringify({ ...active, generator: 6 }), ...managed, ...manual, ''].join('\n')
    const combined = [...other, file]
      .sort()
      .map((f) => (f === file ? text : readFileSync(join(dir, f), 'utf8')))
      .join('\n')
    const L = letters(combined, { name: basename(dir), cache: dir })
    const missing = L.missing(bases)
    if (L.errors.length || missing.length)
      throw Error('Cannot build this variation. ' + [...L.errors, ...missing].join(' '))
    const groups = causes(L, inspectKeys(L, L.keys, { anatomy:false }))
    const review = reviewFoundation(name,L,values)
    // A hand-drawn replacement can intentionally break the geometric convention.
    const issues = (review?.findings ?? []).filter(
      (f) => !pinned.has(f.key) &&
        !(f.key === 'G' && pinned.has('O')) &&
        !('MN'.includes(f.key) && pinned.has('H') && ['diagonal_overhang','missing_rail'].includes(f.rule)),
    )
    if (migrating && (issues.length || groups.some((g) => g.severity === 'error')))
      throw Error('Upgrade failed review. Existing drawing kept. ' + JSON.stringify([...issues, ...groups]))
    const proof = picture(
      L,
      [...bases],
      [
        ['Hamburgefontsiv', 0.14],
        ['Garden & Stone', 0.14],
        ['0123456789', 0.12],
      ],
    )
    const png = join(dir, 'foundation.png')
    if (read() !== old) throw Error('Another edit arrived. Retry to keep that edit.')
    const temp = target + '.' + process.pid + '.tmp'
    writeFileSync(temp, text, { flag: 'wx' })
    renameSync(temp, target)
    writeFileSync(png, proof)
    const view = join(dir, 'view.html')
    if (!existsSync(view)) createView(dir)
    updateView(dir, L, stamp(dir))
    const ms = Math.round(performance.now() - start)
    const ok = issues.length === 0 && !groups.some((g) => g.severity === 'error')
    say(
      {
        ok,
        name,
        values,
        recipe: active,
        ...(variation && {variation}),
        migrated: migrating,
        editableParts: Object.keys(namedParts(managed.join('\n'))),
        review,
        pinned: [...pinned],
        view,
        picture: png,
        source: target,
        ms,
        groups,
        ...L.report,
      },
      [
        (foundationNames[name] ?? name) + ' · ' + L.keys.length + ' drawings in ' + ms + ' ms · ' + L.report.reused + ' reused',
        Object.entries(values)
          .map(([k, v]) => k + '=' + v)
          .join(' '),
        pinned.size && 'Kept edits to ' + [...pinned].join(' '),
        ...causeLines(groups),
        ...issues.map((f) => 'error  ' + f.rule + ' on ' + f.key + ' ' + JSON.stringify(f.evidence)),
        'picture: ' + png,
        'view: ' + view,
      ],
    )
    if (!ok) process.exitCode = 1
    return true
  })
}
