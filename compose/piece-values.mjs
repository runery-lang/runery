// Measurements are numbers. A choice may fill a single named argument but
// cannot insert a command, read an object property or run host-language code.
import { hint } from '../dist/validation.js'

const ident = /^[A-Za-z]\w*$/
const value = /^-?(?:\d+\.?\d*|\.\d+)$/
const own = (obj, name) => Object.hasOwn(obj, name)

function number(n) {
  if (!Number.isFinite(n) || Math.abs(n) > 1e9) throw Error('Use finite drawing units up to 1,000,000,000')
  return +n.toFixed(7)
}

// A tilted ellipse has alternating longer and shorter arcs. Lean is
// the horizontal shift of its upper extremum as a fraction of the radius.
export function ovalPull(lean) {
  if (!(Math.abs(lean) < 1)) throw Error('ovalPull needs a lean strictly between −1 and 1')
  return (4 / 3) * Math.sqrt((1 + lean) / 2) * Math.sqrt(1 - lean * lean) / (1 + Math.sqrt((1 - lean) / 2))
}

// Curvature at a cubic endpoint is proportional to the distance
// of the far control from its tangent divided by the near handle squared.
export function matchHandle(length, fromDepth, toDepth) {
  if (!(length > 0 && fromDepth > 0 && toDepth > 0))
    throw Error('matchHandle needs a positive handle and two positive distances from the tangent')
  return length * Math.sqrt(toDepth / fromDepth)
}

// A short fixed list, with no dynamic name lookup or implicit coercion.
// smoothMax returns the larger value exactly outside a band of radius r.
// Its quadratic transition has a continuous first derivative at both ends.
const functions = {
  abs: (a) => Math.abs(a),
  round: (a) => Math.round(a),
  sign: (a) => Math.sign(a),
  // Angles use the same degrees as headings, terminal cuts and slant.
  atan2: (y, x) => (Math.atan2(y, x) * 180) / Math.PI,
  sin: (angle) => Math.sin(((angle % 360) * Math.PI) / 180),
  cos: (angle) => Math.cos(((angle % 360) * Math.PI) / 180),
  tan: (angle) => {
    if (Math.abs(angle % 180) === 90) throw Error('Undefined tangent at ' + angle + ' degrees')
    return Math.tan(((angle % 180) * Math.PI) / 180)
  },
  min: (a, b) => Math.min(a, b),
  max: (a, b) => Math.max(a, b),
  hypot: (a, b) => Math.hypot(a, b),
  sqrt: (a) => Math.sqrt(a),
  matchHandle,
  ovalPull,
  clamp: (a, lo, hi) => {
    if (lo > hi) throw Error('clamp needs an ordered range')
    return Math.min(hi, Math.max(lo, a))
  },
  smoothMax: (a, b, r) => {
    if (!(r > 0)) throw Error('smoothMax needs a positive transition radius')
    return Math.max(a, b) + Math.max(0, r - Math.abs(a - b)) ** 2 / (4 * r)
  },
}

