import { compactMeasures } from './measure-text.mjs'

// Keep the names of the positional dimensions with the language. A partial
// edit works before measurement substitution, so untouched terms stay live.
export const dimensions = Object.freeze({
  yard: 'span,level,drop',
  finial: '',
  pennant: 'height',
  beam: 'span,level',
  valley: 'span,height',
  eye: 'span,height',
  scroll: 'span,height',
  post: 'y0,y1',
  arch: 'span,height',
  shoulder: 'span,crest',
  flag: 'width,reach',
  beak: '',
  oval: 'cx,cy,rx,ry',
  ellipse: 'cx,cy,rx,ry',
  ring: 'cx,cy,rx,ry',
  dot: 'diameter',
  bowl: 'span,height',
  lobe: 'flat,span,bottom,top',
  spine: 'span,height',
  cup: 'span,depth',
  hook: 'bottom,top,radius,exit',
  turn: 'flat,span,lower,upper',
  scoop: 'span,left,right',
  ball: 'span,left,start,top',
  link: 'run,rise,entry',
  bend: 'run,drop',
  branch: 'topX,topY,join,crossing,footX',
  fork: 'spread,joint,top',
  chevron: 'spread,height',
  brace: 'span,vertex',
})

const patch = /^with(?:\(|\s|$)/
const usage = 'Use with(name=value) on a construction or a parameterized _piece'

// Commas inside $(clamp(...)) belong to the measurement. All other token
// validation and range checking stays in the usual construction parser.
export function fields(text) {
  const out = []
  if (!text) return out
  let depth = 0,
    start = 0
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '(') depth++
    if (text[i] === ')' && --depth < 0) throw Error(usage)
    if (text[i] === ',' && !depth) {
      out.push(text.slice(start, i))
      start = i + 1
    }
  }
  if (depth) throw Error(usage)
  out.push(text.slice(start))
  return out
}

function named(fields) {
  const opts = new Map()
  for (const item of fields) {
    const match = item.match(/^([A-Za-z]\w*)=([^=;\s#]+)$/)
    if (!match) throw Error(usage)
    const [, key, value] = match
    if (opts.has(key)) throw Error('Duplicate option ' + key + ' in ' + item)
    opts.set(key, value)
  }
  return opts
}

export const positional = (kind, size) =>
  kind === 'post' && size === 4 ? ['x0', 'y0', 'x1', 'y1'] : (dimensions[kind] || '').split(',').filter(Boolean)

// A construction can omit its last dimension only when it supplies a
// default. Expose the exact same overloads to the CLI and renderer.
const optionalLast = new Set([
  'pennant',
  'valley',
  'beam',
  'eye',
  'scroll',
  'arch',
  'bowl',
  'brace',
  'chevron',
  'fork',
  'yard',
])
export const signatures = Object.fromEntries(
  Object.keys(dimensions).map((name) => {
    const full = positional(name)
    if (name === 'post') return [name, [full, positional(name, 4)]]
    return [name, optionalLast.has(name) ? [full.slice(0, -1), full] : [full]]
  }),
)

// Resolve native dimensions before substitution for edits, and again at
// construction time for direct calls. Options remain owned by the renderer.
export function bindDimensions(name, args, opts) {
  if (!Object.hasOwn(dimensions, name) || !opts.size) return
  const names = positional(name, name === 'post' && (opts.has('x0') || opts.has('x1')) ? 4 : args.length)
  for (const [i, key] of names.entries()) {
    if (!opts.has(key)) continue
    if (i < args.length) throw Error('Duplicate ' + name + ' dimension ' + key)
    if (i > args.length) throw Error('Missing ' + name + ' dimension ' + names[args.length])
    args.push(opts.get(key))
    opts.delete(key)
  }
}

export function readCall(original) {
  const call = compactMeasures(original).match(/^([A-Za-z]\w*|_[A-Za-z]\w*)(?:\((\S*)\))?(\s.*)?$/)
  if (!call) return
  const [, name, raw, suffix = ''] = call
  const builtIn = Object.hasOwn(dimensions, name)
  if (!builtIn && name !== 'with' && !name.startsWith('_')) return
  const items = fields(raw)
  const args = []
  while (items.length && !items[0].includes('=')) args.push(items.shift())
  const opts = named(items)
  bindDimensions(name, args, opts)
  return { name, args, opts, suffix }
}

// Return only the overrides, so restoring one field keeps the others.
export function partialFields(expression) {
  if (!expression) return {}
  if (!patch.test(expression)) return
  const call = readCall(expression)
  if (!call || call.args.length || call.suffix || !call.opts.size) throw Error(usage)
  return Object.fromEntries(call.opts)
}

// A single slider, text field or agent edit can change just one override.
// An empty result restores the whole clause. A raw replacement is never lost.
export function editField(expression, key, value) {
  const entries = partialFields(expression)
  if (!entries)
    throw Error('This part has a complete replacement. Restore it before editing individual fields.')
  if (!/^[A-Za-z]\w*$/.test(key)) throw Error(usage)
  const edits = new Map(Object.entries(entries))
  if (value === undefined) edits.delete(key)
  else {
    const entry = compactMeasures(String(value))
    if (fields(entry).length !== 1 || entry === '' || /[=;#\s]/.test(entry)) throw Error(usage)
    edits.set(key, entry)
  }
  if (edits.size) return 'with(' + [...edits].map(([k, v]) => k + '=' + v).join(',') + ')'
}

export function reviseExpression(original, edit) {
  if (!patch.test(edit)) return edit
  const call = readCall(original)
  if (!call) throw Error(usage)
  const { name, args, opts, suffix } = call
  const changed = new Map(Object.entries(partialFields(edit)))
  // Upgrading an upright to the four-coordinate form preserves its axis.
  let signature = positional(name, args.length)
  if (name === 'post' && (args.length === 4 || changed.has('x0') || changed.has('x1'))) {
    signature = positional('post', 4)
    if (args.length === 2) args.splice(0, 2, '0', args[0], '0', args[1])
  }
  for (const [key, value] of changed) {
    const at = signature.indexOf(key)
    if (at === -1) opts.set(key, value)
    else args[at] = value
  }
  const entries = [...args, ...[...opts].map(([key, v]) => key + '=' + v)]
  return name + '(' + entries.join(',') + ')' + suffix
}
