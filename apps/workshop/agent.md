# Designing in this project

Design parametrically by default. Name the decisions a designer may want to change. Expose independent measurements with `# @control span {"min":280,"max":420}` and `let span=340`, or use JavaScript `range`. Link dependent shapes and keep deliberate constants fixed. Audit with `runery studio DESIGN --schema --json` and check extremes before review.

**Checks first, visual review second.** After every edit, run the fast checks for the changed letters and their dependents. Fix errors and warnings from the text or JSON findings and rerun until clean. No screenshots, PNG inspection, browser review or visual proofs until checks pass. Then review the result in words. Any further edit restarts the checks.

**For a new typeface or logo, start blank.** Run `npm ci --offline`, then `npx runery agent`, and follow that page. Choose the forms, drawing order and amount of reuse that suit the brief. Examples demonstrate syntax. Measure the result and judge it in words. The programs in [examples/](examples/) are finished work to look at. Don’t copy their letters or begin from one.

The rest of this page is for editing a program that already has controls. It uses [Portico](examples/portico.mjs), a three-letter example, to show the commands.

## Establish the brief

Agree on the letters, reading size, design intent and invariants with the designer. Separate constraints that can be measured from judgments about the drawing. This example changes the emphasis of H while preserving I, O and stem weight.

From this folder, run the following. The two JavaScript packages are included. Use Node.js 22.14 or newer. After the first install, skip the first line.

```sh
npm ci --offline
npx runery brief examples/portico.mjs
npx runery trace examples/portico.mjs I
npx runery docs Family.part --json
npm run check
```

Read the declarations. A change to `reach` affects H through `post`. The same part on I pins the reach to 48. O has a custom counter and overshoot. Trace users at the settings you intend to change.

## Compare options

1. Start from [choices.json](choices.json). This ordered list is an example of the proposal protocol. The first entry breaks the stem lock, the second is out of range and the last two pass.
2. Run `npm run compare`. Inspect the errors, changed controls, findings and accepted values in `trials.json`. Give the designer `compare.html` to judge the ink. A shortlist they save is a JSON array in preference order. Pass it back to `explore` or `generate` with the same locks and any original `--fair` or `--preset` option. For a new brief, write proposals to a new file and choose the controls to lock.
3. Compare the [initial proposals](../Compare.html). Run `npx runery diff examples/portico.mjs --set reach=78`. Only H should change. Its advance grows by 32 units and both side bearings stay at 40.
4. Run `npm run proof`. Compare [the original review](../Review.html) with your own `proof.html`. If the edit involves a different control, change the `--set` argument in the proof command.
5. For an outline change, update independent expectations where the design intent changes. Recheck all dependent letters. In a larger project check diacritics, pairs and extremes.

## Compare a new drawing

To compare different source programs, run `npm run diagonal` and open `diagonal.html`. Inspect the [worked brief](docs/diagonal.md), run `npx runery diff examples/neon.mjs --against examples/neon-before.mjs` and check which glyph changed. Try your own revision in a new file. Keep the first program intact for comparison.

## Handoff

Return the edited source, the exact settings, the command to replay the change, a proof at reading size and a short account of the evidence. Flag gaps in character coverage or validation. Report what still needs a designer’s decision.

Review generated JavaScript before running it. Treat proposals as JSON. A passing geometric check cannot choose the best drawing. For compiler setup, see the [setup guide](README.md). For the complete offline API, open [Docs.html](../Docs.html).
