# Runery design project

Draw your own typeface here, starting blank. Run the commands below from this folder, `Design`. Use Node.js 22.14 or later. All JavaScript dependencies are included as npm archives.

```sh
npm ci --offline
npx runery agent
npx runery show myfont
```

`agent` prints the one-page guide to drawing letters. `show` opens a live view that stays empty until you draw. The programs in [examples/](examples/) are finished work to look at and learn from. They aren't starting points.

## See how a program works

[Portico](examples/portico.mjs) is an example with three letters and a few controls.

```sh
npm run check
npm run compare
npm run proof
```

Open `compare.html`. In **Overlay**, toggle **Align glyph origins** to see which letters changed. Try **Hide details**, bookmark the choices in the order you like them and choose **Show details**. **Save list** gives an agent the ordered proposals. **Save preset** gives you the settings for the selected row. Save the preset here as `picked.json` and replay it with `npx runery svg examples/portico.mjs OHIO --preset picked.json --out picked.svg`. The [initial comparison](../Compare.html) works before installation.

Open `proof.html`. Select H to inspect the two posts and I to inspect the pinned reach. Change a control in [portico.mjs](examples/portico.mjs), then run the check and proof commands again. The commands replace their own output files. The untouched first proof is [one folder up](../Review.html).

Use [the agent guide](AGENTS.md) for a worked brief. After installation the complete guides are in `node_modules/runery-lang/docs/`. Keep your program, settings and font files in the project, outside `node_modules`.

## Build a font

Python is optional for drawing and proofing. The compiler needs a local environment with the packages in [requirements.txt](requirements.txt). Download these dependencies once. On macOS or Linux, run the following.

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
```

On Windows use these commands in PowerShell.

```powershell
py -m venv .venv
.venv\Scripts\python.exe -m pip install -r requirements.txt
```

Run `npx runery doctor` to check the environment. If you have an active virtual environment, deactivate it first or point `RUNERY_PYTHON` at the interpreter you want to use.

```sh
npm run web
npx runery font examples/portico.mjs --strict --set reach=78 --out Portico.otf
```

`npm run web` produces `Portico.woff2` and `fonts.css` with reach 78. Keep them together and use `<link rel="stylesheet" href="fonts.css">`. Try `font-family: "Portico", serif` on the text OHIO.

## Try a foundation

Runery ships eight optional typefaces you can adjust. Choose Tilney, Ferrars, Younge, Yates, Harville, Woodhouse, Musgrove or Annesley. Try [Annesley in Studio](../Annesley.html) or run `npx runery studio annesley` after setup. Open [Studio](../Runery.html) to change their proportions and details in a browser. To work on one here, write it to a folder.

```sh
npx runery foundation signage geometric
npx runery sheet signage
npx runery family signage --out fonts
```

`npx runery foundation --schema --json` lists the names and their controls. Use `--set weight=96` to change one. The letters are ordinary notation, so you can redraw any of them afterwards.

## Explore the other programs

Try `npm run diagonal`. [When the N looks dark](docs/diagonal.md) compares three ways to draw the same letter. The final design passes the same width checks at three different settings. Open `diagonal.html` or [the original comparison](../Diagonal.html).

To start a separate project, copy the whole `Design` folder without `node_modules` or `.venv`. Keep both npm archives and the lockfile with it.

The original code is [MIT licensed](../LICENSE). The foundation designs use the [SIL Open Font License](../OFL.txt). No credit line is required to use them. [Read about redistribution and your own designs](../LICENSING.md).
