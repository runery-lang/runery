<p align="left"><img src="brand/runery-two-tone.svg" width="215" alt="Runery"></p>

# A programming language for type design

Runery helps you and your coding agent design typefaces. Draw closed outlines in `.letters` or JavaScript, reuse shapes across glyphs, and check every letter affected by an edit. Runery can also kern pairs and export static or variable OpenType fonts.

[Home](https://runery-lang.github.io/) · [Docs](https://runery-lang.github.io/docs/) · [Studio](https://runery-lang.github.io/studio/) · [npm](https://www.npmjs.com/package/runery-lang)

[![Runery Studio showing Folio in Annesley, the glyph grid and adjustable proportions](docs/assets/Studio.png)](https://runery-lang.github.io/studio/)

## Try Runery

Use Node.js 22.14 or later. Try the CLI without installing it globally.

```sh
npx runery-lang --help
```

For a new typeface, install the package in your project. The local command is `runery`.

```sh
npm install runery-lang
npx runery agent full
```

[Start drawing](docs/start.md) · [JavaScript API](docs/API.md) · [CLI](docs/cli.md) · [Export a webfont](docs/web.md)

Drawing and previewing run in Node. For font export, see [Python setup](#ship-a-font).

| Source | Setup | First command |
| --- | --- | --- |
| [npm archive](https://github.com/runery-lang/runery/releases/latest) | In your project, run `npm install ./runery-lang-1.1.1.tgz`. | `npx runery studio` copies Studio and Docs to `runery-studio/`. |
| Git checkout | Run `npm ci` at the repository root. | Use `node runery.mjs --help`. In the examples below, you can replace `npx runery` with `node runery.mjs`. |

In a checkout, [set up Python](CONTRIBUTING.md#set-up-a-checkout) and run `npm run build` before copying the offline pages with `studio` or searching with `docs`. Open `dist/Docs.html` for the API and CLI commands or `dist/Runery.html` to explore the eight foundations. To create the npm archive, run `npm pack`.

## Review a typeface in Studio

The eight [foundations](docs/foundation-controls.md) take their names from Jane Austen characters. Tilney is geometric, Ferrars is a classic serif, Younge is a high-contrast editorial face, Yates is monospaced, Harville is a humanist sans, Woodhouse is a rounded slab serif, Annesley is a book serif and Musgrove is a connected roundhand.

Open [Studio](https://runery-lang.github.io/studio/) to try the foundations. Choose **Annesley** and open **Adjust** to recreate the screenshot. Select any glyph and choose **Copy regeneration prompt** or **Add feedback**, then paste the prompt into your agent chat.

To review your own work, run `npx runery studio myfont` with an existing drawing folder or `npx runery studio type.mjs` with a JavaScript design. The local session watches for edits. [Studio guide](docs/studio.md)

### Mac app

A native Mac app for browsing, reviewing and redrawing fonts is in progress. It’s experimental and not yet available to download.

## Your first typeface

**Checks first, visual review second.** After every edit, run the fast checks for the changed letters and their dependents. Fix errors and warnings from the text or JSON findings and rerun until clean. No screenshots, PNG inspection, browser review or visual proofs until checks pass. Then review the result in words. Any further edit restarts the checks.

For original lettering, a reference drawing or a distinctive script, start blank with `runery show` and `runery draw`. For a conventional family, try an optional [foundation](docs/start.md#choose-a-starting-point). The first command creates a family in `signage/`. The next two adjust its controls. The last starts a separate family in `book/`.

```sh
npx runery foundation signage geometric
npx runery foundation signage --set width=.8
npx runery foundation signage --set serif=48,cup=10
npx runery foundation book editorial --set cup=8
```

Use `runery draw signage custom` to take over individual letters. Later control changes keep those edits. The geometric foundation changes its skeleton before applying stroke weight.

To start blank, save your own [letter outlines](docs/start.md#lines) in `draft.letters`. The following commands open a live view, save your drawing in `myfont/keys.letters`, and check it.

```sh
npx runery show myfont
npx runery draw myfont keys < draft.letters
npx runery check myfont --strict
npx runery sheet myfont
```

For [JavaScript with live controls](docs/author.md), run `npx runery init type.mjs` to create a blank program.

## What a program looks like

This small program shows how parts and pins work. Read it for the structure and draw your own shapes. To run it, save it as `frame.mjs`. Coordinates are in a 1,000-unit em. The baseline is zero and y increases upward.

```js
import { family, range, rect, stem } from 'runery-lang'

const font = family('Frame', {
  weight: range(84, 60, 130),
  reach: range(56, 32, 86)
})

const post = font.part('post', p => {
  const end = { reach: p.reach, rise: 64, lip: 25, ease: true, tension: 0.65 }
  return stem([0, 0], [0, 700], p.weight, { bottom: end, top: end })
})
const short = post.with({ reach: 45 })

font.letter('H', () => [post(), post().translate(420, 0), rect(0, 330, 420, 40)], 38)
font.letter('I', () => short(), 38)

font.build()
font.users('reach')                     // ['H']
font.edit({ reach: 74 }).stats.glyphs   // 1
export default font
```

`font.letter` places the ink between the bearings and calculates the advance. Use `font.glyph` for exact placement, anchors or a blank space. The post can contain another part or an entirely hand-drawn outline. A pin follows nested parts. An explicit inner pin takes precedence.

Once `npx runery check frame.mjs --strict --json` passes, try `npx runery look frame.mjs HI IH --size 180 --out frame.png`. Use `npx runery svg frame.mjs HI --out frame.svg` to inspect the vectors. The [authoring guide](docs/API.md) covers paths, joins, counters, transforms and the dependency graph.

## Finish a complete alphabet

[The Western Latin guide](docs/latin.md) shows how your 72 original drawings become a 271-character typeface. Keep your own accent positions and symbols, or use the marks in a connected script.

## Ship a font

Drawing, review, SVG, comparison proofs and variable compatibility checks run in Node. Compiling fonts, shaping text and exchanging UFO files also use a local Python environment. Runery looks for an active virtual environment before it checks `.venv`. Set `RUNERY_PYTHON` to select another interpreter.

The commands below assume macOS or Linux and the [Frame program](#what-a-program-looks-like) saved as `frame.mjs`. On Windows use `py -m venv .venv` and `.venv\Scripts\python.exe`. These steps use the npm package. In a checkout, use `requirements.txt` instead.

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r node_modules/runery-lang/requirements.txt
npx runery doctor
npx runery font frame.mjs --strict --out Frame.woff2 --css fonts.css
```

The last command exports the two letters in `frame.mjs` and writes their CSS. To export your folder of drawn letters, run `npx runery family myfont --out fonts`.

| Goal | Start here |
| --- | --- |
| Use a face on a site | [WOFF2, CSS and optional WOFF fallback](docs/web.md) |
| Make a weight and width family | [A small two-axis example and how to plan masters](docs/variable.md) |
| Design ligatures, alternates and marks | [Floe, OpenType features and HarfBuzz proofs](docs/opentype.md) |
| Edit a cut in a font editor | [UFO 3 import and export](docs/ufo.md) |
| Share the work across designers or agents | [Drawing groups, repair and optical spacing](compose/README.md) |
| Fix a diagonal that looks too dark | [Measure N and compare three recipes](docs/diagonal.md) |
| Control what counts as a good drawing | [Checks, measurements and failure cases](docs/checks.md) |

The compiler reopens the font and checks emitted outlines, metrics and layout. Variable fonts are checked at masters and sampled locations. A passing report covers the rules you declared. Inspect words, small sizes, other scripts and real applications before shipping a typeface.

## Work with an agent

Run `npx runery agent` for the drawing card or `npx runery agent full` for the [full guide](docs/start.md). Try this assignment on [Portico](examples/portico.mjs), a three-letter example. The commands below use the installed package. In a checkout, use `examples/portico.mjs`.

> Keep the I unchanged. Make the H more emphatic without changing its stroke weight. Compare three reaches. Show me a proof, the measured changes and the settings for the one you recommend.

```sh
npx runery brief node_modules/runery-lang/examples/portico.mjs
npx runery brief node_modules/runery-lang/examples/portico.mjs --schema --lock stem,hair,bowl --out proposals.schema.json
npx runery trace node_modules/runery-lang/examples/portico.mjs I
npx runery diff node_modules/runery-lang/examples/portico.mjs --set reach=78
npx runery docs Family.part --json
npx runery explore node_modules/runery-lang/examples/portico.mjs OHIO --lock stem,hair,bowl --count 3 --amount 1 --seed 1735 --sheet compare.html --out trials.json
```

This seed gives you reaches of 78, 68 and 74. Open **compare.html**, hide the settings and bookmark the drawings in your preferred order. Use **Overlay** and **Align glyph origins** to see what changed in each letter. Save a preset for the drawing you choose or send the ordered shortlist back to the agent.

The [agent workflow](docs/agents.md) shows how to send ordered JSON proposals, lock controls, inspect failures and replay the first verified choice. Programs are executable JavaScript. Review unfamiliar code before running it.

## Go deeper

- [CLI guide](docs/cli.md) · [API reference](docs/API.md) · [Example sources](examples) · [Language changes](CHANGELOG.md)
- [The R that fooled a smoothness check](docs/joins.md#the-r-failure-that-curvature-did-not-catch)
- [Contributing and verification](CONTRIBUTING.md) · [Licensing](LICENSING.md)

**Using a font in your work requires no credit.** Runery code and documentation use the [MIT License](LICENSE). The foundation typefaces use the [SIL Open Font License 1.1](OFL.txt). Include the notice and license when redistributing those fonts. You choose the terms for your own original typefaces.
