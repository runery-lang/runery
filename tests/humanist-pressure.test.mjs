import { test } from 'node:test'
import assert from 'node:assert/strict'
import { humanistParameters, renderHumanist } from '../compose/humanist-foundation.mjs'
import { letters } from '../compose/letters.mjs'
import { partCorrespondence } from '../compose/part-correspondence.mjs'
import { inspectKeys } from '../compose/inspect-keys.mjs'
import { reviewFoundation } from '../compose/base-review.mjs'

// Combined pressure cases. A single axis at a time misses the thin, wide
// drawings where the two sides of a join can fall clear of one another.
function clean(keys, ...studies) {
  for (const settings of studies) {
    const values = humanistParameters(settings)
    const L = letters(renderHumanist({ values }), { only: keys, unspaced: true })
    assert.deepEqual([...L.errors, ...L.missing(keys)], [], JSON.stringify(settings))
    const issues = [...inspectKeys(L, L.keys), ...reviewFoundation('humanist', L, values).findings]
    assert.deepEqual(issues.map(({ key, rule, at }) => [key, rule, at]), [], JSON.stringify(settings))
  }
}

test('thin wide A, æ and g keep the crossbar, bowl and link attached', () => {
  clean('Aæg',
    { width: 1.12, weight: 52, contrast: .29, capWeight: 1.04, capHeight: 716, xHeight: 478, stress: .18, roundness: .99, crossbar: -20, eSlope: .06, gForm: 'double', slant: 7 },
    { width: 1.16, weight: 50, contrast: .36, capWeight: 1.02, capHeight: 730, xHeight: 535, stress: .24, crossbar: -30, eSlope: .2, gForm: 'double' })
})

test('a low bowl flows into a tilted eye through one continuous joint', () => {
  clean('aæeœ',
    { width: 1.11, weight: 58, contrast: .34, roundness: .98, stress: .21, xHeight: 496, terminalCut: .14, aperture: 10, eSlope: .2, slant: -4 },
    { width: 1.14, weight: 99, contrast: .15, roundness: 1, stress: .01, xHeight: 444, terminalCut: .15, aperture: 16, eSlope: .19, slant: 3 })
})

test('the link meets the lower g loop smoothly across width and weight', () => {
  clean('g',
    { gForm: 'double', width: .86, weight: 81, contrast: .2, xHeight: 510, stress: .03, roundness: 1, slant: -1 },
    { gForm: 'single', width: 1.07, weight: 118, contrast: .11, xHeight: 477, stress: .22, roundness: 1.06, terminalCut: .3, tailLength: .88 })
})

test('S and s keep both bends fair at opposite stroke pressures', () => {
  clean('Ss',
    { width: 1.06, weight: 52, contrast: .09, roundness: 1.01, slant: 11, capHeight: 683, capWeight: 1.11, xHeight: 520, terminalCut: .33, aperture: -16 },
    { width: 1.15, weight: 121, contrast: .08, roundness: .98, slant: -5, capHeight: 661, capWeight: 1.11, xHeight: 475, terminalCut: .39, aperture: -11 })
})

test('shared returns in 3, 5 and ß flow into the terminals', () => {
  clean('35ß',
    { width: 1.16, weight: 67, contrast: .15, roundness: 1.01, slant: 11, capHeight: 640, xHeight: 473, terminalCut: .33, aperture: -18 },
    { width: .87, weight: 62, contrast: .25, roundness: .98, slant: 7, capHeight: 713, terminalCut: .22, aperture: 4 })
})

test('a wide slanted 1 keeps its flag attached with a clear corner', () => {
  clean('1', { width: 1.16, weight: 67, contrast: .15, slant: 11, capHeight: 640, terminalCut: .33 })
})

test('related hook strokes have space to turn in a light cut and a short descender', () => {
  clean('fjtJl',
    { width: .86, weight: 50, contrast: .06, capWeight: 1.02, xHeight: 440, capHeight: 640, descender: 180, roundness: .98, terminalCut: 0, slant: -8 },
    { width: 1.1, weight: 98, contrast: .06, xHeight: 464, descender: 181, roundness: 1.06, terminalCut: .33, slant: -1 },
    { width: 1.1, weight: 91, contrast: .26, xHeight: 451, roundness: 1.02, terminalCut: .08, lForm: 'hooked', slant: 4 })
})

