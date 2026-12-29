# From a few letters to Western Latin

Draw the forms that define the face first. Try a round letter, a straight stem, a diagonal, a shoulder and the spaces between them. Use a small `family` and run strict checks before `runery look` while the other letters are still missing. When the alphabet is ready, `runery-lang/latin` can add signs, compose accents and fit the result in Node.

To finish letters drawn in [the short notation](start.md), add `--latin` or call `latin()` from `runery-lang/letters`. For a font with only some characters, use `--chars` or `--text`. The rest of this page is for families written in JavaScript.

## Add an accent while drawing

Here the o has a named position for the acute. Save this module as `accent.mjs` and once its checks pass, run `npx runery look accent.mjs oó --size 360 --out pair.png`.

```js
import { family, glyph, oval, punch, range } from 'runery-lang'
import { latinMarks } from 'runery-lang/latin'

const marks = latinMarks({
  cap: 700, x: 476, stem: 88, hair: 40,
  slant: 0, mark: 'round', word: 235
})
const font = family('Olive', { weight: range(88, 65, 114) })
font.glyph('o', p => glyph(546,
  punch(oval(273, 238, 232, 249), oval(273, 238, 232 - p.weight, 209))
).anchor('top', 306, 537))
font.glyph('ó', () => marks.decorate('ó', font.get('o'), { anchor: 'top' }))
export default font
```

The decorated glyph keeps the advance, layers and anchors of its base. Reading the o from inside the recipe keeps both letters live. Try `--set weight=108`. Change the anchor on o to move the acute.

- Without `anchor`, placement uses the upright ink bounds, an optical gap and the direction of the mark.
- With `anchor`, the center of the nearest mark edge lands at that point. Use the bottom edge for a mark above the base and the top edge for a tail below it. The anchor is in the final glyph’s coordinates.
- `shift` and `raise` add horizontal and vertical offsets in the upright writing frame. A positive shift moves right. Raising also follows the slant.
- For a cedilla or ogonek that grows from a letter, try `{ overlap: 24, shift: 8 }`. The top edge reaches 24 units into the base bounds. Completion checks that the tail actually joined the ink. Use either an anchor or an overlap to position the mark. An anchor can sit inside the ink or outside it. If it seats a tail inside the base, declare the joined form in `policy.expect`, as in `policy.expect['ą'] = { bodies: 1, counters: 1 }`.
- `custom` supplies closed upright ink for the mark. Width and height adjustments for capitals and narrow i still apply. For full control of a composite, supply a finished glyph in `overrides` instead.
- For í and its relatives use a **dotless** base. `latinMarks(theme).signs(core)` can remove an isolated dot. If the i has a joined dot, pass `{ dotlessI: myGlyph }` as the second argument.

## Complete a separately spaced family

`bases` contains the exact 72 keys to draw.

```text
ABCDEFGHIJKLMNOPQRSTUVWXYZ
abcdefghijklmnopqrstuvwxyz
0123456789&ÆæŒœßÐðÞþ
```

A single `family` works well for a shared set of controls. For independently authored modules, use [a composition project](../compose/AUTHOR.md) and pass its unspaced input.

Once `core` has these drawings, complete it at the desired settings.

```js
import { completeLatin } from 'runery-lang/latin'

const theme = {
  cap: 700, x: 486, stem: 94, hair: 40, slant: 0, mark: 'round', word: 240
}
const result = completeLatin(core, theme, {
  spacing: { minimum: 26 },
  placement: { Á: { shift: 16 }, ĺ: { raise: 8 } }
})
const { font, policy, report } = result
console.log(report.characters, report.accents, report.triples)
export default { font, policy, word: 'Café & Co.' }
```

The result is a **static instance**. Re-run completion after changing the source settings. Keep `core` for live edits, traces and proposals. Use `result.review()` for the strict report or export `font` with its `policy` and run the CLI checks. Define independent design checks on your base drawings and pass them as `policy`. A clean report still calls for visual proofing.

`western` lists all 271 encoded characters, including space and nonbreaking space. The set contains 103 precomposed accents plus signs, fractions, arrows and currency symbols. `accents.get('Ś')` returns the base S and the combining acute. `baseLetter('Ś')` returns S. The set has precomposed letters. For combining marks and mark positioning, see the [OpenType guide](opentype.md#seat-accents-and-check-kerning).

### Fit the design

- **Theme.** Use font units for the cap height, x-height, stem, hairline and word space. `slant` measures horizontal displacement per unit of rise. Choose `round`, `soft`, `square` or `diamond` for `mark`. Inspect `latinMarks(theme).metrics` before overriding the symbol thickness `bar`, dot diameter `dot` or `symbolStem`.
- **Spacing.** The fitter accounts for ink and slant, then checks the visible pairs and ordered triples with accents and alternates in place. Nonzero core pairs are constraints. Some of the movement can end up in sidebearings. Inspect ink distances in words. `spacing.exceptions` pins individual pairs and `spacing.models` also teaches the fitter a reference distance. See [spacing](../compose/README.md#space-independently).
- **Own a drawing.** Use `overrides` for a finished sign or accented letter, including `ı`. An override and a placement for the same letter conflict. For custom topology, tell `policy.expect` how many bodies and counters the combined glyph should have.
- **Extend the set.** `supplements` maps additional characters and named glyphs such as `H.entry` to finished glyphs. They participate in spacing. `report.characters` counts design keys including these additions. A named alternate needs an [OpenType substitution](opentype.md#describe-substitutions) to appear in normal text. Verify the actual glyph sequence with a shaping proof.

### Keep a fixed grid

For a monospaced design, draw every base, override and supplement in the same cell. Use `completeLatin(core, theme, { fixedPitch: 600 })` for a 600-unit cell. The helper centers generated symbols, preserves authored positions, uses the cell for both spaces, and checks clearance without kerning. Supply `spacing.minimum` to adjust the default 8-unit clearance. A failure identifies the pair to revisit. Keep the returned `opentype.metadata.fixedPitch` together with any production metadata when compiling. See [fixed pitch in OpenType and UFO](opentype.md#keep-letters-on-a-fixed-grid).

### Keep a connected script

Use `latinMarks(theme)` directly for a face whose entries and exits have to meet. Decorate each base without disturbing the joins. Draw or adjust the signs returned by `marks.signs(core)`. Keep your own advances, connection policy and kerning. Test joins, pen lifts and word endings separately.
