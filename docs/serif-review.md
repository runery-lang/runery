# Upright serif alphabet review

Start the clock before planning. Pick a construction and profile before drawing. Keep the same profile and rubric for every candidate and control. Use pooled by default. Book, display and slab are smaller reference groups.

1. Begin with an empty folder. Author every parent in .letters. Use primitive constructions and links within this project. Exclude foundations, imported alphabets and generated style starters from scratch trials.
2. This rubric measures a specific upright serif brief. Choose your own construction. Report any conflict between the rubric and the intended design.
3. Use fresh output paths after fast checks. The batches in `runery agent alphabet` are optional.

```sh
runery craft drawing --out study --count 8 --lock thick,thin
runery audit study --against reference --out comparison
runery pack drawing --out compact.letters
```

Craft checks the initial design, tries at most 128 distinct global changes and checks each accepted design. Count defaults to zero. Keep only strict gains in both totals with no lower category, new ceiling or lost measurement. If blocked, fix the first shared cause in the drawing. Use `runery links` to investigate shared causes. Never relax the checks. Packing is optional for static drawings and compares paths, advances, declarations and every pair.

4. Run draw after hand edits. At 15 letters and every later batch check the family too. Run strict and sheet before visual review. Craft and audit perform all three passes in memory. An audit needs all 52 letters. Read just the exceptions by default. The complete JSON includes origins, probe words, coverage, curvature data and every measurement.
5. Compare blind first. Read minimum, Hamburgevons and a sentence, then inspect AH, GRt, kw, Il and AV at multiple scales. Record a preference and remaining problems before revealing scores. Keep anatomy, rhythm, coherence and distinctiveness separate. A score cannot approve a drawing.

## Frozen upright-serif-1.0

Normalize final ink to a cap of 160 samples. Terminals and weight each count 20%, proportions and anatomy 15% each, curves and color 10% each, spacing and identity 5% each. Each loss averages the mean with the worst 8% mean. Missing probes receive full loss. Ceilings are 49 for critical anatomy, 59 for indistinguishable forms and 69 for widespread terminal loss. The numeric goal is 90 with every category at least 80, full coverage and no ceiling. Track linked parts (goal 80%), saved source (under 1,000 o200k tokens), authored source, wall time (under 90 seconds), retries and model usage separately.

The curve score is a sampled proxy. Review actual curvature variation and jump coordinates separately. Deliberately detached tails, open forms, distinctive ornament and unusual contrast can produce false positives. Cochin's detached Q triggered 49 on holdout. An unresolved measurement counts against the target even on a professional face. Do not compare scores across rubric versions.
