# Edit a design in Studio

In a checkout, run `npm ci` once. In an installed project use `npx runery` in place of `node runery.mjs` and find the examples under `node_modules/runery-lang/examples/`. Only open trusted JavaScript and linked projects. They run local code.

```sh
node runery.mjs studio annesley
node runery.mjs studio examples/portico.mjs
node runery.mjs studio myfont
```

For the last command, use an existing drawing folder in place of `myfont`. Each opens a local session until you press Ctrl+C. Supply a foundation name, a JavaScript program, a variable design, a .letters file, a drawing folder or a saved .runery.json project. A new directory name still copies Studio and Docs for offline use. Use `--no-open --serve 0` to print a private loopback URL without launching a browser.

Open a compiled OTF, TTF, WOFF or WOFF2 file with `node runery.mjs studio path/to/font.otf` and the Python compiler dependencies installed. This read-only view lists every glyph, including unencoded alternates. It previews the default outlines without applying OpenType shaping or kerning.

## Try a change

Studio opens your agent’s project or starts with Tilney. Choose a font in the header and type a word beneath the preview. Click a glyph to see it enlarged. Choose **Copy regeneration prompt** for a fresh drawing, or choose **Add feedback** to describe the change and copy a customized prompt. Paste the prompt into your agent chat.

Open **Adjust** to try family controls and presets. **Compare** shows the opening and current drawings at the same size. After a live reload it compares the previous drawing with the revision. Changes are temporary. The revision prompt includes your current settings so your agent can apply them in the source.

Read the findings after each edit. Correct warnings and errors before visual review. A failed draw leaves the last valid image on screen. Run a strict check on the saved design before export. A passing default says nothing about the extremes.

## Design your own controls

Start with changes that matter to this design. A display face might expose the depth of a notch. A text face might separate serif reach and contrast. Keep intentional constants fixed.

For .letters, annotate an independent numeric measurement. A comment keeps the drawing readable in earlier versions. The number in the let row supplies the default.

```text
# @control melt {"label":"Drip depth","group":"Ends","min":0,"max":120,"step":2,"unit":"units"}
let melt=44
let tip=$(0-melt)
I: path M0 700 H90 V0 C90 $tip 0 $tip 0 0 Z
```

To retrofit a drawing, replace repeated coordinates that should move together with a named measurement. Keep derived measurements as formulas. Add one declaration per independent input you want to expose. You can update it with `draw` in the same part. Use the same keys in JavaScript by exporting a `parameters` object beside `font`. Each property describes an existing family control declared with `range(default, min, max, step)`. See [Portico](../examples/portico.mjs).

| Field | Effect |
| --- | --- |
| `label`, `group`, `description`, `unit` | Organize and explain the controls. |
| `pair: "hair"` | Add a two-dimensional pad with hair on its vertical axis. |
| `toggle: true` | Switch between the minimum and maximum. |
| `choices: [0,1,2]`, `labels: ["Plain","Split","Flared"]` | Present named alternatives. Use the numeric value in the drawing. Native foundations also accept string choices. |
| `dependsOn: "split"`, `when: 1` | Show a control only for matching values. An array matches any listed value. |

Run `node runery.mjs studio myfont --schema --json` to audit the controls. For JavaScript, users follow actual reads at the active setting. For notation and variable designs Studio samples each extreme or choice, so conditional changes can escape detection. A repeated number is a prompt to inspect the design. It need not be linked. Fixed artwork remains usable.

## Work with an agent

The editor watches the entry JavaScript file or the drawing rows in the folder. It reloads changes and keeps local overrides. Restart the session after changing imported JavaScript dependencies. Resolve pending scratch edits with `draw` before using Studio. Ask your agent to update the source and run the checks before exporting.

## Share a specimen or variable font

```sh
node runery.mjs studio annesley --out Annesley.html
node runery.mjs studio examples/portico.mjs --axes reach=SREF --out Portico.woff2
```

A standalone HTML specimen embeds the drawing program and runs offline. Only share code you intend to distribute. Bundling requires esbuild in the checkout or project and a browser-compatible program. To try Annesley without bundling a file, open [Studio](https://runery-lang.github.io/studio/) and select **Annesley** from the font menu.

A static font captures one setting. To vary it, map continuous controls to four-character OpenType tags with `--axes`. For several axes separate the mappings with commas. Use a preset or `--set` to choose defaults. The [variable compiler](variable.md) checks master compatibility and intermediate drawings before writing a font. Changes in outline topology can prevent export. Keep those choices as separate cuts.
