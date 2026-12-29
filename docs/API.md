# Authoring reference

Import the pure drawing API from `runery-lang` in an ES module. The same functions work in a browser bundle. TypeScript declarations accompany every public entry. Open the searchable `Docs.html` from `runery studio` locally or run `npx runery docs Family.part`. The [authoring card](author.md) contains a complete program.

## Build a family

```js
import { family, range, glyph, rect, oval } from 'runery-lang'

const f = family('Page', {stem: range(94,56,134), top: 700})
const half = f.part('half', p => .5 * p.stem)
const post = f.part('post', {x: 0}, (p, {x}) =>
  rect(x - half(), 0, p.stem, p.top)
)
f.glyph('H', () => glyph(680,
  post({x: 137}), post({x: 543}), rect(137,320,406,32)
))
```

| Call | Behavior |
| --- | --- |
| `range(value,min,max,step=1)` | Set defaults, bounds and sampling increment. Explicit edits may use fractions within the bounds. A plain number is adjustable with no practical bounds and omitted from random sampling. |
| `f.part(name, defaults?, recipe)` | Memoize a function of `(p,args)`. Return a number, Shape or Glyph. Optional defaults check unknown argument names and value types. Names are unique within one family. |
| `part({x:10})` | Share the result of a call with equal scalar properties, independent of key order. Only strings, booleans and finite numbers are accepted. |
| `part.with({stem:80})` | Pin this part and its nested part calls. Inner overrides win. An explicit `f.get(key)` still reads the registered glyph. Use `part.with(patch,{scope:'self'})` to pin direct reads alone. |
| `part.replace(fn)` | Replace the live recipe and invalidate all users, including pinned invocations. |
| `f.letter(key, fn, bearings?)` | Return a Shape or list of Shapes for automatic placement. Use a number, a left/right tuple or a function of p for the bearings. Default 24 each. Return a Glyph for exact positioning. |
| `f.group(name, keys, letter => …)` | Register exactly the promised letters together. Use `f.owner(key)` for group membership. Each recipe is still evaluated independently. |
| `f.trace(key)` | Follow `reads` indices from `nodes[0]` to active arguments, control values and local pins. Declaration sites appear where the host exposes them. |
| `checkpoint(f)` | Keep the current drawings and pair settings in memory. Use `.compare(next)` after a rewrite. The result separates `added` and `removed` keys from edits to existing glyphs and pairs. |
| `changes(f, patch)` | Compare ink, anchors, advances and effective pair values. Restores the original controls even on failure. |
| `f.glyph(key, fn)` | Register a recipe that returns a Glyph with exact metrics. Use `f.get(key)` inside another recipe to derive an accent or a related character. |
| `f.redraw(key, fn, bearings?)` | Replace the drawing and its spacing with the same inputs as `letter`. The default for shapes is 24 units on each side, even if the old drawing used different values. The group stays the same. Derived letters update on the next read. |
| `f.set(patch)` | Check all keys and values, update, invalidate affected users. The next read rebuilds only what it needs. |
| `f.get(key)`, `f.build(keys?)` | Request one glyph or an iterable. A string iterates by code point. Use arrays for multi-character glyph names. Build returns `{glyphs,preset,stats}`. |
| `f.edit(patch)` | Set and build every pending glyph, with rollback on a drawing error. For rollback on lint findings use `guard(f,policy).edit(patch)`. |
| `f.users(name)`, `f.explain(key)` | Find live users or explain one drawing. Pass `'part'` or `'control'` as a second argument to `users` when names coincide. The control wins by default. |
| `f.keys`, `f.controls`, `f.values` | Registered glyphs, schema and a snapshot of current values. Read the snapshot outside recipes. Use `p` inside. |
| `f.stats`, `f.resetStats()`, `f.prune()` | Counters for glyphs, part evaluations, cache hits and instances. Drop specializations no longer used. `build` prunes automatically. |
| `f.finish(pass)`, `f.finish()` | Set or remove a synchronous per-glyph postprocess. Derived glyphs see the finished base. One pass per family. Preserve anchors and advance. |
| `f.preset()`, `f.load(data)` | Serialize or load a complete settings record by family name. When a preset specifies the handle pass, `restore(f, data, ops)` also installs the matching pass. A custom postprocess belongs in the source program. |

**Dependency tracking.** A synchronous recipe registers the exact controls and subordinate results it reads. Different arguments are separate instances. Conditional reads are rebuilt as the active branch changes. Cached results are immutable. Capturing a mutable variable, using time or randomness inside the recipe, or closing over a value taken outside the recipe can defeat this model. Pass variable data via the controls or arguments. The engine reports cycles and rejects reading a different live family during evaluation.

