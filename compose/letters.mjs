import { repairGlyph } from './finish.mjs'
import { hasDrawing } from './foundation-ink.mjs'
import { fitCurves } from './curve-fit.mjs'
import { connectorSweep, pairParts, scriptPairs, scriptShaper } from './connector-sweep.mjs'
import { foundationNames } from './foundation-names.mjs'
import { brush, brushSpine } from './brush.mjs'
import {correctWobble,applyMoves} from './correct-wobble.mjs'
import {penWobbles} from './wobble.mjs'
import {flowJoins,residuals,validateFlow} from './flow.mjs'
import {motifChecks} from './motif-checks.mjs'
import {fitTurns} from './turns.mjs'
import {counterReport,counterTargets} from './counters.mjs'
import {related,discover,stemRhythm,joinJumps} from './repetition.mjs'
// Draw a whole typeface from the short notation. This module inks strokes,
// merges them, spaces the result and says which piece each problem came from.
import { digest, version, store } from './letter-cache.mjs'
import {
  Shape,
  Glyph,
  contains,
  distance,
  family,
  glyph,
  rect,
  section,
  inspect,
  at as along,
  reviewer,
} from '../dist/index.js'
import { intersections } from '../dist/intersections.js'
import { stitched } from '../dist/boundary.js'
import { ops } from '../scripts/runtime.mjs'
import { parse, expand, outlineRequired, move, box, write, isPiece, editOf, authoredPart } from './notation.mjs'
import { partFields } from './part-fields.mjs'
import { tip } from './tip.mjs'
import { landmarks } from './fairness.mjs'
import { quickPen, penFrame } from './pen-fair.mjs'
import { fairGlyph, evaluateFairness } from './amp-fair.mjs'
export { ampFairness, ampFairness as fairness } from './amp-fair.mjs'
import { ovalPen } from './oval-pen.mjs'
import { pen, fill, soften, spine } from './pen.mjs'
import { weld, tidy, strays, strayDetail, pinches, pinchDetail } from './weld.mjs'
import { graph, catalog } from './catalog.mjs'
import { read } from './sources.mjs'
import { drawingErrors } from './language.mjs'
import { designReview } from './design-review.mjs'
import { drawingHeader } from './piece-values.mjs'
import { storedDesign } from './design-source.mjs'
import { analyze, createSpacer } from './spacing.mjs'
import { coverage } from '../dist/coverage.js'
import { diskClearance } from './clearance.mjs'
import { accents, bases, western, blanks, vocabulary, decorate, undot } from './latin.mjs'
import { signs } from './signs.mjs'
import { latinTheme } from './proof-signs.mjs'
import { completeLatin } from './alphabet.mjs'
import { cell } from './western.mjs'
import { hint } from '../dist/validation.js'

const { sin, cos, tan, abs, max, min, hypot, PI, sign } = Math
const rad = (a) => (a * PI) / 180

/** Absolute contours. X and Y turn a quarter, U returns on the incoming tangent. */
export function outline(d, open = false) {
  const tokens = d.match(/[A-Za-z]|-?\d*\.?\d+(?:e-?\d+)?/g) ?? [],
    contours = []
  let i = 0,
    op,
    p,
    start,
    c
  const number = () => {
    const v = Number(tokens[i++])
    if (!Number.isFinite(v)) throw Error('path is missing a number')
    return v
  }
  const pt = () => [number(), number()]
  while (i < tokens.length) {
    if (/[A-Za-z]/.test(tokens[i])) op = tokens[i++]
    if (!'MLHVCSQXYUFTZ'.includes(op)) throw Error('Unknown path command ' + op)
    if (!p && op !== 'M') throw Error('path must begin with M')
    if (op === 'Z') {
      if (distance(p, start) > 1e-6) c.push([p, start])
      p = start
      op = 'M'
    } else if (op === 'M') {
      contours.push((c = []))
      p = start = pt()
      op = 'L'
    } else if ('LHV'.includes(op)) {
      const q = op === 'H' ? [number(), p[1]] : op === 'V' ? [p[0], number()] : pt()
      if (distance(p, q) > 1e-6) c.push([p, q])
      p = q
    } else if (op === 'T') {
      const budget=number(),knots=[[...p,number()]]
      while(i<tokens.length&&!/^[A-Za-z]$/.test(tokens[i]))knots.push([...pt(),number()])
      c.push(...fitTurns(knots,budget))
      p=knots.at(-1).slice(0,2)
    } else if (op === 'F') {
      const knots = [p]
      while (i < tokens.length && !/^[A-Za-z]$/.test(tokens[i])) knots.push(pt())
      c.push(...landmarks(knots))
      p = knots.at(-1)
    } else if (op === 'U') {
      // Measure the incoming tangent in the writing plane. Turn to its
      // left for a positive radius, right for a negative one. The shared
      // terminal builder returns controls in the unslanted drawing.
      const r = number(), slant = number()
      if (!r || abs(slant) >= 90) throw Error('Use a nonzero radius and a slant strictly between -90 and 90')
      const from = c.at(-1)?.at(-2)
      if (!from || distance(from, p) < 1e-8) throw Error('U needs an incoming tangent from a line or curve')
      const shear = tan(rad(slant)), y = p[1] - from[1], x = p[0] - from[0] + shear*y
      const scale = 2*r/hypot(x, y)
      const q = [p[0] - (y + x*shear)*scale, p[1] + x*scale]
      const arc = r > 0 ? tip(p, q, 'round', shear).arc : tip(q, p, 'round', shear).arc.reverse()
      c.push(...arc.contours[0].edges)
      p = q
    } else {
      let a, b, q
      if (op === 'X' || op === 'Y') {
        // Hold the endpoint tangents on their axes when the two radii
        // change independently. Handles measure fractions of the run.
        q = pt()
        const out = number(), back = number()
        if (!(out > 0 && out < 1 && back > 0 && back < 1) || q[0] === p[0] || q[1] === p[1])
          throw Error('Use a turn with two nonzero radii and handle fractions between 0 and 1')
        const u = op === 'X' ? 0 : 1, v = 1-u
        a = [...p]
        b = [...q]
        a[u] += (q[u]-p[u])*out
        b[v] += (p[v]-q[v])*back
      } else if (op === 'Q') {
        const control = pt()
        q = pt()
        const elevate = (point) => point.map((x,j) => x + (control[j]-x)*2/3)
        a = elevate(p)
        b = elevate(q)
      } else {
        if (op === 'S') {
          const prior = c.at(-1)
          a = prior?.length === 4 ? p.map((x,j) => 2*x-prior[2][j]) : p
        } else a = pt()
        b = pt()
        q = pt()
      }
      c.push([p,a,b,q])
      p = q
    }
  }
  if (open === true) {
    if (contours.length !== 1 || !contours[0].length) throw Error('Use one open path per brush')
    return contours[0]
  }
  const shapes = contours
    .filter((e) => e.length)
    .map((e) => {
      if (distance(e.at(-1).at(-1), e[0][0]) > 1e-6) e.push([e.at(-1).at(-1), e[0][0]])
      return Shape.from(e, true)
    })
  if (!shapes.length) throw Error('path is empty')
  return shapes[0].compound(...shapes.slice(1))
}

// ---- weight -----------------------------------------------------------------
function matches(rule, { key, g, curved, joined, end, H, letterTop }) {
  if (rule.letters && !rule.letters.includes(key[0])) return false
  const s = sin(g),
    c = cos(g)
  return rule.when.every((w) => {
    if (w === 'horizontal') return abs(s) < 0.38
    if (w === 'vertical') return abs(c) < 0.38
    if (w === 'diagonal') return abs(s) >= 0.38 && abs(c) >= 0.38
    if (w === 'rising') return abs(s) >= 0.38 && abs(c) >= 0.38 && s * c > 0
    if (w === 'falling') return abs(s) >= 0.38 && abs(c) >= 0.38 && s * c < 0
    if (w === 'round') return curved
    if (w === 'straight') return !curved
    if (w === 'caps') return letterTop > (H.x + H.cap) / 2 && key[0] !== key[0].toLowerCase()
    if (w === 'lower') return key[0] === key[0].toLowerCase() && key[0] !== key[0].toUpperCase()
    if (w === 'joined') return !!joined
    if (w === 'ends') return !!end
  })
}
// The weight a stroke has where nothing says otherwise.
const natural = (g, H) => {
  const s = sin(g - rad(H.stress)),
    v = H.pen === 'down' ? max(0, -s) : abs(s)
  return H.thin + (H.thick - H.thin) * v ** H.swell
}

