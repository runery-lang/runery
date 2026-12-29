# Proof a family in one HTML file

**Checks first, visual review second.** After every edit, run the fast checks for the changed letters and their dependents. Fix errors and warnings from the text or JSON findings and rerun until clean. No screenshots, PNG inspection, browser review or visual proofs until checks pass. Then review the result in words. Any further edit restarts the checks.

Make a comparison you can open from disk, attach to a design review or hand to an agent. Runery evaluates the family and its [design checks](checks.md) in Node, then embeds the drawings and results in a standalone viewer. It needs no Python, server or internet connection.

**From Studio**, open `Runery.html` from `runery studio`, change a parameter and choose **Export → Interactive proof**. Studio compares the original study with your current settings, including any handle adjustments. It saves a standalone HTML file even when strict checks are blocked. Choose **Export → Export font…** for the matching editable program and build commands. The CLI proof below also records declaration locations when available.

## Try a change

In a project with [Runery installed](../README.md#your-first-typeface), try it on [Portico](../examples/portico.mjs), an example with three letters. The path below works in a checkout and in the download’s **Design** folder. With the package installed, put `node_modules/runery-lang/` in front of it.

```sh
npx runery proof examples/portico.mjs OHIO --set reach=74 --out proof.html --strict
```

After the strict check passes, open `proof.html` in a browser. The inspector starts on **H**, the first changed glyph in **OHIO**. As the shared reach grows from 62 to 74, both side bearings stay at 40 and the advance increases from 708 to 732. That extra width shifts **I** and the last **O** by 24 units. Their drawings are unchanged.

**Before** uses the active settings, including a supplied `--preset`. **After** adds the `--set` edits. **Overlay** starts both words at the same point and keeps each version’s spacing. Black shows common ink, teal shows ink removed and red shows ink added. In outline mode the viewer draws both paths and shows the edited handles. Omit `--set` for a single specimen.

Turn on **Align glyph origins** beneath the overlay. Each pair of corresponding letters now starts at the same point, so only **H** shows colored edges. Select **I** and expand **Construction trace** to see how its local `reach` of 48 overrides the shared value. Alignment changes the preview only. The totals, **Spacing** panel and saved SVGs keep their actual advances and pair adjustments.

The two snapshots are fixed. To change an axis again, regenerate the HTML. For live controls, open the design in [Studio](studio.md).

## Compare two programs

Use `--against original.mjs` to capture a second source before loading the revised module. For a worked example, [inspect a dark diagonal](diagonal.md). The two programs may add or remove glyphs and controls. An optional `--preset` must work with both families. Use `--set` to apply additional controls to the revised program only.

The grid includes every key from both programs. The inspector starts with the first changed glyph in the sample, then falls back to the first changed glyph in the grid. If only kerning changed, it opens **Spacing**.

**Changed** includes new and deleted drawings. Use **Added** or **Removed** to isolate those keys. Select a removed letter and switch to **Before** to read its original construction. The **Controls** panel also tracks changes to the set of controls and their definitions.

## Read the design

- **Sample.** Type in the field beneath the specimen. **Text** reads one Unicode code point per glyph key. Choose **Keys** to enter a JSON array such as `["o","f_f_i","c","e"]` for a family that defines those keys. Use the reset arrow to restore the original sample. Unknown keys show crossed placeholders and disable specimen SVG export.
- **Sizes.** Compare the same sample at six sizes from 12 to 80 CSS pixels per em. Long rows scroll sideways. **Guides** and **Outlines** are available in the large view.
- **Glyph.** Select a letter in the drawing or grid. Use the arrow keys to move through grid cells and Enter to inspect one. Search by key or code point, such as `U+0049`. Choose **Add to sample** to append the selected key.
- **Controls.** Select a linked or local count to filter the grid. A glyph can have a local binding in one part and read the same shared control elsewhere. The changed count tracks differences in authored outline layers, advances and anchors. The viewer counts changed kerning pairs separately.
- **Spacing.** Compare unkerned and kerned advances, inspect individual adjustments and select a pair to set the sample. The kerning toggle changes the preview and SVG export. The recorded review always reflects the family’s actual pair settings.
- **Checks.** Open the status at the top for failures, evidence, recorded measurements and marked locations. Zoom to the first point of a finding or inspect the affected glyph or pair. In Overlay the inspector and status use After. Switch to Before to examine the earlier result.

These are source drawings in key order, with the family’s effective pair adjustments and 1,000 design units per em. There is no OpenType shaping, automatic ligature substitution, mark placement, bidirectional layout or font hinting. Check those behaviors in the [compiled font](opentype.md). Editing the sample does not rerun the family review.

## Review a failure

Strict review blocks errors and any warning the policy has not marked advisory. The JSON result includes `reviewOk` for the revised family, `sampleComplete` and `missingKeys` for the requested word, plus `findings` and `sources` for the review. If a requested key is missing, Runery keeps a placeholder in the viewer and warns in the terminal. Under `--strict`, incomplete coverage also sets `ok` to false and exits with status 1. A blocked Before can be compared with a passing After. The exit status follows After.

## Take the evidence with you

Choose **Save**. In Overlay, single-state downloads use After.

| Download | Contents |
| --- | --- |
| Specimen or selected glyph SVG | Transparent vector outlines without viewer annotations |
| Agent handoff JSON | Current settings, sample, selection, edits, findings and construction details for affected keys |
| Review JSON | Complete result for the active state, including measurements and diagnostic evidence |
| Settings JSON | Preset to replay with `--preset runery-settings.json` on the same family |
| Proof data JSON | Drawings, pairs, traces and reviews for every captured state, with the current sample |

The handoff keeps the first 64 sample keys, up to 32 findings and up to 12 target glyphs. It shortens long strings and filters path-like text. Give the collaborator the editable recipe separately when they need to make changes.

Only run trusted JavaScript modules in the CLI. The generated viewer includes its own fixed JavaScript and data, without the recipe or executable policy callbacks. Runery reduces declaration locations to filenames and line and column numbers. Sharing the HTML or full data shares **all** captured outlines, control values, part arguments, names and authored diagnostic text. Review those contents before sharing private work.
