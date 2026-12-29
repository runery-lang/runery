# Designing with Runery

Design parametrically by default. Name the decisions a designer may want to change. Expose independent measurements with `# @control span {"min":280,"max":420}` and `let span=340`, or use JavaScript `range`. Link dependent shapes and keep deliberate constants fixed. Audit with `runery studio DESIGN --schema --json` and check extremes before review.

Use `node runery.mjs` here. For original alphabets read `agent full --scratch`. For other .letters work use `agent full`. Draw closed outlines. In our trials, agents couldn’t reliably produce good lettering with pens. When timing, include planning, retries and visual revisions.

If you have access to an image generation model, consider creating a type specimen for inspiration before drawing in Runery. Letter designs tend to turn out better this way.

Inventory repeated shapes, measurements and endings. Name them once and link their uses. `draw` checks dependents. `links FOLDER` finds duplicates and tests shorter rows. For tool development see [design principles](docs/design-principles.md).

**Checks first, visual review second.** After every edit, run fast checks on changed letters and dependents. Read all errors and warning groups, including when draw returns ok. Fix and rerun until clean. No screenshots, PNG inspection or browser review until checks pass. Run `check FOLDER --strict` and `sheet FOLDER WORDS` before family review. For JavaScript use `runery check type.mjs --strict --json` at the settings under review. Never weaken checks to clear a report. A designer’s live view can update during repairs.

Judge the plain lettering in the intended context. Look for weaknesses the measurements missed. Explain any remaining tradeoffs. Any further edit restarts the checks.

## App pages

Use pure white backgrounds on all pages, panels and specimens. Keep dividers neutral and use Runery red for emphasis.

## Distribution checks

| Rule | Enforcement |
| --- | --- |
| Keep local fonts, proofs and experiments out of Git. | CI checks tracked files against `.gitignore`. |
| Ship only current builds and keep installed commands usable. | `npm run build` rejects stale compiler output. `npm run test:package` resolves imports in a clean install and checks the editable foundations. |
