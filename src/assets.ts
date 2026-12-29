import { Shape, type Edge, type Anchors } from './geometry.js'

export interface ShapeAsset {
  format: 'counterform-part/1'
  name: string
  contours: readonly { edges: readonly Edge[]; closed: boolean }[]
  anchors: Anchors
}
/** A frozen drawing for exchange. Pass a recipe module to share behavior. */
export function asset(name: string, shape: Shape): ShapeAsset {
  if (typeof name !== 'string' || !name.trim() || !(shape instanceof Shape))
    throw Error('Name a completed shape or edge')
  return { format: 'counterform-part/1', name, contours: shape.contours, anchors: shape.anchors }
}
/** Only numeric geometry, no embedded code. Preserves an open edge as open. */
export function readAsset(data: unknown): Shape {
  const obj = data as ShapeAsset
  if (
    !obj ||
    obj.format !== 'counterform-part/1' ||
    typeof obj.name !== 'string' ||
    !obj.name.trim() ||
    !Array.isArray(obj.contours) ||
    !obj.contours.length ||
    !obj.anchors ||
    typeof obj.anchors !== 'object' ||
    Array.isArray(obj.anchors)
  )
    throw Error('Expected a counterform-part/1 drawing with a name, contours and anchors')
  const shapes = obj.contours.map((row) => {
    if (!row || typeof row.closed !== 'boolean' || !Array.isArray(row.edges))
      throw Error('Invalid part contour')
    for (const e of row.edges)
      if (!Array.isArray(e) || e.some((p) => !Array.isArray(p) || p.length !== 2))
        throw Error('Use [x,y] for each point in a part')
    return Shape.from(row.edges, row.closed)
  })
  let s = shapes.length === 1 ? shapes[0] : shapes[0].compound(...shapes.slice(1))
  for (const [name, pt] of Object.entries(obj.anchors)) {
    if (!Array.isArray(pt) || pt.length !== 2) throw Error('Invalid anchor ' + name)
    s = s.anchor(name, pt[0], pt[1])
  }
  return s
}
