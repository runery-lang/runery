import { studioModel } from './compose/studio.mjs'
import { booleans } from './dist/index.js'
import { useOperations } from './apps/studio/backend.js'

const ready = PathKitInit({ wasmBinary: Uint8Array.from(atob(WASM), (c) => c.charCodeAt(0)) }).then(
  (pathkit) => {
    useOperations(booleans(pathkit))
    return studioModel(input)
  },
)
self.onmessage = async ({ data: { id, state, word } }) => {
  try {
    const model = await ready
    postMessage({ id, result: word === undefined ? model.preview(state) : model.draft(state, word) })
  } catch (e) {
    postMessage({ id, error: e.message })
  }
}
