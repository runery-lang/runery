import type { Family, Schema } from '../dist/index.js'
import type { OpenTypeOptions, ExportOptions, ExportSummary } from './export.mjs'

export interface UFOImport {
  font: Family<{}>
  opentype: OpenTypeOptions
  /** External feature programs are returned as inert text. */
  features: string
  warnings: string[]
}
export interface UFOReport {
  format: 'UFO3'
  glyphs: number
  pairs: number
  maxPointChange: number
  source: ExportSummary
}
/** A static 1000-unit family from the default layer. Inspect warnings before re-exporting. */
export function readUFO(source: string): UFOImport
/** Save editable, merged cubic outlines. Never overwrites an existing directory. */
export function writeUFO<S extends Schema>(
  destination: string,
  font: Family<S>,
  options?: ExportOptions,
): UFOReport
