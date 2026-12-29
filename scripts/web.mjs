// Web wrappers are derived from the exact OpenType bytes that passed readback.
import { createHash } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { fields } from '../dist/validation.js'
import { extname, basename, join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { atomicWrite, python } from './compiler.mjs'

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex')
function checkedSource(compiled) {
  const { bytes, verification } = compiled ?? {}
  if (!(bytes instanceof Uint8Array)) throw Error('Pass the result of compile() or compileVariable()')
  if (String.fromCharCode(...bytes.subarray(0, 4)) !== 'OTTO')
    throw Error('Web font verification failed. Expected OpenType CFF or CFF2 bytes.')
  if (verification?.sha256 !== undefined && verification.sha256 !== sha256(bytes))
    throw Error('The font bytes do not match this verification report')
  return bytes
}

export function saveFont(destination, compiled) {
  const format = extname(destination).slice(1).toLowerCase()
  if (format === 'otf') {
    atomicWrite(destination, checkedSource(compiled))
    return compiled.verification
  }
  const { bytes, web } = webfont(compiled, format)
  const css = fontFace(web, encodeURIComponent(basename(destination)))
  atomicWrite(destination, bytes)
  return { ...compiled.verification, web: { ...web, css } }
}

export function webfont(compiled, format = 'woff2') {
  if (!['woff', 'woff2'].includes(format)) throw Error('Choose woff2 or woff for web export')
  const source = checkedSource(compiled)
  // Large fonts can fill a synchronous child process pipe. As with the other
  // compilers, exchange complete binary files in a private temporary folder.
  const dir = mkdtempSync(join(tmpdir(), 'runery-web-'))
  try {
    writeFileSync(join(dir, 'font.otf'), source)
    const r = spawnSync(python, [fileURLToPath(new URL('./web.py', import.meta.url)), format, dir], {
      timeout: 120000,
      stdio: ['ignore', 'ignore', 'pipe'],
      encoding: 'utf8',
      env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1', PYTHONOPTIMIZE: '' },
    })
    if (r.error || r.status !== 0) {
      const reason = r.error?.message ?? (r.stderr?.trim() || r.signal || 'Unknown compiler error')
      throw Error(
        'Web font verification failed. ' + reason + ' Run runery doctor to check Python dependencies.',
      )
    }
    const meta = JSON.parse(readFileSync(join(dir, 'report.json'), 'utf8'))
    const bytes = readFileSync(join(dir, 'encoded.bin'))
    if (
      meta.format !== format ||
      meta.originalBytes !== source.length ||
      bytes.length !== meta.bytes ||
      bytes.toString('ascii', 0, 4) !== (format === 'woff2' ? 'wOF2' : 'wOFF') ||
      meta.sha256 !== sha256(bytes)
    )
      throw Error('Unexpected ' + format + ' output')
    return { bytes, web: meta }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

// Escape CSS strings including line breaks and inline style end tags.
const quote = (s) =>
  '"' + s.replace(/[\x00-\x1f\x7f"\\<>]/g, (c) => '\\' + c.codePointAt(0).toString(16) + ' ') + '"'
export function fontFace(web, url, options = {}) {
  fields(options, ['display', 'family', 'fallback'], 'fontFace option')
  const { display = 'swap', family = web?.family, fallback } = options
  if (!['auto', 'block', 'swap', 'fallback', 'optional'].includes(display)) throw Error('Invalid font-display')
  if (!['woff', 'woff2'].includes(web?.format)) throw Error('Use a WebReport from webfont()')
  for (const v of [url, family, ...(fallback === undefined ? [] : [fallback])])
    if (typeof v !== 'string' || !v.trim()) throw Error('Supply a nonempty font URL and family')
  if (fallback !== undefined && web.format !== 'woff2')
    throw Error('Only WOFF2 sources can specify a WOFF fallback')
  const source = (url, fmt) => 'url(' + quote(url) + ') format("' + fmt + '")'
  const src = source(url, web.format) + (fallback ? ',\n       ' + source(fallback, 'woff') : '')
  const { wght, wdth, ital, slnt } = web.axes
  const weight = wght ? wght[0] + ' ' + wght[2] : web.weight
  const width = wdth ? wdth[0] + '% ' + wdth[2] + '%' : web.stretch + '%'
  const styles =
    ital && ital[0] === 0 && ital[2] === 1
      ? ['normal', 'italic']
      : slnt
        ? ['oblique ' + -slnt[2] + 'deg ' + -slnt[0] + 'deg']
        : [web.italic ? 'italic' : 'normal']
  return styles
    .map((style) =>
      [
        '@font-face {',
        '  font-family: ' + quote(family) + ';',
        '  src: ' + src + ';',
        '  font-weight: ' + weight + ';',
        '  font-style: ' + style + ';',
        ...(wdth || web.stretch !== 100 ? ['  font-stretch: ' + width + ';'] : []),
        '  font-display: ' + display + ';',
        '}\n',
      ].join('\n'),
    )
    .join('\n')
}