// ---- one family, several weights ---------------------------------------------
// Explicit weights follow the change in thick and thin. Ink stays on its lines,
// and counters keep about two thirds of the room the extra weight would take.
function restyle(items, H, style) {
  if (!style) return items
  const thick = style.thick ?? H.thick,
    thin = style.thin ?? (style.thick ? H.thin * (style.thick / H.thick) ** 0.7 : H.thin)
  const [lo, hi] =
    H.thin <= H.thick
      ? [
          [H.thin, thin],
          [H.thick, thick],
        ]
      : [
          [H.thick, thick],
          [H.thin, thin],
        ]
  const weigh = (w) => {
    if (w <= lo[0]) return (w * lo[1]) / lo[0]
    if (w >= hi[0]) return (w * hi[1]) / hi[0]
    return lo[1] + ((w - lo[0]) * (hi[1] - lo[1])) / (hi[0] - lo[0] || 1)
  }
  const [l, b, r, t] = box(items),
    mid = [(l + r) / 2, (b + t) / 2],
    half = [max(1, (r - l) / 2), max(1, (t - b) / 2)],
    wide = style.wide ?? 1
  const spread = r - l > 1.2 * H.thick
  const strokes = items.map((q) => {
    if (q.path || q.fill) return
    const S = spine(q.k, q.loop),
      old = [],
      grown = []
    const k = q.k.map(([x, y, w, o], i) => {
      const g = S.find((s) => abs(s.u - i) < 1e-9)?.g ?? 0,
        was = w ?? q.t ?? natural(g, H),
        now = w === undefined && !q.t ? natural(g, { ...H, thick, thin }) : weigh(was),
        more = now - was,
        fx = max(-1, min(1, (x - mid[0]) / half[0])),
        fy = max(-1, min(1, (y - mid[1]) / half[1]))
      old.push(was)
      grown.push(more)
      return [
        mid[0] + (x - mid[0]) * wide + (spread ? fx * more * 0.32 * abs(sin(g)) : 0),
        y - (fy * more * abs(cos(g))) / 2,
        w === undefined ? undefined : now,
        o,
      ]
    })
    return { S, old, grown, q: { ...q, ...(q.t && { t: weigh(q.t) }), k } }
  })
  // A stroke that starts on the middle of another one keeps its hold on it.
  const centre = strokes.map((t) => t?.q.k.map(([x, y]) => [x, y]))
  strokes.forEach((t, i) => {
    if (!t || t.q.loop) return
    for (const e of [0, t.q.k.length - 1]) {
      const [x, y] = items[i].k[e]
      let near = Infinity
      strokes.forEach((o, j) => {
        if (!o || j === i) return
        for (const s of o.S) {
          const a = Math.floor(s.u) % o.old.length,
            b = Math.ceil(s.u) % o.old.length,
            f = s.u - Math.floor(s.u),
            d = hypot(x - s.p[0], y - s.p[1])
          if (!o.q.loop && (s.u < 0.12 || s.u > o.old.length - 1.12)) continue
          if (d >= near || d > (o.old[a] + (o.old[b] - o.old[a]) * f) / 2 + 1) continue
          near = d
          const [dx, dy] = [0, 1].map((c) => {
            const at = (m) => centre[j][m][c] - items[j].k[m][c]
            return at(a) + (at(b) - at(a)) * f
          })
          t.q.k[e] = [x + dx, y + dy, ...t.q.k[e].slice(2)]
        }
      })
    }
  })
  // Solid shapes hang on the strokes they touch. Each point keeps its distance from
  // the nearest stroke edge, so a serif stays seated on a stem that grew.
  const ride = ([x, y]) => {
    let best,
      score = Infinity
    for (const t of strokes) {
      if (!t) continue
      for (const s of t.S) {
        const d = [x - s.p[0], y - s.p[1]],
          i = Math.floor(s.u) % t.old.length,
          j = Math.ceil(s.u) % t.old.length,
          f = s.u - Math.floor(s.u),
          mixed = (list) => list[i] + (list[j] - list[i]) * f,
          out = hypot(...d) - mixed(t.old) / 2
        if (out >= score) continue
        score = out
        best = { t, s, d, i, j, f, w: mixed(t.old) / 2, more: mixed(t.grown) / 2 }
      }
    }
    if (!best) return [mid[0] + (x - mid[0]) * wide, y]
    const { t, s, d, i, j, f, w, more } = best,
      n = [-sin(s.g), cos(s.g)],
      off = d[0] * n[0] + d[1] * n[1],
      push = abs(off) >= w ? sign(off) * more : (off / w) * more,
      shift = [0, 1].map((c) => {
        const at = (m) => t.q.k[m][c] - items[strokes.indexOf(t)].k[m][c]
        return at(i) + (at(j) - at(i)) * f
      })
    return [x + shift[0] + n[0] * push, y + shift[1] + n[1] * push]
  }
  return items.map((q, i) => {
    if (strokes[i]) return strokes[i].q
    if (q.fill) return { ...q, k: q.k.map(([x, y, w, o]) => [...ride([x, y]), w, o]) }
    const shapes = q.path.contours.map((c) => {
      const node = new Map(),
        at = (p) => node.get(p.join()) ?? node.set(p.join(), ride(p)).get(p.join())
      return Shape.from(
        c.edges.map((e) => e.map(at)),
        true,
      )
    })
    return { ...q, path: shapes[0].compound(...shapes.slice(1)) }
  })
}

// ---- ink ------------------------------------------------------------------------
const PLAIN = { cut: undefined, round: 'round', flat: 0 }
function angle(end, g) {
  const v = typeof end === 'number' ? end : PLAIN[end]
  // A cut nearly parallel to the stroke would run away. Use a square end.
  return typeof v === 'number' && abs(sin(g - rad(v))) < 0.3 ? undefined : v
}
// Moving one stroke leaves the others as they were, so the last few hundred are kept.
const inked = new Map()
function stroke(q, H, { key, rules = [], joined = [], adjust, letterTop }) {
  if (q.path) return q.path
  if (q.fill) return fill(...q.k.map((k) => [k[0], k[1]]))
  const gain = q.w ?? 1,
    n = q.k.length,
    stops = []
  const active = q.plain ? [] : rules.filter((r) => r.w !== undefined)
  const weight = (s, i) => {
    if (q.t) return q.t * gain
    const end = !q.loop && (i === 0 ? 1 : i === n - 1 ? 2 : 0),
      about = {
        key,
        g: s.g,
        curved: abs(s.k) > 0.0008,
        end,
        joined: end && joined[end - 1],
        H,
        letterTop,
      }
    let w = natural(s.g, H) * gain
    for (const r of active) if (matches(r, about)) w *= r.w
    if (adjust && !q.plain)
      w *=
        adjust({
          letter: key,
          part: q.name,
          from: q.from,
          heading: (s.g * 180) / PI,
          x: s.p[0],
          y: s.p[1],
          weight: w,
          ...about,
        }) ?? 1
    if (!(w > 0)) throw Error('an optical rule left no weight on ' + q.name)
    return w
  }
  if(q.oval !== undefined) return ovalPen(q,H,weight)
  const S=spine(q.k,q.loop)
  // Settings decide at knots and halfway between them, unless a weight was given.
  const count = q.loop ? n * 2 : n * 2 - 1
  for (let i = 0; i < count; i++) {
    const u = i / 2,
      whole = Number.isInteger(u),
      a = q.k[Math.floor(u)][2],
      b = q.k[Math.ceil(u) % n][2]
    if (whole ? a !== undefined : a !== undefined && b !== undefined) continue
    stops.push([
      u,
      weight(
        q.pressureAngles ? {g:q.pressureAngles[i]} : S.reduce((p, c) => (abs(c.u - u) < abs(p.u - u) ? c : p)),
        whole ? u : -1,
      ),
    ])
  }
  const k = q.k.map(([x, y, w, o]) => [x, y, w === undefined ? undefined : w * gain, o])
  const how = {
      loop: q.loop,
      at: stops,
      start: angle(q.s, S[0].g),
      end: angle(q.e, S.at(-1).g),
      soft: q.soft ?? H.soft,
      segments: q.segments,
    },
    id = JSON.stringify([k, how])
  let shape = inked.get(id)
  if (!shape) {
    shape = pen(k, { ...how, path: S })
    if (inked.size > 600) inked.delete(inked.keys().next().value)
  } else inked.delete(id)
  inked.set(id, shape)
  return shape
}
// Push a curved extreme past the line it sits on, where a rule asks for it.
function overshoot(q, H, rules, about) {
  const past = rules.filter((r) => r.past !== undefined)
  if (!past.length || q.fill || q.path || q.plain) return q
  const S = spine(q.k, q.loop),
    lines = [0, H.x, H.cap, H.asc, H.desc]
  // A flat run that stops at an open end is a bar. Lifting only its far point would tilt it.
  const barred = (i) =>
    !q.loop &&
    [-1, 1].some((d) => {
      let j = i
      while (q.k[j + d] && abs(q.k[j + d][1] - q.k[i][1]) < 0.5) j += d
      return j !== i && !q.k[j + d]
    })
  return {
    ...q,
    k: q.k.map(([x, y, w, o], i) => {
      if (barred(i)) return [x, y, w, o]
      const s = S.find((s) => abs(s.u - i) < 1e-9)
      if (!s || abs(sin(s.g)) > 0.14 || (!q.loop && (!i || i === q.k.length - 1))) return [x, y, w, o]
      const near = S.filter((c) => abs(c.s - s.s) < 24),
        bend = near.reduce((a, c) => a + c.k, 0) / near.length
      if (abs(bend) < 0.0015) return [x, y, w, o]
      // Ink curls away from this side.
      const up = cos(s.g) * bend < 0 ? 1 : -1,
        edge = y + (up * (w ?? q.t ?? natural(s.g, H))) / 2
      if (!lines.some((l) => abs(edge - l) < 4)) return [x, y, w, o]
      const by = past
        .filter((r) => matches(r, { ...about, g: s.g, curved: true, H }))
        .reduce((a, r) => a + r.past, 0)
      return [x, y + up * by, w, o]
    }),
  }
}
// Seat a drawn ending on a stroke. The piece is drawn for an upright stem of the
// `thick` weight that comes down to 0,0. It keeps its own thickness and height.
function seat(name, F, point, out, weight, opts) {
  const items = expand(name, F, opts).items,
    flat = abs(out[1]) > 0.35,
    v = [-out[0], -out[1]]
  const u = flat ? [1, 0] : [v[1], -v[0]],
    k = flat ? 1 / abs(out[1]) : 1,
    grow = (weight - F.head.thick) / 2,
    core = F.head.thick / 2
  return items.map((q) => {
    const wider = {
      ...q,
      k: q.k.map(([x, y, w, o]) => [abs(x) < core ? (x * weight) / (2 * core) : x + sign(x) * grow, y, w, o]),
    }
    return { ...move(wider, [u[0], u[1], v[0] * k, v[1] * k, ...point]), ending: true, from: name }
  })
}
const tipOf = (S, tail) => {
  const s = tail ? S.at(-1) : S[0],
    way = tail ? 1 : -1
  return { p: s.p, out: [way * cos(s.g), way * sin(s.g)] }
}