test('a tall backslanted 5 has a fair turn from the shoulder to the lower bowl', () => {
  clean('5', { width: .9, weight: 93, capHeight: 730, contrast: .3, roundness: .99, aperture: 5, terminalCut: .15, slant: -8 })
})

test('the S mouth stays open as a heavy cut leans over the spine', () => {
  clean('S', { width: 1.15, capHeight: 697, classic: .15, weight: 115, contrast: .06, roundness: 1.02, terminalCut: .4, aperture: -18, slant: 14 })
  for (const slant of [-8, 14]) for (const roundness of [.98, 1.06])
    clean('S', { width: 1.16, capHeight: 640, weight: 124, capWeight: 1.18, contrast: .06, terminalCut: .42, aperture: -24, roundness, slant })
})

test('pressure changes retain the authored rails within each g and l construction', () => {
  const studies = [
    { width: .86, weight: 50, slant: -8 },
    { width: .96, weight: 66, contrast: .3, slant: -4 },
    {},
    { width: 1.04, weight: 100, contrast: .26, slant: 8 },
    { width: 1.16, weight: 124, slant: 14 },
  ]
  for (const gForm of ['single', 'double']) for (const lForm of ['straight', 'hooked']) {
    const samples = studies.map(at => ({ at, source: renderHumanist({ values: { ...at, gForm, lForm } }) }))
    assert.deepEqual(partCorrespondence(samples, { only: 'fjtJlgß5A1aæeœSs3&' }).findings, [])
  }
})

test('a straight Y fork reaches a single intersection at any slant', () => {
  // Original clipped half-arms met x=0 at different heights. Preserve that
  // fault in isolation, independent of the current foundation generator.
  const old = letters('slant 11\nY: fill 0,700 88,700 250,393 250,350 430,700 502,700 292,300 292,0 210,0 210,300\n')
  assert.deepEqual(old.errors, [])
  const fork = reviewFoundation('humanist', old, {}).findings.find(f => f.rule === 'fork_ledge')
  assert.ok(fork)
  assert.equal(fork.key, 'Y')
  assert.equal(fork.evidence.height, 43)
  for (const slant of [-8, 0, 14]) {
    clean('Y', { slant }, { slant, width: 1.16, contrast: .36 }, { slant, width: .86, weight: 124 })
  }
})

test('diagonal arms meet their stems without short steps', () => {
  clean('M', { width: 1.16, capHeight: 704, capWeight: 1.09, weight: 65, contrast: .2, classic: .1, mSplay: .75, mVertex: .14, slant: 4 })
  clean('k', { width: .99, weight: 104, contrast: .2, xHeight: 442, flare: 1, slant: 14 })
})

test('a thin Q tail leaves the bowl and a swept y turns within a short descent', () => {
  clean('Q', { width: 1.11, capHeight: 663, weight: 58, capWeight: 1.16, contrast: .34, stress: .21, roundness: .98, classic: .9, tailLength: 1.08, slant: -4 })
  clean('y', { width: 1.1, weight: 106, contrast: .08, xHeight: 508, descender: 180, terminalCut: .33, yForm: 'swept' })
})

test('related shoulders balance a low branch and a full crown', () => {
  clean('hmnu', { width: 1.1, weight: 91, contrast: .26, roundness: 1.02, xHeight: 451, branch: -19, shoulder: -3, slant: 4 })
  clean('hmnu', { width: .9, weight: 76, contrast: .14, roundness: 1.06, xHeight: 532, branch: -28, shoulder: 14, slant: 11 })
})

