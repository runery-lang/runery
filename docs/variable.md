# Variable fonts

One drawing function can describe a whole design space. Runery draws the masters, checks that their visible boundaries match, and writes a CFF2 variable OpenType font. A browser can then vary the outlines, advances, pair adjustments and mark positions together.

## Try a small example

[The example](../examples/variable.mjs) draws H, I, O, T and a space. H, I and T share one post, and the O thins at its top and bottom. The weight axis runs from 300 to 850 and the width axis from 82% to 122%.

It is an example to look at. Draw your own letters for a new font, starting from [a first axis](#design-a-first-axis). The path below works in a checkout. With the package installed, put `node_modules/runery-lang/` in front of it.

```sh
npx runery compatibility examples/variable.mjs --json
npx runery doctor
npx runery shape examples/variable.mjs HOT --at wght=675,wdth=91 --out hot.svg
npx runery variable examples/variable.mjs --out Signal.otf
npx runery variable examples/variable.mjs --out Signal.woff2 --css signal.css
```

Compatibility checks run locally in Node. Export needs the Python compiler reported by `doctor`. Set `RUNERY_PYTHON` if your interpreter lives elsewhere.

Load the generated CSS, then try a headline such as **HOT**.

```css
.headline {
  font-family: Signal, sans-serif;
  font-variation-settings: "wght" 675, "wdth" 91;
}
```

Change the thickness of the shared post and compare H, I and T. Run compatibility after each change.

## Design a first axis

Save this module as `post.mjs`. Its column grows in three stages and the surrounding space contracts.

```js
import { family, rect } from 'runery-lang'
import { axis, interpolate } from 'runery-lang/variable'

export default {
  axes: [axis('wght', 300, 500, 850, { stops: [700] })],
  draw({ wght }) {
    const thick = interpolate(wght, { 300: 44, 500: 88, 700: 140, 850: 158 })
    const margin = interpolate(wght, { 300: 60, 850: 38 })
    return family('Post', { thick }).letter('I', p => rect(0, 0, p.thick, 700), margin)
  },
  instances: [
    { name: 'Medium', location: { wght: 500 } },
    { name: 'Semibold', location: { wght: 600 } },
  ],
  samples: [{ wght: 725 }],
  maxDrawError: 0.01,
  policy: { required: 'I', expect: { I: { bodies: 1, counters: 0 } } },
  strict: true,
  opentype: {
    metadata: { style: 'Medium' },
    proofs: [{ text: 'III', glyphs: ['I', 'I', 'I'] }],
  },
}
```

Run `npx runery variable post.mjs --out Post.otf`. The same API works from Node scripts.

```js
import { writeFileSync } from 'node:fs'
import { compileVariable, inspectVariable, writeVariable } from 'runery-lang/variable'
import { proofSVG, shape } from 'runery-lang/export'
import design from './post.mjs'

const report = inspectVariable(design)
if (!report.ok) {
  console.table(report.findings.filter(f => f.blocking))
} else {
  const compiled = compileVariable(design)
  const options = { variations: { wght: 725 } }
  console.log(shape(compiled, 'III', options).advances)
  writeFileSync('proof.svg', proofSVG(compiled, 'III', options))
  writeVariable('Post.woff2', design)
}
```

`compileVariable` returns `{ bytes, verification }` and includes the same inspection. `writeVariable` compiles once per call and atomically replaces its destination after verification. It accepts `.otf`, `.woff` and `.woff2`. For a compressed file, `verification.sha256` identifies the OpenType bytes and `verification.web.sha256` identifies the file. The [TypeScript example](https://github.com/secondfret/runery-lang/blob/main/tests/variable-usage.mts) shows axis inference, readonly coordinates and an explicit `VariableDesign<'wght' | 'wdth'>`.

## Independent axis groups

For a drawing whose changes add independently, specify a partition such as `axisGroups: [['wght', 'wdth'], ['opsz'], ['GRAD']]` and set a numeric `maxDrawError`. Keep interacting axes together. With three values per axis this example uses 13 masters including one shared default. A full grid would need 81. The 64-master limit still applies to the combined plan.

Runery compares interpolated outlines to fresh drawings at group midpoints, selected mixed locations, named instances and your own samples. Include difficult combinations in `samples`. Grouped designs also compare advances, kerning and anchors to fresh drawings with one extra unit of rounding tolerance. These probes can miss interactions. Verify shaping at the intended sizes. If a comparison fails, group the interacting axes, revise the drawing or add suitable stops.

Two base-alphabet studies use the continuous XBAR axis. They keep the construction fixed. Some other controls, including changing the number of storeys of a, can change contour structure and cannot use this interpolation directly.

```sh
npx runery variable examples/foundations/crossbar.mjs --out GeometricStudy.otf
npx runery variable examples/foundations/roman-crossbar.mjs --out RomanStudy.otf
```

## Choose masters intentionally

- `axis(tag, min, defaultValue, max, { name, stops })` declares an axis in user units. Its minimum, default, maximum and any extra stops become master values. A default at an endpoint is valid. Use four-character tags such as `wght`, `wdth` and `opsz`, or uppercase custom tags such as `SREF` with a descriptive name.
- By default, every combination of master values is drawn once, default first. Two axes with three values each need nine masters. The compiler accepts up to 64 masters. Plan a smaller grid first, then add stops where the drawing changes rapidly.
- Use a pure synchronous `draw(location)` returning a Runery family. The location includes every axis and is frozen. Use `interpolate` to express how a design variable changes between numeric stops. The helper interpolates linearly inside the given domain. Only `axis` determines master positions.
- `instances` names positions available in font menus. These positions can fall between masters. `samples` adds locations for testing. Either can omit coordinates to use axis defaults. Changing the samples leaves the font bytes unchanged.
- When several axes vary, each point follows a weighted combination of the neighboring masters along each axis. A nonlinear recipe can draw something different at an intermediate location. Set `maxDrawError` to redraw every intermediate sample and bound the largest Euclidean difference between corresponding outline points, including Bézier handles. The worst discrepancy is in `drawComparison`. This comparison covers geometry only. Use a policy rule to constrain metrics as well.

For example, a quadratic formula for stem thickness might differ from its interpolation by 16 units halfway between two masters. An extra master at that midpoint reduces the maximum drift to 4 units. Check the new master and both new intervals. A fresh drawing that changes topology fails comparison even with a generous error bound.

## Keep shapes compatible

Runery compares the **visible union** of each glyph. A new join between two overlapping components can change the segment count even if both source paths kept the same commands.

1. Preserve the family name, glyph keys and named anchors at every master. A blank space stays blank. A missing kerning pair contributes zero at that master. The compiler preserves changes through zero.
2. Keep each body and counter present. Give corresponding contours the same winding, segment sequence and line or cubic kinds. Avoid handles that collapse into lines and components that merely touch at one extreme.
3. Review `alignments`. The default `correspondence: 'nearest'` compares compatible contours by normalized knot positions. It may reorder contours or rotate their starting points without moving any knots. Similar islands can be ambiguous. With `correspondence: 'strict'`, any such change blocks export.
4. Test words at extremes, at intermediate positions and with kerning enabled. A stable segment count alone cannot guarantee that the right parts of two drawings correspond.

Write `policy` as a normal [review policy](checks.md) or a function of location. The example uses the latter to set the hairline for each weight. `strict: true` promotes warnings to blockers except explicitly advisory rules. `separated: true` checks pair collisions. Include [OpenType features and shaping proofs](opentype.md) in `opentype`. A proof runs at every tested location, so prefer expected glyph sequences for text with varying advances. The default axis values for `wght`, `wdth` and `slnt` determine the saved weight class, width class and italic angle respectively. Choose the metadata style for that default.

## Read a failure

`inspectVariable` reports `ok`, `masters`, planned `samples`, `alignments` and `findings`. A failed master prevents interpolation. Each finding gives a stage, location, rule, detail and blocking status. Where available it also includes the glyph key, contour, edge, source declaration, group owner, controls and participating parts. Indices start at zero.

| Stage | What to inspect |
| --- | --- |
| `source` | The original drawing, review policy and requested glyphs. |
| `compatibility` | Differences from the default master, especially `edge_count`, `edge_kind` and `anchor_set`. |
| `interpolation` | A crossing, collapsed ring, escaped counter or failed design rule between masters. |
| `comparison` | A fresh drawing at the same location drifted from the interpolated outline. |
| `compiled` | The actual serialized outlines, integer advances or shaped kerning failed review. |

`compileVariable` and `writeVariable` throw `VariableError` with `.findings` on these failures. Invalid options throw directly. Compiler and OpenType errors use `ExportError` with stage `variable`.

## What verification covers

Runery checks every master, the midpoint between each pair of adjacent values on every axis, **all combinations** of those values, every named instance and every explicit sample. The example's 3 × 3 master grid therefore gives a 5 × 5 verification grid. Sampling cannot establish correctness over the entire continuum. Add samples near sharp turns, tight joins or unusually close stops.

On export, FontTools builds the variation and layout tables. Runery reopens the final font, checks axes, names, glyph order and character mappings, and compares every emitted endpoint and handle with an independent interpolation. The maximum permitted displacement is 0.05 font units. `verification.maxPointChange` reports what was actually measured. OpenType stores user coordinates in 16.16 precision and normalized region peaks in 2.14 precision. Two distinct stops must remain distinct in both, and steep changes over very short intervals can exceed the readback tolerance.

HarfBuzz verifies advances, kerning, substitutions, mark placement and declared proofs. Advances and kerning must match integer master metrics exactly. Intermediate advances and kerning allow a one-unit rounding difference and mark offsets allow two. `verification.opentype` describes the default location, and `verification.readback` contains the proof results for each location. Use `proofSVG` on the compiled font to check the result visually.
