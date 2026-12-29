// Public exports always use the family's own name and production glyph mapping.
// Old recorded experiments use the internal compatibility path in export.mjs.
import { mkdtempSync, rmSync, writeFileSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { fields } from '../dist/validation.js'
import { compile as build, writeFont as save, runCompiler, checkData } from './export.mjs'
export { ExportError } from './export.mjs'

function settings(options = {}) {
  fields(options, ['policy', 'strict', 'opentype'], 'export option')
  const { policy, strict, opentype = {} } = options
  return { policy, strict, opentype }
}

export function compile(font, options) {
  return build(font, settings(options))
}

export function writeFont(dest, font, options) {
  return save(dest, font, settings(options))
}

function inspect(font, text, options, svg) {
  const { bytes, verification } = font ?? {}
  const names = verification?.opentype?.names
  if (!(bytes instanceof Uint8Array) || !names)
    throw Error('Pass the result of compile() or compileVariable(), including bytes and verification')
  const request = { names, text, options, svg }
  // saveFont keeps the original OTF report and appends the exact web checksum.
  const web = ['wOFF', 'wOF2'].includes(String.fromCharCode(...bytes.subarray(0, 4)))
  const digest = web ? (verification.web?.sha256 ?? verification.sha256) : verification.sha256
  if (digest !== undefined) request.sha256 = digest
  checkData(request, 'shape')
  const dir = mkdtempSync(join(tmpdir(), 'runery-shape-'))
  try {
    writeFileSync(join(dir, 'font.otf'), bytes)
    writeFileSync(join(dir, 'request.json'), JSON.stringify(request))
    runCompiler('opentype_shape.py', [dir], 'shape')
    return JSON.parse(readFileSync(join(dir, 'proof.json'), 'utf8'))
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

export function shape(font, text, options = {}) {
  return inspect(font, text, options, false)
}

export function proofSVG(font, text, options = {}) {
  return inspect(font, text, options, true)
}
