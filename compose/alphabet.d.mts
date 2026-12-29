import type { Family, Schema, Glyph, Ink, Expectations, DesignRule } from '../dist/index.js'
import type { Brief, SpacingReport, SpacingOptions, review } from './index.mjs'

/** The 72 characters the drawing supplies before completion. */
export const bases: string
/** A 271-character Western Latin set including regular and nonbreaking space. */
export const western: string
/** Each precomposed key maps to its base letter and combining character. */
export const accents: ReadonlyMap<string, readonly [string, string]>
export function baseLetter(key: string): string

/** Upright dimensions in font units. Slant is the horizontal shift per unit of rise. */
export interface LatinTheme {
  cap: number
  x: number
  stem: number
  hair: number
  slant: number
  mark: 'round' | 'soft' | 'square' | 'diamond'
  word: number
  /** Optional overrides for symbol bars, dot diameter and symbol stem thickness. */
  bar?: number
  dot?: number
  symbolStem?: number
}

/** Shift right and raise in the writing frame. Custom ink is upright. */
export interface AccentPlacement {
  /** Place the mark's nearest edge at this glyph anchor instead of using the optical gap. */
  anchor?: string
  /** Positive overlap into the bottom of the base for a joined cedilla or ogonek. */
  overlap?: number
  shift?: number
  raise?: number
  custom?: Ink
}

/** Reuse the mark recipes without applying the spacing pass. */
export function latinMarks(theme: LatinTheme): {
  readonly metrics: Readonly<{ bar: number; dot: number; symbolStem: number }>
  decorate(key: string, base: Glyph, options?: AccentPlacement): Glyph
  signs<S extends Schema>(core: Family<S>, options?: { dotlessI?: Glyph; /** Measure space along the lean. */ along?: boolean }): Map<string, Glyph>
}

export interface LatinOptions {
  /** Complete visible signs or composites in place of the corresponding automatic drawing. */
  overrides?: Readonly<Record<string, Glyph>>
  /** Extra Unicode scalars or named glyphs such as H.entry. */
  supplements?: Readonly<Record<string, Glyph>>
  placement?: Readonly<Record<string, AccentPlacement>>
  /** Separate glyphs only. Use latinMarks for a policy with connections. */
  policy?: Brief
  /** Require a single advance, retain base placement and center generated signs in the cell. */
  fixedPitch?: number
  spacing?: Pick<
    SpacingOptions,
    | 'minimum'
    | 'targets'
    | 'models'
    | 'exceptions'
    | 'deadband'
    | 'bearingFrame'
    | 'blend'
    | 'band'
    | 'maxTripleAdjustment'
    | 'slope'
    | 'rim'
    | 'depth'
    | 'step'
    | 'rhythm'
    | 'xHeight'
    | 'capHeight'
    | 'slant'
  > & { mode?: 'fit' }
  /** Upper bound in font units for a single triple correction after composing accents. */
  allowance?: number
}

export interface LatinReport {
  /** Total design keys, including unencoded alternates. */
  characters: number
  base: number
  accents: number
  word: number
  minimum: number
  changes: number
  triples: number
  tripleRepairs: number
  maxGrowth: number
  repairs: string[]
  targets: SpacingReport['targets'] | null
  signsMs: number
  baseSpacingMs: number
  extendedSpacingMs: number
}

/** Build a static, separately spaced Latin family. Use latinMarks for joined scripts. */
export function completeLatin<S extends Schema>(
  core: Family<S>,
  theme: LatinTheme,
  options?: LatinOptions,
): {
  font: Family<{}>
  opentype?: { metadata: { fixedPitch: number } }
  policy: Omit<Brief, 'expect' | 'rules'> & { expect: Record<string, Expectations>; rules: DesignRule[] }
  report: LatinReport
  review(): ReturnType<typeof review>
}
