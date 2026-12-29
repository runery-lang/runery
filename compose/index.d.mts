import type {
  Glyph,
  Point,
  Shape,
  Family,
  Operations,
  Schema,
  Values,
  Patch,
  Policy,
  Expectations,
  DesignRule,
  Target,
  Profile,
  Issue,
  SpacingPolicy,
} from '../dist/index.js'
import type * as Draw from './draw.mjs'
export { range, ribbon, type RibbonOptions } from '../dist/index.js'
export {
  point,
  line,
  bow,
  cubic,
  outline,
  punch,
  stroke,
  profile,
  vertical,
  horizontal,
  extract,
  route,
  sweep,
  stem,
  bridge,
  splice,
  part,
  crossing,
} from './draw.mjs'
export type { Instruction, Direction, Route, Knot, Cap, BridgeSettings, Recipe } from './draw.mjs'

type PenName =
  | 'point'
  | 'line'
  | 'bow'
  | 'cubic'
  | 'zones'
  | 'strokeWidth'
  | 'ribbon'
  | 'interpolate'
  | 'withBearings'
  | 'outline'
  | 'punch'
  | 'profile'
  | 'vertical'
  | 'horizontal'
  | 'stroke'
  | 'extract'
  | 'route'
  | 'sweep'
  | 'crossing'
  | 'band'
  | 'serif'
  | 'smoothBracket'
  | 'capped'
  | 'graft'
  | 'stem'
  | 'bridge'
  | 'splice'
  | 'part'
  | 'D'
  | 'C'
  | 'H'
  | 'V'
  | 'O'
  | 'oval'
  | 'path'
  | 'rect'
  | 'area'
  | 'at'
  | 'section'
  | 'Shape'
  | 'glyph'
export type Pens = Readonly<Pick<typeof Draw, PenName> & { ops: Operations; weld: typeof weld }>
export const pens: Pens
type KeyList = Iterable<string>
export interface Register {
  (key: string, shape: Shape | readonly Shape[], left?: number, right?: number): void
  (key: string, glyph: Glyph): void
}
export interface InkTools {
  G: Register
  letter: Register
  link(keys: KeyList): void
  lock(keys: KeyList): void
  smooth(keys: KeyList): void
}
export type Tools<S extends Schema = {}, P = {}> = Readonly<Pens & P & { p: Values<S> } & InkTools>
export type Module<S extends Schema = {}, P = {}> = (tools: Tools<S, P>) => void
export type GroupSet = Record<string, KeyList>
export type Modules<S extends Schema, P, G extends GroupSet> = { [K in keyof G]: Module<S, P> }
export type Brief = Omit<Policy, 'ops'>
export interface ProjectOptions<S extends Schema, P, G extends GroupSet> {
  name: string
  keys: KeyList
  groups: G
  controls?: S
  parts?: (tools: Pens & { p: Values<S> }, lane: string) => P
  policy?: Brief | ((keys: string[], p: Values<S>) => Brief)
  repair?: boolean
  bearings?: (key: string, p: Values<S>) => readonly [number, number?]
  width?: (p: Values<S>, key: string) => number
  tracking?: (p: Values<S>, key: string) => number
  spacing?: SpacingOptions | ((p: Values<S>, keys: string[]) => SpacingOptions | undefined)
  connections?: KeyList
}
export interface RenderOptions {
  partial?: boolean
  unspaced?: boolean
  revisions?: Record<string, unknown>
}
export interface Project<S extends Schema, P, G extends GroupSet> {
  render(modules: Modules<S, P, G>, values?: Patch<S>, options?: RenderOptions): Edition<S>
  render(
    modules: Partial<Modules<S, P, G>>,
    values: Patch<S> | undefined,
    options: RenderOptions & { partial: true },
  ): Edition<S>
  readonly keys: readonly string[]
  readonly defaults: Values<S>
  owner(key: string): string | undefined
  clear(): void
}
export function project<S extends Schema = {}, P = {}, G extends GroupSet = GroupSet>(
  options: ProjectOptions<S, P, G>,
): Project<S, P, G>
export interface Edit {
  layer: number
  contour: number
  edge: number
  handle: 1 | 2
  from: Point
  to: Point
}
export type Repair = {
  key: string
  tests: number
  original: string[]
  accepted: boolean
  /** Why warnings remain, when they do. */
  stopped?: string
  method?: string
  bound?: number
  changes?: Edit[]
}
export type Accepted = Repair & { accepted: true; bound: number; changes: Edit[] }
export function repairGlyph(
  key: string,
  g: Glyph,
  options?: { expect?: Expectations; link?: boolean; smooth?: boolean },
): { glyph: Glyph; record?: Repair }
type Report = ReturnType<ReturnType<typeof Draw.reviewer>>
export interface Edition<S extends Schema> {
  font: Family<{}>
  input: Family<{}>
  policy: Brief
  values: Values<S>
  review(): Report & { brief: string; groups: DiagnosticGroup[] }
  repairs: Accepted[]
  attempts: Repair[]
  /** What automatic repair cost in this render, and what it got for it. */
  repair: {
    ms: number
    tests: number
    fixed: number
    unfixed: number
    stopped: Record<string, number>
    slowest: { key: string; ms: number; tests: number; accepted: boolean }[]
  }
  explain?: (a: string, b: string) => PairExplanation
  spacing: SpacingReport | { preserved: true }
  drawn: string[]
  reused: string[]
  users(control: keyof S): string[]
  sourcePoint(key: string, position: Point): Point
}

