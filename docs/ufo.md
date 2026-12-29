# Edit a static instance in a font editor

A Unified Font Object (UFO) is a folder of editable sources. Runery exchanges UFO 3 through the local [Python compiler](../README.md#ship-a-font). A UFO captures the chosen instance. Keep the JavaScript source to retain parameters, components and drawing rules.

## Send a drawing

These commands use [Portico](../examples/portico.mjs), an example with three letters. Use your own design in its place.

```sh
npx runery ufo examples/portico.mjs --set reach=78 --strict --out Portico.ufo
```

Open the new directory in a UFO-capable editor. Move a point on the H or adjust its advance, then save. Runery refuses to replace an existing UFO. Choose a fresh name for each export.

In JavaScript, `writeUFO('Portico.ufo', font, { policy, strict: true, opentype })` reviews the source, writes the visible cubic boundaries in a temporary folder and reads them back. It compares control points, advances, named anchors and effective pairs before moving the directory into place.

## Bring an edited drawing back

Save the following as `edited.mjs` next to `Portico.ufo`.

```js
import { readUFO } from 'runery-lang/ufo'
import { review } from 'runery-lang/compose'

const { font, opentype, warnings } = readUFO('Portico.ufo')
for (const note of warnings) console.error(note)
const policy = { required: 'HIO', separated: true }
const report = review(font, { ...policy, strict: true })
if (!report.ok) console.error(report.findings)

export default { font, policy, opentype, word: 'OHIO' }
```

```sh
npx runery check edited.mjs --strict
npx runery proof edited.mjs --out edited.html
npx runery font edited.mjs --strict --out Edited.otf
```

Review all import warnings and the edited proof before compiling. `readUFO` returns a new static family. To turn a changed outline back into a live part, use it as a reference and update the corresponding recipe in your program. The import does not infer the original construction.

## Fixed-pitch fonts

When you request [a fixed cell](opentype.md#keep-letters-on-a-fixed-grid), `writeUFO` sets `postscriptIsFixedPitch` and the monospaced PANOSE proportion in `fontinfo.plist`. The Runery record in `lib.plist` also preserves the exact cell in 1,000-unit coordinates.

The reader checks the edited advances and effective kerning against that cell. If the editor drops the public flag, the saved Runery cell still applies. Set the flag to `false` to switch the design back to proportional spacing.

An external UFO with `postscriptIsFixedPitch` set to `true` can omit the Runery record. The reader derives the cell from the first positive advance after scaling to 1,000 units per em. A fractional cell, a conflicting advance or nonzero kerning stops import. Matching advances alone do not opt a UFO into fixed pitch.

## Exchange boundaries

- The public default layer supplies the ink. The reader decomposes components, converts curves to cubic geometry and scales other em sizes to 1,000 units. Contours must be closed. Unnamed anchors are omitted with a warning.
- Source keys survive through per-glyph metadata. Otherwise the reader uses the first Unicode mapping or the drawing name. Additional Unicode mappings and production names are retained for export. The compiler creates its own `.notdef`.
- Kerning groups become explicit pairs. Keep the original UFO to preserve classes, guides, other layers and editor-specific information.
- Unmodified Runery-generated feature data can round-trip. External or edited `features.fea` comes back as inert text in `features`. Inspect it and translate the needed rules into [OpenType options](opentype.md) before export. No arbitrary feature file is executed.
- The [UFO embedding bit list](https://unifiedfontobject.org/versions/ufo3/fontinfo.plist/) maps to [OpenType embedding flags](https://learn.microsoft.com/en-us/typography/opentype/spec/os2#fstype). Import honors the editor’s value, including a switch to preview or restricted embedding. Flags that cannot be represented in Runery cause a clear import error.
