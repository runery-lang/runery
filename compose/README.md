# Runery for a drawing team

Use [the drawing card](../docs/drawing-card.md) to start a typeface in .letters and [the parts reference](../docs/drawing-parts.md) to find shared shapes. A single source file can choose a foundation, define its own pieces and replace a named part. Use the JavaScript interface below to build new tools and constructions.

Write a typeface in ordinary JavaScript. One small design file holds the shared decisions. Separate drawing files own their letters. Draw a freehand contour first, then turn any useful section into a part. Put the tolerances that belong to this design next to its parameters. The same checks can run without a screen.

[Open Studio](../docs/cli.md) · [Print Room source](../examples/print-room/design.mjs) · [Spacing](#space-independently)

## First five minutes

Use `npx runery-compose` with the same arguments in an installed project. For web output, replace `--out PrintRoom.otf` with `--out PrintRoom.woff2 --css fonts.css`.

The [main setup guide](../README.md) covers Node, Python and the local compiler. The offline pages work without installing anything. For the commands below start at the project root. Only load JavaScript you trust.

```sh
npm ci
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
npm run compose -- plan examples/print-room/design.mjs
npm run compose -- check examples/print-room/design.mjs --group straight
npm run compose -- check examples/print-room/design.mjs --set reach=72 --pair H O
npm run compose -- build examples/print-room/design.mjs --out PrintRoom.otf
npm run examples:compose
```

The example is a three-letter study, H I O. The two straight letters share a serif. Setting `reach` moves H while the I has an explicit local override. O belongs to a separate group and keeps its drawing when only the reach changes. The last command checks the default and the 16 corners of four parameter ranges, then verifies a static font at the default setting. Sampling a grid does not prove every intermediate setting.

## A complete drawing module

The group name `straight` in [design.mjs](../examples/print-room/design.mjs) loads [straight.mjs](../examples/print-room/straight.mjs) from the same folder. Each group file exports one synchronous drawing function. Parameters, reusable parts and drawing tools are passed as a single object.

```js
export default ({G, post, rect, p}) => {
  G('I', post(0, {reach:72}), 40)
  G('H', [post(0), post(418), rect(0,350-p.hair/2,418,p.hair)], 40)
}
```

`G(key, shape, left, right)` translates the ink, derives the advance and registers it once. A list of shapes is additive. For exact placement, anchors, blank characters or nonspacing marks pass a complete `glyph(advance, ...layers)` instead. The glyph owns its metrics. Set spacing to `preserve` if later fitting must also leave its placement unchanged.

Use `--group name` while other drawings are incomplete. This checks the submitted group before final spacing. A full review checks every group and applies the family-wide spacing method. `--raw` turns off repairs for comparison. `--json` includes the raw evidence, grouped diagnostics, changes, settings and verification. A failed drawing check exits 1. A malformed command, module or rejected compilation exits 2. A failed export leaves a pre-existing target alone.

## Draw with a few familiar operations

For one glyph use [the pure drawing library](draw.mjs) in the editor or a module. The project surface also supplies these tools. Both entry points have TypeScript declarations. Coordinates are in a 1,000-unit em with y increasing upward.

| Operation | Use |
| --- | --- |
| `D([x,y], ...edges)` | Close one contour. An edge is a line `[x,y]`, a bow `[x,y,bend]`, or a cubic `[x1,y1,x2,y2,x,y]`. A positive bow goes to the right of travel at the midpoint. |
| `stroke(start,...edges)` | Leave the section open for reuse. `H(x,y)` leaves horizontally and arrives vertically. `V` reverses those directions. |
| `C(outer,...holes)` | Orient simple enclosed counters opposite the outer body. For intersecting ink, use Boolean operations instead. |
| `ribbon(spine, width, options)` | Expand a smooth centerline into closed ink. Width can be a number or an array with one full width per knot. Use a `stroke` for a line or an `oval` for a loop. |
| `sweep([x,y,'N'],[u,v,'E'],...)` | Return cubic edges through the specified positions. The first point must be the pen’s current point. Use degrees or four compass directions. Optional fourth and fifth entries multiply incoming and outgoing handle lengths. |
| `stem(from,to,width,{bottom,top})` | Seat shared or different serif ends against the actual slope. Width is measured normal to the stroke. Omit an end for a plain cut. Set `ease:true` for a two-curve bracket. |
| `bridge(a,b)` and `splice([a,b,...])` | Bridge open sections by matching both neighboring tangents. Use `{joins:['line',{}],close:true}` for a straight corner on the first attachment. `maxGap` limits reach. |
| `crossing(cx,cy,rx,ry)` | Define opposing cuts on a crossed stroke. Each of `top`, `right`, `bottom` and `left` returns two cubics from the supplied outside controls and end. |
| `extract(shape,first,count)` and `profile(section)` | Lift a run of original edges, then fit it to another chord. Absolute depth stays fixed unless an amount is passed. |
| `route(start,{rim:[...],wall:[...]})` | Name sections. `part('rim')` returns a shape. `edge('rim')` returns a fitting function. `replace({rim:[...]})` checks its endpoints. `detach:true` allows the adjacent endpoints to move. |
| `path(x,y)`, `Shape.from`, `ops` | Drop down to the full cubic pen, contour representation or Boolean operations. `ops` is supplied to Node drawing modules. The browser editor supplies the pure pen and evaluates the resulting geometry separately. |

A route protects attachment positions. It leaves the tangent to the designer and the linter. A tangent bridge ensures direction at the joint but does not guarantee constant curvature. Open profiles with loops or the wrong winding still require review.

## Reuse across typefaces

```js
import {part,stem,stroke,profile,D,extract} from 'runery-lang/draw'

export const bookEnd = part(
  {reach:62, rise:56, lip:24, cup:3},
  values => ({...values, ease:true})
)
const displayEnd = bookEnd.with({rise:40, lip:18})
const leg = stem([75,0], [268,700], 92, {
  bottom:bookEnd(), top:displayEnd({reach:52})
})

const edge = profile(stroke([0,0],[55,-35,160,-29,220,0]))
const body = D([0,700],edge(315,700),[315,0],edge(0,0,.8),[0,700])
const originalRim = extract(body,0)
```

A pressure change can carry through several curves. In this flourish the pen opens from 14 to 73 units over the first edge. The return gets lighter.

```js
import { ribbon, stroke, sweep } from 'runery-lang'

const flourish = stroke([0, 0], ...sweep(
  [0, 0, 38], [270, 98, 'E'], [610, 42, 'E'], [790, 108, 38]
))
const ink = ribbon(flourish, [14, 73, 38, 10], { end: 'butt' })
```

Widths are measured perpendicular to the path. Pressure eases between successive knots in each edge’s Bézier parameter. An open stroke has round ends by default. Set `start` or `end` to `'butt'` for a straight cut. A closed loop takes matching first and last widths and has no end caps. Use one smooth contour with aligned, nonzero tangents. Make tight turns wider or reduce the local pressure if an offset would fold back. Curved offsets are fitted cubics. Check the outline where distant portions come close, and draw intentional crossings as separate layers.

Keep a part factory in a shared module for linked behavior. For a fixed drawing, save `asset('rim',originalRim)` and read it with `readAsset`. The [inventory of reusable parts](../docs/parts.md) maps many more decisions, from counters to script exits, to measurable rules. The underlying [family graph](../docs/API.md) supplies cached recipes, nested control overrides, dependencies and live replacement. In the compact layer `part` is a lightweight factory for defaults and local overrides.

## Control changes and scheduling

```js
import {project, evaluate} from 'runery-lang/compose'
import design from './examples/print-room/design.mjs'
import straight from './examples/print-room/straight.mjs'
import round from './examples/print-room/round.mjs'

const rig = project(design)
const units = {straight,round}
const first = rig.render(units)
const second = rig.render(units,{reach:70})
console.log(first.users('reach'), second.drawn, second.reused)
console.log(second.review().brief || 'Passed')
console.log(second.explain('H','O'))
const grid = evaluate(rig,units,[{stem:72},{stem:85},{stem:104}])
```

The render call starts from the declared defaults plus the supplied patch. Keep the same project object between edits to reuse work. A group redraws if the function identity changes, its optional `revisions` token changes, or any control it actually read changes. Pure synchronous group functions keep that cache reliable. Avoid hidden mutable state. When a part or external input changes, provide a new module identity or revision, or call `rig.clear()`. Separate CLI invocations begin cold.

`render` returns the source with any accepted repairs in `input` and a spaced snapshot in `font`. Earlier snapshots retain their drawings when controls change. The returned Family objects still expose the low-level API. Treat them as read-only snapshots and edit the source to retain reproducibility. Use `repair:false` or the CLI’s `--raw` to inspect the uncorrected ink. Group ownership is exclusive and checked against the requested keys.

## Lint the design’s intent

`contracts` merges defaults with per-class overrides, in order. `bodies`, `counters`, `minCounterArea`, `hairline` and `probes` constrain the actual union. `top`, `bottom`, `width`, `advance`, `inkShare` and sidebearings accept a value or range. A `row` can prescribe counts, individual ink widths, white gaps and an explicit tolerance. `strokes` can follow repeated perpendicular measurements. Custom rules receive `get`, `pair`, `check` and `stroke`. A class may deliberately omit a measurement.

```js
import {contracts} from 'runery-lang/compose'

const policy = contracts({
  defaults:{bodies:1, counters:0, top:[690,715], bottom:[-15,5]},
  classes:[
    ['OQ',{counters:1, minCounterArea:70000}],
    ['Q',{bottom:[-190,5]}],
    ['H',{rows:[{y:150,ink:[[80,98],[80,98]],gaps:[[275,365]]}]}]
  ],
  separated:true, unique:true
})
```

The optional uniqueness check compares normalized ink sections. It can catch a scaled copy, but cannot certify that a shape reads as a particular letter. Declare intended aliases with `unique:{allow:(left,right)=>...}`. Use a separate connection policy for scripts. The [check catalogue](../docs/checks.md) covers source edges, exposed ink and compiled font checks, including the Runery-inspired curve and continuity tests.

A strict report keeps the full measured findings. `review().brief` groups equivalent reports by owner and shows positions in the original drawing frame. `review().groups` includes suggested controls for a smooth join where the affected handles can be identified. A suggestion is a geometric construction. Recheck it before accepting it. For a pair the coordinates remain in font space.

## Repair boundaries

Repairs are opt-in. For a near-tangent mismatch of at most 15°, the engine can align handles. It can also balance curvature at a smooth joint or search nearby handle lengths. On a smooth join the endpoint curvature magnitude varies inversely with the square of the local handle length while its direction is fixed. This gives the length ratio directly. The engine checks the candidate on the whole letter.

- `lock('IR')` protects the named letters’ handles from automatic edits.
- `smooth('mn')` permits aligning flagged ambiguous joints below 38° when those joins should be smooth.
- `link('Xx')` authorizes adjustment across a deliberate crossing. The original measured crossing must remain detectable. The project’s `connections` list is shorthand for these within-letter links. Cursive pair geometry is a separate `policy.connections` callback.
- Unresolved issues remain visible. The engine never fixes a self-intersection by deleting an island or inventing a different counter.

Accepted repairs retain endpoints, lines, anchors and advance, preserve body and counter counts and limit source contour and whole-glyph area changes to 1.5%. The conservative displacement bound on a source Bézier is 8 units per 1,000 em. The bound is not a tolerance for spacing or a guarantee about perceived weight. Rejected attempts leave the input unchanged. The full design policy can still reject an otherwise clean local repair.

## Space independently

Use `fitSpacing(font,options)` once or create a reusable `createSpacer()` and call it on successive drawings. The result offers `font`, `report` and, for active modes, `explain(left,right)`. Example decisions include the optical width, target, required horizontal floor, limiting band, bearing change and final pair adjustment.

| Mode | Use |
| --- | --- |
| `fit` | A new proportional drawing. Rebalance sidebearings first and retain pair exceptions. |
| `refine` | Existing base metrics. Leave advances and ink locations intact. Optional `context:'prose'` reduces speculative changes in conventional running text. |
| `guard` | Preserve effective pairs except where more room is needed. No optical retuning. |
| `preserve` | Return the original family. Use this for fixed pitch and deliberate script joins. No proportional pair check runs in this mode. |

`models:[['H','O',-8]]` teaches a class and pins that pair. `exceptions:[['V','A',0]]` pins only that distance. Values are integer changes to the input ink placement before any bearing redistribution. Existing nonzero adjustments are retained where compatible with safety. If a deliberate zero matters, pin it. Use `only` to filter keys. The default `minimum` is 24 units, with 4-unit bands. The 52-letter trial explicitly requested 36. Oversized triplet adjustments fail until the designer addresses the overhang or increases the budget. Exhaustive triples are limited to 200 active letters, and the current dense pair pass to 1,200. The solver does not add missing space characters. Setting `setWordSpace:true` updates an existing blank space after checking for explicit kerning against it.

For a compact task handoff, see [the author card](AUTHOR.md).


### Leaning letters

Draw each letter at its intended angle. For a top displaced 266 units over a height of 700, set `slant:0.38`. A left lean has a negative value. `completeLatin` reads `theme.slant` automatically.

```js
const spacing = {mode:'fit', slant:0.38, xHeight:480, capHeight:700}
const {font, report, explain} = fitSpacing(input, spacing)
console.log(explain('O','l'))
```

The [fitter](spacing.mjs) measures each curve in the frame `x − slant × (y − baseline − xHeight/2)`. Registration still accepts the original outlines and unmodified horizontal padding. The fitter learns the reference rhythm in writing coordinates, separates the origin shift from optical corrections and applies whole-unit translations to the original glyphs and anchors. The distance checks always inspect the real, leaning ink. `explain` reports the frame component in `frameChange`. It is already included in `bearingChange` and `total`. The `slope` setting controls how deeply the optical filter enters a cavity.

If an existing design already has bearings measured along the lean, set `bearingFrame:'writing'`. The `refine` and `guard` modes leave the input bearings alone. To preserve an intentional connection, use `preserve` or exclude those keys from the proportional pass.

### Checking excess space

A project with automatic fitting and the Latin extension pass include an independent [rhythm check](rhythm.mjs). It reads the final advances, ink and kerning in the source and again in the compiled font. Direct callers of `fitSpacing` can add `rhythmRule(spacing)` to their review policy. `measureRhythm(ctx,spacing)` returns all measured medians, limits and a representative pair per group. A review takes at least six letters of each participating case by default, restricts itself to proportional A–Z and a–z in the selected set, and uses the approximate minimum horizontal gap in 3-unit bands, projected normal to the lean. This is a fast check for groups with too much space. Exact collisions and individual outlier pairs still require their own checks.

The default upper limits are 26% of cap height for capitals, 29% of x-height for lowercase and 35% of x-height for mixed pairs. A capital followed by a lowercase letter gets an additional limit equal to the larger of 18% of x-height and the lowercase median plus 12% of x-height. These are adjustable design tolerances. The defaults were calibrated against 26 local reference faces and the original five-face trial. They do not guarantee good kerning in a particular design.

For deliberately wide lettering, specify `rhythm:{max:{CC:210,Cl:190,lC:190,ll:165}}` in font units. An explicit `Cl` limit supersedes the relative test. Use `maxTransition` in the same units to change the default permitted jump. Set `rhythm:false` for an alternate design policy. The independent minimum clearance checks still run.


## Inspect and reuse drawings

Use [the notation guide](../docs/start.md) for relative layout and point queries. Run `runery catalog myfont` to find pieces, or `runery inspect myfont R.bowl --out bowl.svg` for the finished glyph beside its individual strokes. Dashed contours remove ink. Measurements in the catalog use the source geometry. The colored layers show the pen and endings before the final union and cleanup.

```js
import { createLetterSession } from 'runery-lang/letters'

const draw = createLetterSession()
const first = draw('myfont')
console.log(first.affected(['n.arch']))
console.log(first.catalog().duplicates)
// After an edit, keep using the same function for this family.
const next = draw('myfont')
console.log(next.report.reused, next.spacing?.profilesReused)
```

Each session keeps the last generation of ink and reuses optical measurements when the raw glyph and measurement settings still match. The spacing solver still checks the family together. Separate CLI calls reuse the on-disk ink cache. A custom weight callback bypasses ink caching because its closure can change.

In `links().rows`, `reads` names direct references, `inputs` lists the drawings reached through those references and `from` lists the original sources of borrowed strokes. `affected(['n'])` returns downstream readers. A part query includes whole-letter readers and conservatively includes their descendants. A part referenced only for a position still creates a dependency. Duplicate suggestions compare authored stroke data to seven decimal places, including cut polarity. The tool leaves linking decisions to you.
