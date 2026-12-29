// Local compiler. Publish bytes only after independent read-back and checks.
import { spawnSync } from 'node:child_process'
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, extname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Family, family, glyph, Shape, snapshot, reviewer, visible } from '../dist/index.js'
import { brief } from '../dist/validation.js'
import { ops } from './runtime.mjs'
import { checkOutline } from './readback.mjs'
import { python } from './compiler.mjs'
import { saveFont } from './web.mjs'
import { origins, location, errorsFirst } from './diagnostics.mjs'
const root = fileURLToPath(new URL('../', import.meta.url))
export class ExportError extends Error {
  constructor(stage, message, findings = [], sources = {}) {
    super(message)
    this.name = 'ExportError'
    this.stage = stage
    this.findings = findings
    this.origins = sources
  }
}

export { errorsFirst }

function fail(stage, report, font) {
  if (report.ok) return
  const label = stage === 'source' ? 'Source checks' : 'Compiled checks'
  const findings = errorsFirst(report.findings)
  const sources = origins(font, findings)
  const details = findings
    .filter((h) => h.severity !== 'note')
    .slice(0, 8)
    .map((h) => {
      const site = location(sources[h.key]?.source)
      return h.key + ' ' + h.rule + ' @ ' + h.at.join(',') + ' ' + h.detail + (site ? ' (' + site + ')' : '')
    })
    .join(' / ')
  throw new ExportError(stage, label + ' failed. ' + details, findings, sources)
}

// Run on exact source metrics before rounding advances or dropping small
// pair values. Variable masters and static fonts use the same contract.
function nonspacing(value) {
  const text = Number.isInteger(value) && value >= 0 && value <= 0x10ffff ? String.fromCodePoint(value) : value
  return typeof text === 'string' && /^[\p{Mn}\p{Me}]$/u.test(text)
}

export function pitchPolicy(policy, opentype, face) {
  const cell = opentype?.metadata?.fixedPitch
  if (cell === undefined) return policy
  if (!Number.isInteger(cell) || cell < 1 || cell > 32767)
    throw new ExportError(
      'source',
      'opentype.metadata.fixedPitch must be an integer from 1 to 32767 font units',
    )
  const marks = Array.isArray(opentype.marks) ? opentype.marks : []
  if (policy.rules !== undefined && !Array.isArray(policy.rules)) throw Error('Supply an array of design rules')
  function fixedPitch({ keys, get, check }) {
    for (const key of keys) {
      const { glyph, advance } = get(key)
      const mapping = opentype.glyphs?.[key]?.unicode
      const codes = mapping === undefined ? [key] : Array.isArray(mapping) ? mapping : [mapping]
      const combining = codes.some(nonspacing)
      if (combining && !codes.every(nonspacing)) {
        check(key, 'fixedPitch', undefined, cell, {
          detail: 'Use separate glyphs for spacing and nonspacing Unicode mappings.',
        })
        continue
      }
      const mark = combining || marks.some((name) => Object.hasOwn(glyph.anchors, '_' + name))
      const expected = mark ? 0 : cell
      check(key, 'fixedPitch', advance, expected, {
        detail:
          'Expected advance ' +
          expected +
          (mark ? ' for a nonspacing mark' : '') +
          ', measured ' +
          advance +
          '.',
      })
    }
    for (const [left, right, amount] of face.pairs) {
      if (amount !== 0)
        check(left, 'fixedPitch', amount, 0, {
          detail: 'Kerning ' + JSON.stringify([left, right]) + ' changes the cell advance by ' + amount + '.',
        })
    }
  }
  return { ...policy, rules: [...(policy.rules ?? []), fixedPitch] }
}

export function runCompiler(script, args, stage, timeout = 30000) {
  const result = spawnSync(python, [join(root, 'scripts', script), ...args], {
    timeout,
    encoding: 'utf8',
    stdio: ['ignore', 'ignore', 'pipe'],
    env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1', PYTHONOPTIMIZE: '' },
  })
  if (result.error || result.status !== 0) {
    const reason =
      result.error?.message ??
      (result.stderr.trim() || 'process exited with ' + (result.signal ?? result.status))
    const hint = /ModuleNotFoundError|ImportError|ENOENT/.test(reason)
      ? ' Install the packages in requirements.txt and set RUNERY_PYTHON to that interpreter.'
      : ''
    const label =
      { shape: 'Shaping', variable: 'Variable font compiler', ufo: 'UFO compiler' }[stage] ?? 'Font compiler'
    throw new ExportError(stage, label + ' failed.' + hint + '\n' + reason)
  }
}

