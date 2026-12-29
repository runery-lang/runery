import type { Family, Glyph, Point, Shape, Policy, Intent, Finding } from '../dist/index.js'
import type { SpacingOptions } from './index.mjs'
/** Heading in degrees, d. Ink shift, b, from -1 (right) to 1 (left). Edge nudges, l and r. */
export type KnotOptions = { d?: number; b?: number; l?: number; r?: number }
export type Knot = readonly [x: number, y: number, weight?: number, options?: KnotOptions]
export type StrokeEnd = undefined | 'round' | number
export interface PenOptions {
  /** Square when undefined, an absolute cut angle in degrees, or round. */
  start?: StrokeEnd
  end?: StrokeEnd
  loop?: boolean
  /** Extra weights between knots, as [knot position, weight]. */
  at?: readonly (readonly [number, number])[]
  soft?: number
  tolerance?: number
}
/** Ink around a fair curve through your points. */
export function pen(knots: readonly Knot[], options?: PenOptions): Shape
/** A solid polygon. */
export function fill(...points: Point[]): Shape
/** Round outer corners and fill crotches, easing into the edges on both sides. */
export function soften(
  shape: Shape,
  options?: {
    out?: number
    web?: number
    full?: number
    pick?: (at: Point, turn: number) => number | undefined
  },
): Shape
/** Absolute path data, including F for interpolated landmarks as a shape. */
export function outline(data: string): Shape
/** Fold away edges shorter than limit units and drop specks. Reports what moved. */
export function tidy(
  shape: Shape,
  options?: { limit?: number; speck?: number },
): { shape: Shape; edges: number; moved: number; specks: number }

