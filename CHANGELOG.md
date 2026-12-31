# Runery changes

## 1.1.1

- Updated Brotli to 1.2.1 for CVE-2026-111497. If you use Python for font export, rerun `python -m pip install -r requirements.txt` in your Runery environment after upgrading.
- Updated esbuild to 0.28.2 for GHSA-g7r4-m6w7-qqqr. Runery uses esbuild for bundling and transforms and does not start its Windows development server.

## 1.1.0

- Fixed `weld()` and layered letters losing part of a stroke when two edges nearly coincide. The outer dimensions still matched, so nothing reported it. Every merge is now measured against its inputs and retried if ink is missing.
- New `stroke_reversal` and `hollow_loop` warnings check strokes drawn with `ribbon()`. They can fail a strict check that used to pass. Letters drawn as outlines are unaffected. `check --notes` adds measurements of the handles and tight turns.

## 1.0.1

- `sheet --latin` now checks the expanded font when proofing words. Generated characters such as `•`, `$` and `.` no longer trigger false missing-character reports. Genuinely missing characters still fail the check.
- Updated the Studio screenshot, CLI guide and links to public documentation.

## 1.0.0

The first public release includes the JavaScript library, type declarations, the Runery CLI, Studio and searchable Docs.

### Optional foundations

- Start with Tilney, Ferrars, Younge, Yates, Harville, Woodhouse, Annesley or Musgrove, retune controls and keep custom drawings. The blank drawing workflow remains available.
- A new `bar_step` warning catches a short shelf at the end of a crossbar.

### Drawing again

- Sending `draw` the same `rule`, `intend`, `style` or comment again replaces it. Repeated rules used to add up, so ink grew heavier with every save, and a changed style was ignored.

### Reuse and inspect pieces

- Place strokes relative to another part and attach them to named points or measured positions along curves.
- `runery catalog` lists reusable parts and possible duplicates. `runery inspect` shows measurements and can write a color SVG proof.
- Drawing checks follow intermediate links. Editing nested terminals refreshes cached ink. JavaScript clients can use `createLetterSession()` to reuse spacing profiles between edits.


[Start here](docs/start.md) is one page from a brief to a logo or a font.

### Starting from scratch

- `runery init` makes an empty project with no letters: a folder to draw in, or a blank program if the name ends in `.mjs`. The five starter templates and `--template` are gone.
- The guides, the agent instructions and the download project no longer begin from an example. The fonts are still there to look at. Studio now focuses on reviewing glyphs and copying revision prompts. Docs replaces the separate lesson and reference pages. `examples/starter.mjs` is now `examples/portico.mjs`.

### Letters first, export last

- `runery show` opens a live view that sets your letters as a real word the moment they are drawn, and follows every change. Checks never hold it up.
- `runery logo` saves a word as one clean SVG path. It needs only the letters in the word and no font.
- `--chars` and `--text` make a font of only the characters you name, and say which are still to draw. Accents and signs are made from what is there.
- `sheet` checks every letter and the pairs you can see. An export checks every pair. A letter counts as missing only when the outcome needs it.

### Drawing an alphabet

- Draw letters in a short notation of strokes, with weight and heading at each point. A stroke may cross itself. `runery-lang/letters` offers the same tools as a library.
- Link pieces between letters. Take a letter, a part or a stretch of a stroke, then move, stretch, mirror or adjust it. Redraw the source and every link follows. `runery links` shows what is shared.
- `runery draw` adds letters and pictures them, `sheet` shows the whole alphabet with every finding, and `wait` lets several people draw one face. Only changed letters are drawn again.
- `--latin` and `runery family` finish 72 drawings as 271 characters in every style. Cedillas and ogoneks grow out of the letter. Built-in signs pass the checks at light and heavy weights.
- Settings cover optical rules, your own stroke endings, rounded corners, fixed width, slant and joined scripts with automatic high joins. Set the sides of `n o H O` to steer spacing. The spacing engine itself is unchanged.
- `lean()` merges upright shapes before slanting them, which avoids slivers.

### For agents

- [The agent guide](docs/agents.md) asks for a reaction to the key letters and then to the whole alphabet, and for no export work until the person wants a font or an SVG.
- `draw` reports a `rule` or `intend` it can't read, and no longer saves it.

### Drawing engine

- Drawing letters takes less than half the time it did, with the same letters.
- A flat cut on a stroke that bends along it no longer leaves a long spike.
- A flat bar that ends in a curve stays level. `rule round past` used to lift only its far end and tilt it.
- `[2]-6,0`, `[2]@90` and `[2]+4` adjust one point. `n.arch -8,0` moves a link, as `+-8,0` does.
- A `loop` may end on the point it began with.
- `benchmark/speed` times a brief to the first letter, all 52, and a clean check, in a real browser.

### Checks

