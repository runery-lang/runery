import init from 'pathkit-wasm'
import { readFileSync } from 'node:fs'
import { booleans } from '../dist/index.js'

// PathKit 1.0.0's Emscripten wrapper installs two process-wide rethrow
// handlers synchronously. A library must leave its host's error policy alone.
function load() {
  const wasmBinary = readFileSync(new URL(import.meta.resolve('pathkit-wasm/bin/pathkit.wasm')))
  const events = ['uncaughtException', 'unhandledRejection']
  const previous = events.map((event) => new Set(process.rawListeners(event)))
  try {
    return init({ wasmBinary })
  } finally {
    for (const [i, event] of events.entries()) {
      for (const handler of process.rawListeners(event)) {
        if (!previous[i].has(handler)) process.removeListener(event, handler)
      }
    }
  }
}
export const ops = booleans(await load())
