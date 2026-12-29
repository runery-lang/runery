# Original alphabet

Design parametrically by default. Name the decisions a designer may want to change. Expose independent measurements with `# @control span {"min":280,"max":420}` and `let span=340`, or use JavaScript `range`. Link dependent shapes and keep deliberate constants fixed. Audit with `runery studio DESIGN --schema --json` and check extremes before review.

Draw closed outlines. In our trials, agents couldn’t reliably produce good lettering with pens.

Plan shared shapes, terminal profiles and dimensions before writing rows. Define `_piece` or `name=expression`, borrow with `key.name`, move with `+dx,dy`. Forward references work. One edit updates all uses. `runery links study` lists parts and tests shorter equivalents. Check for missed reuse before expanding.

Pipe quoted rows to `runery draw study design --scratch` in a blank folder. Keep the flag on edits. No foundations, generated starters or earlier drawings. When timed, include planning through review. Optional `--fit` tries bounded dimension changes on compact rows.

- Baseline 0, y up, 1000 units/em. Settings on separate lines, e.g. `upstroke 55`. Compact fork and slash up default to thin. Share custom dimensions with `let span=340` and `$span`.
- One `key: expression` per row. `~` starts compact syntax through row end, e.g. `A: _piece; ~ beam 240 250 32`. Place with `at=dx,dy`, repeat with `pair=dx`, reflect with `mx=x` or `my=y`. `agent parts` lists signatures, `agent full` covers paths and settings.
- Use `path M… C… Z` for contours, `cut path` for counters and `fill` for polygons.
- For connected scripts, consider contextual alternates. Check joins between neighbors and review isolated, initial and final forms. To share a continuous stroke, see `join sweep` in `agent full`.
- Separate parts with `;`. Use `→` for smooth splices, `;corner;` for corners and `;crossing;` for crossings.
- Declare intended enclosed spaces with `counters KEYS COUNT` on separate lines. Count defaults to one.

Resolve errors and warnings even when `ok` is true. For a pending draft, send just the corrected rows. A rejected submission leaves the previous state intact. Use `--replace` only for complete source. Recheck changes and dependents.

Check coverage with `runery agent alphabet study`. Run `runery check study --strict` and `runery sheet study WORDS` before visual review. Judge plain words against the brief at intended size and enlarged. Recheck after edits.
