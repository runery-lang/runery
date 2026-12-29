# Optional style assembly example

Skip this section for any scratch alphabet.
In a checkout substitute `node runery.mjs` for `runery`. Choose the dimensions for the brief. These values are a tested starting point.

```sh
runery plan Hamburgevons --style split --out study
runery make study Hamburgevons --style split --set thick=135,thin=68
runery links study
```

The style assembler currently produces the first 12 letters only. It generates a single-storey a and g. For a different structure, author your own source. Keep the whole design in one folder. After make, extend it with draw. Repeating make starts no new batch.

The second batch below assumes the generated split design above. Check the names before reusing this example with another design.

```sh
runery draw study rhythm minimum hill million <<'END'
i: n.s; n.flag; n.foot; tittle(134,195)
l: b.part; n.foot; n.foot fy=$(asc/2)
h: l; n.a; n.end
END
```