**Libraries.** Export a factory such as `romanParts(font)` from a source module to reuse behavior while binding to each face’s own controls. A single module revision can update many typefaces on the next rebuild. For a frozen drawing, store `JSON.stringify(asset(name, shape))`. Restore it with `readAsset(parsed)`. Settings alone are not a design program. Keep the version of the part library with them.

## Draw an outline

Choose the pen that fits the drawing. Both return the same immutable `Shape`.

```js
import { outline, point, line, cubic, path } from 'runery-lang'

const flag = outline(point(0, 0), line(0, 140), cubic(36, 140, 98, 74, 122, 0))
const same = path(0, 0).line(0, 140).cubic(36, 140, 98, 74, 122, 0).close()
```

Use `bow(x,y,depth)` to specify a curve by its endpoint and midpoint displacement. The compact forms `D`, `C` and `O` remain available. [Grouped drawing](../compose/README.md) has examples of routes, fitted edges, bridges and repairs.

`path(x,y)` returns a chainable pen. `line(x,y)`, `quad(cx,cy,x,y)`, `cubic(x1,y1,x2,y2,x,y)` and `bend(x,y,leaveDegrees,arriveDegrees,outLength,inLength=outLength)` all finish at the supplied endpoint. Angles are directed counterclockwise from positive x. `smooth(x2,y2,x,y,length?)` solves the outgoing near handle from the previous edge. Give a positive length to retain tangent direction alone. The [derivation](joins.md) explains the failure cases.

`append(edge)` needs an open profile starting at `pen.current`. The pen refuses gaps. `open()` records an edge or a whole sequence. `close()` adds a closing straight line when needed. `rect(x,y,width,height)` and `oval(cx,cy,rx,ry=rx,tension?)` produce closed shapes. The default oval uses four cubic approximations.

| Value | Meaning |
| --- | --- |
| `Shape.from(edges, closed)` | One contour made of ordered point pairs for lines and four points for cubics. The first point is included in each edge. Neighbors must meet. |
| `s.start`, `s.end`, `s.contours`, `s.bounds`, `s.d` | Endpoints, immutable segments, extrema-aware bounds and SVG path text in design space. |
| `s.translate(x,y)`, `s.rotate(degrees,center?)`, `s.scale(sx,sy?,center?)` | Return transformed copies including anchors. Default center is the origin. |
| `s.transform([a,b,c,d,e,f])`, `s.map(fn)` | Affine transform `[ax+cy+e,bx+dy+f]`, or map each knot, handle and anchor. Nonlinear control-point movement is not exact curve deformation. |
| `s.fit(start,end,depth=1)` | Fit one open segment sequence to a new chord. Orthogonal displacement stays in absolute units multiplied by depth. |
| `s.reverse()`, `s.compound(...others)` | Reverse winding or assemble a single nonzero-filled shape. The receiver supplies the anchors. For a hole, reverse the inner outline. |
| `glyph(advance,...layers)` | Add closed areas of ink. An empty glyph represents a space. Separate layers always add, even if one is reversed. |
| `shape.anchor(name,x,y)`, `glyph.anchor(name,x,y)`, `.get(name)` | Return an anchored copy, then read an anchor. `shape.place(name,point)` translates that anchor. |
| `at(edge,t)`, `tangent(edge,t)`, `curvature(edge,t)` | Position, unit tangent and signed curvature. Stationary derivatives have undefined direction. |
| `split(edge,t=.5)`, `portion(edge,a,b)` | De Casteljau split inside a segment, or exact reparameterization over a chosen interval. `portion` can reverse an edge or extend it beyond its endpoints. |
| `extrema(edge)`, `area(contour)`, `contains(shape,point)` | Interior extrema parameters, signed area and nonzero winding test. Avoid sampling points exactly on a boundary. |

## Draw with pressure

Use `ribbon(centerline, widths, options?)` for a shaded stroke. Draw the motion of the pen once, then decide where it presses hardest. Each number is the **full thickness perpendicular to the path** in font units.

```js
import { ribbon, stroke, sweep } from 'runery-lang'

const trail = stroke([0, 0], ...sweep(
  [0, 0, 38], [270, 98, 'E'], [610, 42, 'E'], [790, 108, 38]
))
const swash = ribbon(trail, [14, 73, 38, 10])
const rule = ribbon(trail, 30, { start: 'butt', end: 'round' })
```

The centerline must be a single smooth contour. Pass one positive width or a width for each knot, including both ends. Pressure eases from one knot to the next with zero rate of change at each knot. An open stroke has two round caps by default. A closed centerline produces a ring. Repeat the first width at the end of its list and omit the caps. The returned `Shape` preserves the centerline’s anchors.

