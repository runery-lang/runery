import type { Family, Schema, Policy, Point, SourceLocation } from '../dist/index.js'
import type { OpenTypeOptions, OpenTypeReport, ShapingResult } from './export.mjs'

export { interpolate } from '../dist/index.js'

export interface Axis<Tag extends string = string> {
  readonly tag: Tag
  readonly name: string
  readonly min: number
  readonly default: number
  readonly max: number
  /** All master coordinates on this axis, including bounds and default. */
  readonly stops: readonly number[]
}

/** Extra stops are masters, not named instances. */
export function axis<Tag extends string>(
  tag: Tag,
  min: number,
  base: number,
  max: number,
  options?: { name?: string; stops?: readonly number[] },
): Axis<Tag>

export type Location<Tag extends string = string> = Readonly<Record<Tag, number>>
type CheckPolicy = Omit<Policy, 'ops'>
export interface VariableDesign<Tag extends string = string, S extends Schema = any> {
  axes: readonly Axis<Tag>[]
  /** Independent additive groups, each with a local grid. Requires maxDrawError. */
  axisGroups?: readonly (readonly NoInfer<Tag>[])[]
  /** Called synchronously for masters and for comparison samples with maxDrawError. */
  draw: (location: Location<NoInfer<Tag>>) => Family<S>
  /** Named styles in fvar. Coordinates not specified use their default value. */
  instances?: readonly { name: string; location: Partial<Location<NoInfer<Tag>>> }[]
  /** Additional points to verify alongside the built-in midpoint grid. */
  samples?: readonly Partial<Location<NoInfer<Tag>>>[]
  /** In strict mode, reject any reordering of contours or rotation of their starting points. */
  correspondence?: 'nearest' | 'strict'
  policy?: CheckPolicy | ((location: Location<NoInfer<Tag>>) => CheckPolicy)
  /** Redraw each non-master sample and bound point drift against the linear interpolator. */
  maxDrawError?: number
  strict?: boolean
  opentype?: OpenTypeOptions
}

export interface VariableFinding<Tag extends string = string> {
  location: Location<Tag>
  stage: 'source' | 'compatibility' | 'interpolation' | 'comparison' | 'compiled'
  rule: string
  severity: 'error' | 'warning' | 'note'
  blocking: boolean
  detail: string
  key?: string
  source?: SourceLocation
  owner?: string
  controls?: string[]
  parts?: Record<string, SourceLocation | undefined>
  bases?: string[]
  contour?: number
  edge?: number
  point?: number
  at?: Point
  other?: Point
  evidence?: Record<string, number | string | null>
}

export interface VariableReport<Tag extends string = string> {
  ok: boolean
  glyphs: number
  axes: Axis<Tag>[]
  /** The default master is always first. */
  masters: Location<Tag>[]
  /** All planned verification points including masters. */
  samples: Location<Tag>[]
  instances: { name: string; location: Location<Tag> }[]
  /** Largest sampled point error, if maxDrawError was supplied and ink was present. */
  drawComparison?: {
    key: string
    location: Location<Tag>
    error: number
    contour: number
    edge: number
    point: number
    at: Point
    other: Point
  }
  alignments: { key: string; location: Location<Tag>; contour: number; from: number; shift: number }[]
  findings: VariableFinding<Tag>[]
}

export interface VariableVerification<Tag extends string = string> extends VariableReport<Tag> {
  format: 'CFF2'
  web?: import('./web.mjs').WebReport
  sha256: string
  pairs: number
  /** Maximum Euclidean point error between the interpolator and emitted CFF2. */
  maxPointChange: number
  /** Layout report for the default location. */
  opentype: OpenTypeReport
  readback: {
    location: Location<Tag>
    proofs: ShapingResult[]
    substitutions: number
    markChecks: number
  }[]
}

export class VariableError extends Error {
  constructor(findings: VariableFinding[])
  findings: VariableFinding[]
}

/** Check the visible boundaries, topology and sampled interpolation without invoking Python. */
export function inspectVariable<Tag extends string, S extends Schema>(
  design: VariableDesign<Tag, S>,
): VariableReport<Tag>

/** Compile a CFF2 OpenType variable font and review its emitted metrics and outlines. */
export function compileVariable<Tag extends string, S extends Schema>(
  design: VariableDesign<Tag, S>,
): { bytes: Uint8Array; verification: VariableVerification<Tag> }

/** Atomically replace an .otf, .woff or .woff2 after all source and readback checks pass. */
export function writeVariable<Tag extends string, S extends Schema>(
  destination: string,
  design: VariableDesign<Tag, S>,
): VariableVerification<Tag>
