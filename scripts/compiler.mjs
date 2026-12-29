// The consumer's environment takes precedence over a checkout-local venv.
// Never install tooling or modify the user's PATH from within a build.
import { existsSync, mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const executable = process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python'
const candidates = [
  process.env.VIRTUAL_ENV,
  resolve('.venv'),
  fileURLToPath(new URL('../.venv/', import.meta.url)),
]
export const python =
  process.env.RUNERY_PYTHON ||
  process.env.COUNTERFORM_PYTHON ||
  candidates
    .filter(Boolean)
    .map((dir) => join(dir, executable))
    .find((path) => existsSync(path)) ||
  (process.platform === 'win32' ? 'python' : 'python3')

/** Write only fully verified artifacts and rename within one filesystem. */
export function atomicWrite(destination, bytes) {
  const target = resolve(destination)
  const scratch = mkdtempSync(join(dirname(target), '.runery-'))
  try {
    const path = join(scratch, basename(target))
    writeFileSync(path, bytes)
    renameSync(path, target)
  } finally {
    rmSync(scratch, { recursive: true, force: true })
  }
}
