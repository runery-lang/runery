# Draw letters

Design parametrically by default. Name the decisions a designer may want to change. Expose independent measurements with `# @control span {"min":280,"max":420}` and `let span=340`, or use JavaScript `range`. Link dependent shapes and keep deliberate constants fixed. Audit with `runery studio DESIGN --schema --json` and check extremes before review.

Draw closed outlines. In our trials, agents couldn’t reliably produce good lettering with pens.

Define a piece once, link it by name and edit all uses together. `draw` rechecks dependents. `links FOLDER` inventories parts and tests shorter rows against final geometry and spacing.

**Checks first, visual review second.** Fix errors and warning groups after every edit even when `ok` is true. No screenshots or visual review until checks pass. Run `check FOLDER --strict` and `sheet FOLDER WORDS` before family review. For JavaScript run `runery check type.mjs --strict --json` at the reviewed settings. Any further edit restarts the checks.

## Choose a starting point

For an original alphabet, start blank and read `runery agent full --scratch`. For an editable starting family, use a [foundation](foundation-controls.md). List designs and controls with `runery foundation --schema --json`.

Use `runery agent` for [short syntax](drawing-card.md), `agent parts` for [reusable shapes](drawing-parts.md) or `agent arch` for one signature. Run `runery links signs R.leg fields` to inspect a named part. On a curved leg, `replace R.leg: with(k=.65)` changes one parameter and `replace R.leg: default` clears the override. You can also edit custom parts this way.

## Live feedback for the designer

Use `npx runery show myfont` to let the designer follow changes. For a name, use `npx runery show myfont "Company Name"`. Use `--serve 4400` for an app pane or `--out letters.html` for a standalone copy. The designer can watch while you work through the findings without taking screenshots.

## Draw