// JSON silently converts NaN to null (which means "unencoded") and drops
// undefined properties. Reject these before crossing the compiler boundary.
export function checkData(value, path = 'opentype', pending = new Set()) {
  if (value === null || typeof value === 'string' || typeof value === 'boolean' || Number.isFinite(value))
    return
  if (
    typeof value !== 'object' ||
    ![Object.prototype, Array.prototype, null].includes(Object.getPrototypeOf(value))
  )
    throw Error(path + ' must be plain JSON data with finite numbers')
  if (pending.has(value)) throw Error('Circular reference at ' + path)
  pending.add(value)
  for (const [key, entry] of Object.entries(value)) checkData(entry, path + '.' + key, pending)
  pending.delete(value)
}
export function compile(font, { policy = {}, strict = policy?.strict ?? false, opentype } = {}) {
  if (!(font instanceof Family)) throw Error('Pass a Runery family as the first argument to compile()')
  if (typeof strict !== 'boolean' || (policy?.strict !== undefined && typeof policy.strict !== 'boolean'))
    throw Error('strict must be true or false')
  const options = { ...brief(policy), ops, strict }
  if (typeof policy.required?.[Symbol.iterator] === 'function') options.required = [...policy.required]
  const check = reviewer(pitchPolicy(options, opentype, font))
  const before = check(font)
  fail('source', before, font)
  const snapshotData = snapshot(font)
  if (opentype !== undefined) {
    checkData(opentype)
    snapshotData.opentype = opentype
  }
  // Ship the actual reviewed boundary. Python independently computes a
  // second union from the original layers to verify the ink and topology.
  for (const g of snapshotData.glyphs) g.boundary = ops.outline(font.get(g.key))?.d ?? ''
  const dir = mkdtempSync(join(tmpdir(), 'runery-'))
  try {
    const dest = join(dir, 'proof.otf')
    const input = join(dir, 'outlines.json'),
      output = join(dir, 'readback.json')
    writeFileSync(input, JSON.stringify(snapshotData))
    runCompiler('font.py', [dest, input, output], 'compiler')
    const { verification, contours, metrics } = JSON.parse(readFileSync(output, 'utf8'))
    const baked = family(font.name + ' read back', {})
    const contracts = typeof options.expect === 'function' ? options.expect() : (options.expect ?? {})
    const boundary = []
    let maxPointChange = 0
    for (const { key, anchors } of snapshotData.glyphs) {
      const cs = contours[key].map((edges) => Shape.from(edges, true))
      const s = cs.length ? cs[0].compound(...cs.slice(1)) : null
      maxPointChange = Math.max(maxPointChange, checkOutline(key, ops.outline(font.get(key)), s))
      const expected = Object.hasOwn(contracts, key) ? contracts[key] : undefined
      const report = visible(key, s, expected, true)
      boundary.push(...report.findings.map((h) => ({ key, ...h })))
      let g = glyph(metrics.advances[key], ...(s ? [s] : []))
      for (const [name, pt] of Object.entries(anchors)) g = g.anchor(name, ...pt)
      baked.glyph(key, () => g)
    }
    for (const [a, b, v] of metrics.pairs) baked.kern(a, b, v)
    // Recheck both raw compiled contours and merged glyph / pair contracts.
    // The compiler returns the literal emitted contours, already oriented.
    // Never introduce extra nodes by doing a second boolean simplification.
    const after = reviewer(
      pitchPolicy({ ...options, ops: { ...ops, outline: (g) => g.layers[0] ?? null } }, opentype, baked),
    )(baked)
    const blocked = new Set(options.block ?? [])
    for (const h of boundary) {
      if (!after.findings.some((a) => a.key === h.key && a.rule === h.rule && a.at.join() === h.at.join())) {
        after.findings.push(h)
        if (h.severity === 'warning') after.summary.warnings++
        if (h.severity === 'error') after.summary.errors++
      }
      if (
        h.severity === 'error' ||
        (strict && h.severity === 'warning' && !options.advisory?.includes(h.rule)) ||
        blocked.has(h.rule)
      )
        after.ok = false
    }
    fail('compiled', after, font)
    const warnings = [...before.findings, ...after.findings].filter((h) => h.severity === 'warning')
    return {
      bytes: readFileSync(dest),
      verification: {
        ...verification,
        maxPointChange,
        source: before.summary,
        compiled: after.summary,
        warnings,
      },
    }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}
export function writeFont(dest, font, settings = {}) {
  if (typeof dest !== 'string' || !['.otf', '.woff', '.woff2'].includes(extname(dest).toLowerCase()))
    throw Error('Choose a filename ending in .otf, .woff or .woff2')
  return saveFont(dest, compile(font, settings))
}
