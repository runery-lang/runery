# Command line

**Checks first, visual review second.** After every edit, run the fast checks for the changed letters and their dependents. Fix errors and warnings from the text or JSON findings and rerun until clean. No screenshots, PNG inspection, browser review or visual proofs until checks pass. Then review the result in words. Any further edit restarts the checks.

Try `npx runery-lang --help` without a global install. After `npm install runery-lang`, use `npx runery --help` in your project. In a checkout, run `npm ci` and use `node runery.mjs --help`. For the offline page copier and `docs`, set up Python and run `npm run build` to generate the offline pages and API index.

Quote sample text. The form is `runery command [design] [key or text] [options]`. Use `--` before text that starts with a dash.

For one command, run `npx runery proof --help` or `npx runery help proof`. Each page includes a usage line, accepted options and worked commands. An agent can request `npx runery --help --json` to discover the installed version, built-in designs, commands and option descriptions. Use `npx runery proof --help --json` for a single command. Help never loads a design module.

## Start and inspect

| Command | Result |
| --- | --- |
| `studio design` | [Edit a design](studio.md), audit controls with `--schema`, bundle with `--out specimen.html` or map a control to a variable axis with `--axes reach=SREF --out type.otf`. |
| `studio [new-directory]` | Copy Studio, Docs and license notices into a fresh folder, by default `runery-studio/`. Open `Runery.html`. |
| `init [myfont]` | Start a blank project with no letters, without overwriting anything. A folder name gives you an empty font for [`draw`](start.md). A name ending in `.mjs` gives you an empty JavaScript program. |
| `foundation roman --schema` | Show one family's controls in groups. Use `--json` for complete definitions. |
| `foundation Runery --sheet choices.html --count 20` | Compare 20 variations. Copy the short program or download the expanded source. |
| `links folder R.leg source` | Retrieve just one editable line. Use `links folder R source` for all the source needed to redraw R. |
| `foundation --schema --json` | Inspect all foundation controls, choices, bounds and defaults. |
| `foundation folder [name] [--preset file.json] [--set name=value]` | [Generate or retune a family](foundation-controls.md) with a PNG proof and a live view. Start with a name or preset. To retune, use the same folder. |
| `catalog folder [letter]` | List components, users and matches under translation, reflection and half turns. |
| `inspect folder letter.part --out proof.svg` | Measure a letter or part and optionally save a color proof. |
| `doctor` | Probe the Node geometry backend, the active Python interpreter and the pinned compiler packages. |
| `agent` | Print the [drawing card](drawing-card.md). Use `agent arch` for a single construction, `agent parts` for [all shapes](drawing-parts.md) and `agent full` for the [start page](start.md). Use `agent full --scratch` for original work, or use `agent alphabet FOLDER` for coverage. |
| `docs [name]` | Search the API and CLI commands in the installed Docs. Try `docs Family.part` and `docs checkProbe --json`. |
| `info design` | Show registered keys, control definitions and current values. |
| `brief design` | Include actual users, pins, parts and group ownership at this setting. |
| `brief design --schema --lock stem,hair` | Get a [JSON Schema for proposals](agents.md#give-the-model-numeric-boundaries) with current locks and numeric ranges. |
| `users design name [--kind part]` | List dependent letters. A shared name defaults to the control. |
| `explain design key` | Summarize the parts, controls and base letters used by one glyph. |
| `trace design key` | Return the indexed graph, including declaration locations when available. |
| `diff design --against original.mjs` | Compare the results of two programs, including added and removed letters. Works with `proof` too. |
| `diff design --set reach=78` | Compare the actual edited layers, anchors, advances and effective pairs. |

A static program is a trusted `.mjs` file or an ES module `.js` file. Export a `Family` as default or `{ font, word, policy, opentype }`. Only `font` is required in the latter form. Keep diagnostic printing on standard error if a client reads standard output. A JSON preset records values and any saved handle pass. It does not contain the source program.

Use any of the eight foundation names. Static operations default to Tilney. Supply the design before a word or glyph key.

## Draw an alphabet

[The start page](start.md) describes the notation these commands read. A folder of letters also works with `check`, `look`, `proof`, `svg` and `font`.

| Command | Result |
| --- | --- |
| `plan word` | Inspect a suggested assembly recipe. Use `--out` with an empty folder to start timing. |
| `make folder word` | Read a drawing from standard input or assemble editable rows, check glyphs and pairs, and write a proof. |
| `fmt file.letters` | Print formatted source without modifying the file. |
| `smooth-joins file.letters` | Fit connecting handles across script letters and print the checked result without changing the source. |
| `scout [folder]` | Estimate which pieces a conventional Latin design could reuse. |
| `audit folder` | Rank issues in a complete upright serif alphabet. |
| `craft folder` | Check, tune and compress a hand-drawn upright serif alphabet. |
| `pack folder` | Compress a static drawing and verify that it replays correctly. |
| `show folder [words]` | Open a live view that shows each letter the moment it is drawn. `--serve port` serves it on this computer, and `--out letters.html` saves a copy to send. |
| `draw folder part [words]` | Add the lines on standard input to the folder, show them in the view, then check those letters and everything linked to them. |
| `sheet folder [words] [--latin]` | Picture every letter drawn and list the findings by cause. Pairs outside the pictured words are counted and left for export. |
| `logo folder "Name" [--out logo.svg]` | Save a word as one clean SVG path, from only the letters it needs. |
| `wait folder [letters or all]` | Return once teammates have drawn those letters. |
| `links folder [letter] [strokes or outline]` | Count shared pieces, or print one letter with its links spelled out. |
| `family folder --out directory [--latin]` | Write each style as a checked OpenType font with a picture. |

For `draw`, `sheet` and `foundation`, read the findings before opening any generated file. JSON includes `guidance` when checks fail or warning groups remain. A successful `draw` can still report warnings in `groups`.

`--style Bold` picks one style. `--latin` completes 72 drawings as 271 characters. `--chars "ABC 123"` or `--text copy.txt` keeps only some characters and names any that are still to draw. Accents and signs are made where the drawings allow it. Runery caches drawings in `folder/.runery`. You can delete the cache without losing the `.letters` source.

## Check and draw

```sh
npx runery check Ferrars --strict --json
npx runery check Ferrars --set tension=.65 --strict --fair --measure --json
npx runery proof Ferrars Rivers --set reach=79 --out rivers.html
npx runery svg Ferrars Rivers --out rivers.svg
npx runery preset examples/portico.mjs --set reach=79 --out settings.json
npx runery snapshot examples/portico.mjs --preset settings.json --out curves.json
```

- `check` reviews the whole family. `--strict` promotes warnings to blocking findings except declared advisory rules. `--notes` includes construction notes and `--measure` includes witnesses for checks that passed. `--fast` skips the long curve sweep, pair checks and connections for quick feedback. It is unavailable under strict review.
- `check --group` groups repeated errors and warnings by rule, owner and measured evidence. It lists the parts and controls shared by the affected glyphs. With `--json`, the `groups` array sits alongside the complete `findings` and `sources`. Groups suggest where to investigate. See [reading findings](checks.md#follow-a-repeated-finding).
- `proof` produces a [portable HTML comparison](proof.md). A failed design check still produces a proof. Leave it unopened, resolve the findings and regenerate it. `svg` returns one line of drawing geometry with rounded OpenType metrics. For substitutions, marks or a right-to-left run, use `shape` below.
- `--preset file.json` starts with saved controls. Repeat `--set name=value` or use `--set stem=96,hair=24` to override values. `--fair` enables the bounded curve pass for drawing, checking and export. Save the resulting preset to repeat that pass.
- Add `--against original.mjs` to `diff` or `proof` to load and record a second trusted program first. A preset applies to both programs. Additional `--set` edits apply to the newer design. Compare independent designs at their defaults if their controls differ.
- With `--strict`, `svg` reviews the whole family and preserves the previous file on failure. With `--json` it reports the SVG text or its saved filename. A strict HTML proof still writes a diagnostic file if the sample is incomplete or review fails. Read `reviewOk`, `sampleComplete`, `missingKeys`, `findings` and `sources`.
- `preset` saves settings. `snapshot` includes the paths, anchors, advances and pairs. Keep the program under version control for later editing.

### See a drawing while it is still in progress

```sh
npx runery look Ferrars "Type & Form" "AV WA Kk" "ÁÍÓ áéóń" --out lines.png
npx runery look examples/portico.mjs OHIO HOHO --set reach=78 --size 240 --out reach.png --json
```

`look` draws a black-on-white PNG directly from source. It works offline without Python or a browser and skips the whole-family review, even for a strict design. Check H and its dependents before previewing H, even if I is unfinished. These commands use example designs in a checkout. With the package installed, put `node_modules/runery-lang/` in front of the path.

Each sample argument starts a line. Quotes keep words on the same line. An actual newline inside a sample also starts a line. With no samples, `look` uses the program’s `word`, falling back to a contact sheet of registered keys. A missing key, including a space, identifies the affected line and leaves the previous file intact.

All lines share one scale and left origin. The default fits the page at up to 512 pixels per em. Use the same `--size` on successive proofs to compare proportions. Choose an integer from 8 to 2048. A proof can contain up to 64 lines and 4096 source keys, with at most 8192 pixels per side and 16,777,216 pixels in total.

For a static design use `--preset`, `--set` or `--fair`. For a variable design use `--at wght=650,wdth=96` to call the drawing function at that location. Text uses one source key per Unicode code point and the same rounded advances and kerning as `svg`. Use `shape` below to inspect compiled interpolation, ligatures, mark positioning or alternate glyphs.

With `--json`, standard output includes the PNG filename, dimensions, size and each line’s keys, advance and offsets. The left origin and baselines are in pixels from the upper left. Advances and offsets use the 1000-unit em. To locate a glyph in the image, use `origin + offsets[i] * size / 1000` and the line’s `baseline`.

### Proof the compiled outlines

```sh
npx runery shape examples/opentype.mjs office --json
npx runery shape examples/opentype.mjs office --features liga=0,ss01=1 --out separate.svg
npx runery shape examples/variable.mjs HOT --at wght=650,wdth=96 --out hot.svg
```

`shape` compiles the program and runs HarfBuzz. It takes one horizontal Unicode run. See [OpenType](opentype.md) for feature syntax. Supply `--direction ltr` or `--direction rtl`, `--script Latn` or `--language en` where needed. Use `--set` for a static design and `--at` for variable coordinates.

Without an output file the command prints JSON with the source keys in visual order, code point clusters, offsets and advances. Write the same result with `--out run.json` or draw the final paths with `--out run.svg`. Add `--json` to print the data alongside a file. A missing glyph, an unavailable feature requested by name, or an out-of-bounds axis stops the command.

## Compare, repair and generate

```sh
npx runery suggest examples/portico.mjs --set reach=78 --out suggestion.json
npx runery explore examples/portico.mjs OHIO --seed 27 --count 12 --amount .5 --out proposals.json --sheet compare.html
npx runery generate examples/portico.mjs --set stem=104 --lock hair --seed 27 --count 12 --amount .5 --fair --out page.otf --report page.json
npx runery font examples/portico.mjs --preset page.json --strict --out replay.otf
```

`suggest` looks near the requested settings for an acceptable design. Use `--lock` to fix a requested value. `explore` compares a batch. `generate` tries candidates until one passes strict review of the source and final font. It accepts `--report file.json` for the decisions and a replayable preset on success.

Add `--sheet compare.html` to `explore` for an [offline comparison and shortlist](agents.md#let-a-designer-choose). An optional quoted sample follows the design. The report still goes to standard output or `--out file.json`. The first row shows the original controls, including any `--set` patch. Other rows are the accepted proposals in order. With no passing result you still get the original drawing and rejection reasons, and the command exits 1. A missing sample key is an input error. Use a sample present in the family.

For exploration and generation, `--set` values are held fixed along with `--lock`. Replace the sampling options with `--proposals choices.json` to supply an array of patches. See the [ordered example](agents.md). A seed makes sampling reproducible. It does not score the results.

## Write files

| Command | Output |
| --- | --- |
| `font design --strict --out Face.otf` | Static OpenType with CFF outlines and verified layout. |
| `font design --strict --out Face.woff2 --css face.css` | [Compressed font and stylesheet](web.md). WOFF is also supported. |
| `ufo design --strict --out Source.ufo` | [Editable static source](ufo.md). Requires a new directory name. |
| `compatibility type.mjs --json` | [Variable design](variable.md) checks, master alignment, samples and issues. |
| `variable type.mjs --out Face.woff2 --css face.css` | A variable CFF2 font. Also accepts `.otf` and `.woff`. |

Create the parent folders first. The font writer replaces one verified file at a time. CSS and reports are separate writes. Use paths distinct from all input files.

## Automation

A successful command exits **0**. A blocked review, a failed environment probe or a search with no acceptable result exits **1**. Invalid input, failed recipes, compiler failures or a rejected direct export exit **2**. Use `--json` for machine-readable results and error details. Read `findings` and `sources` for rejected designs. Errors are written to standard error. A review with `--out` writes the requested report to disk.

For separate drawing modules use the [team CLI](../compose/README.md), `npx runery-compose plan examples/print-room/design.mjs` from the checkout.