// A square cut leans with the letter, so feet stay flat on the line.
function squared(q, H) {
  if (q.loop || q.fill || q.path) return q
  const S = spine(q.k)
  const cut = (n, s) => ((q[n] ?? H.ends) === 'cut' ? { [n]: (s.g * 180) / PI + 90 } : {})
  return { ...q, ...cut('s', S[0]), ...cut('e', S.at(-1)) }
}
/** Ink every stroke of a letter, with endings, and say which part each came from. */
function strokes(key, F, H, plan, adjust) {
  const shear = tan(rad(H.slant)),
    { rules } = F
  let items = plan.items
  if (shear) items = items.map((q) => move(squared(q, H), [1, 0, shear, 1, 0, 0]))
  const letterTop = box(items)[3],
    about = { key, rules, adjust, letterTop }
  items = items.map((q) => overshoot(q, H, rules, about))
  const end = (q, n) => q[n] ?? H.ends,
    named = (v) => typeof v === 'string' && v[0] === '_'
  const rough = items.map((q) => ({
    ...q,
    s: named(end(q, 's')) ? 'flat' : end(q, 's'),
    e: named(end(q, 'e')) ? 'flat' : end(q, 'e'),
  }))
  let shapes = rough.map((q) => stroke(q, H, about))
  const wants = items.some((q) => named(end(q, 's')) || named(end(q, 'e'))),
    touching = wants || adjust || rules.some((r) => r.when.includes('joined'))
  if (!touching) return items.map((q, i) => ({ q, shape: shapes[i] }))
  const spines = items.map((q) => (q.fill || q.path ? undefined : spine(q.k, q.loop)))
  const joined = items.map((q, i) =>
    !spines[i] || q.loop
      ? []
      : [0, 1].map((tail) => {
          const { p } = tipOf(spines[i], tail)
          return shapes.some((s, j) => j !== i && !items[j].cut && contains(s, p))
        }),
  )
  if (adjust || rules.some((r) => r.when.includes('joined')))
    shapes = rough.map((q, i) => stroke(q, H, { ...about, joined: joined[i] }))
  const made = items.map((q, i) => ({ q, shape: shapes[i] }))
  items.forEach((q, i) => {
    if (!spines[i] || q.loop) return
    for (const [n, name] of ['s', 'e'].entries()) {
      const style = end(q, name)
      // A setting dresses free ends only. Asking for it on a stroke always works.
      if (!named(style) || (q[name] === undefined && joined[i][n])) continue
      const S = spines[i],
        { p, out } = tipOf(S, n),
        k = q.k[n ? q.k.length - 1 : 0],
        w = (k[2] ?? q.t ?? natural(S[n ? S.length - 1 : 0].g, H)) * (q.w ?? 1),
        across = abs(out[1]) > 0.35 ? w / abs(out[1]) : w
      for (const extra of seat(style, F, p, out, across, { outline, style: F.styleName }))
        made.push({
          q: extra,
          shape: stroke({ ...extra, s: extra.s ?? 'cut', e: extra.e ?? 'cut' }, { ...H, slant: 0 }, about),
        })
    }
  })
  return made
}
function merge(made, H) {
  const add = made.filter((m) => !m.q.cut).map((m) => m.shape),
    cut = made.filter((m) => m.q.cut).map((m) => m.shape)
  if (!add.length) throw Error('nothing to fill, every part is a cut')
  let s = weld(...add)
  if (cut.length) s = weld(ops.subtract(s, ops.union(...cut)))
  let done = tidy(s)
  if (H.corner || H.web) {
    const { edges, moved, specks } = done
    done = tidy(soften(done.shape, { out: H.corner, web: H.web }))
    done = {
      shape: done.shape,
      edges: done.edges + edges,
      moved: max(done.moved, moved),
      specks: done.specks + specks,
    }
  }
  // Rounding a corner can fold a tight spot. Merge once more rather than ship a loop.
  if (intersections(done.shape).length) done.shape = tidy(weld(done.shape)).shape
  if(made.some(m=>m.q.seam)) Object.assign(done,flowJoins(done.shape,made,H.thick,shape=>inspect("flow",glyph(1000,shape),{ops}).findings.filter(f=>f.severity!=="note").length))
  if(H.ends==='round' && H.slant)done.residuals=residuals(done.shape,made,H)
  return { ...done, clean: !intersections(done.shape).length }
}

// Shift welded boundaries along the joined normals. Carry each handle with
// its knot and preserve the original vertical alignment and overshoots.
function embolden(shape, amount) {
  const unit = ([x,y],[a,b]) => {
    const length = Math.hypot(a-x,b-y) || 1
    return [(a-x)/length,(b-y)/length]
  }
  const contours = pack(shape).map(edges => {
    const shifts = edges.map((edge,i) => {
      const previous = edges.at(i-1)
      const [x,y] = unit(previous.at(-2),previous.at(-1))
      const [u,v] = unit(edge[0],edge[1])
      const scale = amount / (2 * Math.max(.75, 1+x*u+y*v))
      return [(y+v)*scale,-(x+u)*scale*.65]
    })
    return edges.map((edge,i) => edge.map(([x,y],j) => {
      const [dx,dy] = shifts[(i + (j*2 >= edge.length ? 1 : 0)) % edges.length]
      if (edge.length===4 && (j===1 || j===2)) {
        const [a,b] = edge[j===1 ? 0 : 3]
        const [u,v] = shifts[i], [w,h] = shifts[(i+1)%edges.length]
        const cx=edge[3][0]-edge[0][0], cy=edge[3][1]-edge[0][1]
        const gain = ((w-u)*cx+(h-v)*cy)/(cx*cx+cy*cy || 1)
        return [x+dx+gain*(x-a),y+dy+gain*(y-b)]
      }
      return [x+dx,y+dy]
    }))
  })
  const {top,bottom} = unpack(contours).bounds
  const scale = (shape.bounds.top-shape.bounds.bottom)/(top-bottom)
  return contours.map(edges => edges.map(edge => edge.map(([x,y]) =>
    [x,shape.bounds.bottom+(y-bottom)*scale])))
}

const pack = (s) => s.contours.map((c) => c.edges)
const unpack = (cs) => {
  const s = cs.map((e) => Shape.from(e, true))
  return s[0].compound(...s.slice(1))
}

const fields = [
  'values',
  'name',
  'style',
  'only',
  'cache',
  'outlinesOnly',
  'adjust',
  'spacing',
  'policy',
  'opentype',
  'word',
  'spacer',
  'unspaced',
]
/** Build a typeface from notation text, a .letters file, or a folder of them. */
export function letters(source, options = {}) {
  return build(source, options)
}

/** Keep one previous generation for live editors. Each session owns its spacing cache. */
export function createLetterSession({penStep}={}) {
  if (penStep!==undefined && !(Number.isFinite(penStep)&&penStep>0)) throw Error('penStep must be finite and positive')
  let previous = new Map()
  const spacer = createSpacer()
  return (source, options = {}) => {
    const next = new Map()
    const L = build(source, { spacer, ...options }, { previous, next, penStep })
    previous = next
    return L
  }
}

