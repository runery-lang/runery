import { pathToFileURL } from 'node:url'
import { branded } from './brand.mjs'
import { bundle, minifyStyle } from './browser-bundle.mjs'
import { readFileSync, writeFileSync } from 'node:fs'
const read = (name) => readFileSync(new URL('../' + name, import.meta.url), 'utf8')
export async function buildStudio() {
  const kit = (name) => readFileSync(new URL(import.meta.resolve('pathkit-wasm/' + name)))
  const pathkit = '/*' + kit('LICENSE') + '*/\n' + kit('bin/pathkit.js')
  const bytes = kit('bin/pathkit.wasm')
  const wasm = bytes.toString('base64')
  const foundations =
    pathkit +
    '\n' +
    (await bundle('apps/studio/foundations.js', {
      define: {
        WASM: JSON.stringify(wasm),
        SCRIPT_VIEW: JSON.stringify(
          readFileSync(new URL('../dist/studio-script.gz', import.meta.url)).toString('base64'),
        ),
      },
    }))
  const js = await bundle('apps/studio/main.js', {
    define: {
      __FOUNDATIONS__: JSON.stringify(foundations),
    },
  })
  const html = branded(read('apps/studio/index.html'))
    .replace('/*__CSS__*/', () => minifyStyle(read('apps/studio/style.css')))
    .replace('/*__APP__*/', () => js.replaceAll('</script', '<\\/script'))
  return html
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const html = await buildStudio()
  writeFileSync('dist/Runery.html', html)
  console.log('Built standalone Runery.html (' + Math.round(Buffer.byteLength(html) / 1024) + ' KiB)')
}