export type StrokePoint = {
  letter: string
  part: string
  /** The piece this stroke was first drawn as, such as n.arch. */
  from?: string
  heading: number
  x: number
  y: number
  weight: number
  curved: boolean
  joined: boolean
  end: 0 | 1 | 2
}
export interface LettersOptions {
  /** Override named let measurements for this drawing. */
  values?: Record<string,number>
  name?: string
  style?: string
  only?: Iterable<string>
  /** A folder for finished drawings, or false. A folder of letters keeps its own. */
  cache?: string | false
  /** Require outline constructions and fills when expanding drawing rows. */
  outlinesOnly?: boolean
  /** A weight multiplier for each place the settings decide. Stated weights are left alone. */
  adjust?: (at: StrokePoint) => number | undefined
  /** Passed to fitSpacing(). */
  spacing?: SpacingOptions
  policy?: Omit<Policy, 'ops'>
  opentype?: Record<string, unknown>
  word?: string
  spacer?: (font: Family<any>, options?: SpacingOptions) => { font: Family<any>; report: unknown }
  unspaced?: boolean
}
export interface Component {
  id: string
  name: string
  from: string
  users: string[]
  kind: 'stroke' | 'loop' | 'path' | 'fill'
  cut: boolean
  bounds: [number, number, number, number]
  width: number
  height: number
  scale: number
  points: { x: number; y: number; weight?: number; heading?: number; name?: string }[]
}
export interface ComponentCatalog {
  drawings: {
    key: string
    piece: boolean
    reads: string[]
    inputs: string[]
    users: string[]
    parts: Component[]
  }[]
  duplicates: { part: string; source: string; transform: '' | 'fx' | 'fy' | 'rot'; offset: Point }[]
  errors: string[]
}
export interface LinkReport {
  letters: number
  /** Letters that borrow at least one piece. */
  using: number
  parts: number
  linked: number
  /** Characters typed, and characters the same letters take with every stroke spelled out. */
  written: number
  spelled: number
  rows: {
    key: string
    parts: number
    linked: number
    reads: string[]
    inputs: string[]
    from: string[]
    written: number
    spelled: number
  }[]
}
export interface PartField {
  value: number | string
  /** Original term when set here, absent for an inherited default. */
  source?: string
  min?: number
  max?: number
  choices?: string[]
}
export interface PartFields {
  id: string
  expression: string
  kind: string | null
  fields: Record<string,PartField>
  /** Other supported dimensions whose defaults are solved by the construction. */
  optional: string[]
}
export interface BendScale {
  variation: number
  excess: number
  energy: number
  normalizedEnergy: number
  peakRate: number
  inflections: number
}
export interface AmpFairness {
  variation: (number | null)[]
  coverage: number[]
  cubics: number
  runs: {
    start: Point
    end: Point
    cubics: number
    length: number
    windows: readonly number[]
    variation: (number | null)[]
    scales: (BendScale | null)[]
    extrema: {at: Point; offset:number; kind:'peak'|'valley'; support:number; prominence:number; drop:number}[]
    profile?: { path: string; values: number[] }
  }[]
}
export function ampFairness(shape: Shape, options?: { profiles?: boolean }): AmpFairness
export { ampFairness as fairness }
export interface FairMeasurement {
  windows: readonly number[]
  after: AmpFairness
  diagnostics: ({rule:string;run?:number;at?:Point} & Record<string,unknown>)[]
  weight: {
    error: number | null
    centerRms: number | null
    waves: {at:Point;width:number;delta:number;originalDelta:number}[]
    rows: { at: Point; original: number; target: number; width: number; drift: number }[]
  }
}
export interface RegionMetrics {
  cost: number
  uprightExcess: number | null
  byRegion: Partial<Record<'crown' | 'transition' | 'bowl' | 'spine', {
    span: number
    secondEnergy: number
    normalizedSecondEnergy: number
    peakRate: number
    curvatureError?: number
  }>>
}
export interface CrownProfile { at: Point; values: number[]; drop: number | null }
export interface AmpReport extends FairMeasurement {
  experiment?: {
    mode: 'regional' | 'spiral'
    tolerance: number
    attempts: Record<string, number>
    accepted: {index: number; kind: string}[]
    runs: {
      caps: {i: number; r: number; at: Point}[]
      original: RegionMetrics
      classic: RegionMetrics
      final: RegionMetrics
      classicTips: CrownProfile[]
      finalTips: CrownProfile[]
    }[]
  }
  before: AmpFairness
  travel: number
  weightBefore: number | null
}
export interface PenGrade { variation: number | null; excess: number; coverage: number[] }
export interface PenReport {
  transition?: 'moving' | 'fallback'
  remaining?: number
  before: PenGrade
  after: PenGrade
  part: string
  trials: number
  changes: {index: number; move: number; width: number}[]
}
export type FlowMeasurement = {degrees:number; jump:number}
export type FlowSite = {at:Point; before:FlowMeasurement; trimmed:number; checks:FlowMeasurement[]; knots:Point[]}
export interface Letters {
  flowReports: Record<string, {intent:'flow'|'corner'|'crossing'; from:string; to:string; sites:FlowSite[]}[]>
  residuals: Record<string, {rule:string; at:Point; detail:string}[]>
  wobbleReports: Record<string,{moves:{part:number;index:number;dx:number;dy:number}[];reports:{part:string;status:'preserved'|'corrected';movement?:number;pinnedPressure?:boolean;reason?:string;before:{excess:number;excursion:number};after?:{excess:number;excursion:number}}[]}>
  penReports: Partial<Record<'&'|'S',PenReport>>
  ampReport?: AmpReport
  fairReports: Partial<Record<'&'|'S',AmpReport>>
  counters(key:string): {expected?:number;holes:{at:Point;area:number;span:number;neck:number}[];findings:{rule:string;at:Point;detail:string}[]}
  relatedParts(): {part:string;index:number;source:string;rms:number;sx:number;sy:number;swap:boolean;reflectX:boolean;reflectY:boolean;dx:number;dy:number}[]
  discoverReuse(): {part:string;index:number;source:string;halfTurn:boolean;offset:number[]}[]
  stemRhythm(text:string,tolerance?:number): {text:string;stems:number;tolerance:number;groups:{internal:boolean;median:number|null;spread:number|null;rows:StemGap[];outliers:StemGap[]}[]}
  joinJumps(key:string): {at:Point;straight:boolean;delta:number}[] | undefined
  penWobbles(key:string): {at:Point;from:string;start:number;excess:number;span:number;width:number;excursion:number}[]
  measureFairness(key:string): FairMeasurement | undefined
  name: string
  font: Family<any>
  /** Before the spacing engine. */
  raw: Family<any>
  policy: Omit<Policy, 'ops'> & { intended?: readonly Intent[] }
  opentype: Record<string, unknown>
  word: string
  /** Lines that could not be drawn, each starting with its letter. */
  errors: string[]
  diagnostics: { rule: string; severity: 'warning' | 'error'; key: string; message: string;
    file?: string; line?: number; column?: number; affected?: string[]; paths?: string[][] }[]
  notes: { key: string; edges: number; moved: number; specks: number }[]
  settings: Record<string, number | string | undefined>
  /** Resolved let measurements including all derived quantities. */
  values: Record<string,number>
  keys: string[]
  styles: string[]
  missing(keys: Iterable<string>): string[]
  links(): LinkReport
  /** Transitive readers, excluding the keys supplied. */
  affected(keys: Iterable<string>): string[]
  catalog(): ComponentCatalog
  trajectories(key: string): ({name:string} & ({kind:'auto'|'manual';edges:Point[][]}|{kind:'landmark';points:Point[]}|{kind:'outline';path:string}))[]
  layers(key: string): { name: string; from: string; cut: boolean; path: string; brushEdges?: Point[][]; brushReport?: {peak:number; jump:number; motion:number; removed:number; flags:number; quality:number; loss:number; warnings:{rule:string; at:Point; actual:number; detail:string}[]; left:Record<string,number>;right:Record<string,number>; candidates:{motion:number;quality:number;flags:number;warnings:number}[]}; bounds: Shape['bounds'] }[]
  /** Editable .letters rows with their settings and transitive shared pieces. */
  extract(keys: string | Iterable<string>): string
  /** Resolved, locally editable fields of one named construction or _piece call. */
  fields(id: string): PartFields
  /** The letter with every link spelled out, ready to paste. */
  write(key: string): string
  /** The finished outline as an editable path line. */
  outline(key: string): string
  /** The piece that made this place on the outline, and the place in drawing coordinates. */
  origin(key: string, at: Point): { at: Point; part: string; from: string; linked: boolean } | undefined
  review(): { ok: boolean; findings: (Finding & { key: string })[] }
  spacing?: { profilesReused?: number; [detail: string]: unknown }
  report: { drawn: number; reused: number; [detail: string]: unknown }
  /** Glyph keys for a line of text, with joined alternates where they apply. */
  shape(text: string): string[]
}
/** Finish 72 drawn letters and figures as the 271-character western set. Accents and signs
 *  take their weight from the settings. Any of them can be drawn by hand instead. Missing
 *  drawings are listed in errors and never invented. */