function build(source, options, session) {
  for (const k of Object.keys(options))
    if (!fields.includes(k)) throw Error('letters: unknown option `' + k + '`' + hint(k, fields))
  if (typeof source !== 'string') throw Error('letters() takes notation text or a path')
  const input = read(source),
    F = parse(input.text,options.values,input.files),
    failures = drawingErrors(F),
    errors = [...F.errors],
    notes = []
  const stored = storedDesign(input.folder ? input.managed : input.text)
  if (stored && !F.foundation) F.foundation=stored
  const { style: styleName, only, adjust, unspaced } = options
  let H = { ...F.head },
    style
  if (styleName !== undefined) {
    style = F.styles.find((s) => s.name === styleName)
    if (!style)
      throw Error(
        'No style called `' +
          styleName +
          '`' +
          hint(
            styleName,
            F.styles.map((s) => s.name),
          ),
      )
    for (const k of ['slant', 'gap']) if (style[k] !== undefined) H[k] = style[k]
  }
  if (F.join?.sweep && H.slant !== F.head.slant) F.join=connectorSweep(F.join.sweep.text,H.slant)
  const inked = style
    ? {
        ...H,
        thick: style.thick ?? H.thick,
        thin: style.thin ?? (style.thick ? H.thin * (style.thick / H.thick) ** 0.7 : H.thin),
      }
    : H
  const name = options.name ?? input.name ?? foundationNames[F.foundation?.name] ?? 'Untitled',
    cache = store(options.cache === false ? undefined : (options.cache ?? input.folder)),
    drawn = new Map(),
    plans = new Map()
  const selected = only && new Set(only)
  const keys = [...new Set([...F.source.keys()].map((k) => k.split('/')[0] || '/'))].filter(
    (k) => !isPiece(k) && (!selected || selected.has(k)),
  )
  const { gap, space, mono, minimum, ...penOnly } = inked
  // Without optical rules these alignment lines only affect layout or
  // coordinates already captured in each expanded plan. A taller lowercase
  // should not discard untouched capitals from the previous generation.
  if (!F.rules.length && !F.join && !adjust) {
    for (const zone of ['x', 'cap', 'asc', 'desc']) delete penOnly[zone]
  }
  const shared = JSON.stringify([version(), penOnly, F.rules, F.join, style, adjust?.toString()])
  const slope = tan(rad(H.slant))
  const upright = { ...inked, slant:0 }
  const fixedKey = JSON.stringify([version(),'fixed', {...penOnly,slant:inked.curveFit ? inked.slant : 0}])
  const F2 = { ...F, head: inked, styleName }
  const memo = new Map(),
    dependencies = new Map()
  // Brush fitting happens during expansion, before the ordinary glyph cache.
  // Cache the fully substituted stroke, independent of placement and style.
  function renderBrush(text,read) {
    if (!/W\s*auto/.test(text) || options.cache===false) return brush(text,read)
    const id=digest(JSON.stringify([version(),'auto-brush',text]))
    const hit=cache.get(id)
    if(hit)return {...hit,path:unpack(hit.path)}
    const result=brush(text,read)
    cache.set(id,{...result,path:pack(result.path)})
    return result
  }
  const resolve = (key) => expand(key, F, { style: styleName, outline, memo, dependencies, renderBrush, outlinesOnly: options.outlinesOnly })
  const network = graph(dependencies)
  // Include standalone pieces even before a visible letter borrows them.
  for (const key of F.source.keys()) {
    if (isPiece(key) && !key.includes('/')) {
      try {
        resolve(key)
      } catch (error) {
        // Unused pieces still have to respect the drawing mode.
        if (error.message === outlineRequired) errors.push(key + ': ' + error.message)
      }
    }
  }
  let reused = 0
  function ink(key, from = key, high, destination = drawn) {
    try {
      const plan = { ...resolve(from) }
      if (key !== from) dependencies.set(key, new Map([[from, from]]))
      if (!plan.items.length) throw Error('is empty')
      plan.kinds = kindsOf(plan)
      if (F.join) place(plan, F.join, high)
      plan.items = restyle(plan.items, H, style)
      plans.set(key, plan)
      // A shear commutes with union and subtraction of fixed shapes. Weld
      // them upright once. Simplifying a tilted cubic can introduce extra
      // points at inflections, destroying otherwise identical master order.
      // Pen widths, webbing and corner radii need the actual writing angle.
      const budget = (key === '&' && inked.ampFair) || ([...(inked.fairKeys??'&S')].includes(key) && inked.fair)
      const fixed = !(inked.slant && inked.ends==='round') && !budget && !inked.corner && !inked.web && plan.items.every(q=>q.path || q.fill)
      const endings = [
          ...new Set(
            plan.items
              .flatMap((q) => (q.path || q.loop || q.fill ? [] : [q.s ?? H.ends, q.e ?? H.ends]))
              .filter((v) => v?.[0] === '_'),
          ),
        ].map((n) => {
          dependencies.get(key).set(n, n)
          // A terminal can itself borrow geometry. Hash all its inputs, even on warm builds.
          try {
            resolve(n)
          } catch {
            /* A joined end may never need the default terminal. */
          }
          return [n, ...network.inputs(n)].map((k) => [
            k,
            (styleName && F.source.get(k + '/' + styleName)) ?? F.source.get(k),
          ])
        }),
        plain = plan.items.map((q) => (q.path ? { ...q, path: q.path.d } : q)),
        id = digest((fixed?fixedKey:shared) + JSON.stringify([key, plain, endings]))
      const old = session?.previous.get(key)
      // Never read or write transient preview ink in the shared geometry cache.
      const interactive = session?.penStep && inked.penFair && !budget && !adjust && ['&','S'].includes(key)
      const same = old?.id === id
      let frame = same ? old.frame : undefined
      let got = !adjust && (interactive ? same && !frame?.moving && old.got : same ? old.got : cache.get(id))
      if (got) {
        if (destination === drawn) reused++
      } else {
        const pen = fixed ? upright : inked
        let made = strokes(key, F2, pen, plan, adjust)
        let merged = merge(made, pen), penReport
        if (!fixed && pen.wobble !== 'off' && !pen.penFair && !budget && !F.join && !adjust &&
            !F.rules.length && !style && !endings.length && !pen.corner && !pen.web &&
            !made.some(({q})=>q.cut || q.seam==='flow' || q.seam==='corner')) {
          merged = correctWobble(key,made,merged,slope,moves=>{
            const items=applyMoves(plan.items,moves)
            const trial=strokes(key,F2,pen,{...plan,items},adjust)
            return {made:trial,merged:merge(trial,pen)}
          })
        }
        if (pen.penFair && ['&','S'].includes(key) && !adjust && !F.rules.length &&
          made.length===plan.items.length && !made.some(({q})=>[q.s,q.e,pen.ends].some(s=>s?.[0]==='_'))) {
          const render=q=>stroke(q,pen,{key}), weld=m=>merge(m,pen)
          const target=frame?.target ?? quickPen(key,made,merged,pen.penFair,render,weld)
          const trial=interactive ? penFrame(key,made,merged,target,old?.frame?.config===shared?old.frame.state:undefined,session.penStep,render,weld) : target
          if(interactive)frame={config:shared,target,state:trial.state,moving:trial.penReport?.transition==='moving'}
          made=trial.made
          merged=trial.merged
          penReport=trial.penReport
        }
        if (!hasDrawing(F.source,key) && pen.curveFit && pen.curveFit !== 'off' && !budget && !merged.flow && !pen.penFair && !adjust &&
            (!pen.fairKeys || pen.fairKeys.includes(key.split('.')[0])))
          merged.shape = fitCurves(merged.shape, pen.curveFit, key, fixed ? slope : 0)
        const { shape, ...done } = budget ? fairGlyph(merged, made, {...pen,ampFair:budget},key) : merged
        if(merged.flow) { done.flow=merged.flow; validateFlow(shape,done.flow) }
        if(penReport)done.penReport=penReport
        got = { contours: pen.embolden && shape.contours.length ? embolden(shape,pen.embolden) : pack(shape), done }
        if (!adjust && !interactive) cache.set(id, got)
      }
      if (!adjust) session?.next.set(key, { id, got, frame })
      if(got.done.wobble?.moves.length) plan.items=applyMoves(plan.items,got.done.wobble.moves)
      const shape=unpack(got.contours)
      const lean=fixed && slope
      const layoutKey = frame?.moving ? id + digest(JSON.stringify(frame.state.offsets)) : lean ? id + '@' + slope : id
      destination.set(key, { shape: lean?shape.transform([1,0,slope,1,0,0]):shape, ...plan, done: got.done, id:layoutKey })
      return true
    } catch (e) {
      if (destination === drawn) failures.add(key, e)
    }
  }
  for (const key of keys) ink(key)
  failures.report(errors)
  // ---- joined scripts
  const script = F.join,
    joins = new Map(),
    alternates = new Map()
  if (script) {
    for (const [key, { kinds }] of drawn)
      if (kinds.size) joins.set(key, { in: kinds.has('in') && 'low', out: exitOf(kinds) })
    // A letter that leaves high needs the next one to begin high. The same drawing
    // starts at the high join, unless a letter.high was drawn by hand.
    if ([...joins.values()].some((j) => j.out === 'high'))
      for (const [key, j] of [...joins]) {
        if (pairParts(key)) {
          const id = key + '_high'
          if (drawn.has(id)) {
            joins.set(id, { in: 'high', out: j.out })
            alternates.set(key, id)
          }
          continue
        }
        if (!j.in || (key.includes('.') && !key.endsWith('.next'))) continue
        const id = key.endsWith('.next') ? key.slice(0,-5)+'.raised' : key + '.high'
        if (drawn.has(id)) joins.set(id, { in: 'high', out: j.out })
        else if (!ink(id, key, true)) continue
        else joins.set(id, { in: 'high', out: j.out })
        alternates.set(key, id)
      }
  }
  // ---- a family in the author's own order
  const raw = family(name, {})
  // A word proof needs the same reference walls as the whole face. Measure
  // at most four extra outlines without adding them to the proof, review,
  // pair matrix or export. An unfinished reference can be skipped.
  const spacing = options.spacing ?? {},
    fit = (spacing.mode ?? 'fit') === 'fit',
    lowercase = [spacing.lower ?? 'n', spacing.round ?? 'o'],
    uppercase = [spacing.highest ?? 'H', spacing.capital ?? 'O'],
    controls = new Set([...lowercase, ...uppercase]),
    extra = new Map()
  if (selected && drawn.size && !unspaced && !mono && !script && !adjust && fit && !spacing.models?.length)
    for (const k of controls) if (!selected.has(k) && F.source.has(k)) ink(k, k, false, extra)
  const models = extra.size ? family(name, {}) : null
  for (const [key, d] of models ? [...drawn, ...extra] : drawn) {
    const b = d.shape.bounds
    let left, advance
    if (mono) {
      const w = b.right - b.left
      if (w > mono - 8) errors.push(key + ': ' + Math.round(w) + ' units of ink don’t fit a cell of ' + mono)
      advance = mono
      left = d.adv === undefined && H.cell !== 'authored' ? Math.round((mono - w) / 2 - b.left) : 0
    } else if (joins.has(key)) {
      left = 0
      advance = d.adv ?? Math.round(b.right)
    } else {
      // Measured along the slant, so a lean never looks like extra room.
      const up = slope ? d.shape.transform([1, 0, -slope, 1, (slope * H.x) / 2, 0]).bounds : b,
        [l, r] = F.sides[key] ?? [gap / 2, gap / 2]
      left = l - up.left
      advance = max(1, Math.round(up.right - up.left + l + r))
    }
    const anchors = Object.fromEntries(
      Object.entries(d.anchors).map(([n, [x, y]]) => [n, [x + slope * y + left, y]]),
    )
    const j = joins.get(key)
    if (j) {
      const spot = (level) => (level === 'high' ? script.high.y : script.y)
      if (j.in) anchors.entry = [slope * spot(j.in), spot(j.in)]
      if (j.out) anchors.exit = [advance + slope * spot(j.out), spot(j.out)]
    }
    const previous = session?.previous.get(key)
    const layoutId = JSON.stringify([d.id, advance, left, anchors])
    let g =
      !adjust && previous?.layoutId === layoutId
        ? previous.g
        : Object.entries(anchors).reduce(
            (g, [n, p]) => g.anchor(n, ...p),
            glyph(advance, d.shape.translate(left, 0)),
          )
    // Check the final sheared and welded shape in its actual bearing frame.
    if (slope && hasDrawing(F.source, key) && g !== previous?.g) {
      if (d.done.clean) stitched.add(g.layers[0])
      const result = repairGlyph(key, g, { link: true, smooth: true })
      if (result.record?.accepted) g = result.glyph
    }
    if (session?.next.has(key)) Object.assign(session.next.get(key), { layoutId, g })
    d.left = left
    if (!extra.has(key)) raw.glyph(key, () => g)
    if (models && controls.has(key)) models.glyph(key, () => g)
  }
  if (!raw.keys.includes(' ')) raw.glyph(' ', () => glyph(mono ?? space ?? Math.round(0.47 * H.x)))
  let font = raw,
    fitted
  const targets = {}
  const visible = [...drawn.keys()]
  const free = visible.filter((k) => !joins.has(k))
  const adjustments = []
  for (const [pair, delta] of F.kern) {
    const [a,b] = [...pair]
    if (selected && (!selected.has(a) || !selected.has(b))) continue
    if (mono || joins.has(a) || joins.has(b)) errors.push('kern '+pair+' needs two freely spaced letters')
    else if (!drawn.has(a) || !drawn.has(b)) errors.push('Unknown kern pair '+pair)
    else adjustments.push([a,b,delta])
  }
  if (free.length && !unspaced && !mono) {
    // The spacing engine takes its rhythm from n, o, H and O. Until they are
    // drawn, the gap setting stands in for them.
    const has = (list) => list.some((k) => (drawn.has(k) || extra.has(k)) && !joins.has(k))
    if (!has(lowercase)) targets.ll = gap
    if (!has(uppercase)) targets.CC = gap
    if (!has(lowercase) || !has(uppercase)) targets.Cl = targets.lC = gap
    const settings = {
      mode: 'fit',
      // Side bearings depend on the glyph inventory. Keep even the small
      // residuals so the final ink positions do not depend on it.
      ...(fit && { deadband: 0, isUpper: (k) => /^[\p{Lu}\p{Nd}]$/u.test(k) }),
      minimum: settingsMinimum(minimum, gap),
      xHeight: H.x,
      capHeight: H.cap,
      slant: slope,
      // Advances above already use upright bounds in the writing frame.
      bearingFrame: 'writing',
      targets,
      maxTripleAdjustment: 300,
      triples: free.length <= 200,
      setWordSpace: !script,
      ...(script && { only: (k) => !joins.has(k) }),
      ...(space && { wordSpace: space }),
      ...(H.stemGap && {stemGap:{gap:H.stemGap,weight:H.thick}}),
      ...options.spacing,
      fixedSides: [...(spacing.fixedSides ?? []), ...Object.keys(F.sides).filter(k=>!controls.has(k) || hasDrawing(F.source,k))],
      adjustments: [...(spacing.adjustments ?? []), ...adjustments],
    }
    try {
      if (models) {
        const measured = analyze(models, settings).targets
        for (const [group, target] of Object.entries(measured)) if (!(group in targets)) targets[group] = target
        settings.targets = { ...targets, ...spacing.targets }
      }
      fitted = (options.spacer ?? createSpacer())(raw, settings)
    } catch (e) {
      // A word space too small for the kerning is a setting to fix, not a reason to stop.
      errors.push('spacing: ' + e.message)
      const { wordSpace, ...rest } = settings
      fitted = createSpacer()(raw, { ...rest, adjustments: [], minimum: 0.01, maxTripleAdjustment: 1e4 })
    }
    font = fitted.font
  }
  if (script) font = guardJoins(font, joins, settingsMinimum(minimum, gap), !unspaced && !mono, F.join?.capGap)
  // A verified single outline needs no second merge. Another pass only adds slivers.
  for (const [key, { done }] of drawn) if (done.clean) stitched.add(font.get(key).layers[0])
  for (const [key, { done }] of drawn) if (done.edges || done.specks) notes.push({ key, ...done })
  const counterGoals=counterTargets(F,plans)
  const countersFor=(key,glyph)=>counterReport(glyph,counterGoals.get(key),H.x)
  const residualIssues = new Map([...drawn].filter(([,g])=>g.done.residuals?.length).map(([key,g])=>[key,g.done.residuals]))
  const anatomyFor=(key,glyph)=>[
    ...motifChecks(key,glyph,H,()=>drawn.has(key)?strokes(key,F2,inked,plans.get(key),adjust):[]),
    ...(residualIssues.get(key)??[]).map(q=>({...q,at:[q.at[0]+glyph.bounds.left-drawn.get(key).shape.bounds.left,q.at[1]]}))
  ]
  const brushKeys=new Set([...plans].filter(([,plan])=>plan.items.some(q=>q.brushReport?.warnings.length)).map(([key])=>key))
  const brushIssues=(key,g=font.get(key))=>{
    if(!brushKeys.has(key)||!drawn.has(key))return []
    const dx=g.bounds.left-drawn.get(key).shape.bounds.left
    return strokes(key,F2,inked,plans.get(key),adjust).flatMap(({q})=>
      (q.brushReport?.warnings??[]).map(w=>({...w,key,scope:'glyph',contour:0,severity:'warning',at:[w.at[0]+dx,w.at[1]]})))
  }
  const brushRule=({keys,get,check})=>{
    for(const key of keys)if(brushKeys.has(key))for(const w of brushIssues(key,get(key).glyph))
      check(key,w.rule,0,[1,1],{severity:'warning',at:w.at,detail:w.detail})
  }
  const counterRule=({keys,get,check})=>{
    for(const key of keys){
      if(!residualIssues.has(key) && !counterGoals.has(key) && !(H.motif && (key==='H'||key==='n')))continue
      const glyph=get(key).glyph
      const issues=counterGoals.has(key)?countersFor(key,glyph).findings:[]
      for(const issue of [...issues,...anatomyFor(key,glyph)])
        check(key,issue.rule,0,[1,1],{severity:'error',at:issue.at,detail:issue.detail})
    }
  }
  const policy = {
    strict: true,
    required: visible,
    ...(script
      ? {
          separated: (a, b) => !(joins.get(a)?.out && joins.get(b)?.in),
          connections: () => connections(joins, script, slope),
        }
      : { separated: true }),
    ...(F.intents.length && {
      intended: F.intents.map((q) => ({ ...q, keys: q.keys === '*' ? visible : q.keys })),
    }),
    ...options.policy,
    rules: [looseInk,...(brushKeys.size?[brushRule]:[]),...(residualIssues.size||counterGoals.size||H.motif?[counterRule]:[]), ...(options.policy?.rules ?? [])],
  }
  const opentype = {
    metadata: {
      family: name,
      ...(styleName && { style: styleName }),
      ...(style?.weight && { weight: style.weight }),
      ...(H.slant && { italicAngle: -H.slant }),
      ...(mono && { fixedPitch: mono }),
      capHeight: Math.round(H.cap),
      xHeight: Math.round(H.x),
    },
    ...scriptFeatures(joins, alternates, font),
    ...options.opentype,
  }
  // ---- where did that come from?
  const made = new Map()
  /** The piece nearest a point of a letter, by the name it was first drawn under. */
  function origin(key, point, local = false) {
    const d = drawn.get(key)
    if (!d) return
    if (!made.has(key)) made.set(key, strokes(key, F2, inked, plans.get(key), adjust))
    const shift = font.get(key).bounds.left - d.shape.bounds.left,
      p = local ? point : [point[0] - shift, point[1]]
    let best,
      score = Infinity
    for (const { q, shape } of made.get(key))
      for (const c of shape.contours)
        for (const e of c.edges)
          for (let t = 0; t <= 8; t++) {
            const v = distance(along(e, t / 8), p)
            if (v < score - 0.01) {
              score = v
              best = q
            }
          }
    return (
      best && {
        at: slope ? [p[0] - slope * p[1], p[1]] : p,
        part: best.name,
        from: best.from ?? key + '.' + best.name,
        linked: !!best.from && !best.from.startsWith(key + '.'),
      }
    )
  }
  return {
    name,
    font,
    raw,
    policy,
    opentype,
    word: options.word ?? visible.slice(0, 12).join(''),
    errors,
    diagnostics: F.diagnostics,
    notes,
    settings: H,
    brushIssues,
    motifIssues:anatomyFor,
    // Latin expansion and subsets reuse these methods on a new font.
    counters(key, glyph = (this?.font ?? font).get(key)) { return countersFor(key, glyph) },
    relatedParts(){
      return related(this.keys.filter(k=>drawn.has(k)).map(k=>[k,this.layers(k)]),outline)
    },
    discoverReuse(){
      return discover(this.keys.filter(k=>drawn.has(k)).map(k=>[k,this.layers(k)]),outline)
    },
    stemRhythm(text, tolerance) { return stemRhythm(this?.font ?? font, text, H.x, H.thick, tolerance) },
    joinJumps(key){const g=drawn.get(key);return g && joinJumps(g.shape)},
    // Advisory only. Measure authored paths after placement, before merging
    // crossings or applying any final outline corrections.
    penWobbles(key) {
      if (!drawn.has(key)) return []
      if (!made.has(key)) made.set(key, strokes(key, F2, inked, plans.get(key), adjust))
      return made.get(key).flatMap(({ q, shape }) => {
        if (!q.brushEdges && (q.fill || q.path || q.loop || q.oval !== undefined || q.k.length < 3)) return []
        return penWobbles(q.brushEdges ? brushSpine(q.brushEdges) : spine(q.k), shape).map(hit => ({
          ...hit, from: q.from ?? key + '.' + q.name
        }))
      })
    },
    measureFairness(key) {
      const g = drawn.get(key)
      return g && evaluateFairness(g.shape)
    },
    residuals: Object.fromEntries(residualIssues),
    flowReports: Object.fromEntries([...drawn].filter(([,g])=>g.done.flow).map(([key,g])=>[key,g.done.flow])),
    wobbleReports: Object.fromEntries([...drawn].filter(([,g])=>g.done.wobble).map(([key,g])=>[key,g.done.wobble])),
    penReports: Object.fromEntries([...drawn].filter(([,g])=>g.done.penReport).map(([key,g])=>[key,g.done.penReport])),
    fairReports: Object.fromEntries([...drawn].filter(([,g])=>g.done.ampReport).map(([key,g])=>[key,g.done.ampReport])),
    ...(drawn.get('&')?.done.ampReport && { ampReport: drawn.get('&').done.ampReport }),
    values: F.values,
    source: F,
    keys: visible.filter((k) => ![...alternates.values()].includes(k) || F.source.has(k)),
    joins,
    alternates,
    clean: new Set([...drawn].filter(([, d]) => d.done.clean).map(([k]) => k)),
    /** Glyph keys for a line of text, with joined alternates where they apply. */
    shape: scriptShaper(joins, alternates, font),
    styles: F.styles.map((s) => s.name),
    missing: (list) => [...list].filter((k) => !drawn.has(k)),
    affected: (keys) => network.users(keys),
    catalog: () => catalog(F, resolve, network, styleName),
    fields: (id)=>partFields(id,F,{style:styleName,outline}),
    // Include placed landmark connectors alongside explicit brush trajectories.
    // Report source paths before union, shifted into glyph coordinates.
    trajectories(key) {
      const plan=need(plans,key)
      const dx=font.get(key).bounds.left-need(drawn,key).shape.bounds.left
      const point=([x,y])=>[x+dx,y]
      return strokes(key,F2,inked,plan,adjust).map(({q,shape})=>{
        const base={name:q.from??key+'.'+q.name}
        if(q.brushEdges)return {...base,kind:q.brushReport?'auto':'manual',edges:q.brushEdges.map(e=>e.map(point))}
        if(q.path||q.fill||q.oval!==undefined)return {...base,kind:'outline',path:shape.translate(dx,0).d}
        return {...base,kind:'landmark',points:spine(q.k,q.loop).map(v=>point(v.p))}
      })
    },
    layers(key) {
      return strokes(key, F2, inked, need(plans, key), adjust).map(({ q, shape }) => ({
        name: q.name,
        from: q.from,
        cut: !!q.cut,
        path: shape.d,
        ...(q.brushEdges && {brushEdges:q.brushEdges}),
        ...(q.brushReport && {brushReport:q.brushReport}),
        bounds: shape.bounds,
      }))
    },
    links: () =>
      links(
        F,
        visible.filter((k) => F.source.has(k)),
        styleName,
        resolve,
        network,
      ),
    // Return authored, still-linked source, including each dependency once.
    // This is the small working set an editor needs to change a word.
    extract(keys) {
      if (typeof keys==='string' && !F.source.has(keys)) {
        const edit=editOf('replace '+keys+':')
        if(edit)return 'replace '+keys+': '+authoredPart(F.source,edit)+'\n'
      }
      const selected=new Set(typeof keys==='string' && F.source.has(keys)?[keys]:keys)
      if(!selected.size)throw Error('Choose at least one drawing or piece')
      for(const k of selected){
        const plan=resolve(k)
        for(const dep of network.inputs(k))selected.add(dep)
        for(const q of plan.items){
          if(q.path||q.fill||q.loop)continue
          for(const name of [q.s??H.ends,q.e??H.ends])
            if(typeof name==='string' && name.startsWith('_') && F.source.has(name)) selected.add(name)
        }
      }
      const lines=[]
      for(const [name,body] of F.source){
        const key=name.replace(/(.)\/[A-Za-z]\w*$/su,'$1')
        if(selected.has(key) && (name===key || (styleName && name===key+'/'+styleName)))
          lines.push((/^\s/.test(name)?'U+'+name.codePointAt(0).toString(16).padStart(4,'0')+name.slice(1):name)+': '+body)
      }
      const preamble = F.preamble.filter(line => {
        const pair=line.match(/^kern\s+(\S{2})\s/u)?.[1]
        return !pair || [...pair].every(k=>selected.has(k))
      })
      return [...drawingHeader({preamble,inputs:F.inputs},lines),...lines].join('\n')+'\n'
    },
    write(key) {
      const plan = need(plans, key)
      const layout = plan.ports ? 'adv=' + plan.adv + '; ports ' + plan.ports + '; ' : ''
      return key + ': ' + layout + write(plan.items)
    },
    outline: (key) => key + ': outline=path ' + need(drawn, key).shape.d,
    origin,
    review: () => designReview(reviewer({ ...policy, ops })(font), F, H, font),
    spacing: fitted?.report,
    spacingTargets: targets,
    explain: fitted?.explain,
    report: { drawn: drawn.size, reused },
  }
}
const need = (map, key) => {
  const v = map.get(key)
  if (!v) throw Error('No letter ' + key)
  return v
}
function looseInk({ keys, get, check }) {
  for (const key of keys) {
    const { glyph } = get(key)
    for (const { at, size } of strays(glyph))
      check(key, 'stray_piece', size, [12, 1e5], { severity: 'warning', at, detail: strayDetail })
    for (const { at } of pinches(glyph))
      check(key, 'pinched_point', 0, [1, 1e5], { severity: 'warning', at, detail: pinchDetail })
  }
}
const settingsMinimum = (minimum, gap) => minimum ?? Math.round(max(8, min(24, gap * 0.4)))
// ---- joined scripts ---------------------------------------------------------------
const kindsOf = (plan) => new Set(plan.ports
  ? (plan.ports === 'both' ? ['in','out'] : plan.ports === 'both.high' ? ['in','out.high'] : [plan.ports])
  : plan.items.flatMap((q) => q.k.flatMap((k) => k[3]?.join ?? [])))
