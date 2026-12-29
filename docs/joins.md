# Joining strokes without a seam

Build a smooth join from the directions of both strokes. Keep a corner when the design calls for one.

## A bracket on a sloping stroke

For a stroke centerline `x(y) = x₀ + m(y − y₀)`, the normal distance between two parallel rails with horizontal separation `s` is `s / √(1 + m²)`. To request perpendicular weight `w`, use `s = w √(1 + m²)`. `band` constructs the two rails at half that horizontal span on either side. Choose `'horizontal'` explicitly to hold a horizontal measurement instead.

Draw a bracket edge in local coordinates from `(0, 0)` at the lip to `(run, rise)` at the stem. Start with a horizontal tangent, finish with a vertical tangent. Map each point `(u,v)` to

```text
x = xLip + side × u + slope × end × v
y = yLip + end × v
```

Here `side` is +1 toward the right or −1 toward the left. `end` is +1 from the baseline up or −1 from the top down. Translation places the lip at the correct distance from its rail. The linear map sends the horizontal derivative to `(side,0)` and the vertical one to `(slope × end,end)`. Those are exactly the directions required. Each side has its own rail, so the same construction works for the two different slopes under the central crown of `W`.

```js
const leg = band([174, 0], [416, 700], 91)
const end = (y, end) => serif(leg, {
  y, end, left: 65, right: 48, lip: 22, rise: 42,
  profile: smoothBracket,
})
const outline = capped(end(0, 'bottom'), end(700, 'top'))
```

`serif` checks the endpoint positions and directions of a custom open profile. `capped` checks that both ends belong on that stroke. There are intentional corners at the exposed ends of the lip. Setting all joins smooth across a closed serif outline would destroy those corners.

For the `K` and `k` in [joinery.js](../examples/joinery.js), the inside and outside edges of the leg both terminate on the same receiving arm boundary. The cut points solve `x₁(y) = x₂(y)`. A short overlap at the upright stays hidden inside that upright. Stamping a foot square to the page onto the diagonal had left a shelf. Trimming the fork with a horizontal cap also produced a spur. The [old boundaries](https://github.com/secondfret/runery-lang/blob/main/tests/early-boundaries.json) remain as failing examples.

## Joining two free curves

Position alone is G⁰. Matching directed tangents gives G¹. Matching signed curvature as well gives G². For an ordinary cubic, the endpoint velocity is three times the adjacent handle vector. Signed curvature is `cross(B′, B″) / |B′|³`.

Let `q` be the join, `u` the incoming unit tangent, `a` the incoming near-handle length and `A` the previous cubic’s distant control. Let `B` be the next curve’s distant control. Define `h(P) = cross(u,P−q)`. Direct substitution into the cubic derivative gives

```text
incoming curvature = 2 h(A) / (3 a²)
outgoing curvature = 2 h(B) / (3 b²)
b = a √(h(B) / h(A))
next near control = q + b u
```

The far controls must be on the same side of the tangent with nonzero normal distances. Otherwise there is no unique positive handle that solves this problem. `smooth` reports that case. Provide a handle length to match direction only, change the far control, or draw a deliberate corner with `cubic`. A result can satisfy G² and still have a dent or a thin spot farther along the segment. Keep the run and width checks.

```js
const shoulder = path(0, 0)
  .cubic(0, 75, 50, 100, 90, 100)
  .smooth(190, 40, 190, 0)
  .open()
```

`smoothBracket` is a two-cubic option with zero curvature as the profile leaves the lip and enters the rail. In normalized coordinates the midpoint is `(m,1−m)` where `m=(1+0.75 tension)/2`. The first two controls share the baseline, and the last two share the rail. The two halves meet symmetrically. The single-cubic bracket in the roman kit instead allows a firmer onset. It varies the two handle lengths with aspect ratio, especially on broad, shallow feet.

## Intersections and negative space

`Rail.meet` solves straight cuts. `crosscuts` brackets crossings of lines and cubics with recursive control hull subdivision, then refines the parameters using both derivative vectors. `graft` splits both boundaries at those parameters and stitches the exposed intervals back together, keeping the original curves on either side. Both functions are designed for transverse intersections away from existing endpoints. Use `ops.union` for general shape combinations. Tangencies, coincident spans and pathological near-contacts require special handling.

The `Q` regression illustrates why both stages matter. Reprocessing an already trimmed outline could introduce an extra line about 0.003 units long near an inflection. The finished graft can now flow directly to export. The compiler emits the reviewed boundary, calculates an independent overlap removal for comparison, then checks the actual emitted contours. See [the crossing tests](https://github.com/secondfret/runery-lang/blob/main/tests/graft.test.mjs).

The `&` uses a broad diagonal and two independent thinner bands. Intersecting both edges of each band gives four corners per crossing. Opposite sides share the same projected line through the unseen portion. The visible portions then turn independently. For the `8`, four uninterrupted cubic curves cross a central rail system. Each cubic goes from `(x,y)` to `(X,Y)` with vertical endpoint handles. Its midpoint must lie on a given rail at height `c` and its tangent there must have the rail’s slope `m = dx/dy`. Write `h = Y − y − (X − x)/m` and `d = 4(c − (y+Y)/2)/3`. The two controls are `(x, y+h+d)` and `(X, Y−h+d)`. Substitution at t = 1/2 gives both the required point and direction. Split at the actual intersections and keep the exposed pieces. Thus the two visible halves agree through the hidden ink. The script study measures the normal to a connector **after** shear, placement and advance adjustment.

## The R failure that curvature did not catch

The old capital R was locally smooth. Both versions passed the generic shape checks. In text the right leg looked swollen. A check for tangency at the join alone could never measure that failure.

Measure the leg perpendicular to its local tangent at several heights. Compare each section to the vertical stem. A horizontal measurement overestimates the width of a diagonal. At one fifth of the cap height, the early serif leg measured 1.8 times the stem width. The revised ratio is 0.975. Choose limits that match the intended stroke, especially for a flare or a swash.

In the revised [roman program](../examples/roman.js), the R uses the upper bowl shared with B and P. Its leg has a perpendicular weight of 0.975 times the stem. I intersect the outer rail with the exposed lower bowl and keep the cubic up to that intersection. The inside rail rounds into the flat underside of the bowl. Both foot curves leave the rails along their tangents. The terminal moves with reach, lip thickness and stem weight. The [rule](../examples/leg.js) measures the output from scratch. It does not reuse those construction coordinates as evidence. The [regression](https://github.com/secondfret/runery-lang/blob/main/tests/leg.test.mjs) includes the old outlines and an independent 72-point control grid.

The [profile tool](https://github.com/secondfret/runery-lang/blob/main/src/profile.ts) works on other legs. The [stroke rule](checks.md#check-weight-along-a-stroke) makes those profiles easy to check against a constant, range or variable target. Choose a guide running along the stroke. The normal to a descending vertical guide points right. Select the ink interval by its zero-based index in that direction. Use a guide where the interval keeps the same identity, clear of forks and crossing strokes. A missing interval is returned as null. For a more complex stroke, use shorter guides or a set of explicit probes.
