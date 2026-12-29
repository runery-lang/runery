import type { Shape } from './geometry.js'
// A graft already consists of the exposed segments. Normalizing it again
// can insert tiny line fragments at inflections. Transformations make new
// immutable shapes and will be normalized in the usual way.
export const stitched = new WeakSet<Shape>()
