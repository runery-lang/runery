# Weld overlapping strokes

Use `weld(first, ...others)` from `runery-lang/compose` when a ribbon crosses itself or a path operation leaves a tiny extra segment at a join. It returns one closed, immutable `Shape`. It can have multiple contours, including counters and detached dots. Drawing groups can also take `weld` from their tools.

## A loop and a leaning stem

The **e** starts as a single ribbon. Its return crosses the entry stroke. Welding the filled ribbon resolves the crossing while keeping the eye open.

The **h** uses two shapes. The arch starts tangent to the left side of the stem. After both shapes lean, a floating-point intersection can split that straight side beside the start of the arch. Apply the lean to the pieces first, then weld them.

```js
import { family, glyph, path, rect, ribbon } from 'runery-lang'
import { review, weld } from 'runery-lang/compose'
import { compile } from 'runery-lang/export'

const spine = path(40, 80)
  .cubic(610, 560, 40, 600, 160, 255)
  .cubic(220, 82.5, 295, 116, 400, 190)
  .open()
const loop = weld(ribbon(spine, 32))

const stem = rect(40, 0, 72, 700)
const arch = path(40, 261)
  .cubic(40, 388, 130, 492, 240, 492)
  .cubic(350, 492, 440, 388, 440, 261)
  .line(440, 0)
  .line(368, 0)
  .line(368, 261)
  .cubic(368, 357, 310, 436, 240, 436)
  .cubic(170, 436, 112, 357, 112, 261)
  .close()
const lean = shape => shape.transform([1, 0, 0.176, 1, 0, 0])
const shoulder = weld(lean(stem), lean(arch))

const font = family('Weld Trial', {})
  .glyph('e', () => glyph(450, loop))
  .glyph('h', () => glyph(525, shoulder))
const policy = {
  strict: true,
  expect: {
    e: { bodies: 1, counters: 1 },
    h: { bodies: 1, counters: 0 },
  },
}
console.log(review(font, policy).findings)
const { verification } = compile(font, { policy })
console.log(verification.warnings)
```

Run this as an ES module with Node. The final compile uses the [export toolchain](opentype.md). Both lists should be empty. For comparison, `ops.union(lean(stem), lean(arch))` with the bundled geometry engine produces a 0.032-unit segment on the left stem. Welding removes just the extra knot in this drawing.

## How to use it

- Pass one or more closed shapes as separate arguments. Use `ribbon` to give an open stroke width first. Empty results throw. For a space, use `glyph(advance)`.
- Each argument contributes ink. Within one argument the fill uses nonzero winding. Use `weld(outer.compound(inner.reverse()))` for a counter when the two starting shapes have the same winding. Passing the reversed shape separately fills that space.
- The result keeps the first shape’s anchors. Add any extra attachment points to the glyph with `glyph(525, shoulder).anchor('top', 270, 740)`. The inputs stay unchanged.
- Use the finished shape as a single glyph layer to review and export that boundary directly. A later transform or shape edit creates a new shape. Additional layers need a new union. Check the final positioned glyph.

## What changes

The starting boundary is the ordinary PathKit union. This step resolves crossings and can split, reorder or discard hidden edges. The following limits apply to cleanup **after** that union.

1. Only a fragment whose control polygon measures at most 0.125 design units can be joined to an adjacent edge. The shared knot must be absent from the inputs at PathKit’s single precision. Both outside endpoints stay fixed.
2. Runery extends the neighboring line or cubic, splits the candidate back into the two original intervals and compares all corresponding controls. The allowed displacement is the smaller of 0.001 units and one thirty-second of the fragment’s control polygon length. Bézier weights are nonnegative and sum to one, so the bound holds between controls too. Each interval participates at most once.
3. The old and new edges must advance along a common axis. Their combined control hull must stay clear of every other edge, apart from the original endpoint connections. If Runery cannot establish this separation, the fragment stays. Cleanup preserves the union’s islands, holes and winding.

There is no adjustable tolerance. A genuine short ledge or an uncertain join can still fail strict review. Inspect the intersection and change the drawing when necessary. Keep the original pieces in the design program and check the expected body and counter counts, since the initial Boolean operation can still encounter ambiguous contacts. Calling `weld` leaves `ops.union`, ordinary layered glyphs and the [review rules](checks.md) unchanged.
