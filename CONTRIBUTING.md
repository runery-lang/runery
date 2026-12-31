# Contributing to Runery

[Open an issue](https://github.com/runery-lang/runery/issues) to report a bug, share feedback or suggest a feature. Pull requests are limited to repository collaborators.

## Set up a checkout

Use Node.js 22.14 or newer and npm. Start from the repository root. These commands assume macOS or Linux. On Windows use `py -m venv .venv` and `.venv\Scripts\python.exe`.

```sh
npm ci
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
node runery.mjs doctor
npm run check
npm test
```

`npm ci` compiles the TypeScript core. To copy offline pages with `node runery.mjs studio` or run `node runery.mjs docs`, run `npm run build` after you install the Python dependencies. `npm test` runs this build before the suite. The reference builder, font compiler, shaping and UFO tools use Python. Set `RUNERY_PYTHON` to choose an interpreter. Keep third-party font sources out of the repository unless their terms explicitly allow redistribution.

## Where to work

| Area | Source |
| --- | --- |
| Immutable paths, live family and checks | `src/`, compiled to `dist/` |
| Authoring helpers and group projects | `compose/` |
| Commands, compiler, readback and distributions | `runery.mjs` and `scripts/` |
| Test programs | `tests/` and `examples/` |
| Homepage | `apps/home/` |
| Studio and proofs | `apps/studio/`, `apps/proof-page/` |
| Manual, examples and search | `docs/` and `apps/reference/` |
| Offline start page and project guides | `apps/workshop/` |
| Foundation test cases | `tests/fixtures/foundation-cases.mjs` |
| Original Runery mark and icon | `brand/` |

The library is ESM. Keep the root import free of Node APIs. Pair a new public operation with its declaration, a typed usage case, an entry in `apps/reference/topics.mjs` and a tested example where useful. Prefer a named option to a new positional boolean. Use a project’s own geometry and independent measurements in a regression test. Keep tests deterministic.

For UI changes, use the Runery lockup, white paper, black ink, red accents, fine rules and descriptive headings. Use numbers only for measurements, samples and identifiers. Reserve blue-green for technical guides or removed ink. Check keyboard access, 320-pixel layouts and real local files. Edit the page sources and regenerate the pages in `dist/`.

Keep fonts, reports and research out of version control. Use `output/` for local proofs.

The homepage uses four local webfonts. They stay out of Git and the npm package. The build uses fallback fonts where local exports are missing. Run `node apps/home/build-fonts.mjs` after adding or removing webfonts manually.

## Verify a change

Pushes to `main` and pull request updates run one Ubuntu job. It checks tracked files, the environment and types, then picks tests from the files that changed since the last passing run.

| Changed files | Tests |
| --- | --- |
| Guides and the homepage | `node scripts/test.mjs quick` |
| Command line tools, Studio and most tests | `npm run test:language` |
| Drawing code, foundation fonts and anything unrecognized | `npm run verify` |

`scripts/test.mjs` holds the rules. New commits cancel superseded runs.

Before a release, use **Actions → Verify Runery → Run workflow** to run the full Linux and macOS matrix, package checks and offline browser tests. Pushing a `v*` tag also runs the full suite.

| Command | What it covers |
| --- | --- |
| `npm run build` | Compile the core, declarations, offline apps and API index |
| `npm run check` | Type-check source and public consumer examples, including expected failures |
| `npm test` | Rebuild and run unit, design, CLI and compiler tests |
| `npm run reference` | Match public runtime exports to declarations, execute examples and regenerate the offline manual and JSON index |
| `npm run verify` | Tests, CLI rejection and replay cases, verified example exports in `output/` |
| `npm run test:package` | Install the actual npm archive in a fresh project, exercise all public entries, docs, templates and TypeScript consumers |
| `npm run stress` | Parameter, geometry, pair clearance and connector sweeps |
| `npm run bench` and `npm run bench:export` | Warm edit timings and cold export timings |

Run `npm run build` before individual browser or package tests. It writes to `dist/`. `npm pack` rebuilds automatically. Commit source files only.

## Test in real browsers

Install the browser versions paired with the locked Playwright dependency. Linux build agents may need `--with-deps` on the install command.

```sh
node node_modules/playwright-core/cli.js install chromium webkit firefox
npm run test:browsers
npm run test:webkit
npm run test:firefox
```

These checks cover the offline Docs, proof, proposal sheet, real compressed font files and Studio. For targeted work try `npm run test:reference`, `npm run test:specimen`, `npm run test:sheet`, `npm run test:web` or `npm run ui`. Each accepts `-- --webkit` or `-- --firefox`.

## Build the local downloads

```sh
npm run release:local
npm run test:release
npm run test:browsers -- --release
npm run test:webkit -- --release
npm run test:firefox -- --release
```

Open `release/1.1.1/Runery/Start.html`. The version folder also contains the npm archive, offline ZIP and `SHA256SUMS`. The release command refuses to replace an existing folder. Try another destination with `npm run release:local -- --out /path/to/new-folder` and `npm run test:release -- /path/to/new-folder`. The browser option `--release` uses the default folder. The build is local. It does not publish packages, upload files or create tags.

## Report a bug

Include the smallest trusted source you can share, the exact command, version, expected result and actual result. For a curve or spacing issue, isolate a curve, word or pair of glyphs. Include a proof and describe the intended shape. For an agent proposal, include the starting controls, locks, proposed patch and failing rule. Review file paths and unpublished work before sharing a diagnostic or an HTML proof.

Please identify any third-party material and its terms. Original contributions follow the project’s [licensing](LICENSING.md).
