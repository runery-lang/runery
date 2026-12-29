# Runery drawing card

**Checks first, visual review second.** After every edit, run the fast checks for the changed letters and their dependents. Fix errors and warnings from the text or JSON findings and rerun until clean. No screenshots, PNG inspection, browser review or visual proofs until checks pass. Then review the result in words. Any further edit restarts the checks.

Start with the [Runery drawing card](../docs/drawing-card.md). Choose the drawing method to fit the brief. Reuse parts when their shapes should evolve together. If a common change requires a custom module, consider adding a construction to the language.

For a JavaScript design, make an empty folder. [Print Room](../examples/print-room/) shows how the files fit together. Don’t copy its letters. Put shared controls, parts, checked measurements, spacing and group ownership in `design.mjs`. Assign related letters together. Split the workload by expected difficulty. A group file has the same name as its group with a `.mjs` extension. Use only trusted code. The shapes below only show the calls.

```js
export default ({G,D,C,O,H,V,stem,stroke,profile,sweep,p})=>{
  const foot={reach:p.reach,lip:24,rise:48,ease:true}
  G('I',stem([0,0],[35,700],p.stem,{top:foot,bottom:foot}),35)
  G('O',C(O(0,350,300,362),O(0,350,300-p.stem,362-p.hair)),30)
}
```

Use the keys and parameters from the current brief. One em is 1,000 units, the baseline is usually 0, and y increases upward. `G` sets bearings and registers one letter. Supply a shape or additive array. For exact metrics and anchors pass a complete `glyph`. `C` punches holes.

- `D([x,y],...edges)` closes. Each edge is a point, a point plus a signed midpoint bow to the right of travel, or six cubic coordinates. `H(x,y)` turns from horizontal to vertical. `V` reverses that order.
- `...sweep([0,0,'N'],[200,200,'E'],[400,0,'S'])` gives the cubic edges through directed knots. Start at the current pen location.
- `profile(stroke([0,0],[70,-20,160,-30,220,0]))` returns a reusable fitted edge. `route` names regions for replacement. `part` supplies local overrides. All original pen operations remain available.
- `lock('R')` protects a letter. Use `smooth('mn')` only for smooth joints and `link('Xx')` only for intentional hidden continuations. The design must enable repair. Preserve deliberate corners.
- For leaning letters register the finished ink and set `spacing:{mode:'fit',slant:theme.slant}`. The signed lean is horizontal travel per vertical unit. Use `bearingFrame:'writing'` for advances already measured along the lean. `slope` only controls how deeply the profile follows open cavities.
- Check early with `node compose/cli.mjs check path/design.mjs --group straight`. Add `--raw` for the untouched geometry and `--json` for all findings. Fix the cause in a shared part when the same failure recurs. Run every change through the original rules.
- Verify the full set with `node compose/cli.mjs build path/design.mjs --out Proof.otf`. Pass `--set reach=70` for a control change or `--pair H O` for a spacing explanation. Partial checks cannot certify the entire family.
