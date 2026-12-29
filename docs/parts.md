# A parts inventory for type designers

Start with a few coupled decisions. Which marks come from the same tool? How dark should the line of type read? Which spaces should repeat? Which exceptions give this design its voice? Then choose the smallest thing worth sharing. It might be a number, an alignment, a single curve or an entire base letter.

This is a working inventory for Latin type and connected lettering. Terminology broadly follows [Anatomy of a Character](https://www.myfonts.com/pages/fontscom-learning-fontology-level-1-type-anatomy-anatomy/) and [AIGA’s anatomy handout](https://www.aiga.org/sites/default/files/2023-10/Handout4C.3_TypefaceAnatomy.pdf). Decisions in the reuse and test columns are design suggestions. Examples in this project implement a subset.

| Part or relation | Reuse candidate | Allow to differ | Useful automated evidence |
| --- | --- | --- | --- |
| Em, baseline, cap, x, ascender and descender heights | Shared alignment zones | Round and pointed overshoot, accent clearance | Actual extrema versus target bands |
| Stem, hairline, stress and contrast | Heavy and light widths by case | Tapers, optical size, diagonal compensation, reverse contrast | Section perpendicular to the stroke |
| Serif foot and head | Local lip, bracket, underside and stem socket | Left/right reach, skew, one-sided head, wedge, slab, scoop, bifurcation | Check both lip and stem tangents on the exposed join |
| Arm, spur, beak, finial and terminal | Share a terminal construction or an open edge | Ball diameter, cut direction, vertical offset, length | End overlap, tangent continuity, pinched transitions |
| Crossbar, cross stroke, bar | Height and optical weight | `H A e f t` rarely want the same height or thickness | Section through the intended bar, both white spaces |
| Bowls and counters | Outer and inner tension, stress axis and normal weights | `O o 0` differ in proportion and fullness | White area, number of holes, wall thickness at crown and flank |
| Shoulder, arch, joint and crotch | Local path from vertical entry to vertical exit | `n h m` have different clearances, successive arches may narrow | Compare the two edges, avoid abrupt thinning |
| Aperture, mouth, eye | Reusable white-space measurements | `c e a s` differ in enclosure and cut | Bounded and open section scans, continuity after union |
| Stem-to-bowl join | A narrow attaching zone plus a variable bowl | `b d p q` have different stress and terminal directions | Body count, cut location and crossing weight |
| Apex, vertex, valley | Intersection of the two outside rails and a controlled flat | Overshoot, heavy/light order, acute compensation | Corner spike, internal crossing, apex width |
| Diagonal, leg, fork | Two rails, their normal weight and attachment boundary | `K k R X Y W` need different endpoints and trims | Solve cuts, test widths away from the occlusion, project through it |
| Spine | A gesture, inflection policy and related tension values | Draw inner/outer `S` and `s` controls independently | Uneven turn, kink, stroke collapse, curvature jump |
| Ear, link, loop, lobe and tail | A loop model and attachable ear | `g` topology, `Q` exit, `y` depth, alternative `a` forms | Number of holes, no unwanted fragments in a counter |
| Numerals | Width scheme, alignment, common terminals and turns | Lining versus oldstyle, proportional versus tabular, open `4` | Advance equality, figure height, junctions and crossings |
| Dot, tittle and punctuation | Shape, overshoot and related optical size | `i j ! ? : ; ,` need different positioning and sometimes different dots | Count detached parts and check clearances |
| Marks and accents | Base anchor plus reusable mark with an attachment origin | Uppercase form, stacking, asymmetry, dotless alternates | Mark placement, detachment from base, available vertical room |
| Entry, exit and join | Anchor, tangent and perpendicular hairline in finished coordinates | Connection height, pressure, hand, positional form | Pair-level overlap and several sections of actual ink |
| Swash, flourish and ligature | Reusable gesture or alternate plus placement logic | Neighbors, word position, swash density, contextual substitutions | Intentional contacts and forbidden collisions per context |
| Ink trap, stencil break, outline or inline | Local negative motif with a declared purpose | Required depth, bridge count and minimum wall by size | Explicit topology and minimum-width contract |
| Sidebearings, advance, kerning classes | Metrics relationships and class policy | Specific pairs, punctuation, accents, marks, connected runs | Clearance, spacing differences and shaped advances |

## The unit of reuse is a design decision

A practical order for a first serif experiment is `H O n o` for color, spacing, contrast and proportions. Add `I h m l` to challenge the shared stems. Add `p b d q` for asymmetrical bowls. Bring in `A V K k W` early enough to test the diagonal system, then `S s a g & 8` to expose overconstrained turns, crossings or counters. First test the letters in groups before drawing a full repertoire.

- Use a **number** for linked measurements such as lip thickness or accent shift. This retains the most local control.
- Use a **procedure** for a relative relationship. A shoulder is a good example. The span varies while the crest is related to the same rise and the incoming curve’s curvature.
- Use a **profile** when two endpoints of a small component are meaningful. Resizing the chord of a scoop while keeping its depth constant gives a different result from scaling a finished foot.
- Use a **closed component** for a dot or independent accent. A counter belongs to the same shape as the contour surrounding it. Separate positive layers add ink.
- Use a **whole glyph** when the base really is shared. A base `n` can serve `ń`. `O` serves `Ó` directly and `Q` through a trimmed tail. The roman `9` is deliberately a half turn of `6`. Redraw it when a particular design calls for different stress.
- Use a **shared metric or constraint** when a repeated shape would flatten character. Two spines can follow the same weight and continuity targets with completely independent control points.

[Glyphs’ diacritics workflow](https://glyphsapp.com/learn/diacritics) illustrates the value of named anchors. [Its spacing guide](https://glyphsapp.com/learn/spacing) discusses reuse across related sidebearings. [OH no on N](https://ohnotype.co/blog/ohno-type-school-n) and [Y](https://ohnotype.co/blog/ohno-type-school-y) are useful counterexamples to the idea that a single diagonal template can solve every junction.

## Reusing a part in another typeface

[The roman kit](../examples/parts.js) is a function that accepts a family and returns live parts bound to its own controls. A saved edge carries numbers and anchors. A live part carries behavior.

1. Keep each part’s origin and direction documented. The roman foot begins in the left-edge coordinate system of an upright and expects positive y to reach the stem.
2. Share code through a factory if the new family should respond to the same logic. Give that family its own controls. Use a data asset for an approved shape that should never change when its old library evolves.
3. Make differences explicit. A part’s `.with` follows nested part calls. An inner binding wins. Use `.with(patch,{scope:'self'})` when the exception should affect only direct reads.
4. Keep the side effects outside the drawing. A recipe that reads mutable global state or draws a random value cannot reliably invalidate its own cache. Generate proposed parameter values before evaluation and save the accepted ones.
5. Test a slim weight, a heavy weight, short and long spans, a reflected instance and one extreme slant. If a change damages unrelated letters, split the shared part into smaller rules.

## What changes with a writing system

Musgrove uses contextual alternates for connected script. Review both isolated letters and runs of connected letters.

An expressive vector language and a complete script implementation are separate capabilities. For example, [Arabic shaping](https://learn.microsoft.com/en-us/typography/script-development/arabic) needs contextual forms and placement. [Devanagari shaping](https://learn.microsoft.com/en-us/typography/script-development/devanagari) involves syllable behavior, reordering and conjuncts. Add script-specific constraints, test sequences with a shaping engine and involve readers and type designers familiar with those writing systems. A component system for a large ideographic repertoire would need many context-dependent variations of proportions and white space.

The [OpenType compiler](opentype.md) maps Unicode aliases and unencoded glyphs, emits substitutions, positions pairs and uses declared anchors for mark attachments. [Variable fonts](variable.md) add compatible masters and sampled interpolation. Authors still specify each script’s forms and rules. Automatic cursive attachment generation, hinting and paragraph itemization are outside this API. The example glyph sets are subsets.
