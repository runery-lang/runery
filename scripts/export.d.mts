import type { Family, Schema, Policy, Issue, Point, SourceLocation } from '../dist/index.js'

/** A Unicode scalar, written as an integer or a single character (e.g. '𝔄'). */
export type Scalar = number | string

export interface GlyphMapping {
  /** Production name in the font. All other API references still use source keys. */
  name?: string
  /** Omit for the automatic mapping. Use null to keep even a single character unencoded. */
  unicode?: Scalar | readonly Scalar[] | null
}

export interface OpenTypeMetadata {
  family?: string
  style?: string
  /** PostScript name, up to 63 characters. Derived from family and style if omitted. */
  psName?: string
  /** Numeric version with up to three decimal places. Defaults to '1.000'. */
  version?: number | string
  designer?: string
  manufacturer?: string
  description?: string
  copyright?: string
  license?: string
  licenseURL?: string
  trademark?: string
  sampleText?: string
  vendorURL?: string
  designerURL?: string
  /** Four printable ASCII characters. */
  vendorID?: string
  /** OS/2 embedding bits, independent of the license text. */
  embedding?: 'installable' | 'restricted' | 'preview' | 'editable'
  /** OS/2 weight class, 1 through 1000. */
  weight?: number
  /** OS/2 width class, 1 through 9. */
  width?: number
  /** Fixed horizontal advance in font units, 1 through 32767. Nonspacing marks use zero. */
  fixedPitch?: number
  /** Degrees counterclockwise from vertical. A rightward lean is negative. */
  italicAngle?: number
  ascender?: number
  descender?: number
  lineGap?: number
  capHeight?: number
  xHeight?: number
  underlinePosition?: number
  underlineThickness?: number
}

/** Use a string for a glyph key, an array for an ordered sequence of keys. */
export type Substitution = {
  /** A nested array matches any one member at this position. */
  before?: readonly (string | readonly string[])[]
  after?: readonly (string | readonly string[])[]
  /** Match through intervening combining marks classified by the marks option. */
  ignoreMarks?: boolean
} & (
  | { from: string | readonly string[]; to: string; alternates?: never }
  | { from: string; to: readonly string[]; alternates?: never }
  | { from: string; alternates: readonly string[]; to?: never }
)

export interface ShapeOptions {
  /** Set a feature to true, false, or a 1-based alternate number. */
  features?: Readonly<Record<string, boolean | number>>
  direction?: 'ltr' | 'rtl'
  /** Four-letter script code such as Latn. Inferred from the text by default. */
  script?: string
  language?: string
}

/** Shape a real Unicode string with HarfBuzz and check any supplied expectations. */
export interface ShapingProof extends ShapeOptions {
  text: string
  glyphs?: readonly string[]
  advance?: number
  advances?: readonly number[]
  offsets?: readonly Point[]
}

export interface ShapingResult {
  text: string
  /** Glyph keys in visual order. */
  glyphs: string[]
  advance: number
  advances: number[]
  /** Local x/y placement from the pen position, in font units. */
  offsets: Point[]
  /** Index of the source cluster in Unicode code points, not UTF-16 code units. */
  clusters: number[]
}

export interface OpenTypeOptions {
  metadata?: OpenTypeMetadata
  glyphs?: Readonly<Record<string, GlyphMapping>>
  /** Feature tag to substitution rules, e.g. { liga: [{ from: ['f', 'i'], to: 'f_i' }] }. */
  features?: Readonly<Record<string, readonly Substitution[]>>
  /** Match top → _top. Use top_1 and top_2 for a two-component ligature. */
  marks?: readonly string[]
  proofs?: readonly ShapingProof[]
}

export interface OpenTypeReport {
  names: Record<string, string>
  unicode: Record<string, number[]>
  metadata: OpenTypeMetadata & {
    family: string
    style: string
    psName: string
    version: string
    weight: number
    width: number
    italicAngle: number
    vendorID: string
    embedding: NonNullable<OpenTypeMetadata['embedding']>
  }
  features: string[]
  substitutions: number
  markChecks: number
  proofs: ShapingResult[]
}

export interface ExportOptions {
  /** Checks are run both before export and on the reopened CFF contours. */
  policy?: Omit<Policy, 'ops'>
  /** Treat warnings as errors except rules explicitly marked advisory. */
  strict?: boolean
  opentype?: OpenTypeOptions
}

export interface ExportSummary {
  measurements: number
  glyphs: number
  errors: number
  warnings: number
  pairs: number
  connected: number
  worstJoin: number
}

export interface Verification {
  glyphs: number
  pairs: number
  maxAreaChange: number
  maxPointChange: number
  sha256: string
  source: ExportSummary
  compiled: ExportSummary
  warnings: Issue[]
  opentype: OpenTypeReport
  web?: import('./web.mjs').WebReport
}

export interface CompiledFont {
  bytes: Uint8Array
  verification: Verification
}

export interface ProofFont {
  bytes: Uint8Array
  verification: {
    opentype: Pick<OpenTypeReport, 'names'>
    sha256?: string
    web?: Pick<import('./web.mjs').WebReport, 'sha256'>
  }
}

export interface RunOptions extends ShapeOptions {
  /** Design coordinates for a CFF2 variable font. Omitted axes use their defaults. */
  variations?: Readonly<Record<string, number>>
}

export interface SVGOptions extends RunOptions {
  padding?: number
  fill?: string
  paper?: string
  title?: string
}

/** Compile checked, reproducible CFF OpenType bytes without installing a font. */
export function compile<S extends Schema>(font: Family<S>, options?: ExportOptions): CompiledFont
/** Write .otf, .woff or .woff2 atomically after source, emitted outline and shaping checks pass. */
export function writeFont<S extends Schema>(
  destination: string,
  font: Family<S>,
  options?: ExportOptions,
): Verification
/** Shape one horizontal run from OTF, WOFF or WOFF2 bytes and the matching verification report. */
export function shape(font: ProofFont, text: string, options?: RunOptions): ShapingResult
/** Standalone SVG of the final glyph outlines with HarfBuzz placement applied. */
export function proofSVG(font: ProofFont, text: string, options?: SVGOptions): string

/** Geometry failures keep the full machine-readable finding list. */
export class ExportError extends Error {
  constructor(
    stage: ExportError['stage'],
    message: string,
    findings?: Issue[],
    sources?: ExportError['origins'],
  )
  readonly origins: Record<
    string,
    {
      source?: SourceLocation
      owner?: string
      controls: string[]
      parts: Record<string, SourceLocation | undefined>
      bases: string[]
    }
  >
  readonly stage: 'source' | 'compiled' | 'compiler' | 'shape' | 'variable' | 'ufo'
  readonly findings: readonly Issue[]
}
