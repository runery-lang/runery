import { equivalent, tokens } from '../compose/compact.mjs'
import { letters } from '../compose/letters.mjs'

// A match is only a candidate. Replay shorter rows in the same design to
// catch lost pins, grouping, transformations and naming conflicts.
export function suggestions(d, source, matches, budget = Infinity) {
  const proposals = []
  if (!matches.length || d.source.foundation || d.styles.length) return proposals
  const cost = tokens(source)
  for (const key of d.keys) {
    const copies = matches.filter((m) => m.part.startsWith(key + '.'))
    if (!copies.length) continue
    if (!/^[a-zA-Z]$/.test(key)) continue
    const pattern = new RegExp('^[ \t]*' + key + ':[^\\n]*$', 'gm')
    if (source.match(pattern)?.length !== 1) continue
    const original = d.source.source.get(key)
    const terms = original?.split(';')
    if (!terms || terms.length !== d.layers(key).length) continue
    const parent = copies[0].source.split('.')[0]
    const candidates = []
    if (copies.length === terms.length) {
      if (copies.every((q) => q.halfTurn)) candidates.push('invert(' + parent + ')')
      else
        candidates.push(parent, 'chain(' + parent + ',' + (terms.length - d.layers(parent).length + 1) + ')')
    }
    for (const q of copies) {
      const [x, y] = q.offset
      const transform = q.halfTurn ? ' fx=' + x / 2 + ' fy=' + y / 2 : x || y ? ' +' + x + ',' + y : ''
      const scale = (q.sx && q.sx !== 1 ? ' sx=' + q.sx : '') + (q.sy && q.sy !== 1 ? ' sy=' + q.sy : '')
      terms[q.index] = q.source + scale + transform
    }
    candidates.push(terms.map((t) => t.trim()).join('; '))
    for (const body of candidates) {
      const row = key + ': ' + body
      const next = source.replace(pattern, () => row)
      if (tokens(next) >= cost) continue
      if (budget-- <= 0) return proposals
      try {
        if (!equivalent(d, letters(next, { cache: false }))) continue
      } catch {
        continue
      }
      proposals.push(row)
      break
    }
  }
  return proposals
}

// Count distinct borrowing letters so repeated placements in one glyph
// don't crowd other useful handles out of the short receipt.
export function inventory(d) {
  const entries = new Map()
  for (const key of d.source.source.keys()) if (key.startsWith("_")) entries.set(key,new Set())
  for (const key of d.keys) {
    for (const layer of d.layers(key)) {
      if (!layer.from || layer.cut) continue
      const owners = entries.get(layer.from) ?? new Set()
      if (d.keys.includes(key)) owners.add(key)
      entries.set(layer.from, owners)
    }
  }
  return [...entries].map(([name, keys]) => ({name, keys:[...keys]}))
    .sort((a,b) => b.keys.length - a.keys.length)
}

// A pair of independently drawn triangular additions on opposite sides
// is worth comparing to the family's return, even when both unions pass QA.
export function terminalReview(d) {
  if (!d.settings.lip) return []
  const arms = [...d.source.source].filter(([,body])=>/\byard\(/.test(body)).map(([key])=>key)
  if (!arms.length) return []
  const notes = []
  for (const key of d.keys) {
    const layers = d.layers(key)
    if (layers.length < 3) continue
    const tips = layers.filter(l => !l.cut && l.from?.startsWith(key+'.') &&
      /^M[^MLCQZ]+L[^MLCQZ]+L[^MLCQZ]+L[^MLCQZ]+Z$/.test(l.path))
    const mid = (Math.max(...layers.map(l=>l.bounds.top))+Math.min(...layers.map(l=>l.bounds.bottom)))/2
    if (tips.some(t=>t.bounds.bottom>mid) && tips.some(t=>t.bounds.top<mid))
      notes.push('Compare '+tips.map(t=>t.from).join(' ')+' (independent triangles) with '+arms.join(' ')+' (arm lip '+d.settings.lip+').')
  }
  return notes
}

export function feedback(d, source) {
  if (d.source.foundation || d.styles.length || d.errors.length) return []
  const parts = inventory(d)
  const hints = terminalReview(d)
  const rows = suggestions(d, source, d.discoverReuse(), 3)
  if (parts.length && d.keys.length < 52)
    hints.push('Available '+parts.slice(0,5).map(p=>p.name).join(' ')+' · links for all')
  return [...hints,...rows.slice(0,2).map(row=>'Same ink, shorter · '+row)]
}
