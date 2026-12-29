# When the N looks dark

A designer draws **NÉON**. The counters are intact and the spacing is clear. At reading size the diagonal of N still looks heavier than its uprights. A general curve check has no reason to object. What would you ask an agent to measure?

## Start with a comparison

Use the full download’s **Design** folder after `npm ci --offline` or the repository after `npm ci`. No Python is needed for this comparison.

```sh
npx runery proof examples/neon.mjs NÉON --against examples/neon-before.mjs --strict --out diagonal.html
npx runery diff examples/neon.mjs --against examples/neon-before.mjs
```

Open **diagonal.html**. Select **Before**, then open **Checks** and find `diagonal_weight`. Select N, switch to **Overlay** and inspect the area removed from the crossing. Compare the two settings at small sizes. In **After**, the rule passes. Both designs use the same values, the same 570-unit advance for N and the same pairs. Only the outline of N changed.

## Choose a target

In this sign the uprights measure 88 units. The designer wants the diagonal between 81 and 91 units, allowing a tenth of a unit for rounding. Those bounds are a choice for this drawing. They give the check meaning even when the diagonal construction changes.

Read [the source](../examples/neon.mjs). A horizontal line through the middle of N meets three intervals of ink. The diagonal is the second, at zero-based index 1. The rule follows it at seven levels away from the joins and measures across the stroke.

```js
const diagonalWeight = ({ stroke }) => stroke(
  'N', 'diagonal_weight',
  { from: [0, 418], to: [0, 282], count: 7, index: 1 },
  [81, 91], { tolerance: 0.1 }
)
```

## Explore three drawings

| Construction | Width 408 | Width 486 | Width 554 |
| --- | ---: | ---: | ---: |
| [112-unit horizontal cut](../examples/neon-before.mjs) | 103.16 | 98.78 | 94.70 |
| [96-unit horizontal cut](../examples/neon-quick.mjs) | 87.68 | 83.86 | **80.33** |
| [Perpendicular band](../examples/neon.mjs) | 86.24 | 86.24 | 86.24 |

With a fixed horizontal cut the apparent thickness changes as the letter widens. A narrower cut looks fine at the default. At 554 it falls below the minimum.

```sh
npx runery check examples/neon-quick.mjs --set width=554 --strict --measure --json
npx runery check examples/neon.mjs --set width=554 --strict --measure --json
```

The first command intentionally exits with status 1. In `observations` find the seven entries with `rule` equal to `diagonal_weight`. The final recipe gives `band` a centre line with each end 60 units in from the sides. Its two rails are 0.98 times the upright width apart. Intersect each rail with the cap and baseline to get a new outline.

## Give the task to an agent

> Keep E, É, O, the space, the advances and all pair adjustments as they are. Revise N so its middle stroke measures between 81 and 91 at all seven levels for widths 408, 486 and 554. Leave the rule in place. Show an overlay, the measured values at each width and a word at reading size.

The measurements expose a specific problem. The final choice of stroke weight is still the designer’s. A different brief might ask for a deliberately heavy crossing.
