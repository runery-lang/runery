import type { FoundationName, FoundationRecipe } from 'runery-lang/foundation'
import { registry, parameters, renderRecipe, varyRecipe } from 'runery-lang/foundation'
import { createFoundationSession } from 'runery-lang/foundation-session'
const roman = createFoundationSession({ name: 'roman', values: { stem: registry.roman.stem.max } })
roman.lock('stem')
roman.set({ hair: 25 })
const geo = createFoundationSession({ name: 'geometric' })
geo.set({ aForm: registry.geometric.aForm.choices[0] })
geo.replace('R.leg', '&bowl[waist] 475,0 e=flat')
await renderRecipe(geo.snapshot())
const result = await geo.render()
result.drawing.catalog()
roman.set({ xHeight: 500, serifStyle: 'wedge' })
const sample = await varyRecipe({ name: 'editorial', values: { gForm: 'single' } }, { seed: 3, locks: ['gForm'] })
await renderRecipe(sample)
geo.set({ dotForm: 'diamond', legForm: 'curved', gForm: 'double' })
await geo.vary(1234)
// @ts-expect-error Roman and geometric controls are separate
roman.set({ iBars: 'barred' })
// @ts-expect-error each lock must belong to the selected foundation
await varyRecipe({ name: 'editorial' }, { locks: ['weight'] })
// @ts-expect-error unsupported structural choice
parameters('geometric', { aForm: 'triple' })

// @ts-expect-error a mixed collection must retain the controls of each recipe's family
const invalid: FoundationRecipe<FoundationName> = { name: 'roman', values: { iBars: 'barred' } }
const mixed: FoundationRecipe<FoundationName>[] = [roman.snapshot(), geo.snapshot()]
for (const input of mixed) {
  const snapshot = createFoundationSession(input).snapshot()
  if (snapshot.name === 'geometric') geo.set({ iBars: snapshot.values.iBars })
}