export { contracts, distinct, type Measurements, type HorizontalRow, type Uniqueness } from './draw.mjs'
export const ops: Operations
/** Union closed ink and trim tiny generated fragments within 0.001 design units. Keep the first shape's anchors. */
export function weld(first: Shape, ...others: Shape[]): Shape
/** Merge upright shapes, then lean the merged outline. */
export function lean(slant: number, ...shapes: Shape[]): Shape
export { tidy } from './letters.mjs'
export function review<S extends Schema>(font: Family<S>, policy?: Brief): Report
export type Sample<S extends Schema> = {
  patch: Patch<S>
  ok: boolean
  ms: number
  summary?: Report['summary']
  drawn?: string[]
  reused?: string[]
  brief?: string
  repaired?: string[]
  measurements?: number
  error?: string
}
export function evaluate<S extends Schema, P, G extends GroupSet>(
  rig: Project<S, P, G>,
  modules: Modules<S, P, G>,
  patches: Iterable<Patch<S>>,
  options?: { stopOnFailure?: boolean; verify?: (output: Edition<S>) => unknown },
): { ok: boolean; samples: number; passed: number; rows: Sample<S>[] }
interface ReviewInput {
  findings: readonly (Issue & { owner?: string | null })[]
}
export interface Diagnostics {
  owner?: (key: string) => string | undefined
  mapPoint?: (key: string, p: Point) => Point
  font?: Pick<Family<{}>, 'keys' | 'get'>
  tips?: boolean
  limit?: number
}
export type Proposal = { handle: 'in' | 'out'; from: Point; to: Point }[]
export type DiagnosticGroup = {
  owner: string
  level: string
  rule: string
  detail: string
  tip: string
  hits: {
    key: string
    at: Point
    other?: Point
    contour: number
    edge?: number
    layer?: number
    hint?: Proposal
  }[]
}
/** A short suggestion for a rule, when there is one. */
export function findingAdvice(rule: string): string | undefined
export function groupFindings(report: ReviewInput, options?: Diagnostics): DiagnosticGroup[]
export function briefFindings(report: ReviewInput, options?: Diagnostics): string
export function tangentHint(
  g: Glyph | undefined,
  hit: Issue,
  map?: Diagnostics['mapPoint'],
): Proposal | undefined
export type Pair = readonly [left: string, right: string, value: number]
export type Rhythm = 'CC' | 'Cl' | 'lC' | 'll'
export type RhythmLimits = {
  max?: Partial<Record<Rhythm, number>>
  maxTransition?: number
  minLetters?: number
}
export type RhythmMeasurement = {
  group: Rhythm
  count: number
  median: number
  limit: number
  sample: { a: string; b: string; gap: number; y: number }
}
export function measureRhythm(
  context: Pick<Parameters<DesignRule>[0], 'keys' | 'get' | 'pair'>,
  options?: SpacingOptions,
): Partial<Record<Rhythm, RhythmMeasurement>>
export function rhythmRule(options?: SpacingOptions): DesignRule
export type WordOptions = {
  wordSpace?: number
  wordFactor?: number
  minWordBreak?: number
  bodyRound?: string
  xStem?: string
  narrow?: string
  setWordSpace?: boolean
}
export interface SpacingOptions extends WordOptions {
  mode?: 'guard' | 'refine' | 'fit' | 'preserve'
  context?: 'all' | 'prose'
  name?: string
  minimum?: number
  band?: number
  deadband?: number
  minInterlock?: number
  blend?: number
  models?: readonly Pair[]
  stemGap?: {gap:number;weight:number}
  exceptions?: readonly Pair[]
  adjustments?: readonly Pair[]
  fixedSides?: readonly string[]
  targets?: Partial<Record<Rhythm, number>>
  keepExisting?: boolean
  triples?: boolean
  maxTripleAdjustment?: number
  step?: number
  /** How far an optical profile may enter cavities per vertical unit. */
  slope?: number
  /** Horizontal displacement of the drawing per vertical unit, signed. */
  slant?: number
  /** Use writing for glyphs whose advances already account for slant. */
  bearingFrame?: 'bounds' | 'writing'
  rhythm?: false | RhythmLimits
  baseline?: number
  rim?: number
  depth?: number
  xHeight?: number
  capHeight?: number
  lower?: string
  round?: string
  highest?: string
  capital?: string
  isUpper?: (k: string) => boolean
  only?: (k: string, g: Glyph) => boolean
  ops?: Operations
  shape?: (g: Glyph, k: string) => Shape
}
export type WordMeasure = {
  advance: number
  minimumBreak: number
  normal: number
  floor: number
  candidates: number[]
}
export type TripleReport = { checked: number; failures: number; worst: number; witness?: string[] }
export type SpacingReport = {
  mode: 'fit' | 'guard' | 'refine'
  minimum: number
  band: number
  pairs: number
  changed: number
  corrected: number
  largest: number
  limiting: string
  word: WordMeasure
  triples: TripleReport | null
  tripleRepairs: { keys: string[]; du: number; dv: number }[]
  targets: Record<Rhythm, number>
  slant: number
  adjustedExisting: { a: string; b: string; from: number; to: number }[]
  sides: Record<string, { left: number; right: number }>
  profilesReused: number
  outsideZone: string[]
  profileMs: number
  solveMs: number
  ms: number
}
export type PairExplanation = {
  left: string
  right: string
  rhythm: Rhythm
  target: number
  before: number | null
  frameChange: number
  after: number | null
  zone: number
  locked: boolean
  sourceFloor: number | null
  limitingBand?: number
  requested: number
  bearingChange: number
  kern: number
  total: number
  adjustmentAboveFloor: number | null
}
export type Spaced = {
  font: Family<{}>
  report: SpacingReport
  explain: (a: string, b: string) => PairExplanation
}
export type Preserved<S extends Schema> = {
  font: Family<S>
  report: { preserved: true; changed: 0; corrected: 0 }
}
export function fitSpacing<S extends Schema>(source: Family<S>, options: { mode: 'preserve' }): Preserved<S>
export function fitSpacing<S extends Schema>(
  source: Family<S>,
  options?: SpacingOptions & { mode?: 'fit' | 'guard' | 'refine' },
): Spaced
export function fitSpacing<S extends Schema>(source: Family<S>, options: SpacingOptions): Spaced | Preserved<S>
export function createSpacer(): typeof fitSpacing & { clear(): void }
export function pairKey(a: string, b: string): string
export function diskClearance(
  minimum?: number,
  step?: number,
  except?: (a: string, b: string) => boolean,
): SpacingPolicy
export function tripleAudit(
  keys: string[],
  advances: ArrayLike<number>,
  kerns: ArrayLike<number>,
  required: ArrayLike<number>,
): TripleReport
export type Wall = {
  rawL: Float64Array
  rawR: Float64Array
  left: Float64Array
  right: Float64Array
  step: number
  baseline: number
}
export function walls(
  g: Glyph,
  shape: Shape,
  settings?: { step?: number; slope?: number; slant?: number; baseline?: number; top?: number },
): Wall | null
export function opticalWidth(
  a: Wall,
  b: Wall,
  height: number,
  options?: { depth?: number; rim?: number },
): number
export type Analysis<S extends Schema> = {
  font: Family<S>
  map: Map<string, Glyph>
  frame: Map<string, { left: number; right: number; advance: number }>
  profiles: Map<string, Wall | null>
  keys: string[]
  shapes: Map<string, Shape>
  groups: (a: string, b: string) => Rhythm
  gap: (a: string, b: string) => number | null
  zone: (a: string, b: string) => number
  targets: Record<Rhythm, number>
  x: number
  cap: number
}
export function analyze<S extends Schema>(font: Family<S>, options?: SpacingOptions): Analysis<S>
export function wordMeasure<S extends Schema>(
  model: Analysis<S>,
  options?: WordOptions,
  maxPositive?: number,
): WordMeasure
