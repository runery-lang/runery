import type { Family, Schema, Control, Patch, Preset, Policy, Issue } from '../dist/index.js'
import type { OpenTypeOptions, ExportError, ExportSummary, Verification } from './export.mjs'

export interface DesignBrief<S extends Schema> {
  format: 'runery-brief/1'
  family: string
  unitsPerEm: 1000
  keys: string[]
  controls: { [K in keyof S]: Control & { current: number; users: string[] } }
  parts: Record<string, string[]>
  groups: Record<string, string[]>
  pinned: {
    glyph: string
    part: string
    args?: Readonly<Record<string, number | string | boolean>>
    bindings: Patch<S>
  }[]
}

/** JSON Schema for the array accepted by compareProposals and selectFont. */
export interface ProposalSchema<S extends Schema> {
  $schema: 'https://json-schema.org/draft/2020-12/schema'
  title: string
  description: string
  type: 'array'
  minItems: 1
  maxItems: number
  items: {
    type: 'object'
    additionalProperties: false
    properties: {
      [K in keyof S]:
        | { type: 'number'; const: number }
        | { type: 'number'; minimum: number; maximum: number; default: number }
    }
  }
}

/** Constrain ordered edits to a live family's keys, bounds and optional locks. */
export function proposalSchema<S extends Schema>(
  font: Family<S>,
  options?: Pick<ProposalOptions<NoInfer<S>>, 'locked'>,
): ProposalSchema<S>

export interface ProposalOptions<S extends Schema> {
  policy?: Omit<Policy, 'ops'>
  /** Locked control values are read from the live family before the first trial. */
  locked?: readonly (keyof S & string)[]
}

export interface ProposalTrial<S extends Schema> {
  index: number
  proposal: Patch<S>
  ok: boolean
  changed?: string[]
  findings: Issue[]
  sources?: ExportError['origins']
  summary?: ExportSummary
  stage?: ExportError['stage']
  duplicate?: boolean
  duplicateOf?: number
  error?: string
  preset?: Preset<S>
}

export type Selection<S extends Schema> = {
  family: string
  locked: string[]
  trials: ProposalTrial<S>[]
} & (
  | { ok: false }
  | (Preset<S> & {
      ok: true
      selected: number
      changed: string[]
      verification: Verification
    })
)

/** Inspect control ranges, active dependencies, group ownership and local overrides. */
export function designBrief<S extends Schema>(font: Family<S>): DesignBrief<S>
/** Evaluate each unique patch against the starting family. Strict review is on by default. */
export function compareProposals<S extends Schema>(
  font: Family<S>,
  proposals: readonly Patch<NoInfer<S>>[],
  options?: ProposalOptions<NoInfer<S>> & { strict?: boolean },
): { ok: boolean; family: string; locked: string[]; trials: ProposalTrial<S>[]; accepted: Preset<S>[] }
/** Write the first candidate to pass strict source and compiled review. Restores all controls. */
export function selectFont<S extends Schema>(
  destination: string,
  font: Family<S>,
  proposals: readonly Patch<NoInfer<S>>[],
  options?: ProposalOptions<NoInfer<S>> & { opentype?: OpenTypeOptions },
): Selection<S>
