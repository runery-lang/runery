# Optional foundation controls

A foundation can be referenced in ordinary source. This is the entire [short study](../examples/foundations/short.letters).

```text
let w=.9
foundation geometric width=$w serif=48 cup=8
replace R.leg: bend($(230*w),$pBar,overlap=14) pin 0,0 at &bowl[waist]
```

```sh
npx runery foundation geometric --schema
npx runery draw signs study Runery < examples/foundations/short.letters
npx runery links signs R.leg source
npx runery links signs R.leg fields
echo 'replace R.leg: with(k=.65)' | npx runery draw signs edits Runery
echo 'let w=.96' | npx runery draw signs edits Runery
echo 'replace R.leg: default' | npx runery draw signs edits Runery
```

Use one foundation per design. Local settings and letter rows take precedence. To edit a named part, use `with(...)` on a generated or custom drawing. For example, `replace R.leg: with(run=220,k=.65)` changes reach and curvature while the drop follows `$pBar` and the pin follows the bowl. Named parameters on a `_piece` work the same way.

- `draw` merges successive edits. In source, write one replacement per part. Replace the whole expression to draw a different shape.
- `links signs R.leg fields --json` gives each field’s resolved value, original term when present and declared range or choices. Limits can depend on other dimensions. Optional fields take defaults from the geometry.
- `links signs R source` extracts the drawing and its dependencies for use in a blank project.

In `runery-lang/foundation`, `program(recipe)` returns short source that follows generator updates. To archive a design, save the expanded source from `renderRecipe(recipe)` and pin the package version.

## Generate a family

Inspect the controls, bounds and defaults with `--schema --json`. Use a new folder for each foundation.

```sh
npx runery foundation --schema --json
npx runery foundation expanded geometric --set xHeight=520,aForm=double
npx runery foundation expanded --set width=.92,weight=94
npx runery foundation book roman --set reach=62,bracket=36
npx runery foundation magazine editorial --set cup=8,tailForm=swept,oneFoot=slab
npx runery foundation code mono --set gForm=book,weight=90
npx runery foundation signs-humanist Harville --set pitch=320
npx runery foundation reading octavo --set xHeight=480
```

The foundations take their surnames from Jane Austen characters. Use the name or the original construction ID in the CLI. Saved recipes retain their IDs.

| Foundation | Construction ID | Construction |
|---|---|---|
| Tilney | `geometric` | Set cap height, x-height and width before inking. Control weight, contrast, roundness, apertures, bar height, a construction, slant and serif details. Set serif to zero for sans. |
| Ferrars | `roman` | Control stems, hairlines, reach, bracket rise and tension, cup, roundness, shoulder and crossbar. I keeps its own reach. |
| Younge | `editorial` | High-contrast stems and hairlines, serif shape, vertical proportions, shoulder, width, slant, dots, alternate letters, figures and spacing. |
| Harville | `harville` | Humanist sans with adjustable shoulder pitch, angled entries and a movable H crossbar. |
| Yates | `mono` | A fixed cell with optical compensation for wide and narrow letters. Choose among six lowercase g designs and tune symbols and numerals separately. |
| Annesley | `octavo` | Book proportions, long ascenders, cupped serifs and text figures. Switch to lining numerals with `figureForm=lining`. |
| Woodhouse | `woodhouse` | Rounded slab serif. Adjust stem weight, slab thickness, serif reach, counter width and lean, crossbar bend and ball terminals. |
| Musgrove | `script` | Connected roundhand. Set stem weight, hairlines, loop proportions, terminals, swashes and join geometry. |

Export a named font directly with `npx runery font annesley --latin --strict --out Annesley.otf`. A custom drawing folder keeps its own family name.

Open `npx runery studio annesley` to [adjust Annesley](studio.md). Existing `oldstyle` designs still use their original outlines and controls. Inspect them with `npx runery foundation oldstyle --schema`.

Each generated family includes the 72 base drawings, a PNG proof and a live view. Mono and Humanist also draw some signs directly. Add `--latin` to the proof or export command for 271 Western characters. Use `draw expanded custom` to take over a whole letter. Hand-edited rows stay pinned when you retune. Keep the header of `foundation.letters` intact.

### Change one part and replay

A version 2 recipe records a foundation name, settings and optional replacements for individual named clauses. The file [custom-leg.json](../examples/foundations/custom-leg.json) replaces just `R.leg`. Its start stays attached to the named waist of the bowl. The coordinates in a replacement are in final drawing units, and the stroke follows pen settings. Read `editableParts` in CLI JSON, or call `namedParts(source)` from `runery-lang/foundation` to see the available expressions. A replacement must contain one drawing expression. Restore the generated part in a session with `editor.replace('R.leg', null)`.

```sh
npx runery foundation hybrid --preset examples/foundations/custom-leg.json
npx runery foundation hybrid --set weight=94
```

From an installed package, prefix the example path with `node_modules/runery-lang/`. To replay an exact CLI configuration in a fresh folder, save the `recipe` field from the JSON response. Keep separate .letters files for any whole-row edits. A preset replaces control values before `--set` edits. Existing named replacements persist unless the preset explicitly supplies a parts map.

```js
import { createFoundationSession } from 'runery-lang/foundation-session'
const editor = createFoundationSession({ name: 'geometric' })
editor.lock('width')
editor.replace('R.leg', '&bowl[waist] 475,0 e=flat')
editor.set({ xHeight: 515, weight: 92 })
const { drawing, source, recipe } = await editor.render()
editor.undo()
editor.redo()
```

Locks guard control edits during this session. Undo and redo restore earlier recipes. Reopening a recipe starts fresh history. After checks pass, review the actual proof, especially combined extremes. Use `sheet` before export. Export only when requested.



## Musgrove joins

For tall loops and lighter stems try `foundation Musgrove pitch=218 weight=48 hair=11 ascender=930 loopWidth=174 flourish=1.06`. Contrast follows `weight` and `hair`. Capitals and signs keep their own weight. Adjust `capGap` for separate initials. The joined Mu stays intact.

Try `foundation Musgrove pitch=216` with `minimum fox book`. The same contextual alternates run in previews and in OpenType applications with `calt` enabled. For example, the final `o` in `go` finishes at the baseline. In `fox`, `o.raised` accepts a high stroke from `f.next` and sends one to `x.high`.

When editing the outlines, use the base drawing for a normal ending and `.next` for the stroke before a joining letter. Use `.high` and `.raised` for their respective high-entry forms. A sweep ending in `high=154@29` defines the raised join used by `entryHigh()` and `exitHigh()`.

When a shared port would force a bend, draw both letters in one outline. For example, `o.with_r` replaces `or` before contextual forms are selected. Its `o.with_r_high` companion accepts a raised entry in `door`. Give each pair the outer ports of its two letters and a single advance. For a capital with a free left edge, use only an outgoing port, as in `M.with_u` for `Musgrove`. Runery emits these pairs as OpenType required ligatures (`rlig`).

## Saved foundation drawings

The approved glyph edits are part of `compose/foundation-drawings.mjs`.

Each entry has a command sequence, regular coordinates in x,y order, an
advance and coordinate deltas for width and weight. A minus starts an ink
contour and a plus starts a counter. Edit these values to change the
foundation directly. The saved H proxy in `source` and any master records
identify the accepted desktop input for subsequent comparisons.
Explicit changes to the underlying named construction use its live pieces.