// Short arithmetic without eval. Coordinates can follow metrics or another
// dimension of the piece, e.g. $(span/2), $(cap-thin/2), $(x*.54).
function expression(raw, lookup, measure) {
  let i = 0
  const fail = () => {
    throw Error('Invalid measurement $(' + raw + ')')
  }
  function atom(depth) {
    if (depth > 16) fail()
    if (raw[i] === '-') {
      i++
      return -atom(depth + 1)
    }
    if (raw[i] === '(') {
      i++
      const v = sum(depth + 1)
      if (raw[i++] !== ')') fail()
      return v
    }
    if (raw[i] === '&') {
      if (!measure) throw Error('Measure ink inside a drawing, after the named part')
      const match = raw.slice(i).match(/^(&[\w.]+\[[\w.]+%?\])\.(x|y|thickness|outer|inner)\b/u)
      if (!match) throw Error('Use &part[point].x, .y, &part[row50%].thickness or &part[east50%].outer')
      i += match[0].length
      return number(measure(match[1], match[2]))
    }
    const t = raw.slice(i).match(/^(?:[A-Za-z]\w*|\d+\.?\d*|\.\d+)/)?.[0]
    if (!t) fail()
    i += t.length
    if (!ident.test(t)) return +t
    if (raw[i] !== '(') {
      const value = lookup(t)
      if (typeof value !== 'number') fail()
      return value
    }
    if (!own(functions, t)) fail()
    const fn = functions[t],
      args = []
    for (let n = 0; n < fn.length; n++) {
      if (raw[i++] !== (n ? ',' : '(')) fail()
      args.push(number(sum(depth + 1)))
    }
    // A profile often has several independent limits, e.g. the height
    // of a bracket, the available width and the optical maximum.
    let result = number(fn(...args))
    if (t === 'min' || t === 'max') {
      while (raw[i] === ',') {
        i++
        result = fn(result, number(sum(depth + 1)))
      }
    }
    if (raw[i++] !== ')') fail()
    return result
  }
  function product(depth) {
    let v = atom(depth)
    while (raw[i] === '*' || raw[i] === '/') {
      const op = raw[i++]
      const right = atom(depth)
      v = op === '*' ? v * right : v / right
      if (!Number.isFinite(v)) fail()
    }
    return v
  }
  function sum(depth) {
    let v = product(depth)
    while (raw[i] === '+' || raw[i] === '-') {
      const op = raw[i++]
      v += product(depth) * (op === '+' ? 1 : -1)
    }
    return v
  }
  const n = sum(0)
  if (i !== raw.length) fail()
  return number(n)
}

export function substitute(text, head, locals = {}, resolve, measure) {
  if (!text.includes('$')) return text
  const lookup = (name) => {
    if (own(locals, name)) return locals[name]
    if (
      own(head, name) &&
      (typeof head[name] === 'number' ||
        (['marks', 'profile'].includes(name) && typeof head[name] === 'string'))
    )
      return head[name]
    if (resolve) return resolve(name)
    throw Error('Unknown measurement $' + name + hint(name, [...Object.keys(locals), ...Object.keys(head)]))
  }
  // A dollar on its own may be the currency glyph. A parenthesized
  // measurement can contain more than one level of arithmetic.
  let out = '',
    from = 0
  for (let at = text.indexOf('$'); at >= 0; at = text.indexOf('$', from)) {
    out += text.slice(from, at)
    from = at + 1
    if (text[from] !== '(') {
      const key = text.slice(from).match(/^[A-Za-z]\w*/)?.[0]
      if (!key) out += '$'
      else {
        const v = lookup(key)
        from += key.length
        if (typeof v === 'string') {
          if (!/(?:\(|,)[A-Za-z]\w*=$/.test(out) || !/^[,)]$/.test(text[from] ?? ''))
            throw Error('Use the choice $' + key + ' as a named option, such as form=$' + key)
          out += v
        } else out += number(v)
      }
      continue
    }
    let depth = 1
    const start = ++from
    while (depth && from < text.length) {
      const ch = text[from++]
      if (ch === '(') depth++
      if (ch === ')') depth--
    }
    if (depth) throw Error('Unclosed measurement ' + text.slice(at, at + 48))
    out += expression(text.slice(start, from - 1), lookup, measure)
  }
  return out + text.slice(from)
}

