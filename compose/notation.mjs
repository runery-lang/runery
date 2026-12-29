import { selectEditedConstructions } from './foundation-ink.mjs'
import { connectorSweep, sweepPath } from './connector-sweep.mjs'
import { portCoordinates } from './outline-ports.mjs'
import { logicalRows } from './language.mjs'
import { controlFields } from './control-fields.mjs'
import { brush } from './brush.mjs'
import {shortParts} from './short-parts.mjs'
import { settings } from './letter-settings.mjs'
import {book, derive} from './derive.mjs'
// A blank program and an optional starting design use the same strokes,
// parts, measurements and edits.
import { compactMeasures } from './measure-text.mjs'
import { reviseExpression } from './part-options.mjs'
import { resolveDesign } from './design-source.mjs'
import { clipPart, inkCenter } from './ink-parts.mjs'
import { construction } from './constructions.mjs'
import { instantiate, argumentsOf, measurements, localMeasurements, substitute } from './piece-values.mjs'
import { spine } from './pen.mjs'
import { hint } from '../dist/validation.js'

const { sin, cos, atan2, PI, abs, min, max } = Math
const rad = (a) => (a * PI) / 180,
  deg = (a) => (a * 180) / PI
const compass = { E: 0, N: 90, W: 180, S: 270, NE: 45, NW: 135, SW: 225, SE: 315 }

export { settings } from './letter-settings.mjs'

