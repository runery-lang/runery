import { build, transformSync } from 'esbuild'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'

const root = fileURLToPath(new URL('../', import.meta.url))

export async function bundle(entry, options = {}) {
  const { outputFiles } = await build({
    absWorkingDir: root,
    tsconfigRaw: { compilerOptions: { alwaysStrict: true } },
    entryPoints: entry ? [entry] : [],
    bundle: true,
    platform: 'browser',
    target: 'es2022',
    format: 'iife',
    minify: true,
    write: false,
    plugins: [
      {
        name: 'browser-runtime',
        setup(builder) {
          builder.onResolve({ filter: /^\.\/(sources|letter-cache)\.mjs$/ }, ({ resolveDir }) => {
            if (resolveDir === resolve(root, 'compose')) return { path: resolve(root, 'apps/studio/local.js') }
          })
          builder.onResolve({ filter: /\/scripts\/runtime\.mjs$/ }, () => ({
            path: resolve(root, 'apps/studio/backend.js'),
          }))
        },
      },
    ],
    ...options,
  })
  return outputFiles[0].text
}

export function minifyStyle(css) {
  return transformSync(css, { loader: 'css', minify: true }).code
}
