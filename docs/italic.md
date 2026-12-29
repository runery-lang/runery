# Spacing italic letters

Two tall italic strokes can look a word apart even with small sidebearings. A 700-unit stem leaning 0.25 to the right travels 175 units between baseline and cap height. If you frame the full bounding box, that travel becomes extra space between letters.

Use **`{ left, right, slant }`** for ink you’ve already drawn on a slant. The bearings set horizontal margins along two parallel, sloping guides. The top of one stroke can reach over the next letter’s advance while the stems keep an even gap.

```js
import { rect, withBearings } from 'runery-lang'

const stem = rect(0, 0, 80, 700)
  .anchor('top', 40, 700)
  .transform([1, 0, 0.25, 1, 0, 0])

const page = withBearings(stem, 24)
const italic = withBearings(stem, { left: 24, right: 24, slant: 0.25 })
```

| Measurement in font units | Page bounds | Slanted guides |
| --- | ---: | ---: |
| Advance | 303 | 128 |
| Horizontal gap between repeated stems at any height | 223 | 48 |
| Right edge of the ink | 279 | 279 |

The visible drawing stays the same here. The second setting puts the next pen origin 175 units closer.

## Put the slope under a control

Give the drawing and the bearings function the same control. Both participate in dependency tracking. Changing the lean updates the letter even when only its bearings function reads that control.

```js
import { family, range } from 'runery-lang'

const face = family('Nocturne', {
  stem: range(80, 50, 130),
  lean: range(0.25, -0.6, 0.6, 0.01),
})

const margins = p => ({ left: 24, right: 24, slant: p.lean })
face.letter('I', p => rect(0, 0, p.stem, 700).transform([1, 0, p.lean, 1, 0, 0]), margins)

face.set({ lean: -0.25 })
face.get('I').advance     // 128
face.get('I').bounds.left // -151
```

The same setting works with `face.redraw` and the `letter` function inside `face.group`. For an explicit advance, return a `Glyph` and omit the bearings. This is often useful for [joining scripts](joins.md).

## Choose the measuring frame

- Omit the setting for 24 units on each side. A number sets both sides and a pair `[left, right]` sets them separately. All three forms use ordinary page bounds.
- The object requires all three numbers. Use signed horizontal travel per unit of rise for `slant`, between −1 and 1. Rightward lean is positive. For a 12° rightward lean, pass `Math.tan(12 * Math.PI / 180)`. A value of zero gives the same result as the pair.
- Runery measures the extrema of **x − slant × y** on the actual Bézier curves across every layer. The guides meet the baseline at the requested bearings. Negative bearings are allowed. The advance rounds to a whole unit, so rounding may move the right margin by up to half a unit.

Only the measurement uses the projected curves. The original layers and their anchors move together horizontally. An anchor outside the ink adds no width. To make a layer anchor available for [OpenType attachment](opentype.md), give it a glyph-level name after placement.

```js
const marked = italic.anchor('top', ...italic.layers[0].get('top'))
marked.get('top') // [239, 700]
```

## Use the optical fitter once

If you also use `fitSpacing`, set `bearingFrame: 'writing'` for letters framed with the slant option. The fitter will measure rhythm along the slope and check clearance in the actual drawing. This setting tells it the advances already account for lean.

```js
import { fitSpacing } from 'runery-lang/compose'

const fitted = fitSpacing(face, {
  slant: face.values.lean,
  bearingFrame: 'writing',
  xHeight: 470,
  capHeight: 700,
})
```

For a family framed with ordinary page bounds, leave `bearingFrame` at its default of `'bounds'` and supply `slant` to the fitter. Check pairs such as **fí**, **Ty** and **Ví** in a [proof](proof.md). Overhanging strokes and accents can meet even when their stems are well spaced.
