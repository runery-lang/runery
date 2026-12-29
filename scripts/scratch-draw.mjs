import { feedback } from './reuse.mjs'
import { fitParts, scratchStructure } from '../compose/fit-parts.mjs'
import { existsSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { atomicWrite } from './compiler.mjs'
import { letters } from '../compose/letters.mjs'
import { inspectKeys, inspectConnections } from '../compose/inspect-keys.mjs'
import { tokens } from '../compose/compact.mjs'
import { draftFile, files } from '../compose/sources.mjs'
import { parse, outlineRequired } from '../compose/notation.mjs'

// Hints explain the failing operation. A letter name is not a repair strategy.
export function advice(text, errors, groups) {
  if (!errors.length && !groups.length) return []
  const tips = new Set()
  if (errors.some((e) => /unknown setting|existing setting/.test(e)))
    tips.add('Settings take name value pairs. Reserve let for new names.')
  if (errors.some((e) => /nothing to fill/.test(e))) tips.add('A cut needs ink to subtract from.')
  if (errors.some((e) => /part called|has no part/.test(e)))
    tips.add('Check the referenced row for its part names. A qualified link uses key.name.')
  if (errors.some((e) => /counters/.test(e))) tips.add('Declare counters KEYS COUNT on a separate line.')
  if (/^.:\s*~/m.test(text)) {
    for (const error of errors) {
      if (!/Unknown short part|Too many arguments|needs .* dimensions/.test(error)) continue
      const op = error.match(/(?:^|: )([a-z]+) needs /)?.[1]
      const signature =
        op &&
        readFileSync(new URL('../docs/drawing-parts.md', import.meta.url), 'utf8')
          .split('### Compact rows')
          .at(-1)
          .split('\n')
          .find((row) => row.startsWith('- `' + op + ' '))
      tips.add(signature ? signature.slice(2) : 'See runery agent parts for compact argument order.')
    }
  }
  return [...tips]
}
export function scratchBase(dir, part, replace) {
  const path = join(dir, part + '.letters')
  const draft = join(dir, draftFile)
  if (files(dir, { allowDraft: true }).some((f) => join(dir, f) !== path))
    throw Error('Scratch mode needs a single source file. Use a fresh folder.')
  const stored = existsSync(path) ? readFileSync(path, 'utf8') : ''
  if (/^\s*foundation\s/m.test(stored)) throw Error('Use a blank folder for scratch mode.')
  const pending = existsSync(draft) ? JSON.parse(readFileSync(draft, 'utf8')) : null
  if (pending && (pending.part !== part || pending.stored !== stored))
    throw Error('The source changed outside this draft. Preserve the draft and use a fresh folder.')
  return {
    path,
    draft,
    stored,
    part,
    base: replace ? '' : (pending?.text ?? stored),
  }
}
export function stageScratch(state, source, unread, causes, fit) {
  if (/^\s*foundation\s/m.test(source)) throw Error('Scratch mode excludes foundations.')
  const { path, stored, part, draft } = state
  let d = letters(source + '\n', { cache: false, outlinesOnly: true })
  const errors = [...new Set([...unread, ...d.errors])]
  if (!d.keys.length && !errors.length) errors.push('Supply at least one letter.')
  let changes = [],
    gates = []
  if (fit && !errors.length) {
    const fitted = fitParts(source, d)
    source = fitted.text
    d = fitted.d
    changes = fitted.changes
    gates = fitted.gates
  }
  const groups = errors.length
    ? []
    : causes(d, [...gates, ...inspectKeys(d, d.keys), ...inspectConnections(d,d.keys), ...(d.settings.reach ? scratchStructure(d) : [])])
  const ok = !errors.length && !groups.length
  const syntax =
    unread.length ||
    parse(source).errors.some((e) => !/^([a-zA-Z]|_\w+): /.test(e)) ||
    errors.some((e) => /existing setting|go in a circle/.test(e) || e.includes(outlineRequired))
  let action
  if (ok) {
    atomicWrite(path, source)
    rmSync(draft, { force: true })
    action = 'Saved. Run runery agent alphabet on this folder.'
  } else if (syntax) {
    atomicWrite(path + '.rejected', source)
    action =
      'Rejected. Prior state retained. Use --replace with the corrected whole file or retry only the failed submission.'
  } else {
    atomicWrite(draft, JSON.stringify({ part, stored, text: source }))
    action =
      'Pending. Last clean source untouched. Send only changed rows to draw, or --replace with the complete draft.'
  }
  const hints = ok ? feedback(d, source) : advice(source, errors, groups)
  const keys = d.keys.filter((k) => /^[a-z]$/i.test(k))
  return {
    ok,
    saved: ok,
    changes,
    pending: existsSync(draft),
    have: keys.length,
    drawn: keys,
    tokens: tokens(source),
    errors,
    groups,
    hints,
    action,
  }
}