// Keep a portable excerpt small. Traverse only measurement expressions
// rather than searching for names in comments, part labels or path data.
// A local parameter can shadow a family value, so retain the family value
// when it could still be read by a default in the same piece.
export function drawingHeader({ preamble, inputs }, rows) {
  if (!Object.keys(inputs).length) return preamble
  const needed = new Set()
  function visit(text) {
    for (const match of text.matchAll(/\$(?:([A-Za-z]\w*)|(\())/g)) {
      if (match[1]) {
        if (own(inputs, match[1])) needed.add(match[1])
        continue
      }
      const start = match.index + 2
      let end = start,
        depth = 1
      while (depth && end < text.length) {
        const token = text[end++]
        if (token === '(') depth++
        if (token === ')') depth--
      }
      const raw = text.slice(start, end - 1).replace(/&[\w.]+\[[\w.]+%?\]\.\w+/g, '')
      for (const [word] of raw.matchAll(/[A-Za-z]\w*\b(?!\()/g)) if (own(inputs, word)) needed.add(word)
    }
  }
  // Settings are part of every extracted drawing, and can depend on lets.
  for (const row of preamble) if (!/^let\s/.test(row)) visit(row)
  for (const row of rows) visit(row)
  for (const key of needed) visit(inputs[key])
  return preamble.flatMap((line) => {
    if (!line.startsWith('let ')) return [line]
    const kept = line
      .slice(4)
      .split(' ')
      .filter((pair) => needed.has(pair.split('=')[0]))
    return kept.length ? ['let ' + kept.join(' ')] : []
  })
}

// Named dimensions belong to the design, not to any one piece. Resolve
// references after reading the complete folder, independent of file order.
export function measurements(preamble, head, overrides = {}, errors = [], formulas = {}, validate) {
  const inputs = Object.create(null),
    resolved = Object.create(null)
  for (const [index, line] of preamble.entries()) {
    if (!/^let(?:\s|$)/.test(line)) continue
    if (line === 'let') {
      errors.push('Use let span=360 height=$x')
      continue
    }
    const kept = []
    for (const pair of line.slice(4).trim().split(/\s+/)) {
      const [key, raw, extra] = pair.split('=')
      if (!ident.test(key) || !raw || extra !== undefined) {
        errors.push('Use let span=360 height=$x')
        continue
      }
      if (own(head, key)) {
        errors.push('Change the existing setting ' + key + ' directly')
        continue
      }
      if (own(inputs, key)) {
        errors.push('Duplicate measurement ' + key)
        continue
      }
      const changed = own(overrides, key)
      inputs[key] = changed ? String(number(overrides[key])) : raw
      kept.push(key + '=' + inputs[key])
    }
    preamble[index] = 'let ' + kept.join(' ')
  }
  for (const key of Object.keys(overrides))
    if (!own(inputs, key)) throw Error('Unknown measurement ' + key + hint(key, Object.keys(inputs)))
  const pending = new Set(),
    failed = new Map()
  function get(key) {
    if (failed.has(key)) throw failed.get(key)
    if (own(resolved, key)) return resolved[key]
    const setting = own(formulas, key)
    if (setting && head[key] !== undefined) return head[key]
    if (!setting && !own(inputs, key))
      throw Error('Unknown measurement $' + key + hint(key, [...Object.keys(inputs), ...Object.keys(head)]))
    if (pending.has(key)) throw Error('Measurements go in a circle: ' + [...pending, key].join(' → '))
    if (pending.size >= 64) throw Error('Measurements nested too deeply')
    pending.add(key)
    try {
      const v = substitute(setting ? formulas[key] : inputs[key], head, resolved, get)
      if (!value.test(v)) throw Error('Give ' + key + ' a numeric value')
      if (setting) return (head[key] = validate(key, v))
      return (resolved[key] = number(+v))
    } catch (error) {
      failed.set(key, error)
      throw error
    } finally {
      pending.delete(key)
    }
  }
  for (const key of [...Object.keys(formulas), ...Object.keys(inputs)]) {
    try {
      get(key)
    } catch (e) {
      if (!errors.includes(e.message)) errors.push(e.message)
    }
  }
  return { inputs, values: { ...resolved } }
}

export function argumentsOf(text, label) {
  const args = Object.create(null)
  if (!text) return args
  let index=0, named=false
  for (const item of text.split(',')) {
    if(!item.includes('=') && !named && value.test(item)){
      args[index++]=number(+item)
      continue
    }
    named=true
    const [name, n, extra] = item.split('=')
    if (!ident.test(name) || !n || !(value.test(n) || /^[a-z]\w*$/.test(n)) || extra !== undefined)
      throw Error('Use ' + label + '(span=360,height=500)')
    if (own(args, name)) throw Error('Duplicate ' + label + ' parameter ' + name)
    args[name] = value.test(n) ? number(+n) : n
  }
  return args
}

// A later private value can name an actual section of a previously drawn
// part. Query records the same dependency as a direct coordinate expression.
export function localMeasurements(text, head, locals, key, measure) {
  for (const term of text.trim().split(/\s+/)) {
    const [name, raw, extra] = term.split('=')
    if (!ident.test(name) || !raw || extra !== undefined) throw Error('Use let height=$x')
    if (own(locals, name)) throw Error('Duplicate ' + key + ' parameter or measurement ' + name)
    const v = substitute(raw, head, locals, undefined, measure)
    if (!value.test(v)) throw Error('Give ' + key + '.' + name + ' a numeric value')
    locals[name] = number(+v)
  }
}

// Parameter defaults and local measurements are evaluated left-to-right
// in the instance. Only parameters can be overridden by a caller.
export function instantiate(body, head, key, args) {
  if (!/^(params|let)\s/.test(body)) {
    if (args) throw Error(key + ' takes no parameters')
    return { body }
  }
  const locals = Object.create(null)
  const parameters = Object.create(null)
  const choices = Object.create(null)
  function take(name) {
    const end = body.indexOf(';')
    if (end < 0) throw Error('Write ' + name + ' span=360; followed by the drawing')
    const terms = body.slice(name.length, end).trim().split(/\s+/)
    body = body.slice(end + 1).trimStart()
    return terms
  }
  function read(term) {
    const [name, raw, extra] = term.split('=')
    if (!ident.test(name) || !raw || extra !== undefined) throw Error('Use params span=360 height=$x;')
    if (own(locals, name)) throw Error('Duplicate ' + key + ' parameter or measurement ' + name)
    const index=Object.keys(parameters).length
    if(args && own(args,index)){
      if(own(args,name))throw Error('Duplicate '+key+' parameter '+name)
      args={...args,[name]:args[index]}
      delete args[index]
    }
    const supplied = args && own(args, name)
    if (raw.includes('|')) {
      const options = raw.split('|')
      if (options.some((v) => !/^[a-z]\w*$/.test(v)) || new Set(options).size !== options.length)
        throw Error('List distinct choices such as form=round|square|diamond')
      const chosen = supplied ? args[name] : options[0]
      if (!options.includes(chosen)) throw Error(key + '.' + name + ' must be ' + options.join(' or '))
      locals[name] = chosen
      choices[name] = options
    } else {
      const v = substitute(raw, head, locals)
      if (!value.test(v)) throw Error('Give ' + key + '.' + name + ' a numeric default')
      if (supplied && !Number.isFinite(args[name])) throw Error('Use ' + key + '(' + name + '=360)')
      locals[name] = supplied ? args[name] : number(+v)
    }
    parameters[name] = locals[name]
  }
  while (/^(params|let)\s/.test(body)) {
    if (/^params\s/.test(body)) {
      if (!key.startsWith('_')) throw Error('Declare params on an _underscored piece')
      for (const term of take('params')) read(term)
    } else localMeasurements(take('let').join(' '), head, locals, key)
  }
  if (args) {
    for (const name of Object.keys(args)) {
      if (!own(parameters, name))
        throw Error('Unknown ' + key + ' parameter ' + name + hint(name, Object.keys(parameters)))
    }
  }
  if (!body) throw Error('Draw at least one part after the measurements in ' + key)
  return { body, locals, parameters, choices }
}