test('the stressed returns of 2, 6, 9, o and ð retain smooth joins', () => {
  clean('2', { width: 1.1, weight: 117, contrast: .17, roundness: .99, capHeight: 659, terminalCut: .36, slant: 1 })
  clean('69o', { width: .88, weight: 82, contrast: .1, roundness: 1.06, stress: .07, capHeight: 652, xHeight: 446, slant: 6 })
  clean('ð', { width: 1.06, weight: 122, contrast: .24, roundness: 1.02, stress: .06, xHeight: 442, ascender: 700, slant: -3 })
})

test('the shared capital lobe takes pressure without flattening at the side', () => {
  clean('BPRÞ', { width: .91, capHeight: 713, weight: 67, capWeight: 1.08, classic: .8, contrast: .27, stress: .24, roundness: 1.06, crossbar: 25, slant: 12 })
})

test('the shared turn keeps room inside a heavy u in both constructions', () => {
  for (const uForm of ['round', 'stem'])
    clean('nu', { width: 1.07, weight: 124, contrast: .08, roundness: 1.05, stress: .16, xHeight: 467, branch: -24, shoulder: -9, penCut: .18, slant: 8, uForm })
})

test('a tall, stressed Œ keeps the reversed bowl attached at both ends', () => {
  clean('Œ', { width: .86, capHeight: 708, classic: .75, weight: 51, contrast: .32, capWeight: 1.07, stress: .24, roundness: 1.06, crossbar: -29, slant: 11 })
})

test('a broad stressed bowl flows from the stem into the same round crown on both sides', () => {
  for (const shape of [
    { width: 1.13, weight: 112, xHeight: 464, branch: 19, roundness: 1.06, stress: .17, slant: 8, contrast: .29 },
    { width: 1.1, weight: 123, xHeight: 443, branch: -13, roundness: .98, stress: .11, slant: 14, contrast: .07 },
  ]) clean('abdpqgþ', { ...shape, aForm: 'single', gForm: 'single' })
})

test('the inside of the double-storey a turns into the stem without a notch', () => {
  for (const shape of [
    { width: .89, weight: 55, xHeight: 530, roundness: 1.05, slant: 14, contrast: .33 },
    { width: .87, weight: 113, xHeight: 534, roundness: .98, slant: -7, contrast: .29 },
    { width: .86, weight: 105, xHeight: 497, roundness: 1.06, slant: -8, contrast: .2 },
  ]) clean('a', { ...shape, aForm: 'double' })
})

test('the æ bridge follows the crossbar through heavy and strongly inclined eyes', () => {
  clean('æ',
    { width: 1.13, weight: 100, xHeight: 457, roundness: 1.04, stress: .21, slant: 14, contrast: .22, eSlope: .2 },
    { width: .88, weight: 59, xHeight: 532, roundness: 1.03, stress: .09, slant: -7, contrast: .36, eSlope: .06 })
})

test('a leaning branch and the inside of a wide capital cup keep turning', () => {
  clean('hmnu', { width: 1, weight: 97, contrast: .32, roundness: 1.05, xHeight: 441, branch: -23, shoulder: 5, slant: 10, uForm: 'stem' })
  clean('U', { width: 1.09, weight: 92, capHeight: 657, capWeight: 1.17, classic: .1, xHeight: 531, contrast: .08, stress: .23, roundness: 1.06, slant: -1 })
})

test('narrow leaning spines have space to turn even with long terminals', () => {
  clean('s', { width: .91, weight: 51, xHeight: 496, contrast: .33, roundness: 1.03, aperture: 5, terminalCut: .42, slant: 14 })
  clean('S', { width: .91, weight: 50, capHeight: 662, capWeight: 1.11, classic: .55, contrast: .16, roundness: 1.06, aperture: -19, terminalCut: .33, slant: 14 })
})

test('the bowl of 5 and the ampersand keep turning through a tall backslanted cut', () => {
  clean('5&', { width: .9, weight: 69, contrast: .35, capHeight: 725, capWeight: 1.15, classic: .4, roundness: 1.03, stress: .17, aperture: -20, terminalCut: .05, slant: -8 })
  clean('5', { width: .86, weight: 89, contrast: .29, capHeight: 721, capWeight: 1.18, roundness: 1.02, stress: .19, aperture: -11, terminalCut: .09, slant: -7 })
})
