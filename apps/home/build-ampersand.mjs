// Rebuild with node apps/home/build-ampersand.mjs after changing the test drawing.
import { readFileSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { at, curvature, distance, glyph, inspect, tangent } from 'runery-lang'
import { letters, outline } from 'runery-lang/letters'
import { wordReview } from '../../compose/word-review.mjs'
import { ops } from 'runery-lang/compose'

const input = readFileSync(new URL('ampersand.letters', import.meta.url), 'utf8')
const before = letters(input.slice(input.indexOf('\n') + 1))
const after = letters(input)
const report = after.ampReport
assert.deepEqual(wordReview(after, '&').rawObservations, [])

// Draw the upper loop, bowl and tail in both states, using a shared curvature scale.
function comb(edges) {
  const ribs = [], tips = []
  for (const edge of edges) {
    const count = 4 * Math.ceil(distance(edge[0], edge[3]) / 12)
    for (let i = 0; i <= count; i++) {
      const t = i / count
      const [x, y] = at(edge, t)
      const [dx, dy] = tangent(edge, t)
      const length = Math.abs(curvature(edge, t)) * 6300
      const tip = [Math.round(x + dy * length), Math.round(y - dx * length)].join(' ')
      if (i % 4 === 0) ribs.push('M' + Math.round(x) + ' ' + Math.round(y) + 'L' + tip)
      tips.push(tip)
    }
  }
  return '<path d="' + ribs.join('') + '"/><path stroke-width="3" d="M' + tips.join('L') + '"/>'
}

for (const [state, design] of Object.entries({ before, after })) {
  assert.deepEqual(design.errors, [])
  const shape = outline(design.outline('&').split('path ')[1])
  const check = inspect('&', glyph(1000, shape), { ops, expect: { bodies: 1, counters: 2 } })
  // This is an intentional regression fixture. Confirm every expected diagnostic.
  const rules = check.findings.map(f => f.rule)
  assert.deepEqual(rules.sort(), state === 'before' ? [
    ...Array(7).fill('curve_step'), ...Array(2).fill('curve_reversal'),
    ...Array(3).fill('curve_flat_spot'), ...Array(2).fill('curve_sweep')
  ].sort() : [])
  assert.equal(check.bodies, 1)
  assert.equal(check.counters, 2)
  const edges = shape.contours[0].edges
  const plots = [6, 7, 0].map(index => {
    const { start, end } = report[state].runs[index]
    const from = edges.findIndex(edge => distance(edge[0], start) < .01)
    const to = edges.findIndex(edge => distance(edge[0], end) < .01)
    assert.ok(from >= 0 && to >= 0)
    return comb(edges.concat(edges).slice(from, to > from ? to : to + edges.length))
  })
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-150 -890 1100 1120">
  <g transform="scale(1 -1)">
    <g fill="none" stroke="red" stroke-width="1.8">${plots.join('\n')}</g>
    <path fill="#101010" fill-rule="evenodd" d="${shape.d}"/>
  </g>
</svg>`
  writeFileSync(new URL('amp-' + state + '.svg', import.meta.url), svg)
  console.log(state, rules.length, 'findings, variation at 24 units', report[state].variation[1])
}
