import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join as at } from 'node:path'

export const digest = (s) => createHash('sha256').update(s).digest('hex').slice(0, 24)

// Stored drawings are only good for the exact code that made them.
let engine
export function version() {
  if (engine) return engine
  const here = (f) => readFileSync(new URL(f, import.meta.url))
  const h = createHash('sha256')
  for (const f of [
    './auto-brush.mjs',
    './optimize-spine.mjs',
    './brush.mjs',
    './curve-fit.mjs',
    './correct-wobble.mjs',
    './wobble.mjs',
    './flow.mjs',
    './short-parts.mjs',
    './motifs.mjs',
    './turns.mjs',
    './smooth-arch.mjs',
    './pen-fair.mjs',
    './regional.mjs',
    './fairness.mjs',
    './amp-fair.mjs',
    './pen.mjs',
    './oval-pen.mjs',
    './piece-values.mjs',
    './measure-text.mjs',
    './ink-parts.mjs',
    './constructions.mjs',
    './flag.mjs',
    './pressure-arch.mjs',
    './loop-link.mjs',
    './open-joins.mjs',
    './hook.mjs',
    './tip.mjs',
    './part-options.mjs',
    './numeral-return.mjs',
    './diagonal-joins.mjs',
    './ends.mjs',
    './parts.mjs',
    './bowl-joins.mjs',
    './geometric-curves.mjs',
    './notation.mjs',
    './letters.mjs',
    './letter-cache.mjs',
    './weld.mjs',
  ])
    h.update(here(f))
  for (const f of ['geometry', 'boolean', 'boundary', 'metrics']) h.update(here('../dist/' + f + '.js'))
  return (engine = h.digest('hex').slice(0, 16))
}

export function store(folder) {
  if (!folder) return { get() {}, set() {} }
  const dir = at(folder, '.runery')
  return {
    get(id) {
      try {
        return JSON.parse(readFileSync(at(dir, id + '.json'), 'utf8'))
      } catch {
        // A missing or unreadable entry can always be rebuilt from the source.
        return undefined
      }
    },
    set(id, data) {
      if (!existsSync(dir)) {
        mkdirSync(dir, { recursive: true })
        writeFileSync(at(dir, '.gitignore'), '*\n')
      }
      // Several agents may draw at once. A rename is never half written.
      const temp = at(dir, id + '.' + process.pid + '.tmp')
      writeFileSync(temp, JSON.stringify(data))
      renameSync(temp, at(dir, id + '.json'))
    },
  }
}
