## Legacy pen reference

For reading existing files only. New scratch drawings require closed outlines.

| Construction | Meaning |
| --- | --- |
| `oval(cx,cy,rx,ry)` | Center line with pen weight. `oval(220,250,220,215)` |

| Setting | Meaning |
| --- | --- |
| `wobble off` | disable automatic correction of small reversals on eligible open pen strokes and keep the authored knots |
| `stress 25` | pen angle. 0 makes verticals thick |
| `swell 1.4` | how sharply weight changes |
| `pen down` | only downstrokes are thick |
| `ends round` | the usual stroke end, or your own `_piece` |
| `soft 14` | pressure smoothing |
| `penFair 6` | Adjust open stroke knots and pressure |

- `brush M0 600 C-40 210 90 0 330 90 W auto 52 150` sets nominal thin and thick widths. Downward travel shades more. The brush limits pressure on tight bends and compares fitted outlines. Cubic paths get automatic handle fitting within 10 units, `fit=4` changes the budget, and `lock` keeps the aligned centerline. Mixed line paths keep their geometry. Caps accept `s=cut` and `e=cut`.
- Inspect `drawing.layers(key)[i].brushReport` for the chosen fit, sampled pressure load, left and right edge metrics and alternative scores. Growth is measured in source coordinates before placement. A pressure warning identifies a bend to ease or a width to reduce.

- `brush M… C… W 6 80 12 95 0` sets total widths evenly along one open path (absolute M L H V Q C S). Use one width for uniform ink. Place stops by percent with `W 10 35:90 75:16 0`. Use `30/8` for left/right distances looking along the path. Tips default round, zero makes a point, `s=cut e=cut` after widths gives perpendicular cuts.
- Adjacent handles share a tangent (up to 15° adjusted). Split sharp turns into strokes. A brush expands to a fixed outline before transforms and checks.
- Legacy landmark pen points take `x,y`, optional weight `x,y,w` and heading `@E` or `@35`. Compact strokes use `ink x0 y0 x1 y1 [weight]`, `bow x0 y0 xm ym x1 y1 [weight]` and `dab x y [diameter]`. The default weight follows thick. For continuous pressure changes use ordinary weighted points, e.g. `_gesture: 0,0,18 120,160,66 260,185,26`.
- Within a glyph, `part → part` (or `->`) trims exposed ends and matches tangent and curvature on the visible boundary. Use one stroke on the right. When borrowing individual parts, specify the join in the new context. If a splice fails, check the overlap and space for the turn.
- Between letters, `join 150@20,46` illustrates height, heading and weight. A receiving stroke can start with `in`, a sending stroke can end with `out`. Set advance with `adv=320`. Optional `high=330@0` and `out.high` support a second exit height.
- Inspect the writing in words. Do the lifts, transitions, spacing and changes in pressure feel intentional? Check whether a repeated part still suits each context.

### How automatic fitting is checked

The default movement budget is 10 font units on the aligned centerline. Each independent span uses a convex hull bound on control movement. Exact subdivision can introduce controls, and inverse subdivision can remove a redundant join within one unit, charged against the budget. A sampled crossing-count check rejects changes in crossing count. Fitting preserves endpoint headings and pins axis tangents at the selected extrema. Sharp corners still require separate strokes.

The pressure target follows travel direction. For local half-width r and centerline curvature κ, the inside offset has tangential scale 1 − r|κ|. The automatic brush caps r|κ| at 0.825 at the samples and on both sides of joins after smoothing. This is a local check. A varying width contributes a normal derivative too, and a distant stroke can still intersect the offset.

Each candidate is expanded and checked after welding. Rail scores combine signed curvature variation, endpoint jumps, peak bend, changes of curvature slope, flat runs and reversals. The search also accounts for pressure reduction and centerline movement. Alternative fits and pressure profiles are tried for difficult bends. The pressure settings are nominal and a tight bend may go below the thin width. The fitted stroke is cached for repeated scratch edits.

`pressure_collapse` flags sampled loads above 0.90. `stroke_amplification` flags a normalized bend jump above 0.44 at loads over 0.65. `stroke_edge_jump` flags an abrupt fitted rail jump above 0.25 per unit on a rail with peak curvature over 0.30 per unit. These are empirical thresholds. The checks act on the automatic brush before placement and union with other parts. The ordinary final glyph checks still apply to all strokes. Inspect source-level diagnostics through `layers`. Manual W continues to use its original pressure and checks.
