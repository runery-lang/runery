# Runery Mono

An upright monospace foundation for code and prose. The default cell is 600 units wide, and no pairs are adjusted. The drawings are plain `.letters` files.

| File | Contents |
| --- | --- |
| `0-metrics.letters` | Settings, controls, stroke weights and alignments |
| `1-pieces.letters` | Posts, bars, turns, arches, bowls, lobes and the spine |
| `2-lowercase.letters` | a to z |
| `3-capitals.letters` | A to Z |
| `4-figures.letters` | 0 to 9, &, Æ æ Œ œ ß Ð ð Þ þ |
| `5-code.letters` | ASCII punctuation |
| `6-alternates.letters` | Other constructions for 13 characters |
| `7-extended.letters` | Quotes, dashes, maths signs, arrows, § ¡ ¿ |
| `8-fractions.letters` | Shared small figures and slash for ¼ ½ ¾ |

## Specimen

Run `node examples/foundations/mono/specimen.mjs` to build all six presets. Open `output/specimen/index.html` offline to compare them, edit text and check alignment. The `fonts` folder contains the OTF and WOFF2 files.


## Commands

Run these from the repository root.

```sh
# An editable folder with mono.letters and recipe.json. It prints any drawing findings.
node examples/foundations/mono/build.mjs output/mono/mine --preset terminal --set weight=92,aForm=single

# The same with a font. --font compiles the drawn characters, --latin the 271 character set.
node examples/foundations/mono/build.mjs output/mono/mine --preset bold --latin

# List every control with its default and range.
node examples/foundations/mono/build.mjs --schema

# Render text. Leave the text out to see the whole set.
node examples/foundations/mono/proof.mjs output/mono/proof.png "Il1| 0Oo" "a[i] => {}" --set weight=110

# After editing a .letters file here, copy it into the generator.
node examples/foundations/mono/embed.mjs

# Check the ranges. Each command uses one core.
node examples/foundations/mono/sweep.mjs weights
node examples/foundations/mono/sweep.mjs corners 124
node examples/foundations/mono/sweep.mjs random 40 3

node --test tests/mono-*.test.mjs
```

Compiling needs Python with fontTools, as it does for the other foundations.

## Controls

| Group | Controls |
| --- | --- |
| Proportions | `width` `capHeight` `xHeight` `ascender` `descender` |
| Stroke | `weight` `contrast` `signWeight` |
| Curves | `squareness` `aperture` `shoulderJoin` |
| Construction | `crossbar` `mVertex` `wVertex` `footLength` `tailLength` |
| Signs | `axis` |
| Details | `dotForm` `dotScale` `dotLift` |
| Alternates | `aForm` `gForm` `iForm` `lForm` `rForm` `yForm` `zeroForm` `oneForm` `threeForm` `fourForm` `sevenBar` `tailForm` `starForm` |

`width` redraws the letters in a cell of 540 to 660 units. Strokes keep their weight, so nothing is stretched. There is no slant control, because a sloped mono needs its own drawings.

Presets are `light`, `regular`, `bold`, `terminal`, `plain` and `typewriter`.

## Editing

Run `node runery.mjs foundation study mono` for a managed family or start a file with `foundation mono`. Run `node runery.mjs studio study` to try the controls. After changing the shared source files, run `node examples/foundations/mono/embed.mjs` so the offline Studio and generator carry the latest drawings.

Coordinates start at the left edge of the cell. The setting `cell authored` keeps them there, including for narrow and asymmetric letters.

To use an alternate by hand, point the letter at it.

```
a: _a_single
```

To change one part, add a `replace` line, or save it under `parts` in a recipe.

```
replace E.arm: _bar(l=$cL,r=$(mono-edge-90),y=$waist)
```

The `thin`, `bar` and `dot` settings are formulas. Change `thick` for the pen or `contrast` for the horizontal reduction. The two shoulders in m use `_narrowArch`. A local change to `m.two` leaves the first shoulder alone.

## Lowercase g

Typewriter uses the swept ear and closed loop of `gForm=book`. Choose `open` for an open lower loop, `square` for a flat ear and squared bowls, or `tilt` for a sloping link and rounded ear. The original `double` and the single-storey `single` remain available. These are source choices. Each build exports the selected drawing.

```sh
node examples/foundations/mono/build.mjs output/mono/square --preset typewriter --set gForm=square --latin
```
