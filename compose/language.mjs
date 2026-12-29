// The surface grammar lowers to the same logical rows used by incremental
// edits, extraction and the renderer. Never evaluate source as JavaScript.
import { dimensions, fields } from './part-options.mjs'
import { settings } from './letter-settings.mjs'
import { compactMeasures } from './measure-text.mjs'

const numeric = /^-?(?:\d+\.?\d*|\.\d+)$/
const identifier = /^[A-Za-z]\w*$/
const builtin = (name) => Object.hasOwn(dimensions, name)
const special = new Set(['with', 'bay', 'chain', 'tittle', 'invert', 'range'])
const block = /^(?:(?:piece\s+([A-Za-z]\w*)\s*\((.*)\))|((?:U\+[\da-fA-F]{4,6}|_\w+|\S)(?:\/\w+)?))\s*\{(.*)$/u

// Only join inside parentheses. A malformed call must never consume the next
// glyph, or a declaration in a different file.
function statements(text, files, reject) {
  const lines = text.split(/\r?\n/)
  const rows = []
  let pending, group, repeating
  function finish(row) {
    row.original = lines.slice(row.line - 1, row.end).join('\n')
    rows.push(row)
  }
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i]
    const code = raw.replace(/(^|\s)#(?!:).*$/, '').trim()
    // A new declaration gives the editor a safe point to resume. Never
    // manufacture missing geometry or let an unfinished call eat another file.
    const boundary =
      files?.some((f) => f.start === i + 1) ||
      block.test(code) ||
      /^(?:\S+\s*:\s+|(?:piece|control)\s)/.test(code)
    if ((pending || group) && boundary) {
      reject((group ?? pending).line, group ? 'Missing } for ' + group.key : 'Unclosed measurement or call')
      pending = group = repeating = undefined
    }
    if (!pending && !group && (!code || /^(?:intend\s|#)/.test(code))) {
      finish({ line: i + 1, end: i + 1, code: raw, literal: true })
      continue
    }
    if (!pending) pending = { line: i + 1, depth: 0, code: '' }

    pending.code += (pending.code ? ' ' : '') + code
    for (const ch of code.replace(/^\S\s*:\s*/u, '')) {
      if (ch === '(') pending.depth++
      if (ch === ')') pending.depth--
    }
    if (pending.depth > 0) continue
    const row = pending
    pending = undefined
    row.end = i + 1
    if (!group) {
      const start = row.code.match(block)
      if (!start) {
        finish(row)
        continue
      }
      const [, name, params, key, rest] = start
      if (name && (builtin(name) || special.has(name)))
        throw Error('Line ' + row.line + ' — Reserved piece name ' + name)
      group = { line: row.line, key: key ?? '_' + name, clauses: [], name }
      if (params?.trim())
        group.clauses.push(
          'params ' +
            fields(params)
              .map((x) => x.trim())
              .join(' '),
        )
      row.code = rest.trim()
    }
    const repeat = row.code.match(/^repeat\s+(\S+)\s+step\s+([^{}]+?)\s*\{(.*)$/)
    if (repeat) {
      if (repeating) throw Error('Nested repeat blocks are not supported')
      group.clauses.push('repeat(' + scalar(repeat[1]) + ',' + scalar(repeat[2]) + ')')
      repeating = true
      row.code = repeat[3].trim()
    }
    if (repeating && row.code.includes('}')) {
      const at = row.code.indexOf('}')
      const inside = row.code.slice(0, at).trim()
      if (inside) group.clauses.push(inside)
      group.clauses.push('endRepeat')
      repeating = false
      row.code = row.code.slice(at + 1).trim()
    }
    const close = row.code.endsWith('}')
    const clause = (close ? row.code.slice(0, -1) : row.code).trim()
    if (clause.includes('{') || /^\S+\s*:\s+/.test(clause))
      throw Error('Line ' + row.line + ' — Close ' + group.key + ' before another drawing')
    if (clause) group.clauses.push(clause.replace(/;\s*$/, ''))
    if (close) {
      finish({ ...group, end: i + 1, code: group.key + ': ' + group.clauses.join('; ') })
      group = undefined
    }
  }
  if (pending) reject(pending.line, 'Unclosed measurement or call')
  else if (group) reject(group.line, 'Missing } for ' + group.key)
  return rows
}

function scalar(text, unit) {
  const s = text.trim()
  const quantity = s.match(/^(-?(?:\d+\.?\d*|\.\d+))(deg|u)$/)
  if (quantity && unit) {
    if (quantity[2] !== unit)
      throw Error('Expected ' + (unit === 'u' ? 'font units' : 'degrees') + ', received ' + s)
    return quantity[1]
  }
  if (!s || numeric.test(s) || (s.startsWith('$(') && s.endsWith(')')) || /^\$\w+$/.test(s)) return s
  if (identifier.test(s)) return '$' + s
  if (s.includes('|') || /[=;#]/.test(s)) return s
  return '$(' + s + ')'
}

function bindings(body) {
  return body.replace(/(\b[A-Za-z]\w*=)(.*?)(?=\s+[A-Za-z]\w*=|$)/g, (_, head, value) => head + scalar(value))
}

// Choice arguments keep their literal names. Named numeric fields and custom
// inputs can refer to measurements without spelling out a substitution.
const lengths = new Set(['weight', 'thin', 'lip', 'rise', 'past', 'dx', 'dy', 'radius', 'diameter', 'overlap'])
const angles = new Set(['angle', 'slant'])
const choices = new Set([
  'cap',
  'direction',
  'edge',
  'end',
  'foot',
  'head',
  'form',
  'profile',
  'side',
  'smooth',
  'spurSide',
  'start',
  'stem',
  'tail',
  'top',
  'turn',
])
function calls(body, pieces, names) {
  const pattern = /\b([A-Za-z_]\w*)\s*\(/g
  let out = '',
    start = 0
  for (let m; (m = pattern.exec(body)); ) {
    const name = m[1]
    let end = pattern.lastIndex,
      depth = 1
    for (; end < body.length && depth; end++) {
      if (body[end] === '(') depth++
      if (body[end] === ')') depth--
    }
    if (depth) throw Error('Unclosed call to ' + name)
    const custom = pieces.has(name) && !builtin(name) && !special.has(name)
    if (builtin(name) || custom || name.startsWith('_') || special.has(name)) {
      const argsText = body.slice(pattern.lastIndex, end - 1).trim()
      const raw = argsText.endsWith(',') && argsText.length > 1 ? argsText.slice(0, -1) : argsText
      const args = fields(raw).map((arg, i) => {
        const t = arg.trim()
        const eq = t.indexOf('=')
        if (eq >= 0) {
          const key = t.slice(0, eq),
            v = t.slice(eq + 1)
          const dim =
            builtin(name) &&
            (dimensions[name].split(',').includes(key) || (name === 'post' && /^x[01]$/.test(key)))
          const unit =
            dim || (builtin(name) && lengths.has(key))
              ? 'u'
              : builtin(name) && angles.has(key)
                ? 'deg'
                : undefined
          const bound =
            names.has(v) &&
            (name.startsWith('_') || custom || name === 'with' || (builtin(name) && !choices.has(key)))
          return key + '=' + (unit || bound || /[+*/()-]/.test(v) ? scalar(v, unit) : v)
        }
        return i === 0 && (name === 'invert' || name === 'chain')
          ? t
          : scalar(t, builtin(name) ? 'u' : undefined)
      })
      out += body.slice(start, m.index) + (custom ? '_' : '') + name + '(' + args.join(',') + ')'
      start = end
    }
    pattern.lastIndex = end
  }
  return out + body.slice(start)
}

// Keep a parenthesized coordinate together, including nested min/max calls.
// Legacy SVG command runs (M0,0H80V500 etc.) pass through untouched.
function pathTerms(body, names) {
  const tokens = []
  let depth = 0,
    start = 0
  for (let i = 0; i <= body.length; i++) {
    if (body[i] === '(') depth++
    if (body[i] === ')') depth--
    if (i === body.length || (!depth && /[\s,]/.test(body[i]))) {
      if (i > start) tokens.push(body.slice(start, i))
      if (i < body.length) tokens.push(body[i])
      start = i + 1
    }
  }
  return tokens
    .map((token) => {
      const cmd = /^[MLHVCSQXYUFTZ]/.test(token) ? token[0] : ''
      const value = token.slice(cmd.length)
      if (!value || value.includes('$') || /^-?[.\d]+(?:e-?\d+)?$/.test(value)) return token
      if (value === 'sweepIn' || value === 'sweepBack') return token
      const sweep = value.match(/^(sweepIn|sweepBack|sweepOut)\((.*)\)$/)
      if (sweep) return sweep[1] + '(' + scalar(sweep[2]) + ')'
      const port = value.match(/^((?:entry|exit)(?:High)?)\((.*)\)$/)
      if (port) {
        const [side, ...args] = fields(port[2]).map((v) => v.trim())
        return cmd + port[1] + '(' + [side, ...args.map((v) => scalar(v))].join(',') + ')'
      }
      if (value.startsWith('(') && value.endsWith(')')) {
        let level = 0,
          wrapped = true
        for (let i = 0; i < value.length - 1; i++) {
          if (value[i] === '(') level++
          if (value[i] === ')') level--
          if (!level) wrapped = false
        }
        if (wrapped && value.length > 2) return cmd + scalar(value.slice(1, -1))
      }
      if (
        value.startsWith('(') ||
        names.has(value) ||
        /^-?[a-z]\w*(?:[+*/(-]|$)/.test(value) ||
        /^-?[\d.]+[*/+]/.test(value)
      )
        return cmd + scalar(value)
      return token
    })
    .join('')
}

function coordinates(part, names) {
  part = compactMeasures(part)
  const path = part.match(/^(.*?\bpath\s+)(.*Z)(.*)$/)
  if (path && /[a-z(*/+]/.test(path[2])) part = path[1] + pathTerms(path[2], names) + path[3]
  part = part.replace(/\b(adv|fx|fy)=([^\s;]+)/g, (raw, key, v) =>
    identifier.test(v) && !names.has(v) ? raw : key + '=' + scalar(v),
  )
  return part.replace(/(\s\+|(?<![$\w])around\s+|(?<![$\w])at\s+)([^\s;]+)/g, (raw, op, text) => {
    if (
      text.startsWith('&') ||
      text.includes('[') ||
      text === '-' ||
      text.startsWith('-,') ||
      /^[A-Za-z]\w*\.\w+$/.test(text)
    )
      return raw
    const values = fields(text)
    if (values.length > 2 || !/[a-zA-Z(*/]/.test(text)) return raw
    return op + values.map((v) => scalar(v)).join(',')
  })
}

function lower(code, pieces, names) {
  const s = code.replace(/\s*=\s*/g, '=')
  if (/^let\s/.test(s)) return compactMeasures(bindings(s))
  const kern = s.match(/^kern\s+(\S{2})\s+(.+)$/u)
  if (kern) return compactMeasures('kern ' + kern[1] + ' ' + scalar(kern[2].replace(/^\+/, '')))
  if (/^sides\s/.test(s))
    return compactMeasures(
      s.replace(
        /(\b\S=)(.*?)(?=\s+\S=|$)/gu,
        (_, key, pair) =>
          key +
          fields(pair)
            .map((v) => scalar(v, 'u'))
            .join(','),
      ),
    )
  if (/^join\s+sweep\s/.test(s)) {
    const m = s.match(/^join\s+sweep\s+top\((.*)\)\s+bottom\((.*)\)((?:\s+high=\S+)?(?:\s+capGap=-?\d+)?)$/)
    if (!m) throw Error('Use join sweep top(...) bottom(...)')
    const edge = (raw) =>
      fields(raw)
        .map((v) => scalar(v, 'u'))
        .join(',')
    return compactMeasures('join sweep top(' + edge(m[1]) + ') bottom(' + edge(m[2]) + ')' + (m[3] ?? ''))
  }
  if (/^join\s/.test(s)) {
    const join = s.slice(5).split(/\s+high=/)
    const values = fields(join[0])
    const point = (v) =>
      v
        .split('@')
        .map((t, i) => scalar(t, i ? 'deg' : 'u'))
        .join('@')
    if (values.length === 2 && join.length <= 2)
      return compactMeasures(
        'join ' +
          point(values[0]) +
          ',' +
          scalar(values[1], 'u') +
          (join.length === 2 ? ' high=' + point(join[1]) : ''),
      )
  }
  if (/^(?:style|rule|foundation)\s/.test(s))
    return compactMeasures(
      s.replace(
        /(\b(\w+)=)(.*?)(?=\s+\w+=|$)/g,
        (_, prefix, key, v) =>
          prefix + (key === 'letters' || (!names.has(v) && identifier.test(v)) ? v : scalar(v)),
      ),
    )
  const setting = s.match(/^(\w+)[=\s]+(.+)$/)
  if (setting && ['number', 'positive'].includes(settings[setting[1]]?.[1])) {
    const value = setting[2]
    // A second setting starts a new field. Formulas in such rows keep the
    // explicit $(...) delimiters so adjacent names remain unambiguous.
    const multi = /\s+[A-Za-z]\w*(?:=|\s+)[\w$.-]/.test(value)
    if (!multi && (names.has(value) || /[+*/()-]/.test(value)))
      return compactMeasures(setting[1] + ' ' + scalar(value))
  }
  const match = s.match(/^((?:replace\s+)?\S+?\s*:\s+)(.*)$/u)
  if (!match) return compactMeasures(s)
  if (/(?:let|params)\s/.test(match[2])) {
    names = new Set(names)
    for (const decl of match[2].split(';'))
      if (/^\s*(?:let|params)\s/.test(decl)) for (const m of decl.matchAll(/\b(\w+)=/g)) names.add(m[1])
  }
  const clauses = match[2].split(';').map((raw) => {
    const part = raw.trim()
    if (/^(?:let|params)\s/.test(part)) return bindings(part)
    if (/^adv=/.test(part)) return 'adv=' + scalar(part.slice(4))
    return coordinates(calls(part, pieces, names), names).replace(
      /\bat ([A-Za-z]\w*)\.([A-Za-z]\w*)\b/g,
      'at &$1[$2]',
    )
  })
  return compactMeasures(match[1] + clauses.join('; '))
}

export function logicalRows(text, files, onError) {
  function reject(line, message) {
    const file = files?.find((f) => f.start <= line && f.end >= line)
    const loc = { file: file?.name, line: line - (file?.start ?? 1) + 1 }
    const detail = (loc.file ? loc.file + ':' : 'Line ') + loc.line + ' — ' + message
    if (!onError) throw Error(detail)
    onError(detail, loc)
  }
  const rows = statements(text, files, reject)
  const names = new Set(Object.keys(settings).filter((k) => ['number', 'positive'].includes(settings[k][1])))
  for (const { code } of rows) {
    if (/^let\s/.test(code)) for (const m of code.matchAll(/\b(\w+)\s*=/g)) names.add(m[1])
    const control = code.match(/^control\s+(\w+)/)
    if (control) names.add(control[1])
  }
  const pieces = new Set(rows.map((r) => r.code.match(/^_([A-Za-z]\w*)\s*:/)?.[1]).filter(Boolean))
  return rows.flatMap((row) => {
    if (row.literal) return [{ ...row, text: row.code }]
    const control = row.code.match(/^control\s+(\w+)\s*=\s*([^\s]+)\s+range\s*\((.*)\)$/)
    try {
      if (control) {
        const [, name, value, args] = control
        const limits = fields(args).map((v) => v.trim())
        if (
          !identifier.test(name) ||
          !numeric.test(value) ||
          ![2, 3].includes(limits.length) ||
          !limits.every((v) => numeric.test(v))
        )
          throw Error('Use control span = 340 range(280,420,1)')
        const [min, max, step] = limits.map(Number)
        return [
          '# @control ' + name + ' ' + JSON.stringify({ min, max, step }),
          'let ' + name + '=' + value,
        ].map((text) => ({ ...row, text, control: true }))
      }
      const code = lower(row.code, pieces, names)
      const comment =
        !row.clauses && row.line === row.end
          ? row.original.slice(row.original.indexOf(row.code) + row.code.length)
          : ''
      return [{ ...row, text: code + comment }]
    } catch (e) {
      reject(row.line, e.message)
      return []
    }
  })
}

// Keep comments and already structured blocks intact. Formatting never writes
// to the input, and a second pass should be byte-for-byte stable.
export function formatLetters(text) {
  const output = []
  for (const row of logicalRows(text)) {
    if (row.control && row.text.startsWith('let ')) continue
    if (row.literal || row.control || row.original.includes('#') || row.clauses) {
      output.push(row.original.trimEnd())
      continue
    }
    const match = row.code.match(/^(\S+):\s+(.+)$/u)
    if (!match || !block.test(match[1] + ' {') || row.code.length <= 100 || !match[2].includes(';')) {
      output.push(row.code)
      continue
    }
    output.push(
      match[1] + ' {',
      ...match[2]
        .split(';')
        .map((s) => s.trim())
        .filter(Boolean)
        .map((s) => '  ' + s),
      '}',
    )
  }
  return output.join('\n').trimEnd() + '\n'
}

// Keep compatibility with the array of human-readable errors while recording
// one actionable location and each path through the shared piece graph.
export function drawingErrors(source) {
  const groups = new Map()
  return {
    add(key, error) {
      const path = error.drawingPath ?? [key]
      const owner = path.at(-1)
      const id = JSON.stringify([owner, error.message])
      if (!groups.has(id)) {
        const { file, line, original } = source.locations.get(owner) ?? {}
        const token = error.message.match(/Unknown measurement (\$\w+)|`([^`]+)`/)
        const needle =
          token?.[1] ?? error.message.match(/Unknown \w+ (?:option|parameter) (\w+)/)?.[1] ?? token?.[2]
        let at = needle && original ? original.indexOf(needle) : -1
        if (at < 0 && needle?.startsWith('$') && original) at = original.indexOf(needle.slice(1))
        const lines = at >= 0 ? original.slice(0, at).split('\n') : ['']
        const location = line ? { file, line: line + lines.length - 1, column: lines.at(-1).length + 1 } : {}
        groups.set(id, {
          rule: 'drawing_error',
          severity: 'error',
          key: owner,
          message: error.message,
          ...location,
          affected: [],
          paths: [],
        })
      }
      const group = groups.get(id)
      group.affected.push(key)
      group.paths.push(path)
    },
    report(errors) {
      for (const group of groups.values()) {
        source.diagnostics.push(group)
        const { key, line, column, file, message, affected } = group
        const site = line ? ' (' + (file ?? 'line') + ':' + line + ':' + column + ')' : ''
        const users = affected.length === 1 && affected[0] === key ? '' : ' — affects ' + affected.join(', ')
        // A visible letter can itself borrow a broken glyph. Keep each
        // visible key addressable for incremental repair, but group private
        // pieces and retain just one structured diagnostic in both cases.
        if (key.startsWith('_')) errors.push(key + ': ' + message + site + users)
        else
          for (const user of affected)
            errors.push(user + ': ' + (user === key ? '' : 'via ' + key + ' — ') + message + site)
      }
    },
  }
}