const exitOf = (kinds) => (kinds.has('out.high') ? 'high' : kinds.has('out') && 'low')
// Joined letters start at x=0 and end at their advance, on one shared height and
// heading. Both strokes run a hair past the seam, so no gap can open in it.
const LAP = 1.5
function place(plan, join, high) {
  if (!plan.kinds.size || plan.ports) return
  if (exitOf(plan.kinds) && plan.adv === undefined)
    throw Error('a letter with `out` needs its width, for example adv=420')
  if (plan.kinds.has('out.high') && !join.high) throw Error('`out.high` needs high= on the join line')
  plan.items = plan.items.map((q) => ({
    ...q,
    // The two halves of a join are cut square, whatever the other ends look like.
    ...(q.k[0]?.[3]?.join && { s: 'cut' }),
    ...(q.k.at(-1)?.[3]?.join && { e: 'cut' }),
    k: q.k.map((k) => {
      const kind = k[3]?.join
      if (!kind) return k
      const spot = kind === 'out.high' || (kind === 'in' && high) ? join.high : join,
        way = kind === 'in' ? -LAP : LAP
      return [
        (kind === 'in' ? 0 : plan.adv) + way * cos(rad(spot.d)),
        spot.y + way * sin(rad(spot.d)),
        spot.w ?? join.w,
        { d: spot.d },
      ]
    }),
  }))
}
function connections(joins, join, slope) {
  const of = (side, level) => [...joins].filter(([, j]) => j[side] === level).map(([k]) => k)
  return ['low', 'high'].flatMap((level) => {
    const left = of('out', level),
      right = of('in', level)
    if (!left.length || !right.length) return []
    const { d } = level === 'high' ? join.high : join,
      direction = [cos(rad(d)) + slope * sin(rad(d)), sin(rad(d))],
      // Weight is measured across the stroke after the lean.
      width = join.w
    return [{ left, right, geometry: { direction, width, tolerance: max(0.6, width * 0.06), distance: 2 } }]
  })
}
function scriptFeatures(joins, alternates, font) {
  const pairs = scriptPairs(joins, font)
  const rlig = [...pairs].map(([word,to]) => ({ from: [...word], to }))
  const before = [...joins].filter(([, j]) => j.out === 'high').map(([k]) => k)
  const after = [...joins].filter(([k, j]) => j.in && ([...k].length === 1 || pairParts(k))).map(([k]) => k)
  const calt = []
  for (const from of after) {
    const next = from + '.next'
    if (joins.has(next)) {
      if (before.length && alternates.has(next)) calt.push({ before: [before], from, after: [after], to: alternates.get(next) })
      calt.push({ from, after: [after], to: next })
    }
    if (before.length && alternates.has(from)) calt.push({ before: [before], from, to: alternates.get(from) })
  }
  return rlig.length || calt.length ? { features: { ...(rlig.length && { rlig }), ...(calt.length && { calt }) } } : {}
}
// Letters that don't join still need clear air beside the ones that do.
function guardJoins(font, joins, minimum, fit, capGap = 0) {
  const safe = diskClearance(minimum),
    keys = font.keys.filter((k) => font.get(k).layers.length)
  for (const a of keys)
    for (const b of keys) {
      if (!joins.has(a) && !joins.has(b)) continue
      if (joins.get(a)?.out && joins.get(b)?.in) continue
      const need = Math.ceil(safe(font.get(a), font.get(b))?.required ?? 0)
      if (need > 0) font.kern(a, b, need)
    }
  if (!fit) return font

  // Measure facing edges in the slanted drawing. Two long parallel strokes
  // need more air than a swash touching the same clearance at just one tip.
  const step = 8
  const entries = keys.filter(k => joins.get(k)?.in)
  const profiles = new Map(entries.filter(k => joins.get(k).in === 'low' && /^\p{Ll}/u.test(k))
    .map(k => [k, coverage(font.get(k).layers, step)]))
  for (const a of keys) {
    if (joins.has(a) || !/^\p{Lu}$/u.test(a)) continue
    const cap = font.get(a)
    const edge = coverage(cap.layers, step)
    // A swash can reach over a narrow first letter into the next ascender.
    // Reserve room for the following entry without moving the join itself.
    const room = { low: -Infinity, high: -Infinity }
    for (const k of entries) {
      const level = joins.get(k).in
      const need = safe(cap, font.get(k))?.required
      if (need !== undefined) room[level] = max(room[level], need)
    }
    for (const [b, profile] of profiles) {
      const first = font.get(b)
      const need = safe(cap, first)?.required
      if (need === undefined || need >= 0) continue
      let close = 0
      for (const [y, row] of profile) {
        const opposite = edge.get(y)
        if (opposite && cap.advance + need + row.l - opposite.r < 5 * minimum) close += step
      }
      const extra = Math.round(min(2.5 * minimum, close / 8))
      const { out } = joins.get(b)
      const overhang = out ? room[out] - Math.floor(first.advance) : -Infinity
      const amount = min(0, max(need + max(0, extra + capGap), overhang))
      if (amount) font.kern(a, b, amount)
    }
  }
  return font
}
/** Names for accents drawn by hand. Centre each on x=0, resting on y=0 or hanging from it. */
const marks = {
  _grave: '\u0300',
  _acute: '\u0301',
  _hat: '\u0302',
  _tilde: '\u0303',
  _macron: '\u0304',
  _breve: '\u0306',
  _dotabove: '\u0307',
  _dots: '\u0308',
  _ring: '\u030a',
  _doubleacute: '\u030b',
  _caron: '\u030c',
  _cedilla: '\u0327',
  _ogonek: '\u0328',
}
const derived = { ı: 'i', Ø: 'O', ø: 'o', Ł: 'L', ł: 'l', $: 'S', '¢': 'c', '¥': 'Y', '€': 'C', µ: 'u' }
// Find ink for a tail to grow from. Look just above the lowest line of the letter
// and slide the tail under the nearest stroke, the last one for an ogonek.
function tail(g, sign, H, slope, attach) {
  const up = g.layers.map((s) => s.transform([1, 0, -slope, 1, 0, 0])),
    outline = ops.union(...up),
    { bottom, left, right } = outline.bounds,
    ink = section(outline, [left - 10, bottom + max(6, attach)]).ink.map(([a, b]) => [
      a + left - 10,
      b + left - 10,
    ])
  if (!ink.length) return { overlap: attach }
  const middle = (left + right) / 2,
    last = sign === '\u0328'
  const aim = last ? left + (right - left) * 0.7 : middle,
    [a, b] = last ? ink.at(-1) : ink.reduce((p, q) => (off(q, middle) < off(p, middle) ? q : p)),
    room = min((b - a) / 2, 12),
    x = last ? b - min((b - a) / 2, H.thick * 0.45) : max(a + room, min(b - room, aim))
  return { overlap: attach, shift: x - aim }
}
const off = ([a, b], x) => max(a - x, x - b, 0)

