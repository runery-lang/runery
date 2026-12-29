# Runery in JavaScript, in one page

Design parametrically by default. Name the decisions a designer may want to change. Expose independent measurements with `# @control span {"min":280,"max":420}` and `let span=340`, or use JavaScript `range`. Link dependent shapes and keep deliberate constants fixed. Audit with `runery studio DESIGN --schema --json` and check extremes before review.

To draw an alphabet quickly, [start here](start.md) instead. This page is for designs with live controls.

Give this file to a designer or a model starting in a fresh context. Start in a project with `runery-lang` installed. Keep the design program as well as its parameters.

## Start blank

`npx runery init mine.mjs` writes an empty program with no letters. Every shape in it should come from your brief. The example fonts and the sample below show how programs are put together. Don't copy their letters or start a new typeface from them.

- For connected scripts, consider contextual alternates so letters connect naturally to their neighbors and have beautiful standalone, initial and final forms.
- For a larger alphabet, split the drawing into groups with `family.group` or a [project](../compose/AUTHOR.md).
- To finish 72 original drawings as a full font, attach a mark to an anchor or keep a script’s joining rules, see [Western Latin](latin.md). For a fixed grid, set [fixedPitch](opentype.md#keep-letters-on-a-fixed-grid) to the advance.
- For a variable font, write one drawing function for the whole [design space](variable.md#design-a-first-axis). Check compatibility before exporting.

## Drawing convention

1000 units per em. Y goes up. Origin on the baseline. Each glyph owns its advance. A point is `[x,y]`. Letters are arbitrary original closed cubic outlines. A recipe is an ordinary synchronous JavaScript function. Read controls from `p` during drawing to link them. Keep random choices outside the drawing function.

This sample shows a shared part, a pinned value, an accent on an anchor and a policy. Its plain shapes only carry the structure.

```js
import {family, range, glyph, path, rect, oval} from 'runery-lang'

const font = family('Paper', {
  weight: range(82, 50, 130),
  hair: range(32, 14, 44),
  reach: range(48, 20, 64)
})

const foot = font.part('foot', {extra: 0}, (p, {extra}) => {
  const r = p.reach + extra
  return rect(-r, 0, p.weight + 2*r, p.hair)
})

const post = font.part('post', p => glyph(280,
  rect(96, 0, p.weight, 700),
  foot().translate(96, 0),
  foot({extra: 4}).translate(96, 700 - p.hair)
))

font.glyph('I', p => post().anchor('top', 96 + p.weight/2, 755))
font.glyph('Í', () => {
  const i = font.get('I')
  const mark = path(-49,0).line(9,103).line(81,103)
    .line(-13,0).close().anchor('base', 0, 0)
  return glyph(i.advance, ...i.layers, mark.place('base', i.get('top')))
})
font.glyph('O', p => glyph(680,
  oval(340,350,302,362).compound(
    oval(340,350,302-p.weight,362-p.hair).reverse()
  )
))
export default {font, word: 'ÍO', policy: {
  required: 'IÍO', separated: true,
  rules: [({stroke}) => stroke('I', 'stem_width',
    {from: [0,600], to: [0,100]}, font.values.weight, {tolerance: .1})],
  expect: { I:{bodies:1}, Í:{bodies:2}, O:{bodies:1,counters:1} }
}}
```

- In a single pen, `.line(x,y)` and `.cubic(x1,y1,x2,y2,x,y)` go to the last point. `.smooth(x2,y2,x,y)` continues a compatible cubic with the same tangent and curvature. Finish with `.close()`. Put overlapping ink in separate layers.
- Save a segment with `.open()`. Reuse with `edge.fit(start,end)` and `pen.append(edge)`. Use `outer.compound(hole.reverse())` for opposite winding.
- A part may return a number, shape or glyph. Pass scalar arguments in one object. `foot.with({reach:38})()` pins that call and nested parts. An explicit inner override wins. Use `{scope:'self'}` for direct reads alone. `foot.replace(fn)` changes all linked instances. Place shapes with `.translate`, `.rotate`, `.scale` and named anchors.
- For a diagonal use `band([x0,y0],[x1,y1],weight)`, then `serif` and `capped`. Use one rail for both cuts of an attached branch. Check the exposed join. See [a worked example](../examples/first.mjs) and [joinery](../examples/joinery.js).

- `font.letter('I', p => rect(0,0,p.weight,700), 40)` calculates the advance from ink and bearings. Use `font.group('caps', 'HI', letter => { ... })` to assign a complete set of letters to a module. Use an array for named keys such as `f_i`.
- Use `npx runery docs NAME --json` for signatures and tested examples. Geometry, checks and SVG work without Python. Run `npx runery doctor` before exporting. Only execute trusted JavaScript.

## Short feedback loop

**Checks first, visual review second.** After every edit, run the fast checks for the changed letters and their dependents. Fix errors and warnings from the text or JSON findings and rerun until clean. No screenshots, PNG inspection, browser review or visual proofs until checks pass. Then review the result in words. Any further edit restarts the checks.

The letters and control names here match the sample above. Use your own.

```sh
npx runery brief mine.mjs
npx runery check mine.mjs --strict --json
npx runery users mine.mjs reach
npx runery trace mine.mjs Í
npx runery diff mine.mjs --set weight=120
npx runery check mine.mjs --strict --set weight=120 --measure --json &&
  npx runery proof mine.mjs ÍO --set weight=120 --strict --out review.html
npx runery generate mine.mjs --set weight=120 --seed 8 --fair --out paper.otf --report paper.json
```

After the default settings pass, use `npx runery look mine.mjs ÍO OI --size 220 --out letters.png` for a quick PNG. For ligatures, alternate forms and compiled spacing, use [shape](cli.md#proof-the-compiled-outlines). Read `findings` first. For repeated warnings try `check mine.mjs --group --json` and inspect shared parts and controls. Look for the key, rule, location, and numeric evidence. Use `sources` and `trace` to locate contributing recipes. A finding on the merged boundary can have several contributors. Fix all dependent letters at their source. Re-run strict checks and test extreme combinations. Compare the transformed shape to **independent design decisions**. A smooth but overweight leg can fool local curve checks. See [the R example](../examples/leg.js). Use `stroke` for a width, a range or a changing target such as `t => 60 + 15*t`.

For a unique style, replace the brief with yours. Keep exceptions narrow. Avoid declaring success from a screenshot or a clean report alone. State what was tested, what passed and what the checks do not cover.

For a structural edit save the revised module independently. Compare it with `npx runery diff revised.mjs --against original.mjs`. The same option works with `proof`. See [the diagonal example](diagonal.md).

Keep proposals as an ordered JSON array of control patches. Use `explore --proposals` with `--sheet compare.html` for a visual shortlist or `generate --proposals` for a verified font. A report from a successful generation replays with `font --preset`. See the [agent walkthrough](agents.md).
