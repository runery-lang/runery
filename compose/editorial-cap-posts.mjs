// Publish a single capital post in the language. Its width, reach and
// bracket live on the piece; a receiving stroke supplies only its place.
import { section } from '../dist/index.js'
import { editorialCrosses } from './editorial-cap-cross.mjs'
import { editorialTurns } from './editorial-cap-turns.mjs'

const n = (x) => Number(x.toFixed(6))
const center = ([a, b]) => n((a + b) / 2)

// Read the head in final design coordinates. This includes the protected
// band at cap height and the optical compensation on a fine upright.
function head(shape, x) {
  const y = shape.bounds.top
  const arcs = shape.contours[0].edges.flatMap((e) => {
    if (e.length !== 4) return []
    const [a, b, c, d] = e[0][1] === e[1][1] ? e : e.slice().reverse()
    if (a[1] !== b[1] || c[0] !== d[0] || a[1] < y - 40 || d[1] >= a[1]) return []
    return [
      {
        x: d[0],
        rise: a[1] - d[1],
        across: (b[0] - a[0]) / (d[0] - a[0]),
        up: (c[1] - d[1]) / (a[1] - d[1]),
      },
    ]
  })
  const pair = arcs.sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x)).slice(0, 2)
  if (pair.length !== 2) throw Error('Capital post needs a bracket on each side of its head')
  const avg = (key) => n((pair[0][key] + pair[1][key]) / 2)
  return { rise: avg('rise'), across: avg('across'), up: avg('up') }
}

export function capitalPosts(drawings, p, part, substitutions, bowl, crossbar) {
  editorialCrosses(p, part, substitutions)
  editorialTurns(drawings, p, part, substitutions)
  const reach = (v) => n((v * p.reach * p.width) / 74)
  const H = drawings.get('H'),
    I = drawings.get('I')
  const [left, right] = section(H, [0, p.capHeight * 0.7]).ink.map(center)
  const [, thin] = section(bowl, [0, bowl.bounds.top - 10]).ink.map(center)
  const slab = p.serifStyle === 'slab'
  const lip = p.lip + (slab ? 8 : 0)
  const cap = slab ? { rise: n(p.bracket * 0.45) } : head(H, left)
  const fine = slab ? { rise: n((cap.rise * 43) / 25) } : head(drawings.get('U'), thin)
  // Keep a straight throat under the wide projecting cap by taking up
  // part of the remaining horizontal pull. Leave at least one percent
  // of the run for the change in direction, even at maximum tension.
  if (p.serifStyle === 'bracketed') fine.across = n(0.99 - (0.99 - fine.across) * 0.58)
  const pulls = slab ? 'profile=slab,tension=' + p.tension : 'lipPull=$across,stemPull=$up'
  const knobs = slab ? '' : ' across=' + cap.across + ' up=' + cap.up
  const post = part(
    'capitalPost',
    'params w=$thick left=' +
      reach(74) +
      ' right=$left rise=' +
      cap.rise +
      knobs +
      '; ink=post(0,$cap,weight=$w,reach=$left,rightReach=$right,lip=' +
      lip +
      ',rise=$rise,cup=' +
      p.cup +
      ',' +
      pulls +
      ')',
  )
  const place = (x, left, right) =>
    post + '(left=' + reach(left) + ',right=' + reach(right) + ') pin 0,0 at ' + x + ',0'
  substitutions.set('I', part('capitalI', 'post=' + place(center([I.bounds.left, I.bounds.right]), 79, 79)))
  const y = n(crossbar.bounds.bottom),
    dy = n((crossbar.bounds.top - y) / p.hair)
  const band =
    'fill $(&left[row50%].x),$level $(&right[row50%].x),$level' +
    ' $(&right[row50%].x),$(level+thin*' +
    dy +
    ') $(&left[row50%].x),$(level+thin*' +
    dy +
    ')'
  const Hpart = part(
    'capitalH',
    'params level=318 span=402; left=' +
      place(left, 74, 68) +
      '; right=' +
      place('$(&left[row50%].x+span)', 68, 74) +
      '; crossbar=' +
      band,
  )
  substitutions.set('H', Hpart + '(level=' + y + ',span=' + n(right - left) + ')')
  // Let both posts follow the actual sides of the cup. Only use the
  // upper portion of the post, well clear of the lower turn.
  function capOf(side, params) {
    const rail = '&bowl[' + side + '90%]'
    return (
      post +
      '(w=$(' +
      rail +
      '.thickness)' +
      params +
      ') above=$(' +
      rail +
      '.y) pin 0,0 at $(' +
      rail +
      '.x),0'
    )
  }
  const correction = slab ? '' : ',across=' + fine.across + ',up=' + fine.up
  const light = ',left=' + reach(106) + ',right=' + reach(91) + ',rise=' + fine.rise + correction
  substitutions.set(
    'U',
    part('capitalU', 'bowl=path ' + bowl.d + '; left=' + capOf('west', '') + '; right=' + capOf('east', light)),
  )
}