/** Finish drawn letters as an installable western font of 271 characters. Your 72
 *  letters and figures stay as drawn. Accents and signs take their weight from the
 *  settings, and any of them can be drawn by hand instead. */
export const latin = (source, options) => complete(source, options)
// With a list of characters, only those are made, from whatever is drawn so far.
function complete(source, options = {}, asked) {
  const L = typeof source === 'string' ? letters(source, options) : source
  const { settings: H, raw, joins, source: F } = L,
    errors = [...L.errors],
    missing = asked ? [] : L.missing(bases)
  if (missing.length)
    errors.push(
      'latin: still to draw ' +
        missing.join(' ') +
        '. The other ' +
        (western.length - bases.length) +
        ' characters are made from yours',
    )
  if (errors.length) return { ...L, errors }
  const slope = tan(rad(H.slant)),
    attach = H.attach ?? Math.round(max(6, min(16, H.thin * 0.35))),
    theme = latinTheme(H),
    custom = {}
  for (const [name, sign] of Object.entries(marks))
    if (F.source.has(name)) custom[sign] = piece(name, F, { ...H, slant: 0 })
  const high = [...L.alternates.values()],
    core = family(L.name, {}),
    overrides = {},
    supplements = {},
    placement = {}
  for (const k of raw.keys) {
    if (blanks.includes(k) || high.includes(k)) continue
    const g = raw.get(k)
    if (bases.includes(k)) core.glyph(k, () => g)
    else if (western.includes(k)) overrides[k] = g
    else supplements[k] = g
  }
  let markKit
  const where = (k, g) => {
    const [, sign] = accents.get(k),
      below = sign === '\u0327' || sign === '\u0328',
      anchor = below ? 'bottom' : 'top',
      own = custom[sign] && { custom: custom[sign] }
    if (g.anchors[anchor]) return { ...own, anchor }
    if (!below || !(attach > 0)) return { ...own }
    const position = tail(g, sign, H, slope, attach)
    if (own || sign !== '\u0328' || position.shift === undefined) return { ...own, ...position }
    // A curved base may meet an ogonek at a kink. Try nearby placements
    // in the writing frame, keeping the mark joined to the same body.
    markKit ??= vocabulary(theme)
    // Inspect the same welded outline that settle() delivers. Trimming a
    // tiny triangle at the join can move the entire outer rail of a stem.
    const check = (where) => {
      const decorated = decorate(k, g, markKit, where)
      const { shape } = tidy(weld(...decorated.layers))
      return inspect(k, glyph(g.advance, shape), { ops })
    }
    const first = check(position)
    const placementIssues = ['tangent_break', 'apex_hook', 'edge_spur', 'pinched_point']
    if (!first.findings.some((f) => placementIssues.includes(f.rule))) return position
    const base = inspect(k, g, { ops })
    for (const raise of [0, 3, 6, 9]) {
      for (const delta of [0, -2, 2, -4, 4, -6, 6, -8, 8, -12, 12, -16, 16]) {
        if (!raise && !delta) continue
        const next = { ...position, raise, shift: position.shift + delta }
        const trial = check(next)
        if (
          trial.bodies === base.bodies &&
          trial.counters === base.counters &&
          !trial.findings.some((f) => f.severity !== 'note')
        ) return next
      }
    }
    return position
  }
  for (const [k, [b]] of accents) if (!overrides[k] && raw.keys.includes(b)) placement[k] = where(k, raw.get(b))
  const targets = L.spacingTargets,
    minimum = settingsMinimum(H.minimum, H.gap),
    policy = { strict: true, ...L.policy }
  const makes = asked && makeable()
  // A quirk you meant on a letter is meant on everything built from it.
  if (policy.intended)
    policy.intended = policy.intended.map((q) => {
      const keys = new Set(q.keys)
      for (const [k, [b]] of accents) if (keys.has(b)) keys.add(k)
      for (const [k, b] of Object.entries(derived)) if (keys.has(b)) keys.add(k)
      return { ...q, keys: [...keys] }
    })
  delete policy.required
  delete policy.separated
  delete policy.connections
  try {
    Object.assign(overrides, clearSigns(core, theme, overrides, H.mono))
    if (joins.size || asked) return joined(makes ?? western)
    const R = completeLatin(core, theme, {
      overrides,
      supplements,
      placement,
      allowance: 300,
      policy,
      ...(H.mono
        ? { fixedPitch: H.mono, spacing: { minimum: min(8, minimum) } }
        : { spacing: { minimum, targets, deadband: 0, bearingFrame: 'writing',
            fixedSides: Object.keys(F.sides).filter(k => hasDrawing(F.source, k)) } }),
    })
    settle(R.font, L.clean)
    return {
      ...L,
      font: R.font,
      shape: scriptShaper(joins, L.alternates, R.font),
      policy: { ...R.policy, strict: true },
      report: { ...L.report, ...R.report },
      review: () => designReview(R.review(), L.source, L.settings, R.font),
      errors,
    }
  } catch (e) {
    return { ...L, errors: [...errors, 'latin: ' + e.message] }
  }

  // A script keeps its own joins. Accents ride on the joined letters, and the
  // spacing engine places everything that stands alone.
  function joined(list) {
    const kit = vocabulary(theme),
      face = family(L.name, {}),
      all = new Map(joins),
      drawn = signs(core, kit, overrides, true),
      partner = new Map(L.alternates)
    // OpenType names are ASCII even for contextual forms of accented letters.
    const glyphs = { ...L.opentype.glyphs }
    const add = (k, g) => {
      if (/^[^\x00-\x7f]\./u.test(k)) {
        const hex = k.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')
        glyphs[k] ??= { name: 'uni' + hex + k.slice(1) }
      }
      face.glyph(k, () => g)
    }
    // A made sign is fitted to a fixed cell. A drawn one already fills it.
    const set = (k) => (H.mono ? cell(drawn.get(k), H.mono, min(8, minimum), kit) : drawn.get(k))
    for (const k of list) {
      if (blanks.includes(k)) add(k, glyph(H.mono ?? theme.word))
      else if (!accents.has(k) || overrides[k])
        add(k, k === 'ı' ? drawn.get(k) : raw.keys.includes(k) ? raw.get(k) : set(k))
    }
    if (joins.has('i')) all.set('ı', joins.get('i'))
    const raisedI = L.alternates.get('i')
    if (raisedI && list.includes('ı') && !overrides['ı']) {
      add('ı.high', undot(raw.get(raisedI)))
      all.set('ı.high', joins.get(raisedI))
      partner.set('ı', 'ı.high')
    }
    for (const id of high) add(id, raw.get(id))
    for (const [k, [b]] of accents) {
      if (overrides[k] || !list.includes(k)) continue
      const j = joins.get(b),
        base = b === 'i' ? drawn.get('ı') : raw.get(b)
      add(k, decorate(k, base, kit, placement[k]))
      if (j) all.set(k, j)
      const next = b + '.next'
      if (joins.has(next)) {
        const raised = L.alternates.get(next)
        for (const [suffix, source] of [['.next', next], ['.raised', raised]]) {
          if (!source) continue
          const g = raw.get(source)
          add(k + suffix, decorate(k, g, kit, where(k, g)))
          all.set(k + suffix, joins.get(source))
        }
        if (raised) partner.set(k + '.next', k + '.raised')
      }
      const alt = L.alternates.get(b)
      if (alt) {
        const id = k + '.high'
        add(id, decorate(k, b === 'i' ? undot(raw.get(alt)) : raw.get(alt), kit, where(k, raw.get(alt))))
        all.set(id, joins.get(alt))
        partner.set(k, id)
      }
    }
    for (const k of Object.keys(supplements)) add(k, supplements[k])
    const alone = face.keys.filter((k) => !all.has(k) && !blanks.includes(k)),
      fitted = H.mono
        ? { font: face }
        : createSpacer()(face, {
            mode: 'fit',
            fixedSides: Object.keys(F.sides).filter(k => hasDrawing(F.source, k)),
            minimum,
            xHeight: H.x,
            capHeight: H.cap,
            slant: slope,
            bearingFrame: 'writing',
            targets,
            deadband: 0,
            isUpper: (k) => /^[\p{Lu}\p{Nd}]$/u.test(k),
            only: (k) => !all.has(k),
            triples: alone.length <= 200,
            maxTripleAdjustment: 1e4,
          }),
      font = settle(all.size ? guardJoins(fitted.font, all, minimum, !options.unspaced && !H.mono, F.join?.capGap) : fitted.font, L.clean),
      checks = {
        ...policy,
        required: list,
        ...(all.size
          ? {
              separated: (a, b) => !(all.get(a)?.out && all.get(b)?.in),
              connections: () => connections(all, F.join, slope),
            }
          : { separated: true }),
      },
      calt = scriptFeatures(all, partner, font)
    return {
      ...L,
      font,
      policy: checks,
      opentype: { ...L.opentype, glyphs, ...calt },
      joins: all,
      alternates: partner,
      shape: scriptShaper(all, partner, font),
      report: { ...L.report, characters: list.length },
      review: () => designReview(reviewer({ ...checks, ops })(font), L.source, L.settings, font),
      errors,
    }
  }
  // Some signs borrow a letter, as € borrows C. Stand-ins of two sizes take the place of
  // letters nobody has drawn. A sign that changes with them can't be made yet.
  function makeable() {
    const absent = [...bases].filter((k) => !raw.keys.includes(k)),
      block = (w, h) => glyph(w + 80, rect(40, 0, w, h * 0.6), rect(40, h * 0.7, w, h * 0.3)),
      kit = vocabulary(theme),
      [one, two] = [
        [H.x * 0.9, H.x],
        [H.x * 1.1, H.cap],
      ].map((size) => {
        const face = family(L.name, {})
        for (const k of core.keys) {
          const g = raw.get(k)
          face.glyph(k, () => g)
        }
        for (const k of absent) face.glyph(k, () => block(...size))
        return signs(face, kit, overrides, true)
      }),
      trace = (g) => g.layers.map((s) => s.d).join()
    for (const k of absent) core.glyph(k, () => block(H.x * 0.9, H.x))
    const can = (k) =>
      raw.keys.includes(k) ||
      blanks.includes(k) ||
      (accents.has(k)
        ? raw.keys.includes(accents.get(k)[0])
        : !absent.includes(k) && trace(one.get(k)) === trace(two.get(k)))
    return [...western].filter((k) => (asked.includes(k) || raw.keys.includes(k)) && can(k))
  }
}
/** Only the characters in a text. Accents and signs are made where your drawings allow it.
 *  Whatever is still to draw is listed in `undrawn`. The spacing comes from every letter
 *  you have drawn, so it stays the same when the font grows. */