- Findings from letters are grouped by cause and name the piece to change. Errors come first.
- `policy.intended` records a warning you meant, with a reason. Errors can't be excused.
- Straight strokes with softened corners no longer count as an uneven bend, and two bars that stop on one stem no longer count as a broken stroke. Both fixes only remove findings.
- A merge no longer leaves a needless point in the middle of a straight line, which could stop a font from exporting.
- Softening two corners that sit very close together no longer stops a letter from drawing.
- The underscore can be drawn in short notation like any other character.
- In a folder of letters, `stray_piece` reports loose crumbs of ink and `pinched_point` reports edges that meet at a single point.
- Projects report what automatic repair cost and why it stopped. It gives up sooner on drawings with three or more warnings when nothing helps.
- Unknown options, settings and words are rejected, with the likely spelling. `serif()` accepts `reach` for both sides.
- The recorder's environment variables now begin with `RUNERY_`.

### Drawing

- Use `{ left, right, slant }` to measure sidebearings along a slanted writing axis. `weld` from `runery-lang/compose` joins the ink of an intentional crossing.
- `ribbon` draws closed ink along a smooth centerline, with a pressure setting for each knot and round or flat ends.
- `runery-lang/latin` composes accents and signs, fits a 271-character set from 72 base drawings and accepts handwritten replacements, ornaments and named glyphs. `runery init hotel.mjs --template latin` gives you an editable sign with ligatures and swashes.
- Build a live `family`, share a `part` and pin only the values that should stay local. A pin now follows nested part calls. Use `{ scope: 'self' }` for the previous direct-read behavior.
- `letter` and `redraw` calculate advances from the actual drawing and bearings. `group` describes ownership and checks that a module supplies its assigned keys. `trace` identifies controls, parts and declaration sites.
- Draw with `point`, `line`, `cubic` and `bow`, or use the chainable pen. `zones`, `interpolate` and `strokeWidth` support optical corrections and coordinated changes.
- Compare numeric edits with `changes`. Capture a `checkpoint` to compare a structural rewrite, including additions, deletions, changed outlines, anchors, advances and pair adjustments.

### Review and agents

- `runery check --group` gathers repeated findings and their shared dependencies. Short-edge diagnostics distinguish a source layer from a fragment of the merged outline.
- `runery look` renders multiline PNG proofs of source drawings at a chosen scale without Python or a browser. Its JSON output includes the shared origin, per-line baselines and glyph positions.
- `runery brief` summarizes a program. `--schema` describes valid JSON proposals, including fixed controls. `explore` and `generate` accept an ordered array of patches and report rejections. Save the accepted settings for replay.
- `runery explore --sheet compare.html` compares passing proposals at one scale. Save the chosen preset or give an agent a ranked list of alternatives.
- `runery proof` produces an offline source comparison. Use `--set` for a numeric change or `--against` for a different module. Strict HTML review flags missing sample keys. Strict SVG checks the entire family before writing.
- `runery --help --json` lists commands and their options. Use `runery proof --help` for a specific command. `runery docs` and `runery agent` work in an installed project. `runery init` creates an empty drawing folder or JavaScript program.
- Studio lets you preview a word, adjust parameters and copy glyph feedback for your agent. Docs includes runnable examples with measured output.

### Fonts

- `opentype.metadata.fixedPitch` declares a checked character cell for static and variable fonts and survives a UFO round trip.
- Compile checked CFF OpenType and CFF2 variable fonts. Reopen the emitted contours, metrics and layout. Inspect compatible masters and sample locations.
- Map Unicode aliases and unencoded glyphs. Define substitutions, ligatures, kerning and mark attachment. Proof a single horizontal run with HarfBuzz or `runery shape`.
- Write WOFF2 and WOFF webfonts, plus stylesheet-relative `@font-face` rules. Exchange static outlines, anchors and pairs through UFO 3.

### From the 0.1 checkout

- Use Node.js 22.14 or later. Run `npm ci` and update the optional compiler with the pinned `requirements.txt`. Use `runery doctor` to check it.
- The pure drawing entry is `runery-lang`, also available at `runery-lang/draw`. Import Node-only tools from `/compose`, `/agent`, `/export`, `/variable`, `/web` or `/ufo`. Stop importing internal `dist` and `scripts` paths.
- Use `runery-lang/export` for production glyph naming and layout. Legacy study builds retain their historical mappings. Saved presets and outline snapshots keep their existing format identifiers.
- The review API rejects unknown policy keys and expectations for nonexistent glyphs. Review old projects for misspellings. Check complete families after partial module reviews.
- Code and documentation use MIT. Distributed original font files use SIL OFL 1.1. See [licensing](LICENSING.md) for use and redistribution.

### Scope

Variable checks sample a finite design space. Source proofs use key order. Use the shaper for actual OpenType substitutions and positioning. UFO exchange covers a static default layer, without reconstructing JavaScript recipes. These checks cannot certify a typeface for every size, language, application or renderer.
