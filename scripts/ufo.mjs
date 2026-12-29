import { brief } from '../dist/validation.js'
// Editable UFO 3 instances. A saved UFO contains the exposed cubic boundary,
// not the executable JavaScript or parameters that produced it.
import { existsSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname, resolve } from 'node:path'
import { family, glyph, Shape, reviewer } from '../dist/index.js'
import { runCompiler, checkData, errorsFirst, pitchPolicy } from './export.mjs'
import { ops } from './runtime.mjs'
import { checkOutline } from './readback.mjs'

function decode(path, dir, input) {
  const json = join(dir, 'readback.json')
  runCompiler('ufo.py', [path, json, ...(input ? [input] : [])], 'ufo')
  const { name, glyphs, pairs, features, opentype, warnings } = JSON.parse(readFileSync(json, 'utf8'))
  const font = family(name, {})
  for (const { key, advance, anchors, contours } of glyphs) {
    const outlines = contours.map((edges) => Shape.from(edges, true))
    const compound = outlines.length ? [outlines[0].compound(...outlines.slice(1))] : []
    let g = glyph(advance, ...compound)
    for (const [anchor, pt] of Object.entries(anchors)) g = g.anchor(anchor, ...pt)
    font.glyph(key, () => g)
  }
  for (const [a, b, v] of pairs) font.kern(a, b, v)
  return { font, opentype, features, warnings }
}

/** Import the default public layer as static glyphs. Do not execute feature source. */
export function readUFO(source) {
  const dir = mkdtempSync(join(tmpdir(), 'runery-ufo-'))
  try {
    return decode(resolve(source), dir)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

/** Export a fresh directory and read every glyph back before renaming into place. */
export function writeUFO(
  destination,
  font,
  { opentype = {}, policy = {}, strict = policy.strict ?? false, ...extra } = {},
) {
  if (Object.keys(extra).length) throw Error('Unknown UFO option ' + Object.keys(extra)[0])
  if (typeof destination !== 'string' || !/\.ufo$/i.test(destination))
    throw Error('Choose a directory ending in .ufo')
  const target = resolve(destination)
  if (existsSync(target)) throw Error('UFO destination already exists. Choose a new directory.')
  checkData(opentype)
  const report = reviewer(pitchPolicy({ ...brief(policy), ops, strict }, opentype, font))(font)
  if (!report.ok)
    throw Error(
      'UFO source checks failed. ' +
        errorsFirst(report.findings)
          .slice(0, 8)
          .map((f) => f.key + ' ' + f.rule + ' ' + f.detail)
          .join(' / '),
    )
  const pairs = font.pairs
  const glyphs = font.keys.map((key) => {
    const g = font.get(key)
    return {
      key,
      advance: g.advance,
      anchors: g.anchors,
      contours: ops.outline(g)?.contours.map((c) => c.edges) ?? [],
    }
  })
  const dir = mkdtempSync(join(dirname(target), '.runery-ufo-'))
  try {
    const input = join(dir, 'source.json'),
      temp = join(dir, 'drawing.ufo')
    writeFileSync(input, JSON.stringify({ preset: font.preset(), glyphs, pairs, opentype }))
    const { font: read, warnings } = decode(temp, dir, input)
    if (warnings.length) throw Error('UFO readback: ' + warnings.join(' / '))
    let maxPointChange = 0
    for (const { key, advance, anchors } of glyphs) {
      const g = read.get(key)
      if (g.advance !== advance || JSON.stringify(g.anchors) !== JSON.stringify(anchors))
        throw Error('UFO changed metrics or anchors for ' + key)
      maxPointChange = Math.max(
        maxPointChange,
        checkOutline(key, ops.outline(font.get(key)), g.layers[0], 1e-7),
      )
    }
    if (pairs.length !== read.pairs.length || pairs.some(([a, b, v]) => v !== read.pair(a, b)))
      throw Error('UFO changed kerning')
    if (existsSync(target)) throw Error('UFO destination already exists')
    renameSync(temp, target)
    return {
      format: 'UFO3',
      glyphs: glyphs.length,
      pairs: pairs.length,
      maxPointChange,
      source: report.summary,
    }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}
