import type { Letters } from './letters.mjs'
import type { FoundationName, FoundationSettings, FoundationRecipe, ResolvedRecipe } from './foundation.mjs'
export interface FoundationSession<N extends FoundationName> {
  snapshot(): ResolvedRecipe<N>
  lock(key: keyof FoundationSettings[N], locked?: boolean): void
  set(patch: Partial<FoundationSettings[N]>): boolean
  vary(seed: number,mode?: 'randomize' | 'vary'): Promise<boolean>
  replace(key: string, expression: string | null): boolean
  undo(): boolean
  redo(): boolean
  render(): Promise<{ recipe: ResolvedRecipe<N>; source: string; drawing: Letters }>
}
export function createFoundationSession<N extends FoundationName>(
  input: FoundationRecipe<N>,
): FoundationSession<N>
