import { foundationId, foundationNames } from '../compose/foundation-names.mjs'
// One prompt-sized command yields a proof the user can actually edit.
// Geometry, spacing and screening all come from the regular language.
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { Worker, workerData, isMainThread, parentPort } from 'node:worker_threads'
import { dirname, resolve, extname, join } from 'node:path'
import { recipe, registry, renderRecipe, program } from '../compose/foundation.mjs'
import { selectVariation } from '../compose/variation.mjs'
import { createLetterSession, characters } from '../compose/letters.mjs'
import { bases, western } from '../compose/latin.mjs'
import { ops } from './runtime.mjs'
import { branded } from './brand.mjs'

const read = (file) => readFileSync(file, 'utf8')
const marker = '<!doctype html>\n<!-- Runery foundation gallery -->'
const content = (obj) => JSON.stringify(obj).replaceAll('<', '\\u003c')

function record(current, source, seed, L) {
  const glyphs = {},
    pairs = {}
  for (const k of L.font.keys) {
    const g = L.font.get(k)
    glyphs[k] = [g.advance, g.layers.map((s) => s.d).join(' '), g.bounds]
  }
  for (const [a, b, value] of L.font.pairs) if (value) pairs[a + b] = value
  return { seed, recipe: current, program: program(current), source, glyphs, pairs }
}

// The visible order depends on seeds alone. Workers draw complete candidates.
// Only the parent decides which went into the proof and how to retry duplicates.
function createRenderer() {
  const draw = createLetterSession()
  return async ({ plan, mode, seed, locks, more, text }) => {
    let chosen
    try {
      chosen = await selectVariation(registry[plan.name], plan, { mode, seed, locks }, renderRecipe)
    } catch (e) {
      if (!e.message.startsWith('No clean variation')) throw e
      return { reason: e.message }
    }
    const L = draw(chosen.source, { cache: false })
    const complete = more ? characters(L, bases + ' ' + more) : L
    if (complete.errors.length) throw Error(complete.errors[0])
    // Ignore metric-only differences when checking the requested word.
    const proof = JSON.stringify(
      [...new Set(text)].map((k) => {
        const glyph = complete.font.get(k)
        if (!glyph) throw Error('Missing requested character ' + k)
        const shape = ops.outline(glyph)
        return shape?.translate(-shape.bounds.left, 0).d
      }),
    )
    return { proof, card: record(chosen.recipe, chosen.source, seed, complete) }
  }
}

const role = 'runery-gallery'
if (!isMainThread && workerData === role) {
  const render = createRenderer()
  parentPort.on('message', async (job) => {
    try {
      parentPort.postMessage(await render(job))
    } catch (e) {
      parentPort.postMessage({ error: e.message })
    }
  })
}

async function parallel(jobs) {
  // Amortize worker startup and bound simultaneous caches on large machines.
  const width = Math.min(5, availableParallelism() - 1, Math.floor(jobs.length / 2))
  const completed = []
  let cursor = 0
  async function work() {
    const worker = new Worker(new URL(import.meta.url), { workerData: role })
    try {
      while (cursor < jobs.length) {
        const i = cursor++
        completed[i] = await new Promise((resolve, reject) => {
          const stop = () => {
            worker.off('message', ok)
            worker.off('error', fail)
            worker.off('exit', exit)
          }
          const ok = (value) => {
            stop()
            if (value.error) reject(Error(value.error))
            else resolve(value)
          }
          const fail = (e) => {
            stop()
            reject(e)
          }
          const exit = (code) => fail(Error('Gallery renderer exited unexpectedly (' + code + ')'))
          worker.once('message', ok)
          worker.once('error', fail)
          worker.once('exit', exit)
          worker.postMessage(jobs[i])
        })
      }
    } catch (error) {
      cursor = jobs.length
      throw error
    } finally {
      await worker.terminate()
    }
  }
  const results = await Promise.allSettled(Array.from({ length: width }, work))
  const failure = results.find((r) => r.status === 'rejected')
  if (failure) throw failure.reason
  return completed
}

