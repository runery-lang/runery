# Designing type with an agent

**Checks first, visual review second.** After every edit, run the fast checks for the changed letters and their dependents. Fix errors and warnings from the text or JSON findings and rerun until clean. No screenshots, PNG inspection, browser review or visual proofs until checks pass. Then review the result in words. Any further edit restarts the checks.

Use `npx runery agent` for drawing syntax and `npx runery links FOLDER` for reusable parts and verified shorter rows.

## Working on a JavaScript design

*Can the serifs on H get longer without changing I, the stem weight or the crossbar?* Try the edit on [Portico](../examples/portico.mjs). For a new typeface, [choose between a blank drawing and a foundation](start.md). Commands run from a checkout after `npm ci`. With the package installed, put `node_modules/runery-lang/` in front of `examples/`.

Keep edits within the brief and follow the designer’s pace. They can watch the live view. Once checks pass, review samples in context and ask the designer to choose between viable alternatives.

## 1. Inspect the program

```sh
npx runery brief examples/portico.mjs
npx runery trace examples/portico.mjs I
npx runery docs Part.with --json
```

`brief` gives an agent the current control values, ranges, groups, parts and pins. In Portico, both H and I use the same `post`. Only H reads the global reach. Its sibling I pins that value to 48. A control can affect a different set of letters at another setting, especially if a recipe branches.

Use `trace` for the detailed graph of one letter. Start at `nodes[0]` and follow each `reads` index. A node can show a control value, call arguments, local bindings, group owner and declaration location. Sites are best effort and may be missing after bundling. Follow the source before deciding which part to change.

### Give the model numeric boundaries

```sh
npx runery brief examples/portico.mjs --schema --lock stem,hair --out proposals.schema.json
```

The result is a draft 2020-12 JSON Schema for the array consumed by `--proposals`. Each object can set only named controls. For Portico, `reach` must be between 42 and 82. The two locks become constants at the current setting. A control specified with `--set` is also fixed. Missing keys inherit their starting values. A sampling step does not limit explicit fractional edits.

Use the schema in a JSON editor or a model tool that accepts array schemas. If a tool requires an object at the top level, put the schema under a property called `proposals` and pass that property's array to Runery. In JavaScript, `proposalSchema(font, { locked: ['stem', 'hair'] })` from `runery-lang/agent` gives the same contract. Generate it again when the baseline changes. Still use the same locks with `explore` or `generate`. Geometry, spacing and compilation depend on the drawings and require separate checks.

## 2. Send numbers, inspect the evidence

Save this as `choices.json`. The first two entries deliberately violate the schema so you can inspect how Runery handles bad input.

```json
[
  { "stem": 104, "reach": 76 },
  { "reach": 95 },
  { "reach": 78 },
  { "reach": 70 }
]
```

```sh
npx runery explore examples/portico.mjs OHIO --lock stem,hair --proposals choices.json --strict --out trials.json --sheet compare.html
npx runery diff examples/portico.mjs --set reach=78
npx runery proof examples/portico.mjs OHIO --set reach=78 --strict --out review.html
```

The first proposal changes a locked control. The second exceeds the reach limit. Each of the last two passes review. At reach 78 only H changes. Its advance grows by 32 units, 16 on each side. The [portable proof](proof.md) lets a designer compare the same word at both settings.

The JSON array is data. The design module is executable JavaScript. Use trusted programs, review generated code, and keep logs on standard error when a tool consumes JSON.

### Let a designer choose

Open `compare.html` from disk. It contains the original drawing and all passing proposals, with no connection to the design project. Use **Hide details** to judge the word. Type `HHI` or try a small reading size. Every row uses the same scale. In **Overlay**, teal is the original, red is the new drawing and black is common ink. Turn on **Align glyph origins** to isolate the letter shapes from the movement caused by spacing. Check **Excluded proposals** to see why some rows are missing.

Select a row or move through the drawings with the arrow keys. The sheet keeps each proposal’s position in the input list. The report’s `index` starts at zero, so proposal 3 corresponds to `trials[2]`.