export function latin(source: string | Letters, options?: LettersOptions): Letters
/** Only the characters in a text, for a font of just those. Accents and signs are made where
 *  the drawings allow it. Whatever is still to draw is listed in undrawn. */
export function characters(
  source: string | Letters,
  text: string,
  options?: LettersOptions,
): Letters & { undrawn: string[] }
export interface LogoOptions extends LettersOptions {
  /** A hex or named color. The default is black. */
  fill?: string
  /** The accessible name. The default is the word itself. */
  title?: string
}
export type Logo = {
  ok: boolean
  errors: string[]
  undrawn: string[]
  /** About these letters and the pairs that meet in this word. */
  findings: (Finding & { key: string })[]
  letters: Letters
  svg?: string
  width?: number
  height?: number
}
/** A word as one clean SVG path, cropped to its ink and spaced like the font it could become. */
export function logo(source: string | Letters, text: string, options?: LogoOptions): Logo
/** Build a typeface from notation text, a .letters file or a folder of them. */
export function letters(source: string, options?: LettersOptions): Letters

/** Retain the previous drawing and its optical spacing profiles between edits. */
/** Set penStep for interactive penFair previews. Redraw until no report is moving. */
export function createLetterSession(options?: { penStep?: number }): typeof letters

export type StemGap = {pair:string;internal:boolean;gap:number}
