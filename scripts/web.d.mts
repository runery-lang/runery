export type WebFormat = 'woff2' | 'woff'
export interface WebReport {
  format: WebFormat
  bytes: number
  originalBytes: number
  sha256: string
  tables: string[]
  family: string
  style: string
  italic: boolean
  weight: number
  stretch: number
  axes: Record<string, [min: number, defaultValue: number, max: number]>
  css?: string
}
export interface FaceOptions {
  display?: 'auto' | 'block' | 'swap' | 'fallback' | 'optional'
  family?: string
  /** URL of the same face in WOFF 1.0. */
  fallback?: string
}
/** Compress verified OTF bytes and compare each decoded table with the source. */
export function webfont(
  compiled: { bytes: Uint8Array },
  format?: WebFormat,
): { bytes: Uint8Array; web: WebReport }
/** Generate a CSS @font-face rule with the font's actual ranges. */
export function fontFace(web: WebReport, url: string, options?: FaceOptions): string
export function saveFont<V>(
  destination: string,
  compiled: { bytes: Uint8Array; verification: V },
): V & { web?: WebReport }