- **Save preset** downloads the selected row’s exact controls and any handle repair settings. If you chose proposal 4, put `Portico-4.json` in your project and run `npx runery svg examples/portico.mjs OHIO --preset Portico-4.json --out picked.svg`.
- Use the bookmarks in your preferred order, then press **Kept** to compare your shortlist. **Save list** downloads `Portico-choices.json`, an ordered array of complete numeric proposals. Hand it to the agent or substitute it for `choices.json` in the next command. Reuse the same design, locks and any original `--set`, `--preset` or `--fair` options. The shortlist carries the values. The project carries the drawing and review rules.

The sheet checks source outlines and effective kerning. It includes the glyphs and settings of the original and passing rows, so share it only when you intend to share that material. Use [shape](opentype.md) to check compiled text.

## 3. Select and replay

```sh
npx runery generate examples/portico.mjs --lock stem,hair --proposals choices.json --out Portico.woff2 --css fonts.css --report choice.json
npx runery font examples/portico.mjs --preset choice.json --strict --out replay.woff2
```

Generation stops at the first candidate to pass strict source review, compilation and review of the reopened file. It follows your order. It does not rate aesthetic quality. Here `selected` is 2, the zero-based index of the third proposal. Bad patches record an error, repeated settings point to the first occurrence with `duplicateOf`, and failed checks carry findings. An old font survives a search with no pass.

The report includes a preset. For reproducibility keep the program, version of Runery, compiler dependencies and accepted report. The same code and settings must be available when replaying. A preset cannot restore a changed drawing program.

## 4. Automate the same loop

```js
import { family, range, rect } from 'runery-lang'
import { designBrief, compareProposals } from 'runery-lang/agent'

const font = family('Rail', { width: range(78, 48, 116), cap: 700 })
font.letter('I', p => rect(0, 0, p.width, p.cap), 32)
const policy = { expect: { I: { bodies: 1, minInk: 49000 } } }

const brief = designBrief(font)
const result = compareProposals(font, [
  { cap: 710 }, { width: 60 }, { width: 96 }
], { policy, locked: ['cap'] })

console.log(brief.controls.width.users)        // ['I']
console.log(result.trials[1].findings[0].rule) // ink_area
console.log(result.accepted[0].values.width)   // 96
console.log(font.values.width)                 // still 78
```

Use `selectFont('out.woff2', font, patches, { policy, locked, opentype })` from the same entry for verified selection. Check `result.ok` before using `result.verification` or calling `font.load(result)`. The library restores the starting controls even after an exception. A custom recipe or rule is responsible for its own external side effects.

## Compare a structural edit

Save the revised program separately so the original drawing remains available. Use `--against` to capture the original first. A diff can detect a revised part or a new letter even when every parameter is identical.

```sh
npx runery diff examples/neon.mjs --against examples/neon-before.mjs
npx runery proof examples/neon.mjs NÉON --against examples/neon-before.mjs --strict --out diagonal.html
```

These files are in the full download's Design directory and the repository. In another project use `node_modules/runery-lang/examples/`. [The N lesson](diagonal.md) shows why a drawing that looks convincing at one width can fail at another. When comparing in JavaScript, call `const original = checkpoint(font)` before a rewrite. Later, read `original.compare(font)` or pass an independently loaded family.

## When one number is not enough

- **Structural change**. Replace the shared part with `part.replace(fn)` or rewrite one letter. Use `users` to measure the scope and `trace` for local exceptions. Revisit all derived accents.
- **More people or agents**. Assign letters with `font.group` or use [separate modules](../compose/README.md) for assigned subsets, spacing and corner checks. Check the assembled face again.
- **Independent drawing constraints**. Write expectations from the brief. Measure a diagonal across its normal, count white openings and require a plausible width at a risky join. Moving a control and measuring that same number proves little.
- **A finished font**. Check real words and tricky pairs in the target renderer. Include a substitution or positioning proof if the design relies on [OpenType](opentype.md). Record missing coverage and decisions still needing a human eye.

A useful handoff includes the program, changed keys, a settings file, a proof at reading size, one close-up of a difficult join and the exact command that built the accepted file.
