import type { Edge, Shape } from './geometry.js'
// A graft already consists of the exposed segments. Normalizing it again
// can insert tiny line fragments at inflections. Transformations make new
// immutable shapes and will be normalized in the usual way.
export const stitched = new WeakSet<Shape>()
// Unions measured against every input, with no visible ink lost. weld() need
// not measure them again.
export const complete = new WeakSet<Shape>()
/** A pen centerline and its full width at each knot. */
export type Stroke = { edges: readonly Edge[]; widths: readonly number[] }
// The strokes behind each inked shape. They follow it through moves and merges.
export const strokes = new WeakMap<Shape, readonly Stroke[]>()
export function carryStrokes(result: Shape, ...from: Shape[]) {
  const all = from.flatMap((s) => strokes.get(s) ?? [])
  if (all.length) strokes.set(result, all)
  return result
}
