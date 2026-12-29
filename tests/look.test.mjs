import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { test } from 'node:test'
import { crc32, inflateSync } from 'node:zlib'

// Read back the actual file with no image libraries or browser.
function decode(path) {
  const bytes = readFileSync(path)
  assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a')
  let offset = 8
  function chunk(type) {
    const length = bytes.readUInt32BE(offset)
    assert.equal(bytes.toString('ascii', offset + 4, offset + 8), type)
    const data = bytes.subarray(offset + 8, offset + 8 + length)
    assert.equal(
      bytes.readUInt32BE(offset + 8 + length),
      crc32(bytes.subarray(offset + 4, offset + 8 + length)),
    )
    offset += length + 12
    return data
  }
  const header = chunk('IHDR')
  assert.deepEqual([...header.subarray(8)], [8, 0, 0, 0, 0])
  const width = header.readUInt32BE(0),
    height = header.readUInt32BE(4)
  const pixels = inflateSync(chunk('IDAT'))
  assert.equal(chunk('IEND').length, 0)
  assert.equal(offset, bytes.length)
  assert.equal(pixels.length, (width + 1) * height)
  for (let y = 0; y < height; y++) assert.equal(pixels[y * (width + 1)], 0)
  return { width, height, pixel: (x, y) => pixels[y * (width + 1) + x + 1] }
}

function project(t, code) {
  const dir = mkdtempSync(join(tmpdir(), 'Runery look '))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  if (code)
    writeFileSync(
      join(dir, 'draft.mjs'),
      `import {family, glyph, rect, oval, path} from ${JSON.stringify(new URL('../dist/index.js', import.meta.url).href)}\n` +
        code,
    )
  function cli(status, command, ...args) {
    const r = spawnSync(process.execPath, [resolve('runery.mjs'), command, '--json', ...args], {
      cwd: dir,
      encoding: 'utf8',
      timeout: 20000,
      env: { ...process.env, RUNERY_PYTHON: join(dir, 'no interpreter') },
    })
    assert.equal(r.status, status, r.stderr + r.stdout)
    return JSON.parse(status ? r.stderr : r.stdout)
  }
  const path = join(dir, 'ink.png')
  const look = (...args) => cli(0, 'look', ...args, '--out', path)
  return { cli, look, path, dir }
}

test('look composites nonzero contours and additive layers before antialiasing', (t) => {
  const { look, path } = project(
    t,
    `
    const font = family('Draft', {})
    const box = rect(0, 0, 500, 700), inside = rect(100,100,300,500)
    font.letter('O', () => glyph(600, box.compound(inside.reverse())))
    font.letter('S', () => glyph(600, box.compound(inside)))
    font.letter('L', () => glyph(600, box, inside.reverse()))
    font.letter('T', () => glyph(600, rect(0,0,255,700), rect(255,0,245,700).reverse()))
    font.letter('C', () => glyph(600, oval(250,350,250,350)))
    font.letter('X', () => {throw Error('unfinished letter')})
    export default {font, policy: {strict:true,required:'XYZ'}, word:'OSLTC'}
  `,
  )
  const report = look('draft.mjs', '--size', '100')
  const { width, height, pixel } = decode(path)
  assert.deepEqual([width, height], [332, 102])
  assert.deepEqual(
    [report.width, report.height, report.size, report.origin, report.lines[0].baseline],
    [332, 102, 100, 16, 86],
  )
  assert.equal(pixel(41, 51), 255) // O counter
  assert.equal(pixel(21, 51), 0)
  assert.equal(pixel(101, 51), 0) // same winding
  assert.equal(pixel(161, 51), 0) // reversed second layer
  assert.equal(pixel(221, 51), 0) // a half-pixel seam joins without a halo
  let area = 0,
    partial = 0
  for (let y = 0; y < height; y++)
    for (let x = 256; x < width; x++) {
      const p = pixel(x, y)
      area += 1 - p / 255
      if (p > 0 && p < 255) partial++
    }
  assert.ok(Math.abs(area - Math.PI * 25 * 35) < 8)
  assert.ok(partial > 80)
})

test('look keeps spaces, signed bearings, accents, descenders and effective rounded pairs across lines', (t) => {
  const { look, path } = project(
    t,
    `
    const f = family('Sign', {})
    f.letter('Á', () => glyph(500.5,rect(-100,-250,700,950),rect(100,850,100,100)))
    f.letter('V', () => glyph(500.5,rect(50,0,200,700)))
    f.letter(' ', () => glyph(250))
    f.letter('🌊', () => glyph(200, rect(0,0,200,200)))
    f.kern('Á','V',-80).kern('V','Á',-51.5)
    f.spacing((a,b,l,r) => l==='Á' && r==='V'?{ required:-41.5 }:undefined)
    export default f
  `,
  )
  const lines = ['ÁVÁ', ' 🌊 ']
  const report = look('draft.mjs', ...lines, '--size', '100')
  assert.deepEqual(report.lines[0].offsets, [0, 458, 906])
  assert.equal(report.lines[0].advance, 1406)
  assert.deepEqual(report.lines[1].keys, [...' 🌊 '])
  assert.deepEqual(report.lines[1].offsets, [0, 250, 450])
  const { width, height, pixel } = decode(path)
  assert.equal(width, 193)
  assert.equal(report.origin, 26)
  assert.deepEqual(
    report.lines.map((l) => l.baseline),
    [111, 249],
  )
  assert.equal(pixel(16, 130), 0)
  assert.equal(pixel(36, 16), 0)
  assert.equal(pixel(175, 120), 0)
  assert.equal(pixel(51, 245), 0)
  assert.equal(pixel(50, 245), 255)
  assert.equal(pixel(width - 1, height - 1), 255)
  const first = readFileSync(path)
  look('draft.mjs', lines.join('\r\n'), '--size', '100')
  assert.deepEqual(readFileSync(path), first)
})

