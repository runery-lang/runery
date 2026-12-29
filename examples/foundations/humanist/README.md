# Runery Humanist Sans

A proportional sans drawn as if with a broad nib: open mouths, leaning counters, classical capital widths and slanted pen cuts. The drawings are plain `.letters` files.

| File | Contents |
| --- | --- |
| `0-metrics.letters` | Settings, controls, pens, the leaning ellipse, alignments and widths |
| `1-pieces.letters` | Stem, bar, oval, open bowl, eye, arch, bowl, hook, lobe, figure bowl and spine |
| `2-lowercase.letters` | a to z, with both forms of g and y |
| `3-capitals.letters` | A to Z |
| `4-figures.letters` | 0 to 9, &, Æ æ Œ œ ß Ð ð Þ þ |
| `5-alternates.letters` | Single-storey a, hooked l |
| `6-signs.letters` | Caret |

## Commands

Run these from the repository root.

```sh
# An editable folder with humanist.letters and recipe.json. It prints any drawing findings.
node examples/foundations/humanist/build.mjs output/humanist/mine --preset book --set weight=92,aForm=single

# The same with a font. --font compiles the drawn characters, --latin the 271 character set.
node examples/foundations/humanist/build.mjs output/humanist/mine --preset bold --latin

# List every control with its default and range.
node examples/foundations/humanist/build.mjs --schema

# Render text. Leave the text out to see the whole set.
node examples/foundations/humanist/proof.mjs output/humanist/proof.png "Handgloves" --set weight=110,slant=8

# After editing a .letters file here, copy it into the generator.
node examples/foundations/humanist/embed.mjs

# Check the ranges. Up to four workers share the settings. --jobs 1 uses one.
node examples/foundations/humanist/sweep.mjs weights
node examples/foundations/humanist/sweep.mjs edges
node examples/foundations/humanist/sweep.mjs studies
node examples/foundations/humanist/sweep.mjs random 100 3 --verbose

node --test --test-concurrency=4 tests/humanist-*.test.mjs
```

Compiling needs Python with fontTools, as it does for the other foundations.

## Controls

| Group | Controls |
| --- | --- |
| Proportions | `width` `capHeight` `xHeight` `ascender` `descender` `classic` |
| Stroke | `weight` `contrast` `capWeight` `stress` |
| Curves | `roundness` `aperture` `branch` `shoulder` |
| Terminals | `penCut` `terminalCut` `flare` |
| Construction | `crossbar` `eSlope` `mSplay` `mVertex` `legLength` `tailLength` `earLength` |
| Alternates | `aForm` `gForm` `yForm` `uForm` `lForm` `legForm` `zeroForm` `fourForm` `sevenBar` |
| Details | `dotForm` `dotScale` `dotLift` |
| Posture and spacing | `slant` `spacing` `wordSpace` |

`stress` leans the counters, which thins 11 and 5 o'clock like a held pen. `classic` moves the capitals from even widths toward inscriptional ones. `width` scales counters and never stems. `slant` shears the finished upright drawing. It is an oblique and not a separate italic.

Presets are `regular`, `light`, `bold`, `oblique`, `book`, `wayfinding`, `inscription`, `narrow` and `primer`. Ten more studies are in `compose/humanist-directions.mjs`.

## What is checked

Every control at both ends of its range, seven weights, all presets and all studies pass every drawing check without a warning. Random combinations of all controls keep sound anatomy, and more than half of them draw curvature advice, most often on `&`, `S` and `s`. A strict compile treats that advice as a failure. If an unusual mix does not compile, run `build.mjs` without `--font` to see which letter to adjust.

`compose/humanist-review.mjs` measures the features that make the design humanist, after removing the slant: the mouths of a c e s C G S, the pen angle of o and O, the joins of n h b p, the eye of e, small counters, the dots of i and j, the bars of t and f, and the width of O against E.

## Preview

Start a drawing with `foundation humanist` and open its folder with
`node runery.mjs studio FOLDER`. The generator applies spacing and alternates once.

## Editing

An alternate is a piece. Point the letter at it.

```
a: _a_single
```

Letters are laid out from the center of their main stem, and side bearings are fitted afterward. To change one part, add a `replace` line, or save it under `parts` in a recipe.

```
replace F.arm: _bar(l=0,r=$(cE-90),y=$waist,h=$ch)
```

This works for parts named in the letter's own row. The arms of E, Æ and Œ come from the shared `_arms` piece, so edit that piece or give the letter its own row.

`thin` is a plain number, so keep it near `thick*.79` when you change the weight by hand.