const N = String.raw`-?\d*\.?\d+`
const point = new RegExp(
  `^(${N}),(${N})(?:,(${N}))?(?:@(${N}|[NSEW]{1,2}))?(?:,(${N}))?(?:~(${N}))?(?:\\|(${N}),(${N}))?(?::([a-z]\\w*))?$`,
)
const KEY = String.raw`U\+[0-9A-Fa-f]{4,6}|_[A-Za-z]\w*|\S(?:\.[a-z]\w*)?`
const line = new RegExp(`^(${KEY})(?:/([A-Za-z]\\w*))?\\s*:(?:\\s+|$)(.*)$`, 'u')
const REF =
  /^(U\+[0-9A-Fa-f]{4,6}|_[A-Za-z]\w*|_(?=[.[]|$)|[^\s_.[\]])?(?:\.?([A-Za-z]\w*))?(?:\[(\w+):(\w+)\])?$/u
const options = ['w', 't', 's', 'e', 'soft', 'sx', 'sy', 'oval', 'segments']
const words = ['loop', 'fill', 'cut', 'plain', 'fx', 'fy', 'rot', 'cw', 'ccw', 'at', 'to', 'path', 'anchor', 'adv']
const known = [...words, ...options.map((k) => k + '=')]

export const keyOf = (k) => (/^U\+/i.test(k) ? String.fromCodePoint(parseInt(k.slice(2), 16)) : k)
const isPiece = (k) => k.length > 1 && k[0] === '_'

function value(name, raw) {
  const [, kind] = settings[name],
    n = Number(raw)
  if (Array.isArray(kind)) {
    if (!kind.includes(raw)) throw Error(name + ' takes ' + kind.join(' or ') + ', not `' + raw + '`')
    return raw
  }
  if(kind==='letters'){
    if(!/^[A-Za-z&]+$/.test(raw))throw Error('Use a list of letters such as fairKeys CSG')
    return raw
  }
  if (kind === 'end') return ending(raw, name)
  if (raw === undefined || raw === '' || !Number.isFinite(n))
    throw Error(name + ' needs a number, not `' + raw + '`')
  if (kind === 'positive' && n <= 0) throw Error(name + ' must be more than 0')
  return n
}
function ending(raw, name) {
  if (['cut', 'flat', 'round'].includes(raw) || /^_[A-Za-z]\w*$/.test(raw)) return raw
  if (raw !== '' && Number.isFinite(+raw)) return +raw
  throw Error(
    name +
      ' takes cut, flat, round, an angle or a _piece, not `' +
      raw +
      '`' +
      hint(raw, ['cut', 'flat', 'round']),
  )
}
const selectors = [
  'horizontal',
  'vertical',
  'diagonal',
  'rising',
  'falling',
  'round',
  'straight',
  'caps',
  'lower',
  'joined',
  'ends',
]
function pairs(text, allowed, what) {
  const out = {}
  for (const t of text.split(/\s+/).filter(Boolean)) {
    const m = t.match(/^([a-z]+)=(.+)$/)
    if (!m || !allowed.includes(m[1]))
      throw Error(what + ' doesn’t know `' + t + '`' + hint(t.split('=')[0], allowed))
    if (m[1] === 'letters') out.letters = [...m[2]]
    else if (Number.isFinite(+m[2])) out[m[1]] = +m[2]
    else throw Error(what + ' ' + m[1] + ' needs a number, not `' + m[2] + '`')
  }
  return out
}


// "R.alt" can itself be a glyph. The explicit replace keyword leaves
// dotted names intact and makes a one-line edit independent of file order.
const revision = new RegExp(
  '^replace\\s+(' + KEY + ')(?:/([A-Za-z]\\w*))?\\.([A-Za-z]\\w*)\\s*:(?:\\s+|$)(.*)$', 'u'
)
export function editOf(raw) {
  const m = raw.trim().match(revision)
  if (!m) return
  const key = keyOf(m[1]) + (m[2] ? '/' + m[2] : '')
  return {key, part:m[3], id:key+'.'+m[3], expression:m[4].replace(/\s+#.*$/, '').trim()}
}

// Replacements happen before numeric substitution. A new expression can
// therefore use the original piece's parameters and its other named anchors.
// Make the two implicit names available to links and replace as well.
function bayParts(term, height='$x') {
  const bay=term.trim().match(/^bay\((.+)\)$/)
  if(bay)return ['s=post(0,'+height+',head=left)','a=arch('+bay[1]+',smooth=on)']
}
function clauses(body, visit) {
  return body.split(';').flatMap(t=>bayParts(t)??[t]).map(term=>{
    const m=term.match(/^(\s*([A-Za-z]\w*)\s*=\s*)(.*?)(\s*)$/)
    if(!m || m[2]==='adv' || (options.includes(m[2])&&/^(-?[\d.]+|cut|flat|round|_\w+)?(\s|$)/.test(m[3])))return term
    return m[1]+visit(m[2],m[3])+m[4]
  }).join(';')
}
export function authoredPart(source,{key,part,id}) {
  if(!source.has(key))throw Error('No drawing for '+key+hint(key, [...source.keys()]))
  const names=[]
  let result
  clauses(source.get(key),(name,body)=>{
    names.push(name)
    if(name===part){
      if(result!==undefined)throw Error('Name each part of '+key+' once to replace '+id)
      result=body
    }
    return body
  })
  if(result===undefined)throw Error('No named clause '+id+hint(part,names)+'. Use links on '+key+' to find its source.')
  return result
}
function applyEdits(source,edits,errors) {
  for(const edit of edits.values()){
    try{
      const {key,part,id,expression}=edit
      if(!expression||expression.includes(';'))throw Error('Give '+id+' one drawing expression or default')
      authoredPart(source,edit)
      if(expression!=='default')
        source.set(key,clauses(source.get(key),(name,original)=>name===part?reviseExpression(original,expression):original))
    }catch(e){errors.push('Cannot edit '+edit.id+' — '+e.message)}
  }
}

/** Read a source text. Nothing is drawn yet. Problems are collected, not thrown,
 *  so one typing mistake never hides the other letters. */
export function parse(text, overrides, files) {
  if(overrides!==undefined && (!overrides || typeof overrides!=='object' || Array.isArray(overrides)))
    throw Error('Give values as an object of named measurements')
  const head = {},
    formulas = Object.create(null),
    source = new Map(),
    edits = new Map(),
    preamble = [],
    rules = [],
    intents = [],
    styles = [],
    sides = {},
    kern = new Map(),
    errors = []
  let join, serif
  const locations = new Map(), diagnostics = [], deferred = []
  let rows
  try {
    rows = logicalRows(text, files, (message, location) => {
      errors.push(message)
      diagnostics.push({rule:'syntax', severity:'error', key:'', message, ...location})
    })
    text = rows.map(r => r.text).join('\n')
  } catch (error) {
    errors.push(error.message)
    rows = []
    text = ''
  }
  const derivations=[], counters=new Map()
  const {text: expanded, generated, design} = resolveDesign(text,overrides,errors)
  if (generated) rows = rows.filter(r => !/^foundation(?:\s|$)/.test(r.text))
  const foundation = design && { ...design, managed:new Set() }
  let row=0
  for (const raw of expanded.split('\n')) {
    row++
    let l = (/^\s*#:/.test(raw) ? raw : raw.replace(/(^|\s)#(?!:\s).*$/, '$1')).trim()
    if (!l) continue
    try {
      l = compactMeasures(l)
      const m = l.match(line)
      if (m) {
        const key = keyOf(m[1])
        const id = m[2] ? key + '/' + m[2] : key
        const origin = rows[row - 1 - (generated ?? 0)]
        if (origin) {
          const file = files?.find(f => f.start <= origin.line && f.end >= origin.line)
          const location = { file: file?.name, line: origin.line - (file?.start ?? 1) + 1, original: origin.original }
          if (locations.has(id)) diagnostics.push({ rule: 'duplicate_drawing', severity: 'warning', key: id,
            message: 'Later drawing replaces ' + id, ...location, previous: locations.get(id) })
          locations.set(id, location)
          const labels = new Set()
          for (const clause of m[3].split(';')) {
            const label = clause.trim().match(/^([A-Za-z]\w*)=/)?.[1]
            if (!label || options.includes(label) || label === 'adv') continue
            if (labels.has(label)) diagnostics.push({ rule: 'duplicate_part', severity: 'warning', key: id,
              message: 'Later part replaces ' + id + '.' + label, ...location })
            labels.add(label)
          }
        }
        source.set(id, m[3])
        if(foundation&&!m[2]) {
          if(row<=generated)foundation.managed.add(key)
          else foundation.managed.delete(key)
        }
        continue
      }
      if (/^replace(?:\s|$)/.test(l)) {
        const edit=editOf(l)
        if(!edit)throw Error('Write replace R.leg: &bowl[waist] 475,0 e=flat')
        if(edits.has(edit.id))throw Error('Duplicate replacement for '+edit.id)
        edits.set(edit.id,edit)
        continue
      }
      if (/^counters(?:\s|$)/.test(l)) {
        const match=l.match(/^counters\s+(\S+)(?:\s+([0-9]+))?$/u)
        if(!match)throw Error('Use counters abego or counters B 2')
        for(const k of match[1])counters.set(k,Number(match[2]??1))
        preamble.push(l)
        continue
      }
      if (/^derive(?:\s|$)/.test(l)) {
        derivations.push(l.slice(6).trim())
        continue
      }
      if (/^serif(?:\s|$)/.test(l)) {
        if(l!=='serif book')throw Error('Use serif book on its own line')
        serif=book
      }
      preamble.push(l)
      if(l==='serif book')continue
      const [first] = l.split(/[\s=]/),
        rest = l.slice(first.length).trim()
      if (first === 'let') continue
      if (['rule','style','sides','join','kern'].includes(first)) {
        deferred.push({ first, raw: rest })
      } else if (first === 'intend') {
        const q = rest.match(/^([a-z_]+)\s+(\S+?)(?:\s+max=([\d.]+))?\s*:\s*(\S.*)$/)
        if (!q) throw Error('write `intend rule_name letters: the reason`')
        intents.push({
          rule: q[1],
          keys: q[2] === '*' ? '*' : [...q[2]],
          reason: q[4],
          ...(q[3] && { max: +q[3] }),
        })
      } else {
        const t = l.split(/[\s=]+/)
        if (!Object.hasOwn(settings, t[0])) {
          if (/^\S+:/.test(l)) throw Error('put a space after the colon')
          throw Error(
            'unknown setting `' +
              t[0] +
              '`' +
              hint(t[0], [...Object.keys(settings), 'rule', 'intend', 'style', 'sides', 'join', 'let']),
          )
        }
        if (t.length % 2) throw Error('settings are `name value` pairs')
        for (let i = 0; i < t.length; i += 2) {
          if (!Object.hasOwn(settings, t[i]))
            throw Error('unknown setting `' + t[i] + '`' + hint(t[i], Object.keys(settings)))
          const name = t[i], raw = t[i+1]
          if (raw.includes('$') && ['number','positive','end'].includes(settings[name][1])) {
            formulas[name] = raw
            delete head[name]
          } else {
            head[name] = value(name, raw)
            delete formulas[name]
          }
        }
      }
    } catch (e) {
      errors.push(l.slice(0, 48) + (l.length > 48 ? '…' : '') + ': ' + e.message)
    }
  }
  for (const row of derivations) {
    try { derive(row,source,serif || head.dot || formulas.dot,head.motif) } catch(e) { errors.push(e.message) }
  }
  selectEditedConstructions(source, edits)
  applyEdits(source,edits,errors)
  const full = Object.fromEntries(Object.entries(settings).map(([k, [v]]) => [k, head[k] ?? v]))
  // Resolve measurements and metrics together, including inherited settings.
  // A formula must never see its own default while it is still pending.
  // Retain the authored values for incremental file edits and retuning.
  const bindings = {...head, ...formulas}
  const explicit = Object.keys(formulas)
  for (const [k,v] of Object.entries(serif??{})) {
    if(Object.hasOwn(bindings,k))continue
    if(String(v).startsWith('$'))formulas[k]=v
    else full[k]=v
  }
  if (full.thin === undefined && !formulas.thin) formulas.thin = '$thick'
  if (full.asc === undefined && !formulas.asc) formulas.asc = '$(max(cap,x))'
  full.desc ??= -200
  for (const key of Object.keys(formulas)) full[key] = undefined
  const {inputs,values} = measurements(preamble,full,overrides,errors,formulas,value)
  for (const key of explicit) {
    if (full[key] !== undefined) head[key] = full[key]
    else full[key] = settings[key][0]
  }
  full.thin ??= full.thick
  full.asc ??= Math.max(full.cap, full.x)
  full.desc ??= -200
  const scope = Object.keys(values).length ? {...full,...values} : full
  for (const { first, raw } of deferred) {
    try {
      const rest = substitute(raw,scope)
      if (first === 'rule') {
        const list = rest.split(/\s+/),
          when = list.filter((t) => !t.includes('='))
        for (const w of when)
          if (!selectors.includes(w)) throw Error('rule doesn’t know `' + w + '`' + hint(w, selectors))
        const what = pairs(list.filter((t) => t.includes('=')).join(' '), ['w', 'past', 'letters'], 'rule')
        if (what.w === undefined && what.past === undefined)
          throw Error('rule needs an effect, such as w=.9 or past=10')
        rules.push({ when, ...what })
      } else if (first === 'style') {
        const q = rest.match(/^([A-Za-z]\w*)\s*(.*)$/)
        if (!q) throw Error('write `style Bold thick=150 thin=110`')
        styles.push({
          name: q[1],
          ...pairs(q[2], ['thick', 'thin', 'wide', 'weight', 'slant', 'gap'], 'style ' + q[1]),
        })
      } else if (first === 'kern') {
        const match = rest.match(/^(\S{2})\s+([+-]?\d+(?:\.0+)?)$/u)
        if (!match || !Number.isSafeInteger(+match[2])) throw Error('Use kern mu +20 with an integer adjustment')
        if (kern.has(match[1])) throw Error('Duplicate kern pair ' + match[1])
        kern.set(match[1], +match[2])
      } else if (first === 'sides') {
        for (const t of rest.split(/\s+/)) {
          const q = t.match(new RegExp(`^(\\S)=(${N})(?:,(${N}))?$`, 'u'))
          if (!q) throw Error('write `sides n=48,44 o=30`, left then right')
          sides[q[1]] = [+q[2], +(q[3] ?? q[2])]
        }
      } else if (first === 'join' && rest.startsWith('sweep ')) {
        join=connectorSweep(rest,full.slant)
      } else if (first === 'join') {
        const q = rest.match(new RegExp(`^(${N})@(${N}),(${N})(?:\\s+high=(${N})(?:@(${N}))?)?$`))
        if (!q) throw Error('write `join height@angle,weight`, for example join 180@35,30')
        join = { y: +q[1], d: +q[2], w: +q[3], ...(q[4] && { high: { y: +q[4], d: +(q[5] ?? 0) } }) }
      }
    } catch (e) { errors.push(first + ' ' + raw + ': ' + e.message) }
  }
  for(const [key,row] of source)source.set(key,row.replace(/→|->/g,';flow;'))
  for (const [key,row] of source) {
    const marker = row.match(/(?:^|;\s*)~/)
    if (!marker) continue
    const start = marker.index + marker[0].length - 1
    try {
      source.set(key,row.slice(0,start) + shortParts(row.slice(start).replace(/;\s*~/g,';'),scope))
    } catch(e) { errors.push(key+': '+e.message) }
  }
  if (full.cell === 'authored' && !full.mono) errors.push('Set a mono width for authored cell positions')
  let controls
  if (text.includes('# @control')) {
    try { controls = controlFields(text,inputs) }
    catch (e) { errors.push('Control — ' + e.message) }
  }
  return { locations, diagnostics, ...(controls && { controls }), counters, head: full, given: head, bindings, inputs, values, scope, source, ...(foundation && {foundation}), edits, preamble, rules, intents, styles, sides, kern, join, errors }
}

export const box = (items) => {
  const p = items.flatMap((i) => (i.path ? i.path.contours.flatMap((c) => c.edges.map((e) => e[0])) : i.k)),
    x = p.map((q) => q[0]),
    y = p.map((q) => q[1])
  return [min(...x), min(...y), max(...x), max(...y)]
}
// Layout uses the authored knot box for pens and the true outline bounds for paths.
export function designBox(items) {
  const boxes = items.map((q) => {
    if (!q.path) return box([q])
    const { left, bottom, right, top } = q.path.bounds
    return [left, bottom, right, top]
  })
  return [0, 1, 2, 3].map((i) => (i < 2 ? min : max)(...boxes.map((b) => b[i])))
}
// Moves act on the centre line, so weight survives stretching. Headings follow.
export const move = (it, [a, b, c, d, e, f]) => {
  const flip = a * d - b * c < 0,
    lin = (x, y) => [a * x + c * y, b * x + d * y]
  return {
    ...it,
    ...(it.landmarks && {landmarks:Object.fromEntries(Object.entries(it.landmarks).map(([k,[x,y]])=>{
      const [u,v]=lin(x,y)
      return [k,[u+e,v+f]]
    }))}),
    ...(it.brushReport?.warnings.length && {brushReport:{...it.brushReport,warnings:it.brushReport.warnings.map(w=>{
      const [u,v]=lin(...w.at)
      return {...w,at:[u+e,v+f]}
    })}}),
    ...(it.brushEdges && {brushEdges:it.brushEdges.map(edge=>edge.map(([x,y])=>{
      const [u,v]=lin(x,y)
      return [u+e,v+f]
    }))}),
    ...(it.path && {
      path: flip ? it.path.transform([a, b, c, d, e, f]).reverse() : it.path.transform([a, b, c, d, e, f]),
    }),
    // A numeric cut turns with the stroke.
    ...Object.fromEntries(
      ['s', 'e'].flatMap((n) => {
        if (typeof it[n] !== 'number') return []
        const v = lin(cos(rad(it[n])), sin(rad(it[n])))
        return [[n, deg(atan2(v[1], v[0]))]]
      }),
    ),
    k: it.k.map(([x, y, w, o = {}]) => {
      const n = { ...o },
        q = lin(x, y)
      if (n.d !== undefined) {
        const v = lin(cos(rad(n.d)), sin(rad(n.d)))
        n.d = deg(atan2(v[1], v[0]))
      }
      if (flip) {
        if (n.b) n.b = -n.b
        if (n.l || n.r) [n.l, n.r] = [n.r, n.l]
      }
      return [q[0] + e, q[1] + f, w, n]
    }),
  }
}
function index(it, name, where) {
  if (/^\d+$/.test(name)) {
    if (+name >= it.k.length) throw Error(where + ' has points 0 to ' + (it.k.length - 1) + ', not ' + name)
    return +name
  }
  if (name === 'start') return 0
  if (name === 'end') return it.k.length - 1
  const i = it.k.findIndex((k) => k[3]?.name === name)
  if (i < 0) {
    const labels = it.k.flatMap((k) => k[3]?.name ?? [])
    throw Error(where + ' has no point called ' + name + hint(name, [...labels, 'start', 'end']))
  }
  return i
}
// Keep the exact curve: headings at the kept points are frozen.
function slice(it, from, to, where) {
  if (it.fill || it.path) throw Error(where + ' is a filled shape, so it has no stretch to take')
  const S = spine(it.k, it.loop),
    n = it.k.length,
    a = index(it, from, where),
    b = index(it, to, where)
  if (a === b || (!it.loop && b < a)) throw Error(where + '[' + from + ':' + to + '] is empty')
  const id = []
  for (let i = a; ; i = (i + 1) % n) {
    id.push(i)
    if (i === b || id.length > n) break
  }
  return {
    ...it,
    loop: false,
    ...(it.oval && {oval:undefined}),
    ...(a && { s: undefined }),
    ...(b !== n - 1 && { e: undefined }),
    k: id.map((i) => [
      it.k[i][0],
      it.k[i][1],
      it.k[i][2],
      { ...it.k[i][3], d: deg((S.find((q) => abs(q.u - i) < 1e-9) ?? S[0]).g) },
    ]),
  }
}
const plural = (s) => s.trim().split(/\s+/)

const lean = /^-[\d.]+,-?[\d.]+$/
export const outlineRequired = 'Use closed outlines in scratch mode (path M… C… Z or fill).'

/** Resolve one letter to strokes with real coordinates. Every stroke remembers
 *  where it was first drawn, however many letters it passed through. */
export function expand(key, F, options = {}) {
  try {
    return expandDrawing(key, F, options)
  } catch (error) {
    const variant = options.style && key + '/' + options.style
    // A missing reference has no declaration. Report the site that used it.
    if (F.source.has(key) || F.source.has(variant))
      error.drawingPath ??= [...(options.trail ?? []), F.source.has(variant) ? variant : key]
    throw error
  }
}

function expandDrawing(key, F, { style, outline, trail = [], memo, dependencies, renderBrush=brush, outlinesOnly, args, onClause } = {}) {
  if (trail.includes(key)) throw Error('links go in a circle: ' + [...trail, key].join(' → '))
  const instance = args ? key + JSON.stringify(args) : key
  if (memo?.has(instance)) return memo.get(instance)
  const links = new Set()
  // Keep attempted reads too. A broken borrower still needs review when its source changes.
  const reads = dependencies?.get(key) ?? new Map()
  dependencies?.set(key, reads)
  const raw = (style && F.source.get(key + '/' + style)) ?? F.source.get(key)
  if (raw === undefined) throw Error('uses ' + key + ', which is not drawn yet')
  const scope = F.scope ?? F.head
  const { body, locals: initial } = instantiate(raw, scope, key, args)
  let locals = initial
  const parts = [],
    anchors = {}
  let adv, script, ports
  const find = (name) => parts.filter((p) => p.name === name)
  const names = () => [...new Set(parts.map((p) => p.name))]
  const free = (name) => {
    let n = name,
      i = 2
    while (find(n).length) n = name + i++
    return n
  }
  function fetch(k, part, a, b, label, values) {
    let got
    if (k === undefined) got = find(part)
    else {
      const ref = k + (part ? '.' + part : '')
      links.add(ref)
      reads.set(ref, k)
      got = expand(k, F, { style, outline, trail: [...trail, key], memo, dependencies, renderBrush, outlinesOnly, args: values }).items
      if (part) {
        const all = [...new Set(got.map((i) => i.name))]
        got = got.filter((i) => i.name === part).map(({seam,...q})=>q)
        if (!got.length)
          throw Error(
            k + ' has no part called `' + part + '`' + (hint(part, all) || '. It has ' + all.join(', ')),
          )
      }
    }
    if (!got.length) throw Error('nothing here is called `' + part + '`')
    return a === undefined ? got : got.map((i) => slice(i, a, b, label))
  }
  // A bare name is local. A qualified name reads another drawing, like a stroke link.
  function target(ref) {
    const dot = ref.lastIndexOf('.')
    if (dot < 0 && (find(ref).length || !F.source.has(keyOf(ref))))
      return fetch(undefined, ref, undefined, undefined, ref)
    return fetch(
      keyOf(dot < 0 ? ref : ref.slice(0, dot)),
      dot < 0 ? undefined : ref.slice(dot + 1),
      undefined,
      undefined,
      ref,
    )
  }
  function marked(items,point) {
    return items.filter(q=> (q.landmarks && Object.hasOwn(q.landmarks,point)) ||
      q.k.some(k=>k[3]?.name===point))
  }
  function query(token, axis) {
    const m = token.match(/^&([^\[]+)\[([\w.]+%?)\](.*)$/u)
    if (!m) throw Error('Use &part[point] or &letter.part[50%]')
    const [, ref, where, suffix] = m
    const items = target(ref)
    const [x, y, r, t] = designBox(items)
    const positions = {
      center: [(x + r) / 2, (y + t) / 2],
      west: [x, (y + t) / 2],
      east: [r, (y + t) / 2],
      north: [(x + r) / 2, t],
      south: [(x + r) / 2, y],
    }
    let point, angle
    const slice = where.match(/^(row|col|west|east|north|south)(\d+(?:\.\d+)?)%$/)
    const hits=items.length>1 ? marked(items,where) : items
    if(hits.length>1)throw Error(ref+' has more than one point called '+where)
    const q=hits[0]??items[0]
    if (slice) point=inkCenter(items,slice[1],Number(slice[2])/100,ref+'['+where+']')
    else if (hits.length===1 && q.landmarks && Object.hasOwn(q.landmarks,where)) point=q.landmarks[where]
    else if (Object.hasOwn(positions, where) && !q.k.some((k) => k[3]?.name === where)) point = positions[where]
    else {
      if (hits.length !== 1 || q.path) throw Error(ref + ' needs one stroke for ' + where)
      const fraction = where.endsWith('%')
      const i = fraction ? undefined : index(q, where, ref)
      if (!fraction) point = q.k[i]
      if (fraction || suffix.includes('@tangent')) {
        if (q.fill) throw Error('Use a pen stroke for distance or tangent')
        const S = spine(q.k, q.loop)
        const u = fraction ? Number(where.slice(0, -1)) / 100 : undefined
        if (fraction && !(u >= 0 && u <= 1)) throw Error('Distance must be 0% to 100%')
        const d = fraction ? u * S.at(-1).s : S.find((v) => abs(v.u - i) < 1e-9).s
        const j = S.findIndex((v) => v.s >= d),
          b = S[j],
          a = S[Math.max(0, j - 1)]
        const f = j ? (d - a.s) / (b.s - a.s) : 0
        point ??= a.p.map((v, k) => v + (b.p[k] - v) * f)
        angle = deg(a.g + atan2(sin(b.g - a.g), cos(b.g - a.g)) * f)
      }
    }
    if (axis === 'outer' || axis === 'inner') {
      const side = slice?.[1]
      if (!side || side === 'row' || side === 'col')
        throw Error('Measure ' + axis + ' on a side such as &part[east50%].' + axis)
      const center = side === 'north' || side === 'south' ? point[1] : point[0]
      const positive = side === 'north' || side === 'east'
      return center + (positive === (axis === 'outer') ? 0.5 : -0.5) * point[2]
    }
    if (axis === 'thickness') {
      if (!slice) throw Error('Measure thickness on a section such as &part[west20%].thickness')
      return point[2]
    }
    if (axis === 'x' || axis === 'y') return point[axis === 'x' ? 0 : 1]
    if (suffix.includes('@tangent') && angle === undefined) throw Error('A box has no tangent')
    const coords = point
      .slice(0, 2)
      .map((v) => v.toFixed(7))
      .join(',')
    return coords + (angle === undefined ? suffix : suffix.replace('@tangent', '@' + angle.toFixed(6)))
  }
  function segment(text) {
    // Expand shorthand through normal clauses so dependency tracking and
    // placement retain the original source of every borrowed component.
    const bay=bayParts(text,F.head.x)
    if(bay){
      if(find('s').length||find('a').length)throw Error('Bay needs the names s and a')
      return bay.forEach(segment)
    }
    const chain=text.match(/^chain\((\w+),(\d+)\)$/)
    if(chain){
      const [,ref,count]=chain
      if(+count<1||+count>64)throw Error('Use 1 to 64 links in a chain')
      if(parts.length) throw Error('Start the drawing with chain')
      const source=fetch(keyOf(ref))
      const steps=source.filter(q=>q.landmarks?.base && q.landmarks?.exit)
      if(steps.length!==1||source.filter(q=>q.name===steps[0].name).length!==1)throw Error('Chain needs one part with base and exit')
      segment(ref)
      const step=steps[0]
      let tail=step.name
      for(let j=1;j<+count;j++){
        segment(ref+'.'+step.name+' pin base at &'+tail+'[exit]')
        tail=parts.at(-1).name
      }
      return
    }
    const invert=text.match(/^invert\((\w+(?:\.\w+)?)(?:,(-?[\d.]+))?\)$/)
    if(invert)return segment(invert[1]+' fx fy='+(Number(invert[2]??F.head.x)/2))
    const tittle=text.match(/^tittle\(([^,()]+),([^,()]+)\)$/)
    if(tittle)return segment('dot('+tittle[1]+') above s gap='+tittle[2])
    let s = text,
      name
    const def = s.match(/^([A-Za-z]\w*)\s*=\s*(.*)$/)
    // `s=round` is an ending, `s=60,0 60,500` is a part called s.
    if (
      def &&
      def[1] !== 'adv' &&
      !(options.includes(def[1]) && /^(-?[\d.]+|cut|flat|round|_\w+)?(\s|$)/.test(def[2]))
    ) {
      name = def[1]
      s = def[2]
      // `left=stem=120,0 120,700` names one stroke twice. The first name is the one it takes here.
      s = s.replace(/^[A-Za-z]\w*\s*=\s*(?=-?[\d.]+,)/, '')
      if (words.includes(name)) throw Error('`' + name + '` is a word of the notation, pick another name')
      if (!s) throw Error(name + ' is empty')
    }
    if (name && onClause) onClause(name,s)
    if (/^-[A-Za-z]\w*$/.test(s)) {
      const n = s.slice(1)
      if (!find(n).length) throw Error('can’t remove `' + n + '`, it isn’t here' + hint(n, names()))
      for (let i = parts.length; i--; ) if (parts[i].name === n) parts.splice(i, 1)
      return
    }
    // Metadata only. The author supplies the complete closed join geometry.
    if (/^ports\s/.test(s)) {
      if (ports || !/^ports (in|(?:out|both)(?:\.high)?)$/.test(s)) throw Error('Use one ports in, ports out or ports both')
      if (!F.join) throw Error('Outline ports need a join line for the shared measurement')
      ports = s.slice(6)
      if (ports.endsWith('.high') && !F.join.high) throw Error('High ports need high= on the join line')
      script = true
      return
    }
    const wide = s.match(/^adv\s*=?\s*(\S+)$/)
    if (wide) {
      adv = +wide[1]
      if (!(adv > 0)) throw Error('adv needs a positive number')
      return
    }
    const mark = s.match(new RegExp(`^anchor\\s+(\\w+)\\s+(${N}),(${N})$`))
    if (mark) {
      anchors[mark[1]] = [+mark[2], +mark[3]]
      return
    }
    let its = [],
      cur,
      fresh = true
    const shifts = [],
      own = () => {
        if (!cur) its.push((cur = { name: name ?? 'part', k: [], own: true }))
        return cur
      },
      all = (f) => {
        its = its.map(f)
        cur = undefined
      },
      need = (t) => {
        if (!its.length) throw Error('`' + t + '` needs a stroke or a link before it')
      }
    if (/^brush\s/.test(s)) {
      if (outlinesOnly) throw Error(outlineRequired)
      if (!outline) throw Error('brush needs a path reader')
      its.push({ name: name ?? 'part', k: [], ...renderBrush(s.slice(5).trim(), outline), own: true })
      s = ''
    }
    const by = s.match(/^(cut\s+)?path\s+(.*)$/)
    if (by) {
      if (!outline) throw Error('path isn’t available here')
      const at = by[2].search(/Z\s*(?=[^MLHVCSQXYUFTZ\s\d.-]|$)/)
      const d = at < 0 ? by[2] : by[2].slice(0, at + 1)
      its.push({ name: name ?? 'part', k: [], path: outline(portCoordinates(sweepPath(d,F.join),F.join,F.styles?.find(v=>v.name===style)?.slant ?? F.head.slant)), cut: !!by[1], own: true })
      s = at < 0 ? '' : by[2].slice(at + 1)
    }
    const tokens = s ? plural(s) : []
    for (let i = 0; i < tokens.length; i++) {
      const measured = tokens[i].startsWith('&') && tokens[i].includes('[')
      const t = measured ? query(tokens[i]) : tokens[i]
      let m
      const native = !measured && t.includes('(') && construction(t,F.head)
      if (native) {
        // Allow leading cut/plain in the same position as on a pen stroke.
        const prefix=cur && !cur.k.length ? its.pop() : {}
        for(const item of native.parts??[native]){
          cur={...prefix,...item,name:name??item.name??'part',own:true}
          its.push(cur)
          if(item.path)cur=undefined
        }
        continue
      }
      // `v.serif -8,0` moves a link, as `+-8,0` does. A stroke needs a second point.
      if (!measured && its.length && !cur && lean.test(t) && !point.test(tokens[i + 1] ?? '')) {
        const [x, y] = t.split(',')
        shifts.push([+x, +y])
      } else if ((m = t.match(point))) {
        const o = own(),
          w = m[3] ?? m[5]
        if (m[3] !== undefined && m[5] !== undefined) throw Error('`' + t + '` has two weights')
        o.k.push([
          +m[1],
          +m[2],
          w === undefined ? undefined : +w,
          {
            ...(m[4] !== undefined && { d: compass[m[4]] ?? +m[4] }),
            ...(m[6] !== undefined && { b: +m[6] }),
            ...(m[7] !== undefined && { l: +m[7], r: +m[8] }),
            ...(m[9] && { name: m[9] }),
          },
        ])
        if (m[4] !== undefined && Number.isNaN(o.k.at(-1)[3].d))
          throw Error('`@' + m[4] + '` is not a direction')
        if (w !== undefined && !(+w > 0)) throw Error('the weight in `' + t + '` must be more than 0')
      } else if (t === 'loop' || t === 'fill') {
        const q = own(),
          a = q.k[0],
          b = q.k.at(-1)
        q[t] = true
        // Ending a loop on its first point says the same thing twice.
        if (t === 'loop' && q.k.length > 2 && abs(a[0] - b[0]) < 0.5 && abs(a[1] - b[1]) < 0.5)
          q.k = q.k.slice(0, -1)
      } else if ((m=t.match(/^(below|above|leftOf|rightOf)=(.*)$/))) {
        need(t)
        its=clipPart(its,m[1],m[2]?Number(m[2]):NaN)
        cur=undefined
      } else if (t === 'cut' || t === 'plain') {
        if (its.length) its.forEach((q) => (q[t] = true))
        else own()[t] = true
      } else if (t === 'in' || t === 'out' || t === 'out.high') {
        if (!F.join) throw Error('`' + t + '` needs a join line, for example join 180@35,30')
        own().k.push([0, 0, undefined, { join: t }])
        script = true
      } else if ((m = t.match(/^([a-z]+)=(.*)$/i)) && options.includes(m[1])) {
        const [, n, v] = m
        if (!its.length) own()
        if (n === 's' || n === 'e') {
          const end = ending(v, n)
          its.forEach((q) => (q[n] = end))
        } else {
          if (v === '' || !Number.isFinite(+v)) throw Error(n + ' needs a number, not `' + v + '`')
          if (n === 'segments' && (!Number.isInteger(+v) || +v < 1 || +v > 8))
            throw Error('segments must be a whole number from 1 to 8')
          if (n !== 'sx' && n !== 'sy' && !(+v > 0)) throw Error(n + ' must be more than 0')
          if (n === 'w') its.forEach((q) => (q.w = (q.w ?? 1) * +v))
          else if (n === 'sx' || n === 'sy') {
            need(t)
            const b = box(its),
              a = n === 'sx' ? +v : 1,
              c = n === 'sy' ? +v : 1
            all((q) => move(q, [a, 0, 0, c, b[0] * (1 - a), b[1] * (1 - c)]))
          } else
            its.forEach((q) => {
              q[n] = +v
              if (n === 't') q.k = q.k.map(([x, y, , o]) => [x, y, undefined, o])
            })
        }
      } else if ((m=t.match(/^scale=([^,]+)(?:,([^,]+))?$/))) {
        need(t)
        const x=Number(m[1]), y=Number(m[2] ?? m[1])
        if (![x,y].every(v=>Number.isFinite(v)&&v!==0))
          throw Error('Use nonzero factors for scale=x,y')
        all(q=>move(q,[x,0,0,y,0,0]))
      } else if (['rot','cw','ccw'].includes(t) && tokens[i+1]==='around') {
        need(t)
        const pivot=tokens[i+2]?.match(new RegExp('^('+N+'),('+N+')$'))
        if(!pivot)throw Error('Use '+t+' around x,y')
        i+=2
        const x=+pivot[1],y=+pivot[2],sign=t==='cw'?-1:1
        all(q=>move(q,t==='rot'?[-1,0,0,-1,2*x,2*y]:[0,sign,-sign,0,x+sign*y,y-sign*x]))
      } else if (t === 'cw' || t === 'ccw') {
        need(t)
        // Exact quarter turns keep horizontal and vertical handles exact.
        // Use one pivot for every stroke and attachment on the piece.
        const [left,bottom,right,top]=designBox(its)
        const x=(left+right)/2, y=(bottom+top)/2, sign=t==='cw'?-1:1
        all(q=>move(q,[0,sign,-sign,0,x+sign*y,y-sign*x]))
      } else if ((m=t.match(/^(fx|fy)=(.*)$/))) {
        need(t)
        const pivot=Number(m[2])
        if(!m[2]||!Number.isFinite(pivot))throw Error('Choose a numeric mirror axis, such as fx=300')
        all(q=>move(q,m[1]==='fx'?[-1,0,0,1,2*pivot,0]:[1,0,0,-1,0,2*pivot]))
      } else if (t === 'fx' || t === 'fy' || t === 'rot') {
        need(t)
        const b = box(its),
          a = t === 'fy' ? 1 : -1,
          c = t === 'fx' ? 1 : -1
        all((q) => move(q, [a, 0, 0, c, a < 0 ? b[0] + b[2] : 0, c < 0 ? b[1] + b[3] : 0]))
      } else if (['after', 'before', 'above', 'below'].includes(t) && its.length && tokens[i + 1]) {
        const other = designBox(target(tokens[++i])),
          self = designBox(its)
        const gap = tokens[i + 1]?.startsWith('gap=') ? Number(tokens[++i].slice(4) || NaN) : 0
        if (!Number.isFinite(gap)) throw Error('Use a numeric gap')
        const dx = t === 'after' ? other[2] + gap - self[0] : t === 'before' ? other[0] - gap - self[2] : 0
        const dy = t === 'above' ? other[3] + gap - self[1] : t === 'below' ? other[1] - gap - self[3] : 0
        all((q) => move(q, [1, 0, 0, 1, dx, dy]))
      } else if (t === 'pin' && its.length) {
        // Pin a chosen construction point, not the corner of a shape's
        // changing bounds. In particular a serif may grow beyond its origin.
        const pair = (raw) => {
          const value = raw?.startsWith('&') ? query(raw) : raw
          const match = value?.match(new RegExp('^(' + N + '),(' + N + ')$'))
          if (!match) throw Error('Use pin x,y at &part[point] or pin x,y at x,y')
          return [+match[1], +match[2]]
        }
        const point=tokens[++i]
        let origin
        if(/^[A-Za-z]\w*$/.test(point??'')){
          const points=marked(its,point).flatMap(q=>q.landmarks && Object.hasOwn(q.landmarks,point)
            ? [q.landmarks[point]] : q.k.filter(k=>k[3]?.name===point))
          if(points.length!==1)throw Error('Use one named pin point. Found '+points.length+' matching '+point)
          origin=points[0]
        } else origin=pair(point)
        const [x,y]=origin
        if (tokens[++i] !== 'at') throw Error('Use pin x,y at &part[point]')
        const [u, v] = pair(tokens[++i])
        all((q) => move(q, [1, 0, 0, 1, u - x, v - y]))
      } else if (t === 'at' || t === 'to') {
        need(t)
        const loc = tokens[++i] ?? ''
        const q = (loc.startsWith('&') ? query(loc) : loc).match(new RegExp(`^(${N}|-)(?:,(${N}))?$`))
        if (!q) throw Error('write `' + t + ' x` or `' + t + ' x,y`')
        const x = q[1] === '-' ? undefined : +q[1],
          y = q[2] === undefined ? undefined : +q[2],
          b = box(its),
          open = its.length === 1 && !its[0].loop && !its[0].fill && !its[0].path,
          start = open ? its[0].k[0] : [b[0], b[1]],
          end = open ? its[0].k.at(-1) : [b[2], b[3]]
        if (t === 'at')
          all((q) =>
            move(q, [1, 0, 0, 1, x === undefined ? 0 : x - start[0], y === undefined ? 0 : y - start[1]]),
          )
        else {
          const scale = [x, y].map((v, j) => {
            if (v === undefined) return 1
            const d = end[j] - start[j]
            if (abs(d) < 1) {
              if (abs(v - end[j]) < 1) return 1
              throw Error(
                '`to` can’t stretch a piece that starts and ends at the same ' +
                  'xy'[j] +
                  '. Use s' +
                  'xy'[j] +
                  '= or +',
              )
            }
            return (v - start[j]) / d
          })
          all((q) => move(q, [scale[0], 0, 0, scale[1], start[0] * (1 - scale[0]), start[1] * (1 - scale[1])]))
        }
      } else if ((m = t.match(new RegExp(`^(${N})>(${N})$`)))) {
        need(t)
        let hits = 0
        all((q) => ({
          ...q,
          k: q.k.map(([x, y, w, o]) => {
            if (abs(y - m[1]) >= 0.5) return [x, y, w, o]
            hits++
            return [x, +m[2], w, o]
          }),
        }))
        if (!hits) {
          const ys = [...new Set(its.flatMap((q) => q.k.map((k) => Math.round(k[1]))))].join(', ')
          throw Error('no point sits at height ' + m[1] + '. Heights here: ' + ys)
        }
      } else if ((m = t.match(new RegExp(`^\\+(${N})(?:,(${N}))?$`)))) {
        need(t)
        shifts.push([+m[1], +(m[2] ?? 0)])
      } else if ((m = t.match(new RegExp(`^\\[(\\w+)\\](=|\\+|(?=[-@]))(\\S+)$`)))) {
        need(t)
        const q = m[3].match(
          m[2] === '=' ? point : new RegExp(`^(?:(${N})(?:,(${N}))?(?:,(${N}))?)?(?:@(${N}|[NSEW]{1,2}))?$`),
        )
        if (!q) throw Error('cannot read `' + t + '`')
        if (its.length > 1) throw Error('`' + t + '` needs one stroke, not a whole letter')
        all((it) => {
          const n = index(it, m[1], name ?? it.name),
            k = [...it.k],
            old = k[n]
          if (m[2] !== '=')
            k[n] = [
              old[0] + +(q[1] ?? 0),
              old[1] + +(q[2] ?? 0),
              q[3] ? (old[2] ?? 0) + +q[3] : old[2],
              q[4] === undefined ? old[3] : { ...old[3], d: compass[q[4]] ?? +q[4] },
            ]
          else {
            const w = q[3] ?? q[5]
            k[n] = [
              +q[1],
              +q[2],
              w === undefined ? old[2] : +w,
              { ...old[3], ...(q[4] !== undefined && { d: compass[q[4]] ?? +q[4] }) },
            ]
          }
          return { ...it, k }
        })
      } else if ((m = t.match(/^(_[A-Za-z]\w*)\(([^()]*)\)(?:\.([A-Za-z]\w*))?(?:\[(\w+):(\w+)\])?$/))) {
        const [,piece,params,part,a,b] = m
        const linked = fetch(piece,part,a,b,t,argumentsOf(params,piece))
        its.push(...linked.map(q => ({...q, name:name ?? part ?? q.name, own:false})))
        cur = undefined
      } else if ((m = t.match(REF)) && (m[1] || m[2])) {
        let [, k, part, a, b] = m
        if (k && part && !t.slice(k.length).startsWith('.')) {
          k = undefined
          part = t.replace(/\[.*$/, '')
        } else if (k && !part && k.length === 1 && find(k).length) k = undefined
        if (k) k = keyOf(k)
        if (!k && !find(part).length) {
          const list = [...names(), ...known]
          throw Error(
            'unknown word `' +
              t +
              '`' +
              (hint(t, list) || (names().length ? '. Parts here: ' + names().join(', ') : '')),
          )
        }
        const got = fetch(k, part, a, b, t)
        // `stem 500>740` on its own adjusts that part in place.
        if (!i && !k && !name) fresh = false
        const target = name
        its.push(
          ...got.map((q) => ({ ...q, name: target ?? (part && k ? part : q.name), own: false, from: q.from })),
        )
        cur = undefined
      } else throw Error('cannot read `' + t + '`' + hint(t, known))
    }
    if (!its.length) return
    for (const q of its) {
      if (outlinesOnly && !q.path && !q.fill)
        throw Error(outlineRequired)
      if(q.path && ['s','e','w','t','soft','oval','loop','fill'].some(key=>q[key]!==undefined)){
        throw Error('Pen options do not affect a fixed outline. Edit the construction dimensions or use sx and sy')
      }
      if (q.segments && (q.path || q.fill || q.oval))
        throw Error('Use segments on a pen stroke. Fixed outlines, fills and oval pens already have defined edges.')
      if (q.oval && q.fill) throw Error('For a filled oval use ellipse(cx,cy,rx,ry)')
      if (q.fill && q.k.some((k) => k[2] !== undefined))
        throw Error('weights do nothing on a fill, remove them')
      if (q.fill && q.k.length < 3) throw Error('a fill needs three points')
      if (!q.fill && !q.path && q.k.length < 2) throw Error('a stroke needs two points')
    }
    const made = (shifts.length ? shifts : [[0, 0]]).flatMap(([dx, dy], copy) =>
      its.map((q) => ({ ...move(q, [1, 0, 0, 1, dx, dy]), ...(copy && { copy }) })),
    )
    if (!fresh) {
      const n = its[0].name,
        at = parts.findIndex((p) => p.name === n)
      for (let i = parts.length; i--; ) if (parts[i].name === n) parts.splice(i, 1)
      parts.splice(at, 0, ...made)
      return
    }
    if (name) {
      const at = parts.findIndex((p) => p.name === name)
      for (let i = parts.length; i--; ) if (parts[i].name === name) parts.splice(i, 1)
      for (const q of made) if (q.own) q.from = key + '.' + name
      if (at >= 0) return void parts.splice(at, 0, ...made)
    } else {
      // Two borrowed parts can share a name. Number the later ones.
      const seen = new Map()
      for (const q of made) {
        const id = q.name + '/' + (q.copy ?? 0)
        if (!seen.has(id)) seen.set(id, free(q.name))
        q.name = seen.get(id)
        if (q.own) q.from = key + '.' + q.name
      }
    }
    parts.push(...made)
  }
  // Evaluate dimensions after the previous clause has made its parts.
  // query() also records reads of other drawings for incremental rebuilds.
  let seam, repeat
  for (const text of body.split(';')) {
    if(['flow','corner','crossing'].includes(text.trim())){
      if(!parts.length||seam) throw Error('Put a join between two strokes')
      seam=text.trim()
      continue
    }
    const s = text.trim()
    if (s.startsWith('repeat(')) {
      const m=substitute(s,scope,locals,undefined,query).match(/^repeat\((\d+),(-?[\d.]+)\)$/)
      if(repeat || seam || !m || +m[1]<1 || +m[1]>64 || !Number.isFinite(+m[2]))
        throw Error('Use repeat 1 to 64 step distance with a group of shapes')
      repeat={start:parts.length,count:+m[1],step:+m[2]}
      continue
    }
    if (s==='endRepeat') {
      if (!repeat || seam || parts.length<=repeat.start) throw Error('Repeat needs a complete drawing')
      const originals=parts.slice(repeat.start)
      for(let i=1;i<repeat.count;i++){
        const labels=new Map()
        for(const q of originals){
          if(!labels.has(q.name))labels.set(q.name,free(q.name))
          parts.push({...move(q,[1,0,0,1,i*repeat.step,0]),name:labels.get(q.name)})
        }
      }
      repeat=undefined
      continue
    }
    if (/^let(?:\s|$)/.test(s)) {
      locals ??= Object.create(null)
      localMeasurements(s.slice(3),scope,locals,key,query)
    } else if (s) {
      const index=parts.length
      segment(substitute(s, scope, locals, undefined, query))
      if(seam) {
        if(parts.length!==index+1)throw Error('Use one stroke after a join')
        parts[index].seam=seam
        seam=undefined
      }
    }
  }
  if(repeat)throw Error('Close the repeat block')
  if(seam)throw Error("Missing stroke after join")
  if (ports && (!adv || parts.some(q=>!q.path || q.brushEdges)))
    throw Error('Outline ports require adv=width and closed path parts only')
  const result = { items: parts.map(({ own, copy, ...q }) => q), adv, anchors, links: [...links], script, ...(ports && {ports}) }
  memo?.set(instance, result)
  return result
}
export { isPiece }
const round = (v) => +v.toFixed(1)
/** Write strokes back as notation, with every link spelled out. */
export function write(items) {
  return items
    .map((q) => {
      const o = [q.name + '=']
      if (q.path) return q.name + '=' + (q.cut ? 'cut ' : '') + 'path ' + q.path.d
      if (q.fill) o.push('fill')
      for (const [x, y, w, p = {}] of q.k)
        o.push(
          round(x) +
            ',' +
            round(y) +
            (w === undefined ? '' : ',' + round(w)) +
            (p.d === undefined ? '' : '@' + round(p.d)) +
            (p.b ? '~' + round(p.b) : '') +
            (p.l || p.r ? '|' + round(p.l ?? 0) + ',' + round(p.r ?? 0) : '') +
            (p.name ? ':' + p.name : ''),
        )
      if (q.loop) o.push('loop')
      if (q.oval !== undefined) o.push('oval=' + q.oval)
      for (const n of ['w', 't', 's', 'e', 'soft', 'segments'])
        if (q[n] !== undefined) o.push(n + '=' + (typeof q[n] === 'number' ? round(q[n]) : q[n]))
      for (const n of ['cut', 'plain']) if (q[n]) o.push(n)
      return o.join(' ').replace('= ', '=')
    })
    .join('; ')
}