test('look applies a preset, then edits, and supports uncompiled variable locations', (t) => {
  const { cli, look, path, dir } = project(t)
  const program = resolve('examples/portico.mjs'),
    file = join(dir, 'saved.json')
  writeFileSync(file, JSON.stringify(cli(0, 'preset', program, '--set', 'reach=45')))
  look(program, '--preset', file)
  const original = readFileSync(path)
  look(program, '--preset', file, '--set', 'reach=78')
  const edited = readFileSync(path)
  assert.ok(!edited.equals(original))
  look(program, 'OHIO', '--set', 'reach=78')
  assert.deepEqual(readFileSync(path), edited)
  assert.ok(look(program, 'OHIO', '--fair').ok)
  const variable = resolve('examples/variable.mjs')
  const r = look(variable, 'HOTTO', '--at', 'wght=650')
  assert.deepEqual(r.at, { wght: 650, wdth: 100 })
  assert.deepEqual(r.lines[0].keys, [...'HOTTO'])
  assert.match(cli(2, 'look', variable, '--out', path, '--at', 'wght=900').error, /wght/)
  assert.match(cli(2, 'look', variable, '--out', path, '--set', 'foo=0').error, /--at/)
  assert.match(cli(2, 'look', program, '--out', path, '--at', 'wght=600').error, /variable/)
})

test('look draws a single location before the variable grid or other masters are ready', (t) => {
  const { cli, look, path } = project(
    t,
    `
    const axes = Array.from({length:7}, (_,i) => ({tag:'AX0'+i, min:0, default:0, max:1}))
    function draw(location) {
      if (location.AX00 !== 0.5 || location.AX06 !== 0) throw Error('unfinished master')
      const f = family('Orbit', {})
      // A cubic loop closes on its own starting knot.
      f.letter('o', () => glyph(500, path(0,0).cubic(-300,800,900,800,0,0).close()))
      return f
    }
    export default { axes, draw }
  `,
  )
  const report = look('draft.mjs', 'o', '--size', '100', '--at', 'AX00=0.5')
  assert.equal(report.at.AX06, 0)
  const { pixel } = decode(path)
  assert.equal(pixel(Math.round(report.origin) + 15, report.lines[0].baseline - 30), 0)
  assert.match(cli(2, 'look', 'draft.mjs', 'o', '--out', path, '--at', 'XXXX=0').error, /Unknown axis XXXX/)
})

test('look validates sample and resource limits before replacing an existing image', (t) => {
  const { cli, look, path } = project(
    t,
    `
    const f = family('Keys', {})
    f.letter('i.ss01', () => glyph(100,rect(0,0,100,100)))
    f.letter('A', () => glyph(1000,rect(0,0,1000,1000)))
    f.letter('-', () => glyph(250,rect(0,200,200,100)))
    export default f
  `,
  )
  assert.deepEqual(look('draft.mjs').lines[0].keys, ['i.ss01', 'A', '-'])
  const before = readFileSync(path)
  for (const [args, reason] of [
    [['A', 'B'], /line 2.*B/],
    [[''], /sample/],
    [['A', '--size', 'abc'], /--size/],
    [['A', '--size', '2049'], /2048/],
    [['A'.repeat(4097)], /4096/],
    [['A\n'.repeat(65)], /64/],
    [['AAAA', '--size', '2048'], /8192/],
    [['AA', 'AA', '--size', '2048'], /megapixels/],
  ])
    assert.match(cli(2, 'look', 'draft.mjs', ...args, '--out', path).error, reason)
  assert.match(cli(2, 'look', 'draft.mjs').error, /--out/)
  assert.match(cli(2, 'look', 'draft.mjs', '--out', 'ink.svg').error, /\.png/)
  assert.match(cli(2, 'look', 'draft.mjs', '--out', path, '--features', 'liga=1').error, /shape/)
  assert.deepEqual(readFileSync(path), before)
  assert.deepEqual(cli(0, 'look', 'draft.mjs', '--out', path, '--', '--').lines[0].keys, ['-', '-'])
  assert.ok(cli(0, 'look', 'missing.mjs', '--help').commands.look)
})
