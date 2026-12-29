// Serialize evidence and evaluated outlines. Never bundle the author's module,
// policy callbacks, call stacks or absolute declaration paths with a proof.
import { capture, proofDocument } from '../apps/proof-page/capture.js'
import { branded } from './brand.mjs'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { reviewer } from '../dist/index.js'
import { ops } from './runtime.mjs'
import { brief } from '../dist/validation.js'
import { origins } from './diagnostics.mjs'

const read = (name) =>
  readFileSync(new URL('../apps/proof-page/' + name, import.meta.url), 'utf8').replace(/\r\n?/g, '\n')
const digest = (text) => createHash('sha256').update(text).digest('base64')
// Both viewers use the same origin, source units, pair spacing and overlap rendering.
// The author module never ships inside the document. Only the fixed viewer may run.
export function viewer(template, style, ...scripts) {
  return buildViewer(template, style, scripts)
}

export function buildViewer(template, style, scripts, transform = (code) => code) {
  const runtime = transform(["'use strict'", read('ink.js'), ...scripts.map(read)].join(';\n'), 'js')
  const styles = transform(read(style), 'css')
  const replacements = {
    LICENSE: read('../../LICENSE').trim(),
    SCRIPT: runtime,
    STYLE: styles,
    JS_HASH: digest(runtime),
    CSS_HASH: digest(styles),
  }
  return branded(read(template)).replace(
    /%%(LICENSE|SCRIPT|STYLE|JS_HASH|CSS_HASH)%%/g,
    (_, key) => replacements[key],
  )
}
export const proofTemplate = viewer('index.html', 'style.css', 'draw.js', 'view.js')

export function captureDesign({ font, policy = {} }, strict = policy.strict ?? false) {
  return capture(font, reviewer({ ...brief(policy), ops, strict }))
}

/** One portable source proof. A patch compares the active family with that edit.
 * The caller's parameter values survive successful, blocked and throwing edits. */
export function specimenPage(
  font,
  { word, policy = {}, strict = policy?.strict ?? false, patch = {}, against } = {},
) {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) throw Error('Use a control patch object')
  if (word !== undefined && typeof word?.[Symbol.iterator] !== 'function')
    throw Error('Supply text or an iterable of glyph keys')
  const keys = word === undefined ? undefined : [...word]
  if (keys?.length === 0) throw Error('Supply a nonempty sample or omit it to choose a default')
  if (keys?.some((k) => typeof k !== 'string' || !k)) throw Error('Expected nonempty glyph keys')
  const original = font.values
  const check = reviewer({ ...brief(policy), ops, strict })
  const compare = Object.keys(patch).length > 0
  try {
    const before = against ?? (compare ? capture(font, check) : undefined)
    if (compare) font.set(patch)
    const after = capture(font, check)
    const html = proofDocument(proofTemplate, font, { strict, keys, before, after })
    const available = new Set(font.keys)
    const missingKeys = [...new Set(keys?.filter((key) => !available.has(key)) ?? [])]
    const sampleComplete = missingKeys.length === 0
    const { ok: reviewOk, summary, findings } = after.review
    const ok = reviewOk && (!strict || sampleComplete)
    return {
      html,
      ok,
      reviewOk,
      sampleComplete,
      missingKeys,
      summary,
      findings,
      sources: origins(font, findings),
    }
  } finally {
    if (compare) {
      font.set(original)
      font.prune()
    }
  }
}