If the pen would fold inside a bend, open the curve or reduce the pressure there. Draw corners and crossings as separate layers. The local turn check cannot detect every overlap between distant parts of a stroke. Inspect the final glyph in a proof. Adaptive fitting can also change the number of cubic segments, so check [master compatibility](variable.md) before interpolating.

## Join parts

`band(from,to,width,mode='normal')` constructs left and right rails for a non-horizontal stroke. Horizontal spans use `width × hypot(1,dx/dy)`. Use `'horizontal'` to specify an x span. A rail evaluates `.at(y)`, `.atX(x)` and `.meet(other)`. Parallel lines and undefined intersections fail explicitly.

`serif(band,{y,end,left,right,lip,rise,tension?,cup?,profile?,rim?})` builds an open end running from the left to the right rail. `end` is `'top'` or `'bottom'`. Both reaches are positive distances measured at the lip. A custom `profile(run,rise)` runs from `[0,0]` to `[run,rise]`, begins horizontal and ends vertical. `smoothBracket` is a ready-made two-cubic profile. A `rim` is an open shape fitted across the underside. `capped(bottom,top)` connects both ends into one checked contour. `joinError(a,b)` reports gap and directed angle in degrees.

`crosscuts(edge1,edge2)` returns transverse intersections as `{t,u,point}`. `graft(body,feature)` trims and stitches crossing contours, preserving the outer shape’s anchors. Both expect clear interior crossings. For overlaps or disjoint parts load the optional geometry backend.

```js
import {ops} from 'runery-lang/compose'
const exposed = ops.outline(f.get('H'))
const punched = ops.subtract(rect(0,0,400,700), oval(200,500,110,100))
```

`ops.union(...shapes)`, `ops.intersect(a,b)`, `ops.subtract(a,b)` and `ops.xor(a,b)` return a Shape or `null`. The backend uses floats. Source paths retain double precision. `ops.outline(glyph)` caches the normalized boundary. Pass an initialized PathKit instance to `booleans` when embedding the toolkit elsewhere.

Use [weld](weld.md) from `runery-lang/compose` to turn an intentional crossing or overlapping strokes into one filled shape. For an italic, join the upright layers before applying the slant when possible.

## Space, proof and export

Use [slanted bearings](italic.md) when drawing letters whose ink overhangs the advance. Pass `{ left: 30, right: 40, slant: 0.22 }` to `withBearings` or `font.letter` for a rise of 1,000 units and a horizontal displacement of 220.

- `f.kern(left,right,amount)` stores a pair adjustment. Negative brings letters closer. `f.spacing(clearance(16))` sets a conservative minimum across horizontal bands. `f.adjustment(a,b)` explains the requested value and the active limit. `f.pair(a,b)` is the final number. `f.pairs` lists nonzero automatic and explicit adjustments with an active spacing policy.
- `layout(f,text,{tracking:0,metrics:'source'})` places glyphs along one line. A numeric third argument is shorthand for tracking. Use `metrics:'otf'` to quantize each advance and pair adjustment to the nearest integer with half units rounded to even, as in this compiler. Tracking stays fractional. A source advance of 345.09 will place the next glyph at 345 in this mode. Outline coordinates keep their precision.
- `svg(f,text,{tracking,metrics,padding,fill,paper,title})` converts y-up geometry to an SVG. It draws the layers in place. The studio and command-line text proofs use `metrics:'otf'`. The library defaults to source metrics. `snapshot(f)` records paths, settings, original advances, anchors and pairs. It carries no executable recipes.
- `writeFont(dest,f,{policy,strict:true})` from `runery-lang/export` writes a verified static CFF OpenType font with optional [layout rules](opentype.md). Choose `.otf`, `.woff2` or `.woff` by filename. `compile(f,options)` returns bytes and a verification record in memory. Paths in the font are the reviewed merged contours. Coordinates can incur rounding in CFF. The compiler separately checks the result.
- For review, measurements, script connections, search, locked settings and handle fairing see [the checks guide](checks.md).

## Entry points

| Import | Responsibilities |
| --- | --- |
| `runery-lang` or `runery-lang/draw` | Pure geometry, family graph, controls, optical helpers, contracts, layout and SVG. No Node imports. |
| `runery-lang/compose` | Node geometry backend, `ops`, `review`, repair, project modules and optical spacing. |
| `runery-lang/latin` | [Western Latin](latin.md) inventory, anchored marks, signs and spacing for a complete family. Node. |
| `runery-lang/agent` | [Inspection, independent proposals and selection](agents.md). |
| `runery-lang/export` | [Static compilation and shaped proof runs](opentype.md). |
| `runery-lang/variable` | [Master compatibility and CFF2](variable.md). |
| `runery-lang/web` | [WOFF2, WOFF and CSS](web.md). |
| `runery-lang/ufo` | [Editable UFO instances](ufo.md). |
