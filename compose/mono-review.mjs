// Anatomy checks for the mono foundation. Curve quality is covered by the
// ordinary glyph inspection. These catch a letter that lost its eye, touched
// its dot, or left its cell at some combination of controls.
import { area } from '../dist/index.js'
import { ops } from '../scripts/runtime.mjs'

const one = new Set('ADOPQRabdegopq#@469ŒÆÐðÞþ§¼¾')
const two = new Set('B8&æœ%')
const pairs = new Set('ij!?:;"=¡¿“”„«»¦±≤≥')
const threes = new Set('%…÷¼½¾')

export function monoTopology(key, values = {}) {
  const shape = { bodies: threes.has(key) ? 3 : pairs.has(key) ? 2 : 1,counters: two.has(key) ? 2 : one.has(key) ? 1 : 0 }
  if (key === 'g' && ['double', 'book', 'square', 'tilt'].includes(values.gForm)) shape.counters = 2
  if (key === '4' && values.fourForm === 'open') shape.counters = 0
  if (key === '0') {
    if (values.zeroForm === 'plain') return { bodies: 1, counters: 1 }
    if (values.zeroForm === 'dotted') return { bodies: 2, counters: 1 }
    return { bodies: 1, counters: 2 }
  }
  return shape
}

/** Returns the same {ok, findings, measurements} report as reviewFoundation. */
export function reviewMono(L, values = {}) {
  const cell = L.settings.mono,
    findings = [],
    measurements = {}
  const flag = (key, rule, evidence) => findings.push({ key, rule, severity: 'error', evidence })
  if (L.font.pairs.some(([, , amount]) => amount)) flag(' ', 'pair_adjustment', { expected: 0 })
  for (const key of L.keys) {
    const g = L.font.get(key)
    if (g.advance !== cell) flag(key, 'fixed_advance', { expected: cell, actual: g.advance })
    if (!g.layers.length) continue
    const ink = ops.outline(g),
      areas = ink.contours.map(area),
      counters = areas.filter((a) => a < 0),
      { left, right } = ink.bounds
    measurements[key] = { left: +left.toFixed(1), right: +(cell - right).toFixed(1) }
    if (Math.min(left, cell - right) < 5) flag(key, 'cell_margin', { left, right: cell - right, min: 5 })
    const wanted = monoTopology(key, values)
    if (counters.length !== wanted.counters)
      flag(key, 'counter_count', { expected: wanted.counters, actual: counters.length })
    if (areas.length - counters.length !== wanted.bodies)
      flag(key, 'body_count', { expected: wanted.bodies, actual: areas.length - counters.length })
    // A counter can survive as a pinhole. It would fill in at text sizes.
    const smallest = Math.min(...counters.map(Math.abs))
    if (smallest < 1100) flag(key, 'small_counter', { area: Math.round(smallest), min: 1100 })
    if ('ij'.includes(key) && areas.length === 2) {
      const [post, dot] = ink.contours
        .map((c) => c.edges.map((e) => e[0][1]))
        .sort((a, b) => Math.min(...a) - Math.min(...b))
      const gap = Math.min(...dot) - Math.max(...post)
      measurements[key].dotGap = +gap.toFixed(1)
      if (gap < 40) flag(key, 'dot_gap', { gap, min: 40 })
    }
  }
  return { ok: !findings.length, findings, measurements }
}
