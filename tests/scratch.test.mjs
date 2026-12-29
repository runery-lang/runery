import test from "node:test";
import assert from "node:assert/strict";
import { letters } from "../compose/letters.mjs";
import { inspectKeys } from "../compose/inspect-keys.mjs";
import { planFrom, structure } from "../compose/scout.mjs";
import { contourQuality, spacingSet } from "../compose/scratch-review.mjs";
import { compact, equivalent } from "../compose/compact.mjs";
const src =
  "thick 109 thin 46 reach 53 lip 30 rise 59 cleft 18 upstroke 51\nlet spanV=251\n_v: params s=183 h=$x; chevron($s,$h)\nv: _v\nV: _v(s=$spanV,h=700)\nw: _v(s=154) +0 +285\nY: fork(235,320,upstroke=52); post(0,320,head=none)\n";
test("positional parameters remain live alongside local overrides and global style", () => {
  const a = letters(src),
    b = letters(src.replace("_v(s=$spanV,h=700)", "_v($spanV,700)"));
  assert.deepEqual(a.errors, []);
  assert.deepEqual(inspectKeys(a, a.keys), []);
  assert.ok(equivalent(a, b));
  const c = letters(src.replace("spanV=251", "spanV=270"));
  assert.notEqual(c.outline("V"), a.outline("V"));
  for (const k of "vwY") assert.equal(a.outline(k), c.outline(k));
  const changed = letters(src.replace("cleft 18", "cleft 12"));
  for (const k of "VvwY") assert.notEqual(a.outline(k), changed.outline(k));
  assert.ok(equivalent(a, letters(compact(src).source)));
  assert.ok(letters(src.replace("s=154", "154,s=155")).errors.length);
});
test("only offer available links and preserve local decisions", () => {
  const d = letters(
    "serif book\nn: bay(312)\nb: post(0,720,head=left,foot=left);body=bowl(335)\nderive dpqu\n",
  );
  assert.deepEqual(d.errors, []);
  assert.ok(!planFrom(d).offers.includes("F"));
  assert.equal(planFrom(d).derive, "derive m");
  for (const k of "dpq")
    assert.deepEqual(
      d.layers(k).map((q) => q.from),
      d.layers("b").map((q) => q.from),
    );
});
test("partial arm failures are visible before the alphabet exists", () => {
  const d = letters("reach 44 lip 26\nE: post(0,700);yard(442,700) fy=350\n");
  assert.deepEqual(
    structure(d).map((q) => q.rule),
    ["absent_top_arm", "absent_middle_arm"],
  );
});
test("inside geometry moves independently of the outside contour score", () => {
  const scores = (v) =>
    contourQuality(
      letters(
        "thick 90 thin 39\no: ring(0,250,230,260,inner=" + v + ")\n",
      ).font.get("o"),
    );
  const a = scores(0.552285),
    b = scores(0.73);
  assert.equal(a[0].score, b[0].score);
  assert.equal(a[1].role, "counter");
  assert.ok(a[1].score > b[1].score);
});
test("regional fairing remains local to requested letters", () => {
  const base = "thick 100 thin 49\ns: scroll(382)\no: ring(0,250,230,260)\n";
  const a = letters(base),
    b = letters(
      "fairKeys s fair 3 ampLock segments fairMode regional\n" + base,
    );
  assert.deepEqual(b.errors, []);
  assert.deepEqual(Object.keys(b.fairReports), ["s"]);
  assert.equal(a.outline("o"), b.outline("o"));
  assert.equal(spacingSet(b, "so").measured, 4);
});
import { stemRails } from "../compose/repetition.mjs";
test("a mid-stem point preserves rails and peaked bowls follow their own parent", () => {
  const src =
    "thick 139 thin 56 x 493 reach 63 lip 36 rise 68\ni: post(0,493,spur=37,spurSide=left,level=245)\no: ring(0,246,260,259,peak=.22)\nb: post(0,744);body=bowl(356,peak=.46)\nderive dpq\n";
  const d = letters(src);
  assert.deepEqual(d.errors, []);
  const rails = stemRails(d.font.get("i"), 493, 139);
  assert.equal(rails[1] - rails[0], 139);
  const r = letters(src.replace("peak=.46", "peak=0"));
  for (const k of "bdpq") assert.notEqual(d.outline(k), r.outline(k));
  assert.equal(d.outline("o"), r.outline("o"));
  assert.notEqual(
    d.outline("o"),
    letters(src.replace("peak=.22", "peak=0")).outline("o"),
  );
});
