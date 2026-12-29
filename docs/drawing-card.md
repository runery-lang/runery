# Runery · draw with .letters

Draw closed outlines. In our trials, agents couldn’t reliably produce good lettering with pens.

Draw once. Reference a part by name, move it with `+dx,dy`, or share dimensions with `let`. One edit updates every use. `runery links study` lists parts, compares shapes and tests shorter rows.

Pipe rows to `runery draw study design`. For original alphabets read `agent full --scratch` and add `--scratch` to every draw. Get one construction with `agent arch`, all with `agent parts`, full syntax with `agent full`.

Draw checks edits and dependents. Fix errors and warning groups even when ok is true. No screenshots or visual review until checks pass. Run `check study --strict` and `sheet study WORDS` before family review. Any further edit restarts the checks.

Expose an input with `control span = 340 range(280,420)`. Keep calculations private with `let half = span / 2`. Edit with `runery studio study`.

Use `arch(span=span)` or `arch(span)`. Spaces after commas are fine. Long calls can wrap inside parentheses. A block such as `piece upright(high=cap) { post(0, high) }` defines a reusable part. Call it with `upright()`.

Preset only outside scratch

```text
foundation geometric
```

Combine two marks using a translated reference.

```text
|: path M0 0 H60 V530 H0 Z
-: path M0 235 H325 V295 H0 Z
+: |; - +-132,0
```