Write one [line](#lines) or block per letter in `draft.letters`. The example assumes you drew **H**, **a**, **n**, and **o** and named the arch in **n** `arch`. Substitute your own word and part names.

```sh
npx runery draw myfont keys "Hanno" < draft.letters
npx runery check myfont --strict
npx runery sheet myfont "Hanno"               # check all letters and sampled pairs
npx runery catalog myfont                      # available pieces, users and duplicate geometry
npx runery inspect myfont n.arch --out arch.svg # inspect a part in context
npx runery links myfont                        # what is shared, and how much typing it saved
```

`draw` takes lines on standard input and writes `myfont/keys.letters` and `myfont/keys.png`. Send a line again to redraw that letter. The newest drawing wins, and everything linked to it follows. `draw` checks the edited letters and their dependents. A settings edit checks the whole drawing. Use `sheet` to check every letter and the pairs you can see. An export also checks every other pair, and refuses an error or a warning.

Use `runery agent alphabet FOLDER` for coverage and optional proof groups. The complete font needs 20 drawings beyond the alphabet: `0 1 2 3 4 5 6 7 8 9 & Æ æ Œ œ ß Ð ð Þ þ`.

## Lines

Baseline 0, y up, 1000 units to the em. One letter per line, parts separated by `;`. A name starting with `_` is a piece, not a letter. `#` starts a comment.

```letters
# Structure only. These are pieces, not letters.
_post: path M0 0 H80 V700 H0 Z
_pair: _post; second=_post +260,0; tie=path M50 300 H300 V370 H50 Z
```

Use `path M… L… C… Z` for closed contours, `cut path M… C… Z` for counters and `fill x,y x,y x,y` for polygons.

### Joining parts

For a smooth splice use `→` or `->` between overlapping outlines with a visible seam. Runery trims exposed ends and matches tangent and signed curvature after union. Use `;corner;` for intentional direction changes and `;crossing;` for a crossing. Reapply the relationship when referencing individual parts. The separate `join` setting controls connections between glyphs.

Compact rows start with `key: ~` and take positional numbers. See `runery agent parts` for the signatures. You can mix compact and ordinary rows.

## Links

A link is shorter than retyping, and when the original changes every link follows. Name parts for what they are, because names survive a redraw.

| Write | Get |
| --- | --- |
| `n` | everything in n |
| `n.arch` | one part of it |
| `arch 300>320` | this letter's own copy of an inherited part, adjusted |
| `-arch` | leave an inherited part out |
| `+260,0` | move it. Repeat for more copies: `+0,0 +260,0` |
| `at 90,0` `to 90,500` | put its start, or its end, exactly there |
| `sx=.9 sy=1.1` | scale the geometry horizontally and vertically |
| `fx fy rot` | mirror, flip, turn halfway round |
| `fx=$mid fy=0` | reflect the piece about a fixed x or y coordinate |
| `cw ccw` | rotate the complete part by a quarter turn in either direction, including its pins |
| `after one gap=-12` | place beside an earlier part. Also `before`, `above`, `below`. Default gap 0 |
| `&bowl[waist]` | use a named point as a coordinate, including after `at` or `to` |
| `&stem[center]` | center of the part’s box. Also `north`, `south`, `east`, `west` |

```letters
_twin: _pair; second +40,0; -tie
_long: _post sy=1.15
```

`npx runery links myfont n outline` prints a finished letter as an editable `path`.

### Blocks and controls

A short row and a block describe the same drawing. Each line inside a block adds a clause. Calls can wrap inside parentheses. Use a new name for each piece. Built-in construction names are reserved.

```text
control span = 360 range(280, 420, 1)

piece upright(high=cap, low=0) {
  let width = thick * 0.95
  ink = post(low, high, weight=width)
}

n {
  stem = upright(high=x)
  bow = arch(span=span)
}
h: stem=upright(); n.bow
```

Only `span` appears in Studio. The default, minimum, maximum and optional step live together. The older `# @control` metadata still supports extra labels and groups. Use `params` or piece arguments for inputs and local `let` for calculations. Defaults in a piece see earlier inputs. Family measurements can refer to later definitions.

Use `runery agent arch --json` for the accepted dimension lists or `runery agent parts --json` for the full table. Inside calls, give positional dimensions first and use each name once. `arch(360)` and `arch(span=360)` are equivalent. Measurements work in `sides`, `join`, `style` and `rule`. Keep `$name` and `$(expression)` in raw paths and for ambiguous named choices. Literal units are optional on construction dimensions and join coordinates. For example, `join 130u@35deg,30u` checks the angle and lengths. Formulas still evaluate to numbers.

Print formatted source with `runery fmt file.letters`. The file stays unchanged. The draw command saves compact rows so a block can be replaced in one edit. Check JSON includes `diagnostics` when available, with affected letters and expansion paths for failures in shared pieces.

### Reusable measurements and choices

[Studio](studio.md) turns your declared measurements into live controls.

```text
let weight=84 contrast=.1
thick $weight thin $(thick * (1 - contrast))
dot $(round(thick * 1.3))
_tittle: params form=round|diamond|square gap=72; let center=$(x + gap + dot/2); mark=dot($dot,form=$form) pin center at 0,$center
_short: stem=post(0,$x); top=_tittle(form=diamond)
_longPost: stem=post($desc,$x); top=_tittle
```

Change `weight` to retune both pieces. A setting can depend on another setting or a named dimension, even in a different file. Use `params` for what the caller can change. A `let` before the first drawing in a piece calculates a private value for that instance. Give the inputs in dependency order inside a piece. For a choice, list the default first. A word can fill a named argument such as `form=$form`. To change the gap on one piece, write `replace _short.top: with(gap=58)`.

Arithmetic includes `min`, `max`, `clamp`, `abs`, `smoothMax`, `sqrt`, `hypot`, `sign` and `round`. Use degrees for `sin`, `cos`, `tan` and `atan2(y,x)`. Use `mono 600 cell authored` to keep the original position of each letter inside a fixed advance. The default `cell center` centers each letter in the cell unless it has an explicit advance.

**Read the actual ink.** Use a section inside a filled piece, before its final slant. `&stem[row50%]` finds the middle of a single stroke halfway up. On a form with two strokes, choose `west` or `east`. Use `north` or `south` down a column. Append `.x`, `.y` or `.thickness` in arithmetic. A named landmark also gives its x or y coordinate. The measure follows changes to the original piece, including changes in another glyph.

```text
i: stem=post(0,$x); spot=dot($(&stem[row30%].thickness)) pin center at $(&stem[end].x),$(x+130)
a: body=bowl(392,join=open); arch=arch($(&body[base].x),start=free)
```

Measure only pieces already drawn. One axis can be cropped with `above=`, `below=`, `leftOf=` or `rightOf=`. See the [parts index](drawing-parts.md) for optional constructions.

Look up a part with `runery inspect myfont n.arch`. Use its name to keep the link. For example, `one=n.arch sx=.95; two=one after one gap=-12` lets the second arch follow the first as it changes width. Boxes use polygon vertices or path bounds before styling.

`catalog` suggests matches under translation, reflection and half turns. Once checks pass, review the proof before linking, because two identical shapes may need to evolve independently. Use `--json` for measurements and dependency lists.

## Settings

Try experimental fairing on a static pair with `fair 5` for both & and S or `ampFair 5` for & alone. Compare `fairMode regional` with `fairMode spiral` to try local corrections and optional Euler spiral fits. The default is `fairMode classic`. Optional settings include `ampContrast 1.08`, `ampWidth 4` and `ampLock segments`. In a path, `M0,0 F40,70 120,90 180,0 Z` interpolates landmarks with a natural cubic spline.

Write `name value` pairs on their own lines. Values below illustrate syntax. Choose measurements for the brief.

| | |
| --- | --- |
| `cap 700 x 500 asc 740 desc -210` | heights |
| `thick 90 thin 60` | weight down the page and across it |
| `reach 40 lip 24 rise 32 cup 5` | extension beyond the stem, serif thickness, bracket rise and hollow depth |
| `profile bracketed tension .72` | choose bracketed, smooth, slab, wedge or flare ends and tune the transition |
| `motif split motifDepth 41` | optional decorative terminal family and depth |
| `cleft 14` | signed rim depth on supported components |
| `upstroke 48` | shared weight for rising diagonals in supported components |
| `curveFit regular` | Ease tangent joins after welding. Sampled normal movement is limited to 1.5 units for `light`, 3 for `regular` or `serifs`, and 4 for `strong`. Use `serifs` for short turns and cups between straight edges, or `brackets` for a two-cubic transition into vertical stems. Use `curveFit off` to preserve the original knots for interpolation. |
| `fairKeys sCR` | glyph selection for optional fairing |
| `corner 20 web 12` | round every outer corner, fill every crotch |
| `slant 11` | shear in degrees applied by Runery |
| `embolden 8` | add weight to the joined outlines in font units |
| `stemGap 174` | soft spacing target for fitted upright pairs |
| `gap 90 space 240 minimum 16` | air between letters, words, and at the tightest |
| `mono 600` | one width for every character |
| `cell authored` | retain each letter’s drawn position inside a fixed cell |
| `marks soft bar 60 dot 110` | accents and signs in the full set |

**Spacing** follows `n o H O`. Set individual bearings with `sides m=36,36 u=26,26`. To open just one fitted pair by 20 units, use `kern mu +20`.

Inside a glyph block, put `repeat 2 step pitch { _bend }` on its own line to draw two shoulders. Use `n rot around eye,x/2` for a half turn about a shared pivot. Script outlines can use `Mentry(bottom)` and `Lexit(top,450)` to follow the join and slant.

**Continuous script joins.** Draw each edge once as a cubic across the letter boundary at x=0, before slant. Runery splits the curves and shares the overlap. For example, `join sweep top(-43,4,13,4,72,248,72,336) bottom(-43,-7,16,-7,50,129,72,267)`. Use `ports both` and set `adv`. Start the incoming path with `sweepIn`, draw the cap, then use `sweepBack Z` to return along the lower edge. Start the outgoing path with `sweepOut(advance)`, then close around the foot. A translated part uses its local advance.

**A family.** `style Bold thick=150 thin=70 wide=1.05 weight=700` builds from the same drawings. Weights you wrote grow in proportion. After checks, review each style. To override a drawing in one style use `a/Bold: …`.

For connected scripts, consider contextual alternates so letters connect naturally to their neighbors and have beautiful standalone, initial and final forms.

## Findings

Findings are grouped by cause. If one piece is wrong in nine letters you see one line, naming the piece and the place in the coordinates you typed. Errors come first.

| Rule | Usual fix |
| --- | --- |
| `tangent_break` | a kink you didn't mean. Add a heading there, or make it a real corner |
| `curve_reversal` | the curve wavers. Remove a point |
| `curve_flat_spot` `curve_sweep` | uneven bend. Move the extreme, or raise `soft` |
| `bar_step` | align the end of the bowl with the outer edge of the bar, then rerun checks before enlarging the corner |
| `edge_spur` | an end pokes out of a stem. Start it further inside |
| `stroke_continuation` | a stroke doesn't line up on both sides of a crossing |
| `stray_piece` | a crumb of ink, usually left by a `cut` |
| `pinched_point` | two edges meet at one point, with no ink between them. Overlap the parts further |
| `body_overlap` `pair_clearance` | letters touch. Check bearings and measured gaps |

If you meant it, say so: `intend tangent_break R: the angle is deliberate`. It stays in the report with your reason. An error can't be excused.

Once the report is clean, review the picture for qualities the checks cannot measure.

## Visual review

Read plain words from the brief and unfamiliar samples at the intended size. What reads poorly? Where does the rhythm change? Which gestures feel intentional, and which look like leftovers from construction? Compare enlarged transitions, counters, spacing and placement. Revisit assumptions about the drawing when a technically clean result feels wrong.

## Several people at once

For parallel work, coordinate shared settings and file ownership. Use wait for a dependency when needed.

```sh
npx runery wait myfont HOT         # waits for this sample
npx runery draw myfont caps "HOT" < caps.txt
npx runery wait myfont all         # returns when all 52 exist, or name the letters you need
```

## Full set

`--latin` works with `sheet`, `check`, `look`, `proof` and `family`. Accents and signs take their weight from your settings. Cedillas and ogoneks grow out of the letter. Draw any of them yourself and yours is used: `é: …`, `?: …`, or an accent for every letter that takes it. Centre those on x=0 and rest them on y=0: `_acute _grave _hat _tilde _dots _ring _macron _breve _caron _dotabove _doubleacute`, or hang `_cedilla _ogonek` below it. To place an accent on one letter, give that letter `anchor top x,y` or `anchor bottom x,y`. A missing drawing is listed, never invented.

## Further

[Design in JavaScript](author.md), with live controls. [Commands](cli.md). [Checks](checks.md). [Western Latin](latin.md). [OpenType features](opentype.md). `npx runery docs letters` describes the same tools as a library.

## Optional tools

- `runery plan WORD` suggests one conventional assembly. Add `--out trial` to start a timer. `runery make trial WORD` takes custom source on stdin. A supported `--style` generates editable geometry. See [assembly example](assembly-example.md). A successful make includes strict and sheet checks. Use draw for later edits.
- `runery links study` identifies repeated shapes. `runery scout study` estimates reuse from conventional forms. `derive` expands a fixed set of recipes. An explicit row takes precedence. See `runery agent parts` for linked forms.
- Declare intended enclosed spaces with `counters KEYS COUNT` on a separate line. Count defaults to one. The checker also infers nested paths in a single component.
- `path M0,0 T12 90 80,120,0 160,0,-90 Z` shows the T command. Supply a movement budget, starting heading and x,y,heading triples. The solver retains positions and tangents while fitting curvature.
- `runery check study --strict --measure --json` includes curvature jumps on exposed outlines. Assess whole bends too. The upright serif benchmark has a separate guide at `runery agent quality`.

### Scratch alphabet edits

Use `runery draw study design --scratch` for every submission in a single-file study. Only a clean fast check saves the source.

- **Pending** saves edits in `.runery-draft`. Send just the corrected rows. They can refer to other pending rows.
- **Rejected** keeps the previous state and writes a diagnostic copy ending in `.letters.rejected`. Retry the failed submission or send the complete corrected file with `runery draw study design --scratch --replace`.

After the fast pass, run strict checks and `sheet`. Pass the folder to proof commands so pending edits block review.

The optional `--fit` flag tries bounded dimension changes on rows beginning with `~`. It reports each accepted correction. A candidate must clear the selected glyph, reduce the count of fast findings, preserve the key set and introduce no new finding group by glyph, rule and severity. It can still affect optical balance. Inspect the final family and the reported edits. Use ordinary syntax for unrestricted paths or specialized joins. Ordinary and short rows can coexist.
