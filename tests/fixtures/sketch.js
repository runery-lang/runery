import { bindings } from './recipes.js'

// The downloaded module uses exactly the same symbols, parameter context
// and one-glyph family as the test worker. Preserve the draft verbatim.
export function sketchFile(source, values, repaired, { version, license }) {
  return [
    '// Runery test sketch · ' + version,
    '// Save as Sketch.mjs. Run npx runery proof ./Sketch.mjs --out Sketch.html --strict',
    "import * as CF from 'runery-lang'",
    ...(repaired ? ["import { repairGlyph } from 'runery-lang/compose'"] : []),
    '',
    bindings,
    '',
    'const settings = ' + JSON.stringify(values, null, 2),
    '',
    'function draw(p) {',
    source,
    '}',
    '',
    "const font = family('Sketch', settings)",
    repaired ? "font.glyph('x', p => repairGlyph('sample', draw(p)).glyph)" : "font.glyph('x', draw)",
    'export default font',
    '',
    '/*',
    license,
    '*/',
    '',
  ].join('\n')
}
