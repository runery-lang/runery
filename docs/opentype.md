# From glyphs to words

The six letters of `office` can produce four drawings. In [Floe](../examples/opentype.mjs), both f stems and the i share one continuous crossbar. The second f reaches over the i and replaces its dot. Turn off ligatures and the three original drawings return.

The [compiler setup](../README.md) uses Node, Python and the pinned dependencies in [requirements.txt](../requirements.txt). Run `npx runery doctor` to see the active interpreter. Set `RUNERY_PYTHON` to use a different one. Drawing and the ordinary geometry SVG preview can run without Python.

## Try Floe

Run these commands from the repository root. With the package installed, put `node_modules/runery-lang/` in front of `examples/`.

```sh
npx runery check examples/opentype.mjs --strict
npx runery shape examples/opentype.mjs office --json
npx runery shape examples/opentype.mjs office --features liga=0,ss01=1 --out separate.svg
npx runery font examples/opentype.mjs --strict --out Floe.otf
npx runery font examples/opentype.mjs --strict --out Floe.woff2 --css Floe.css
```

The first shaped run produces `o f_f_i c e`. Open **separate.svg** to see the six separate drawings including the alternate i. The [shape command](cli.md#proof-the-compiled-outlines) also accepts variable designs.

Save the next program as `proof.mjs` beside your examples directory and run `node proof.mjs`. Both proofs come from one compilation.

```js
import { writeFileSync } from 'node:fs'
import { compile, proofSVG, shape } from 'runery-lang/export'
import floe from './examples/opentype.mjs'

const { font, policy, opentype } = floe
const built = compile(font, { policy, strict: true, opentype })

console.log(shape(built, 'office').glyphs)
// ['o', 'f_f_i', 'c', 'e']
console.log(shape(built, 'fée').glyphs)
// ['f', 'e', 'acutecomb', 'e']

writeFileSync('joined.svg', proofSVG(built, 'office life'))
writeFileSync('separate.svg', proofSVG(built, 'office life', {
  features: { liga: false, ss01: true },
  fill: '#c00', paper: '#fff', padding: 60,
}))
```

Try a different `stem` or `lean` with `font.set({ stem: 112, lean: 0.18 })` before compiling. The top anchors move with the pen. The italic angle in the font follows the selected lean.

## Choose an identity for each drawing

Every rule, kerning pair and proof uses the **source key** declared in `font.letter()` or `font.glyph()`. A production name identifies the glyph inside the font. A Unicode mapping makes a character select that glyph before shaping begins.

| Source key | Automatic production name | Automatic Unicode mapping |
| --- | --- | --- |
| `A` | `A` | U+0041 |
| a single space | `space` | U+0020 |
| `🚀` | `u1F680` | U+1F680 |
| `f_i` | `f_i` | Unencoded |
| `a.ss01` | `a.ss01` | Unencoded |

A single Unicode scalar maps to itself. Its default production name comes from the Adobe Glyph List where available, then `uniXXXX` or `uXXXXX`. Longer keys default to unencoded drawings and keep their names. Override any of these decisions in the `opentype` object.

```js
const glyphs = {
  acutecomb: { unicode: 0x0301 },
  blank: { name: 'space', unicode: [' ', 0x00a0] },
  'logo outline': { name: 'studioLogo', unicode: null },
}
```

The array gives two characters the same drawing. Use a ligature rule to combine consecutive characters. A string always names one key in a substitution, even when it has more than one character.

Production names accept ASCII letters, digits, dots and underscores, start with a letter or underscore and have a 63-character limit. The compiler supplies `.notdef`. Duplicate names, conflicting character mappings, isolated surrogates and unknown glyph references stop the build. Include at least one encoded character.

## Describe substitutions

Set `opentype.features` to an object of four-character feature tags and ordered rules. The following fragments assume the keys they mention are present in the family.

| Intent | Rule | Typical feature |
| --- | --- | --- |
| Change one glyph | `{ from: 'a', to: 'a.ss01' }` | `ss01` |
| Combine a sequence | `{ from: ['f', 'i'], to: 'f_i' }` | `liga` |
| Expand one glyph | `{ from: 'f_i', to: ['f', 'i'] }` | `ccmp` |
| Offer choices | `{ from: 'a', alternates: ['a.one', 'a.two'] }` | `salt` |
| Match neighbors | `{ before: ['r'], from: 's', after: ['t'], to: 's.narrow' }` | `calt` |

`before` and `after` describe adjacent source keys in input order. A nested list matches any one glyph in that position, e.g. `after: [["a","e","o"]]`. The matched neighbors stay in place. Put longer or more specific rules first. Use either `to` or `alternates`. An alternate selector is one-based, so `shape(built, 'a', { features: { salt: 2 } })` requests the second choice. Direct many-to-many replacement is unsupported.

For a ligature such as Floe's, use `ignoreMarks: true` when a combining mark between letters should travel with the joined drawing. This requires declared mark anchors.

## Seat accents and check kerning

Assign anchors to the final glyph in font units. Here an accent attaches to a base and can itself receive another accent.

```js
import { family, glyph, rect } from 'runery-lang'
import { compile } from 'runery-lang/export'

const font = family('Anchor study', {})
font.letter('I', () => glyph(300, rect(100, 0, 100, 700)).anchor('top', 150, 748))
font.letter('dotcomb', () => glyph(0, rect(-35, 0, 70, 70))
  .anchor('_top', 0, 0)
  .anchor('top', 0, 112))
font.kern('I', 'I', -12)

const built = compile(font, {
  strict: true,
  opentype: {
    glyphs: { dotcomb: { unicode: 0x0307 } },
    marks: ['top'],
    proofs: [
      { text: 'II', advance: 588 },
      { text: 'I\u0307', glyphs: ['I', 'dotcomb'], offsets: [[0, 0], [-150, 748]] },
    ],
  },
})
console.log(built.verification.opentype.proofs)
```

- A base receives marks at `top`. A mark attaches with `_top` and has zero advance.
- Adding `top` to the mark also enables stacking. Repeat the naming convention for `bottom` or another class.
- Encode the precomposed letters your readers need. A host can switch to a fallback font for `é` before shaping has a chance to decompose it. Floe builds `é` from the live `e` and acute outlines, then uses `ccmp` to send both `é` and `e\u0301` through the same mark positioning. Turn off `ccmp` to see the precomposed drawing.
- For a three-component ligature, assign `top_1`, `top_2`, `top_3` in input order. In Floe, try `f\u0301fi`, `ff\u0301i` and `ffi\u0301`. The same acute moves between components.
- Use `font.kern(left, right, amount)` with the keys that remain **after** substitution. A pair for `o` and `f_f_i` can differ from the pair for `o` and `f`. A spacing policy can also generate pair values.
- If you enable `policy.separated`, give it a predicate excluding combining marks from the unpositioned pair scan. Check accent placement on actual shaped text. [Floe](../examples/opentype.mjs) demonstrates both steps.

## Verify a run

Include a list of `opentype.proofs` when a build should fail if a word shapes incorrectly. Every proof needs `text`. Add any of `glyphs`, `advance`, `advances` and `offsets` as exact expectations. Omitting expectations records the observed run and still rejects missing glyphs. Editing proofs alone leaves static font bytes unchanged.

Each proof, `shape()` or `proofSVG()` can specify `features`, `script`, `language` and `direction`. HarfBuzz detects script and direction if omitted. Language defaults to `und`. Enabling a feature missing from this font fails the proof, which catches mistyped tags. Supply a BCP 47 language code such as `ar` and a script such as `Arab` where needed. Pass `variations: { wght: 600 }` to `shape()` or `proofSVG()` to inspect a compiled variable font at an axis location.

| Result field | Meaning |
| --- | --- |
| `glyphs` | Source keys returned in visual order |
| `clusters` | Original character index for each glyph cluster, counted in Unicode code points |
| `advances` | Pen movements in font units, including pair adjustments |
| `advance` | Total horizontal movement |
| `offsets` | Per-glyph placement relative to the pen, in y-up coordinates |

`proofSVG()` outlines the actual emitted glyphs at the shaped positions. Its paths carry `data-glyph` production names and `data-cluster` indexes. The SVG can be viewed without a font installation. Customize `title`, `fill`, `paper` and `padding`. The lighter `svg()` in the core library previews source keys and their advances directly.

To proof a saved OTF, WOFF or WOFF2 file, keep the report from `writeFont`, `writeVariable` or `saveFont`. Pass `{ bytes: readFileSync(path), verification }` to either proof function, where `verification` is the report for that file. Runery checks the file checksum before shaping. This works without running the drawing program again.

### Script coverage

Runery emits the supplied rules under the default OpenType language system. The tests exercise Latin ligatures and alternates, contextual substitution, decomposed accents, mark stacking, all three components of a ligature and Arabic initial, medial, final and isolated forms. The Arabic test verifies joining selection and right-to-left output order with simple geometric test glyphs.

Supply the actual contextual drawings, mark classes, features and representative language proofs your design needs. Each call shapes one horizontal run. Split mixed-direction paragraphs in the host application. The declarative API currently omits per-language lookup overrides, cursive GPOS attachment, vertical metrics and arbitrary feature-file imports. A passing proof checks its text under its chosen settings. Inspect words, lines and intended scripts with readers before shipping a typeface.

## Set production metadata

Use `opentype.metadata`. All fields are optional. The public compiler takes the family name from the drawing and uses a Regular style by default.

| Fields | Accepted values |
| --- | --- |
| `family`, `style`, `psName`, `version` | Unicode display names, ASCII PostScript name and a numeric version with up to three decimal places. The compiler derives the PostScript name and defaults to version 1.000. |
| `designer`, `manufacturer`, `description`, `trademark`, `sampleText` | Text for the corresponding OpenType name records |
| `vendorID`, `vendorURL`, `designerURL` | Four printable ASCII characters for the vendor ID and text for the URLs |
| `copyright`, `license`, `licenseURL`, `embedding` | Author-supplied names and terms. The OS/2 embedding field accepts `installable` (default), `editable`, `preview` or `restricted`. |
| `weight`, `width`, `italicAngle` | OS/2 weight 1–1000, width class 1–9 and degrees from vertical. Right-leaning letters have a negative angle. |
| `fixedPitch` | Optional integer cell advance from 1 to 32,767 font units. Omit it for proportional spacing. |
| `ascender`, `descender`, `lineGap`, `capHeight`, `xHeight`, `underlinePosition`, `underlineThickness` | Integer metrics in a 1,000-unit em. Use a nonpositive descender. |

## Keep letters on a fixed grid

Give each spacing glyph the same advance and set `opentype.metadata.fixedPitch` to that value. Here the narrow **I** and the wide **=** each occupy 600 units. The dot above the first **I** attaches without moving the pen.

```js
import { family, glyph, rect } from 'runery-lang'
import { writeFont } from 'runery-lang/export'

const cell = 600
const font = family('Signal Mono', {})
font.glyph('I', () => glyph(cell, rect(250, 0, 100, 680)).anchor('top', 300, 730))
font.glyph('=', () => glyph(cell, rect(84, 192, 432, 67), rect(84, 362, 432, 67)))
font.glyph(' ', () => glyph(cell))
font.glyph('dotcomb', () => glyph(0, rect(-40, 0, 80, 65)).anchor('_top', 0, 0))

const opentype = {
  metadata: { fixedPitch: cell },
  glyphs: { dotcomb: { unicode: 0x0307 } },
  marks: ['top'],
  proofs: [{ text: 'I\u0307 = I', advance: 3000, advances: [600, 0, 600, 600, 600, 600] }],
}
writeFont('SignalMono.woff2', font, { opentype, strict: true })
```

- The compiler checks exact advances before rounding. Spaces and unencoded alternates occupy one cell. Declared attachment marks and glyphs mapped exclusively to Unicode nonspacing or enclosing marks (`Mn`, `Me`) take zero advance. Give spacing and nonspacing characters separate glyphs.
- Keep kerning at zero, including adjustments generated by a spacing policy. Move ink inside the cell to tune a letter's sidebearings. Runery leaves your drawings and spacing intact.
- Substitutions must preserve total advance. A precomposed accent can expand into a letter and a zero-width mark. Combining two spacing letters into one cell would shorten the line, and a two-cell glyph would violate the single-cell width requirement.
- Variable masters may change shapes and weight while retaining the same cell. The compiler checks stored advances at the default and reads them back at every sampled location.

The generated `.notdef` also occupies one cell. Runery verifies the `post.isFixedPitch` flag, the monospaced PANOSE proportion, horizontal metrics and the advances HarfBuzz reads. Static CFF additionally stores a fixed-pitch flag and individual charstring widths. CFF2 uses the variable horizontal metrics. Web export compares the decoded tables with the original OpenType tables. The [UFO exchange](ufo.md#fixed-pitch-fonts) preserves the cell for editing.

## What the compiler checks

`compile(font, { policy, strict, opentype })` returns `{ bytes, verification }`. `writeFont(destination, font, options)` returns the verification record. Choose `.otf` for CFF, `.woff2` or `.woff` for a web font. A successful web build also returns `verification.web.css`. The destination changes only after verification succeeds.

Runery reviews the input, merges layers, compiles the actual exposed boundary, reopens the file and compares points, counters, areas and advances. The CFF writer rounds glyph advances to integers in the range 0–32,767. It checks the character map, probes even unencoded kerning pairs and substitutions with HarfBuzz, samples attachment positions and runs the requested Unicode proofs. `verification.opentype` reports the names, mappings, metadata, feature tags, substitution and attachment checks, and proof results.

Source or compiled geometry failures throw `ExportError` with `stage`, `findings` and `origins` keyed by glyph. The message shows up to eight findings, with errors first. The full list stays available in `findings`. Inspect the declaration, shared parts and controls before changing coordinates. Mapping and shaping errors identify the affected key, feature or proof in the message. See the [TypeScript declarations](../scripts/export.d.mts) and [executable regression cases](https://github.com/secondfret/runery-lang/blob/main/tests/opentype.test.mjs) for the exact API.
