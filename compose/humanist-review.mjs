// Anatomy checks for the humanist foundation. Curves, joints and topology are covered by
// the ordinary inspections. These measure what makes the design humanist, on upright
// outlines: open mouths, a leaning pen, thin joins, a roomy eye and separate dots.
import { area, section } from '../dist/index.js'
import { shear } from './latin.mjs'
import { ops } from '../scripts/runtime.mjs'

const round = (n) => +n.toFixed(2)
const size = ([a, b]) => b - a
const height = (c) => {
  const ys = c.edges.flatMap((e) => [e[0][1], e.at(-1)[1]])
  return Math.max(...ys) - Math.min(...ys)
}
const SMALLEST = 1100

// Where each mouth is read, as a fraction of the letter's width, and which gap in that
// column is the mouth, counted from the baseline. Limits are fractions of the height. They sit
// just under the bold, low, low-contrast corner with aperture closed as far as it goes.
const mouths = {
  c: { at: 0.86, gap: 0, min: 0.26 }, e: { at: 0.86, gap: 0, min: 0.12 },
  s: { at: 0.86, gap: -1, min: 0.22 }, a: { at: 0.14, gap: -1, min: 0.15 },
  C: { at: 0.86, gap: 0, min: 0.45 }, G: { at: 0.86, gap: -1, min: 0.21 }, S: { at: 0.86, gap: -1, min: 0.23 },
}

// Opt in only for a straight fork on an upright outline. Both diagonals
// must lead out to the top of the arms. A flat or curved crotch is distinct
// from the upright step left by trimming each arm at the stem center.
export function straightForkLedge(shape) {
  if (!shape?.contours.length) return
  const { top, bottom, left, right } = shape.bounds
  const height = top - bottom
  for (const { edges } of shape.contours) {
    for (let i = 0; i < edges.length; i++) {
      const side = edges[i], before = edges.at(i - 1), after = edges[(i + 1) % edges.length]
      if (side.length !== 2 || before.length !== 2 || after.length !== 2) continue
      const [a, b] = side, p = before[0], q = after[1]
      const ledge = Math.abs(a[1] - b[1])
      if (ledge < .5 || ledge > height * .25 || Math.abs(a[0] - b[0]) > .05) continue
      if (p[1] - a[1] < height * .2 || q[1] - b[1] < height * .2) continue
      const l = p[0] - a[0], r = q[0] - b[0]
      if (l * r >= 0 || Math.min(Math.abs(l), Math.abs(r)) < (right - left) * .08) continue
      return {
        rule: 'fork_ledge', severity: 'error', at: a.map(round), other: b.map(round),
        detail: 'Extend the two inside edges of the fork to their common intersection.',
        evidence: { height: round(ledge) },
      }
    }
  }
}

