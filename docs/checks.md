# Design by executable checks

A face is a program for drawing shapes and a second, independent description of what must hold in the result. Work from the brief. Decide which dimensions must remain consistent, which relationships should change together and where expression is deliberately free. A general curve check has no way to infer all of those intentions. The [old and revised R](joins.md#the-r-failure-that-curvature-did-not-catch) illustrates the consequence.

## Minimum useful policy

Run the example from the checkout root. A full review also requires each key named in `expect`. Use `contracts(options)(font.keys)` to adapt a reusable class policy to a subset.

```js
import {reviewer, guard, clearance} from 'runery-lang'
import {ops} from 'runery-lang/compose'
import example from './examples/first.mjs'

const {font} = example
font.spacing(clearance(16))
const policy = {
  ops, strict: true, required: 'HI', separated: true,
  expect: () => ({
    H: {bodies: 1, counters: 0, hairline: 36,
        probes: [{name: 'Bar', at: [350,336], direction: [0,1],
                  min: 35.8, max: 36.2, centerTolerance: .1}]},
    I: {bodies: 1, counters: 0},
  }),
  rules: [
    ({get, check}) => {
      for (const key of 'HI') {
        check(key, 'cap', get(key).bounds?.top, 700, {tolerance: .1})
        check(key, 'baseline', get(key).bounds?.bottom, 0, {tolerance: .1})
      }
    }
  ]
}
const review = reviewer(policy)
const report = review(font)
if (!report.ok) console.log(report.findings)
const edit = guard(font, policy).edit({stem: 118})
console.log(edit.committed)
```

Every finding includes a glyph or pair key at family level, a stable rule name, severity, design-space point, contour index where relevant, explanatory text and numeric evidence. Source locations can include the layer and edge. A detector can return a second location. Successful form measurements are in `report.observations` and non-triggering continuity measurements are in each glyph’s `measurements`. For the CLI use `check --measure --json`.

### A failure should point at the repair

| Level | Examples of checks | What to change |
| --- | --- | --- |
| Construction | Nonfinite coordinates, open layers, broken seams, cycles, invalid part calls | Repair the recipe. A failed build can throw before a report exists. |
| Source contour | Retraced spans, self-intersections, misplaced cutouts crossing a boundary, zero area, knots less than 1.5 units apart along the control polygon, collapsed or highly unequal handles, double inflections, cusps, near reversals | Repair the named part or cut. Overlapping strokes go in separate layers. |
| Exposed ink | Extra island, missing hole, tiny fragment, serif shelf, inverted bracket, apex hook, spur, exposed tangent break and short segments created by a union | Solve the real intersection or attach the bracket to the correct direction. Check both the assembled boundary and each piece. |
| Optical flow | `curve_step`, `curve_reversal`, `curve_flat_spot`, `curve_sweep`, `stroke_continuation`, `bowl_rebound` | Compare the tangent, signed curvature and the broader run. Adjust the source or opt into a bounded handle pass. |
| Pen strokes | `stroke_reversal`, `hollow_loop` | Compare the two points along the centerline. Shorten a long handle or move the knot between them. |
| Descenders | `fork_spur`, `tail_hinge`, `tail_reversal`, `flat_loop_floor` | Check the finished outline below the fork, across the tail transition and at the bottom of the loop. |
| Weight and white space | `stroke_pinch`, `section_width`, `section_center`, `missing_section`, `pinched_counter` | Measure across the normal and control both edges. The narrow dimension of a counter can fail even when the area is adequate. |
| Family | Required coverage, overshoots, repeated digit advances, accent area and advance, shared spacing, R leg width | Correct the controlling definition before adding per-letter exceptions. |
| Pairs | `pair_collision`, `join_position`, `join_overlap`, `join_collision` and connector measurements | Repair spacing, the entry or exit, or the connecting stroke. |
| Output | Reopen CFF, check cmap, advances, kerning, topology and area, then retest the emitted outlines and pair rules | Fix the exported boundary or account for coordinate rounding. A pass in the source is insufficient. |

**Provenance.** The split between source and visible ink, the location-based diagnoses, serif failures and optical witnesses follow the local Runery engine. The most relevant modules were `joins.py`, `structure.py`, `vector_checks.py`, `point_checks.py`, `curve_flow.py`, `continuity.py` and `stroke_width.py`. This is a standalone TypeScript implementation. It has no dependency on a running Runery process. [The regression suite](https://github.com/runery-lang/runery/blob/main/tests/geometry.test.mjs) compares 110 recorded witnesses across ten ampersand constructions, including successful measurements. This establishes agreement for the tested rules on this set of drawings. Runery includes additional checks.

### Check a descender across several segments

A smooth tangent at each knot can still hide a hooked join. Look at the point
in `at` on the merged ink. Proof `jigsaw`, `registry` and `jury` after editing.

- `fork_spur` means both ends of a horizontal cut stick out across the continuing
  stroke of **y**. Trim the arm to the diagonal before rounding anything.
- `tail_hinge` measures the turn between adjacent sections spanning a fifth of
  the descent. A turn above 18 degrees there suggests a grafted tail.
- `tail_reversal` follows the inner edge of **j** or the outer edge of **y**
  relative to its incoming slope. Match both edges to the stem or diagonal.
  Ease into the curve before adding a drop or a cut. Check the width change too.
- `flat_loop_floor` compares the width of the double-storey **g** loop at 2%
  and 20% of the descent above its bottom. A ratio above 0.39 merits inspection.
  Shorten the horizontal handles and compare the outside with the counter.
  An explicit long straight base is treated as a deliberate design choice.

The tail and loop warnings are optical heuristics. Review the intended shape
at text size and sweep width, weight and slant before accepting a change.

### Check the motion of a pen stroke

`ribbon()` remembers its centerline. Moving, slanting and welding the ink keeps it, so
`check` can look at how each stroke was drawn as well as at the finished outline.

- `stroke_reversal` finds a bend of 4 degrees or more the wrong way, over up to 450 units,
  in a curve that otherwise turns one way. The outline checks only look for shorter ones.
- `hollow_loop` finds a side of a loop that caves inward by 3 units or more.

Both are warnings. An S-shaped stroke can be intended, as in some forms of **X**.
Record it with `intended`. Add `--notes` for `handle_overshoot`, `handle_balance` and
`pinched_turn`. They help when tuning a stroke, but good lettering often breaks them.
In a trial they marked most letters of a cursive that a designer preferred.

Letters drawn as outlines have no centerline and skip these checks. So does ink rebuilt
with `Shape.from()` or cut with `subtract()`.

A merge must also keep its ink. `weld()` measures the result against every input, tries
again in another order or frame if PathKit drops some, and stops with `lost ink` if more
than one unit is still missing.

## Fast to slower

1. `lint(shape)` checks the authored contour. `lint(edge,{smooth:true})` declares the whole edge sequence smooth. `notes:true` requests optional extrema and line observations. `curveChecks(shape)` evaluates curvature runs.
2. `inspect(key,glyph,{ops,expect})` checks the source and the merged ink. `visible` accepts an already normalized, counterclockwise outer boundary with clockwise holes. Omit `ops` from `inspect` for a source-only check with no visible-geometry contracts.
3. `auditor({ops,expect})(font,keys?)` caches a report per immutable drawing, key and active expectations. Reuse the returned function across edits. `deep:false` skips longer flow, pinch and continuation passes. A family policy with `--fast` still evaluates the explicitly declared design measurements. Pair sweeps are skipped in that CLI mode.
4. `reviewer(policy)(font)` runs the whole brief. `guard(font,policy).edit(patch)` rolls back an unsuccessful parameter change. `f.edit` alone validates construction. A reviewer is the authority for export.
5. `generate` requires strict validation of the source and the actual bytes. `font --strict` performs the same gate on one requested design. The CLI’s plain `font` blocks errors and reports warnings. Use strict mode for unattended work. The studio requires a strict pass for generation. It permits manual SVG proofing of warnings and blocks errors.

## Write independent rules

`required` takes a string of Unicode scalars or a list of glyph keys. `expect` maps keys to expectations, or is a zero-argument function recomputing them after a control edit. The fields are `bodies`, `counters`, `minCounterArea`, `minInk`, `maxInk`, `height` for scale-sensitive diagnostics, `hairline` for pinch detection and `probes`. See [the actual roman brief](../examples/contracts.js).

A rule is a synchronous callback. It receives `keys`, `get(key)`, `pair(a,b)`, `stroke(key,rule,guide,target,options?)` and `check(key,rule,actual,target,options?)`. `get` returns the original glyph, visible outline, ink area, bounds, bearings and advance. A target is a number or a closed pair of limits. Optional fields are `tolerance`, `detail`, `at` and `severity`. Missing observations fail. Keep callbacks pure. The same callback runs on a fresh family built from the compiled contours, which has no access to the original part graph. Capture required control values in a closure, and read tested geometry through the callback’s `get`.

`section(outline,at,direction)` returns signed distances to every ink interval along a line. `measure(outline,probe)` selects the interval containing the origin. A probe needs a name, position and direction. Set `mode:'gap'` to measure bounded white space. Give `min`, `max` and `centerTolerance` to turn it into a test. Curves are split into monotone intervals along the projected axis and solved by bisection. Avoid probes coincident with an outline. `strokeProfile(outline,{from,to,count,index,step})` estimates several local normals and measures width across each. See [the R study](../examples/leg.js).

### Check weight along a stroke

```js
const profile = {from: [0,248], to: [0,165], index: 1, count: 5, step: 4}
const fork = ({stroke}) => {
  stroke('K', 'leg_width', profile, 0.97 * font.values.stem, {tolerance: 0.15})
}
```

Add this rule to the policy of a face using the [serif coordinates](../examples/strokes.js). The guide descends beside the leg. At each height it finds the second ink interval counting from the left. It follows the moving midpoint and measures perpendicular to that motion. Every sample appears under `observations` with its endpoints. A missing interval fails. A group emits one diagnostic at the worst position. The tolerance is an engineering limit for these intentionally straight sections. A calligraphic downstroke could specify a range, or a function returning a width or range along the guide, for instance `t => 48 + 34 * Math.sin(Math.PI * t)` with a suitable tolerance. The variable t runs from zero to one along the guide.

The roman brief has 59 such regions, including the arms and legs of K and k, all four diagonals of W and w, both sides of V and v and all three stems of m. Five sections apiece add 295 observations. That coverage is specific to these recipes. Each guide has to stay clear of branches, crossing strokes, counter openings and terminals. Short guides may cover little of an individual stroke. For a radically different construction move the guides or define a different independent policy. The [failure tests](https://github.com/runery-lang/runery/blob/main/tests/strokes.test.mjs) include four correctly joined forks whose legs are 25% too heavy and a deliberate taper.

### Pairs and connections

`separated:true` tests all ordered pairs, including repeats. Use a predicate to test a subset. The optional `clearance` rule uses horizontal bands 8 units high by default, split at actual x and y extrema. It conservatively bounds facing edges without a raster. It can spread letters farther apart than a designer would. `collisions` independently intersects the filled shapes after placement. No overlap is a minimum condition. It does not certify a pleasing spacing rhythm.

For script, specify `connections: () => [{left:'Limnul',right:'imnul',geometry}]`. The geometry declares the post-transform direction, target normal width, distance on each side of the join, tolerance and optional anchor names. The default anchor names are `exit` and `entry`. The check compares the placed anchors, measures ink at three positions and tests for actual overlap at the connector. It also flags extra overlap islands away from that connection. Use separate policies for intentional ligatures or word-specific overlaps.

## Keep control of edits

- **Reject.** Errors always block. `strict:true` also blocks warnings. `advisory:['curve_sweep']` can keep a specific stylistic warning visible without blocking the family. `block` takes explicit names to make blocking. Prefer a targeted expectation for an intentional shape. For one letter, `intended:[{ rule:'curve_reversal', keys:'y', reason:'the tail flicks like a brush' }]` records a warning you meant. It stays in the report with its reason, `max` limits how many it covers, and it never excuses an error. The sampled five-family reference study produced warnings on 52 of 150 glyphs. No known precision or recall can be inferred from that unlabeled set.
- **Repair without changing controls.** `const pass = fairing(ops,{limit:8,budget:140})` then `font.finish(pass)`. `pass.describe(font.get('G'))` returns changes, measured movement bound and evaluations. The local search only targets the four `curve_*` flow findings above. It changes handle lengths, never endpoints, tangent direction, line segments, advance or anchors. It groups congruent copies within a glyph, including reversed and reflected copies. Downstream letters inherit the finished base. Distinct glyphs can still receive different local corrections. For an exact shared change across the whole family, revise the common part.
- **Limit the repair.** A change of lengths a and b on a cubic displaces a point at parameter t by at most `3t(1−t)((1−t)|a|+t|b|)`. The engine checks the maximum of that expression including interior extrema. It limits each length change to 30%, checks direction of curvature at the far end, topology and a small area budget, and accepts only a fully cleared local drawing. The bound is for each edited source curve at a fixed t. It does not mathematically bound changes of intersections after a union. Re-run the full policy.
- **Ask for nearby parameters.** `suggest(font,proposal,policy,{locked,steps,budget})` searches a discrete set of values back toward the current design. It prioritizes edits to controls used by failed glyphs. It checks the full policy before acceptance and leaves the original values intact. Inspect `changes`. It cannot promise the nearest solution and may return no solution in budget.
- **Try original ideas.** `variations(font,{seed,count,amount,only})` gives repeatable candidates for testing. `screen(font,policy,proposals,take)` also accepts your own list of patches. Each candidate starts from the same controls. A rejection cannot leak an edit into the next design. `selectFont` from [runery-lang/agent](agents.md) also requires successful compilation. It picks the first that passes. This order is transparent and requires no image model.

## After export

The compiler uses the reviewed, merged paths. It independently unions the authored layers in Python to check area and contour count. It opens the actual file with fontTools, reads each advance and shapes each exported adjustment with HarfBuzz. These measured values drive the second round of design and placement checks. This matters at half-unit ties where rounding can differ between Python and JavaScript. Anchors remain drawing metadata until you opt into [mark attachment](opentype.md). Explicit mark rules compile GPOS lookups and their declared proofs are shaped again.

[The contour comparison](../scripts/readback.mjs) requires matching order and degree, and bounds each endpoint and handle displacement by 0.002 units on the 1,000-unit em. Each cubic point is a weighted sum of four controls with nonnegative weights adding to one. Consequently every point on the corresponding curve at the same parameter obeys the same displacement limit. Equal areas alone could hide a shifted contour. The check targets this compiler, which preserves edge order. It is inappropriate for comparing a third-party optimizer that splits or reorders segments.

## Boundaries of the checks

The curve checks use numerical tolerances and local sampling. They can miss short, unusual defects or flag intentional decisions. In particular, the long-run sweep measures 240-unit windows and changes in heading. The hidden-stroke continuation test needs compatible corners on either side. The lower bowl test applies specifically to the ampersand. A missing witness is absence of evidence. A general-purpose linter cannot decide that an invented shape looks like an R, that the typeface is original or that readers prefer it. Keep the creative decisions in the program, make measurable expectations independent, and add an adversarial regression for every confirmed miss.

## Follow a repeated finding

Run `npx runery check type.mjs --strict --group`. Each group shares a rule, severity, owner and measured evidence. Use the affected keys and their shared parts and controls to choose what to inspect. Two different turns can produce the same angle. Trace an example before changing a shared curve.

```sh
npx runery check type.mjs --strict --group --json --out findings.json
npx runery trace type.mjs H
```

Fix the shared cause and repeat the strict check until it passes. Only then run `npx runery look type.mjs --size 360 --out detail.png` for visual review.

The JSON includes each original finding and its source information. The optional groups summarize errors and warnings. A hit carries the original point, contour and edge when available. A source-layer hit can also include a proposal for adjusting the two handles at a kink. The check never moves them.

For `micro_segment` or `zero_segment`, inspect `evidence.boundary`.

- `layer` means the small edge exists in the submitted drawing. Use the zero-based `layer`, `contour` and `edge` fields to find its endpoints. A drawing can itself be the result of an earlier path operation.
- `outline` means the check found the edge on the visible boundary after combining the layers. Inspect overlapping ends and near-tangent crossings. A stem that protrudes slightly beyond a bowl can leave a tiny ledge even when every source edge is long.

Inspect both the large outline and a line of text at the intended size. Repeat the strict review after changing the shared part.