export async function gallery(options) {
  const {
    pos: [, text, requested, ...extra],
    sheet,
    preset,
    randomize,
    vary,
    lock,
    patch = {},
  } = options
  const family = foundationId(requested)
  if (!text?.trim() || extra.length) throw Error('Use foundation "your text" [family] --sheet choices.html')
  if (extname(sheet).toLowerCase() !== '.html') throw Error('Choose an .html file for the gallery')
  const path = resolve(sheet)
  if (existsSync(path) && !read(path).startsWith(marker))
    throw Error('Choose a new gallery file to keep the existing HTML')
  const more = [...new Set([...text].filter((k) => !bases.includes(k) && k !== ' '))].join('')
  if ([...more].some((k) => !western.includes(k)))
    throw Error('The gallery covers the Western Latin repertoire')
  const count = Number(options.count ?? 20)
  const start = Number(randomize ?? vary ?? 1)
  if (!Number.isSafeInteger(count) || count < 1 || count > 500)
    throw Error('Choose a whole number from 1 to 500 for --count')
  if (!Number.isInteger(start) || start < 0 || start > 0xffffffff)
    throw Error('Use a whole-number seed from 0 to 4294967295')
  if (randomize !== undefined && vary !== undefined) throw Error('Choose --randomize or --vary')
  const initial = preset ? recipe(JSON.parse(read(preset))) : null
  if (family && initial && initial.name !== family) throw Error('Preset and foundation must match.')
  const locks = [...new Set([...(lock?.split(',') ?? []), ...Object.keys(patch)])]
  // A mixed gallery can only replay its flags on families that support every lock.
  const names = family
    ? [family]
    : initial
      ? [initial.name]
      : Object.keys(registry).filter((name) => locks.every((key) => Object.hasOwn(registry[name], key)))
  if (!names.length) throw Error('Unknown or incompatible foundation controls: ' + locks.join(', '))
  const plans = names.map((name) =>
    recipe({
      name,
      values: { ...initial?.values, ...(patch.serif === 0 ? { cup: 0 } : {}), ...patch },
      parts: initial?.parts,
    }),
  )
  const render = createRenderer()
  const taken = new Set(),
    cards = []
  const started = performance.now()
  const mode = vary === undefined ? 'randomize' : 'vary'
  const offset = names.map(() => 0)
  const next = (index) => ({
    plan: plans[index],
    seed: (start + offset[index]++) >>> 0,
    mode,
    locks,
    text,
    more,
  })
  const jobs = Array.from({ length: count }, (_, i) => next(i % plans.length))
  const parallelized = count >= 6 && availableParallelism() >= 3
  const rendered = parallelized ? await parallel(jobs) : []
  let high = 0
  for (let i = 0; i < count; i++) {
    let last
    for (let attempt = 0; attempt < 16; attempt++) {
      const { reason, card, proof } = attempt
        ? await render(next(i % plans.length))
        : (rendered[i] ?? (await render(jobs[i])))
      if (reason) {
        last = reason
        continue
      }
      if (taken.has(proof)) {
        last = 'Repeated word. Try unlocking another control or a longer sample.'
        continue
      }
      taken.add(proof)
      cards.push(card)
      high = Math.max(high, card.recipe.values.capHeight)
      break
    }
    if (cards.length === i) throw Error('Only ' + i + ' unique proofs. ' + last)
  }
  const settings = Object.entries(patch)
    .map(([key, value]) => key + '=' + value)
    .join(',')
  const replay = preset
    ? null
    : { mode, flags: (settings ? ' --set ' + settings : '') + (lock ? ' --lock ' + lock : '') }
  const payload = {
    foundationNames,
    replay,
    text,
    high,
    studio: existsSync(join(dirname(path), 'Runery.html')),
    alphabet: bases + ' ' + more,
    cards,
  }
  const template = branded(read(new URL('./foundation-gallery.html', import.meta.url)))
  const html = template.replace('/*RUNERY_STUDIES*/', () => content(payload))
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, html)
  return {
    path,
    count: cards.length,
    firstSeed: start,
    mode,
    families: names,
    ms: Math.round(performance.now() - started),
  }
}
