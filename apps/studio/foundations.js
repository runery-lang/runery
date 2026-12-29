import { foundationNames } from '../../compose/foundation-names.mjs'
import { directions } from '../../compose/directions.mjs'
import { studioModel } from '../../compose/studio.mjs'
import { projectFormat } from '../../compose/studio-model.mjs'
import { booleans } from '../../dist/index.js'
import { useOperations } from './backend.js'
const ready = PathKitInit({ wasmBinary: Uint8Array.from(atob(WASM), (c) => c.charCodeAt(0)) }).then((p) =>
  useOperations(booleans(p)),
)
let model
self.onmessage = async ({ data: { id, init, family, state, word, study } }) => {
  try {
    await ready
    model ??= studioModel({ text: 'foundation ' + family + '\n', name: foundationNames[family] })
    if (init) {
      state = { values: { ...model.defaults, ...study?.values }, pins: {} }
      const initial = family === 'script' && !study ? await scriptView() : model.preview(state)
      postMessage({
        id,
        result: {
          format: projectFormat,
          source: family,
          state,
          initial,
          schema: model.schema,
          cuts: Object.fromEntries(directions[family] ?? []),
          word: typeof study?.word === 'string' ? study.word.slice(0, 160) : 'Folio',
        },
      })
    } else postMessage({ id, result: word === undefined ? model.preview(state) : model.draft(state, word) })
  } catch (e) {
    postMessage({ id, error: e.message })
  }
}

async function scriptView() {
  const bytes = Uint8Array.from(atob(SCRIPT_VIEW), (c) => c.charCodeAt(0))
  const view = await new Response(new Response(bytes).body.pipeThrough(new DecompressionStream('gzip'))).json()
  const keys = Object.keys(view.glyphs)
  const data = new DataView(Uint8Array.from(atob(view.pairs), (c) => c.charCodeAt(0)).buffer)
  view.pairs = []
  for (let i = 0; i < keys.length ** 2; i++) {
    const k = data.getInt16(i * 2, true)
    if (k) view.pairs.push([keys[Math.floor(i / keys.length)], keys[i % keys.length], k])
  }
  return view
}