export function characters(source, text, options = {}) {
  const L = typeof source === 'string' ? letters(source, options) : source,
    asked = [...new Set(text.normalize('NFC'))].filter((k) => !/[\p{Cc}\p{Zl}\p{Zp}]/u.test(k))
  if (!asked.length) throw Error('Name at least one character')
  const K = asked.some((k) => !L.raw.keys.includes(k)) && !L.errors.length ? complete(L, options, asked) : L,
    kept = new Set(asked.filter((k) => K.font.keys.includes(k)).concat(' '))
  for (const [word, key] of scriptPairs(K.joins, K.font)) if ([...word].every(k => kept.has(k))) kept.add(key)
  for (const k of [...kept]) if (K.joins.has(k+'.next')) kept.add(k+'.next')
  for (const k of [...kept]) if (K.alternates.has(k)) kept.add(K.alternates.get(k))
  const has = (k) => kept.has(k),
    keys = K.font.keys.filter(has),
    font = family(K.name, {})
  for (const k of keys) {
    const g = K.font.get(k)
    font.glyph(k, () => g)
  }
  for (const [a, b, amount] of K.font.pairs) if (amount && has(a) && has(b)) font.kern(a, b, amount)
  const some = (map) => new Map([...map].filter(([k]) => has(k))),
    joins = some(K.joins),
    { intended, connections: whole, expect, ...rest } = K.policy
  const policy = {
      ...rest,
      required: keys,
      ...(joins.size && { connections: () => connections(joins, K.source.join, tan(rad(K.settings.slant))) }),
      ...(expect && { expect: Object.fromEntries(Object.entries(expect).filter(([k]) => has(k))) }),
      ...(intended && {
        intended: intended.map((q) => ({ ...q, keys: [...q.keys].filter(has) })).filter((q) => q.keys.length),
      }),
    },
    features = { ...K.opentype.features }
  if (K.joins.size) {
    delete features.calt
    if (scriptPairs(K.joins, K.font).size) delete features.rlig
    Object.assign(features, scriptFeatures(joins, some(K.alternates), font).features)
  }
  return {
    ...K,
    font,
    policy,
    opentype: {
      ...K.opentype,
      ...(K.opentype.glyphs && { glyphs: Object.fromEntries(Object.entries(K.opentype.glyphs).filter(([k]) => has(k))) }),
      features,
    },
    word: asked.filter(has).slice(0, 12).join(''),
    joins,
    alternates: some(K.alternates),
    shape: scriptShaper(joins, some(K.alternates), font),
    keys: K.keys.filter(has),
    undrawn: asked.filter((k) => !has(k)),
    review: () => designReview(reviewer({ ...policy, ops })(font), K.source, K.settings, font),
  }
}
// Built-in signs have to hold at every weight and slant. Where one pinches at these
// settings, take the nearest setting where the same sign passes every check.
function clearSigns(core, theme, own, mono) {
  const kit = vocabulary(theme),
    flawed = (k, g) => inspect(k, g, { ops }).findings.some((h) => h.severity !== 'note'),
    first = signs(core, kit, own, !mono),
    open = [...first.keys()].filter(
      (k) => k !== 'ı' && !blanks.includes(k) && !own[k] && !derived[k] && flawed(k, first.get(k)),
    ),
    found = {}
  const near = [0.9, 1.1, 0.8, 1.2].map((f) => ({ ...theme, bar: kit.bar * f, symbolStem: kit.weight * f })),
    other = ['round', 'soft', 'square'].filter((m) => m !== theme.mark).map((mark) => ({ ...theme, mark }))
  // Fixed cells are fitted by completeLatin itself, from the signs it draws.
  if (mono) return found
  for (const t of [...near, ...other]) {
    if (!open.length) break
    const set = signs(core, vocabulary(t), own, true)
    for (const k of [...open])
      if (!flawed(k, set.get(k))) {
        found[k] = set.get(k)
        open.splice(open.indexOf(k), 1)
      }
  }
  return found
}
// Merge letters with their accents once, here, and fold away slivers from the merge.
function settle(font, clean) {
  for (const k of font.keys) {
    const g = font.get(k)
    if (!g.layers.length) continue
    if (clean.has(k) && g.layers.length === 1) stitched.add(g.layers[0])
    else {
      const { shape } = tidy(weld(...g.layers))
      if (intersections(shape).length) continue
      stitched.add(shape)
      const next = new Glyph(g.advance, [shape], g.anchors)
      font.redraw(k, () => next)
    }
  }
  return font
}
function piece(name, F, H) {
  const plan = expand(name, F, { outline })
  return merge(strokes(name, { ...F, rules: [] }, H, plan), H).shape
}

/** How much of the alphabet is linked, and the writing it saved. */
function links(F, keys, style, resolve, network) {
  const rows = keys.map((key) => {
    const src = (style && F.source.get(key + '/' + style)) ?? F.source.get(key),
      plan = resolve(key),
      own = plan.items.filter((q) => q.from?.startsWith(key + '.')).length
    return {
      key,
      parts: plan.items.length,
      linked: plan.items.length - own,
      reads: network.reads(key),
      inputs: network.inputs(key),
      from: [...new Set(plan.items.map((q) => q.from).filter((f) => f && !f.startsWith(key + '.')))],
      written: src.trim().length,
      spelled: write(plan.items).length,
    }
  })
  const sum = (f) => rows.reduce((a, r) => a + f(r), 0),
    pieces = [...F.source].filter(([k]) => isPiece(k)).reduce((a, [, s]) => a + s.trim().length, 0)
  return {
    letters: rows.length,
    using: rows.filter((r) => r.linked).length,
    parts: sum((r) => r.parts),
    linked: sum((r) => r.linked),
    written: sum((r) => r.written) + pieces,
    spelled: sum((r) => r.spelled),
    rows,
  }
}
export { pen, fill, soften, tidy }
export { logo } from './logo.mjs'
