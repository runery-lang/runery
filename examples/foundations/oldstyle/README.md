# Runery Old Style Serif

Start with **Old Style Serif** in Studio or use a one-line program.

```
foundation oldstyle stress=28 dotForm=diamond
```

To make an editable folder and check the finished letters in words, run these commands from the repository root.

```sh
node runery.mjs foundation book oldstyle --preset examples/foundations/oldstyle/presets/book-text.json --json
node runery.mjs sheet book "jigsaw registry jury" --json
```

Read the errors and warning groups before opening the proof. Check the changed letters and their dependents after every edit. For the family, run the full sheet again before visual review.

## Drawing and testing

The numbered files hold the metrics, reusable parts, lowercase, capitals, figures and alternates. Edit those sources and regenerate the embedded module for offline use.

```sh
node examples/foundations/oldstyle/embed.mjs
node examples/foundations/oldstyle/sweep.mjs edges keys=gjy
node --test tests/descender.test.mjs tests/oldstyle-geometry.test.mjs
npm run pages
```

The inner and outer edges of **j** come straight down from the post. In **y**, the two edges of the descending arm leave the diagonal at its exact slope. The cut and drop terminals share this construction. The closed **g** uses separate curves for the outside and counter of the lower loop. Read [the guide to the descender checks](../../../docs/checks.md#check-a-descender-across-several-segments) for the measured points and repair suggestions.

The preset studies, single-control limits and ten stem and hairline pairs have regression coverage. Combinations outside those samples can still raise warnings. Slant shears the upright drawing.