/** Returns {ok, findings, measurements}, like reviewFoundation. Values are the full controls. */
export function reviewHumanist(L, values = {}) {
  const { x, cap, slant = 0, thick, thin } = L.settings
  const findings = [], measurements = {}
  const lean = -Math.tan((slant * Math.PI) / 180)
  const drawn = new Map()
  const glyph = (key) => {
    if (drawn.has(key)) return drawn.get(key)
    const ink = L.font.keys.includes(key) ? ops.outline(L.font.get(key)) : undefined
    const shape = ink?.contours.length ? shear(ink, lean) : undefined
    drawn.set(key, shape)
    return shape
  }
  const note = (key, name, value) => ((measurements[key] ??= {})[name] = Array.isArray(value) ? value.map(round) : round(value))
  const flag = (key, rule, evidence) => findings.push({ key, rule, severity: 'error', evidence })
  const atLeast = (key, name, rule, value, min) => {
    note(key, name, value)
    if (!(value >= min)) flag(key, rule, { [name]: round(value), min: round(min) })
  }
  const column = (shape, at) => section(shape, [at, 0], [0, 1]).ink
  const row = (shape, y) => section(shape, [0, y]).ink
  const across = (shape, f) => shape.bounds.left + (shape.bounds.right - shape.bounds.left) * f

  for (const [key, { at, gap, min }] of Object.entries(mouths)) {
    const shape = glyph(key)
    if (!shape || (key === 'a' && values.aForm === 'single')) continue
    const ink = column(shape, across(shape, at))
    const gaps = ink.slice(1).map((next, i) => next[0] - ink[i][1])
    const tall = key === key.toUpperCase() ? cap : x
    if (!gaps.length) flag(key, 'closed_aperture', { found: ink.length })
    else atLeast(key, 'aperture', 'closed_aperture', gaps.at(gap) / tall, min)
  }

  // A broad nib is thin at 11 and 5 o'clock and full at 1 and 7.
  for (const key of ['o', 'O']) {
    const shape = glyph(key)
    if (!shape) continue
    const { left, right, top, bottom } = shape.bounds
    const center = [(left + right) / 2, (top + bottom) / 2]
    const [thinSide, fullSide] = [[-1, 1], [1, 1]].map((d) => section(shape, center, d).ink.map(size))
    if (thinSide.length !== 2 || fullSide.length !== 2) {
      flag(key, 'missing_ring', { found: [thinSide.length, fullSide.length] })
      continue
    }
    const stress = (fullSide[0] + fullSide[1]) / (thinSide[0] + thinSide[1])
    atLeast(key, 'stress', 'pen_angle', stress, 1 + (values.stress ?? 0.15) * 0.4 - 0.01)
  }

  // The branch of an arch is a hairline where it leaves the stem, but never a crack.
  for (const key of ['n', 'h', 'b', 'p']) {
    const shape = glyph(key)
    if (!shape) continue
    const stem = row(shape, key === 'p' ? -x * 0.12 : x * 0.05)[0]
    const ink = stem && column(shape, stem[1] + 7).filter(([, high]) => high > x * 0.45).at(-1)
    if (!ink) {
      flag(key, 'missing_branch', {})
      continue
    }
    const join = size(ink) / thick
    atLeast(key, 'join', 'cracked_join', join, 0.3)
    if (join > 2.4) flag(key, 'clogged_join', { join: round(join), max: 2.4 })
  }

  for (const key of L.keys) {
    const shape = glyph(key)
    if (!shape) continue
    const counters = shape.contours.filter((c) => area(c) < 0)
    if (!counters.length) continue
    const smallest = Math.min(...counters.map((c) => Math.abs(area(c))))
    if (smallest < SMALLEST) flag(key, 'small_counter', { area: Math.round(smallest), min: SMALLEST })
    if (key === 'e') atLeast(key, 'eye', 'small_eye', Math.max(...counters.map(height)) / x, 0.13)
  }

  for (const key of ['i', 'j']) {
    const shape = glyph(key)
    if (!shape) continue
    const spans = shape.contours
      .map((c) => c.edges.map((e) => e[0][1]))
      .sort((a, b) => Math.min(...a) - Math.min(...b))
    if (spans.length !== 2) flag(key, 'dot_count', { expected: 2, actual: spans.length })
    else atLeast(key, 'dotGap', 'dot_gap', Math.min(...spans[1]) - Math.max(...spans[0]), 26)
  }

  const ledge = straightForkLedge(glyph('Y'))
  if (ledge) findings.push({ key: 'Y', ...ledge })

  // Both ends of a crossing bar have to clear the stem.
  for (const key of ['t', 'f']) {
    const shape = glyph(key)
    if (!shape) continue
    const bar = row(shape, x - thin / 2)[0], stem = row(shape, x * 0.6)[0]
    if (!bar || !stem) flag(key, 'missing_bar', {})
    else {
      const reach = [stem[0] - bar[0], bar[1] - stem[1]]
      note(key, 'bar', reach)
      if (Math.min(...reach) < 24) flag(key, 'short_bar', { reach: reach.map(round), min: 24 })
    }
  }

  // Round capitals stay wider than the ones with short arms.
  const [O, E] = [glyph('O'), glyph('E')]
  if (O && E) {
    const width = (s) => s.bounds.right - s.bounds.left
    atLeast('O', 'overE', 'even_capitals', width(O) / width(E), 1.25)
  }
  return { ok: !findings.length, findings, measurements }
}
