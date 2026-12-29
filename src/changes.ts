import { type Family, type Glyph, type Patch, type Schema, type Values } from './family.js'
import type { Bounds } from './geometry.js'

export interface GlyphChange {
  key: string
  owner?: string
  ink: boolean
  anchors: boolean
  advance: { before: number; after: number }
  bounds: { before: Bounds | null; after: Bounds | null }
}
export interface PairChange {
  left: string
  right: string
  before: number
  after: number
}

function pairs<S extends Schema>(face: Family<S>) {
  return new Map(face.pairs.map(([a, b, v]) => [JSON.stringify([a, b]), v]))
}
function sameInk(a: Glyph, b: Glyph) {
  return (
    a.layers.length === b.layers.length &&
    a.layers.every(
      (layer, i) =>
        layer === b.layers[i] || JSON.stringify(layer.contours) === JSON.stringify(b.layers[i].contours),
    )
  )
}
function sameAnchors(a: Glyph, b: Glyph) {
  return (
    Object.keys(a.anchors).length === Object.keys(b.anchors).length &&
    Object.entries(a.anchors).every(
      ([k, [x, y]]) => Object.hasOwn(b.anchors, k) && b.anchors[k][0] === x && b.anchors[k][1] === y,
    )
  )
}

export interface DrawingChanges<A extends Schema, B extends Schema> {
  families: { before: string; after: string }
  before: Values<A>
  after: Values<B>
  /** Number evaluated on the second build, distinct from changed drawings. */
  rebuilt: number
  added: string[]
  removed: string[]
  /** Keys present in both drawings whose contours, advances or anchors changed. */
  glyphs: GlyphChange[]
  pairs: PairChange[]
}

/** Freeze the current drawings and pair values in memory. Compare them later
 * with a revised recipe or an independent family, even with different keys. */
export function checkpoint<S extends Schema>(font: Family<S>) {
  const original = font.build()
  const base = original.preset.values
  const family = font.name
  const previous = pairs(font)
  const keys = font.keys
  function compare<T extends Schema>(face: Family<T>): DrawingChanges<S, T> {
    const next = face.build()
    const added = face.keys.filter((k) => !Object.hasOwn(original.glyphs, k))
    const removed = keys.filter((k) => !Object.hasOwn(next.glyphs, k))
    const glyphs: GlyphChange[] = [],
      adjustments: PairChange[] = []
    for (const key of face.keys) {
      const a = original.glyphs[key],
        b = next.glyphs[key]
      if (!Object.hasOwn(original.glyphs, key) || a === b) continue
      const ink = !sameInk(a, b),
        anchors = !sameAnchors(a, b)
      if (!ink && !anchors && a.advance === b.advance) continue
      glyphs.push({
        key,
        owner: face.owner(key),
        ink,
        anchors,
        advance: { before: a.advance, after: b.advance },
        bounds: { before: a.bounds ?? null, after: b.bounds ?? null },
      })
    }
    const current = pairs(face)
    for (const key of new Set([...previous.keys(), ...current.keys()])) {
      const before = previous.get(key) ?? 0,
        after = current.get(key) ?? 0
      if (before === after) continue
      const [left, right] = JSON.parse(key)
      adjustments.push({ left, right, before, after })
    }
    return {
      families: { before: family, after: face.name },
      before: base,
      after: next.preset.values,
      rebuilt: next.stats.glyphs,
      added,
      removed,
      glyphs,
      pairs: adjustments,
    }
  }
  return Object.freeze({ compare })
}

/** Compare actual ink, advances, anchors and effective pair adjustments. Always restore
 * the starting controls. Changes to the graph alone do not count as changes to the drawing. */
export function changes<S extends Schema>(face: Family<S>, patch: Patch<NoInfer<S>>) {
  const baseline = checkpoint(face)
  const base = face.values
  try {
    return baseline.compare(face.set(patch))
  } finally {
    face.set(base)
    face.prune()
  }
}
