import { foundationId, foundationNames } from '../compose/foundation-names.mjs'
import { logicalRows } from '../compose/language.mjs'
import { checkAuthoring } from './authoring.mjs'
import { draftFile, files, read as readSource } from '../compose/sources.mjs'
// Commands for drawing an alphabet from notation, alone or as a team.
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { join, resolve, relative } from 'node:path'
import { layout } from '../dist/index.js'
import { letters, latin, characters, logo } from '../compose/letters.mjs'
import { inspectKeys, inspectConnections } from '../compose/inspect-keys.mjs'
export { inspectKeys }
import { reviseExpression } from '../compose/part-options.mjs'
import { parse, keyOf, editOf, authoredPart } from '../compose/notation.mjs'
import { rasterizer, encode } from './look.mjs'
import { groupFindings } from '../compose/findings.mjs'
import { createView, openView, serveView, stamp, standalone, updateView, wordFor } from './view.mjs'

export const alphabet = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz']
const wait = (ms) => new Promise((done) => setTimeout(done, ms))
const lead = /^\s*(U\+[0-9A-Fa-f]{4,6}|_[A-Za-z]\w*|\S(?:\.[a-z]\w*)?)(\/[A-Za-z]\w*)?\s*:(?:\s|$)/u
const designLine = /^\s*foundation(?:\s|$)/
const owner = (line) => {
  if(designLine.test(line))return 'foundation'
  if(/^\s*derive\s/.test(line))return 'derive'
  if(/^\s*serif\s/.test(line))return 'serif'
  const edit = editOf(line)
  if(edit)return 'replace '+edit.id
  const m = line.match(lead)
  return m && keyOf(m[1]) + (m[2] ?? '')
}

// ---- pictures ---------------------------------------------------------------------
/** Letters large on their guide lines, then words at reading sizes. */
export function picture(L, keys, words, width = 1500) {
  const H = L.settings,
    big = 0.2,
    rows = [],
    left = 14
  const push = (list, k, guides) => {
    const run = layout(L.font, list, { metrics: 'otf' })
    // Shrink a long line to the page rather than cut it off.
    const scale = Math.min(k, (width - 2 * left) / Math.max(1, run.right - Math.min(0, run.left)))
    const top = Math.max(run.top, guides ? H.x : 0),
      bottom = Math.min(run.bottom, 0)
    rows.push({ run, scale, top, bottom, guides })
  }
  let row = [],
    used = 0
  for (const k of keys) {
    const w = (L.font.get(k).advance + 60) * big
    if (used + w > width - 2 * left && row.length) {
      push(row, big, true)
      row = []
      used = 0
    }
    row.push(k)
    used += w
  }
  if (row.length) push(row, big, true)
  const has = new Set(L.font.keys)
  for (const [text, size] of words) {
    const list = L.shape(text).filter((k) => has.has(k))
    if (list.some((k) => k !== ' ')) push(list, size)
  }
  let y = 12
  for (const r of rows) {
    r.y = y + r.top * r.scale
    y = r.y - r.bottom * r.scale + 14
  }
  const height = Math.ceil(y),
    ink = new Uint16Array(width * height),
    guides = new Map()
  for (const { run, scale, y, guides: lines } of rows) {
    if (lines)
      for (const h of [0, H.x, H.cap]) {
        const at = Math.round(y - h * scale)
        if (at >= 0) guides.set(at, h ? 232 : 205)
      }
    const paint = rasterizer(ink, width, height, scale)
    let extra = 0
    for (const { glyph, x } of run.items) {
      for (const layer of glyph.layers) paint(layer, left + (x - Math.min(0, run.left)) * scale + extra, y)
      if (lines) extra += 60 * scale
    }
  }
  return encode(ink, width, height, guides)
}

// ---- what is wrong, by cause --------------------------------------------------------
const name = (k) => (k === ' ' ? 'space' : k)
/** Group findings under the piece that causes them, errors first. One fix to a
 *  shared piece clears every letter that borrows it. */
export function causes(L, findings) {
  const located = findings
    .filter((h) => h.severity !== 'note')
    .map((h) => {
      const o = h.scope==='glyph' || !h.at || (h.left && h.right) ? undefined : L.origin(h.key, h.at)
      return { ...h, at: o?.at ?? h.at, cause: h.scope === 'connector' ? 'join' : o?.from ?? h.key }
    })
  const groups = new Map()
  for (const h of located) {
    const id = h.severity + ' ' + h.rule + ' ' + h.cause,
      g = groups.get(id) ?? { severity: h.severity, rule: h.rule, cause: h.cause, keys: new Set(), hits: [] }
    g.keys.add(h.key)
    g.hits.push(h)
    groups.set(id, g)
  }
  const tips = new Map(groupFindings({ findings: located }).map((g) => [g.rule, g.tip]))
  return [...groups.values()]
    .map((g) => ({ ...g, keys: [...g.keys], tip: tips.get(g.rule) }))
    .sort((a, b) => (b.severity === 'error') - (a.severity === 'error') || b.keys.length - a.keys.length)
}
const facts = (h) =>
  Object.entries(h.evidence ?? {})
    .slice(0, 4)
    .map(([k, v]) => k + ' ' + (typeof v === 'number' ? +v.toFixed(2) : v))
    .join(', ')
export function causeLines(groups, limit = 12) {
  const seen = new Set(),
    lines = groups.slice(0, limit).map((g) => {
      const h = g.hits[0],
        others = g.keys.filter((k) => k !== h.key),
        tip = !g.tip || seen.has(g.rule) ? '' : '. ' + g.tip
      seen.add(g.rule)
      return (
        `${g.severity}  ${g.rule}  ${g.cause}` +
        (h.scope==='glyph' && g.cause===h.key ? '' : `  at ${name(h.key)}`) + (h.at && h.scope!=='glyph' ? ' ' + h.at.map((v) => Math.round(v)).join(',') : '') + (facts(h) ? ' (' + facts(h) + ')' : '') +
        (g.hits.length > 1 ? ` ×${g.hits.length}` : '') +
        (others.length ? `  also ${others.map(name).join(' ')}` : '') +
        tip
      )
    })
  const rest = groups.slice(limit)
  if (rest.length) {
    const errors = rest.filter((g) => g.severity === 'error').length
    lines.push(`+${rest.length} more groups` + (errors ? `, ${errors} of them errors` : ', all warnings'))
  }
  return lines
}
// ---- files --------------------------------------------------------------------------
// One small file per person. A lock keeps two saves from crossing.
async function locked(folder, work) {
  const lock = join(folder, '.lock')
  for (let i = 0; ; i++) {
    try {
      mkdirSync(lock)
      break
    } catch (e) {
      if (e.code !== 'EEXIST') throw e
      let age = 0
      try {
        age = Date.now() - statSync(lock).mtimeMs
      } catch {}
      if (age > 5000) rmSync(lock, { recursive: true, force: true })
      else if (i > 1000) throw Error('Another save is still running in ' + folder)
      else await wait(10)
    }
  }
  try {
    return work()
  } finally {
    rmSync(lock, { recursive: true, force: true })
  }
}
/** A `rule` or `intend` that can't be read has no effect, so it is reported and not saved. Otherwise it stays in the file, and `draw` can't take it out. */
const unread = (text) =>
  text
    .split('\n')
    .filter((l) => /^\s*(rule|intend)\b/.test(l) && !owner(l))
    .map((line) => ({ line, errors: parse(line).errors }))
    .filter((l) => l.errors.length)
/** What a `rule`, `intend` or `style` line is about, and the values it gives. Sending
 *  the same one again replaces it. Two rules are the same when they match the same strokes. */
const declared = (line) => {
  if (/^\s*join\s/.test(line)) return {id:'join',gives:['geometry']}
  const kern=line.match(/^\s*kern\s+(\S{2})\s+/u)
  if(kern)return {id:'kern '+kern[1],gives:['adjustment']}
  if (!/^\s*(rule|intend|style)\b/.test(line) || owner(line)) return
  const { rules, intents, styles } = parse(line)
  if (rules[0]) {
    const { when, letters = '', ...effects } = rules[0]
    return {
      id: ['rule', ...new Set(when.toSorted()), 'letters=' + [...new Set(letters)].sort().join('')].join(' '),
      gives: Object.keys(effects),
    }
  }
  if (intents[0]) return { id: ['intend', intents[0].rule, ...[intents[0].keys].flat().sort()].join(' '), gives: ['reason'] }
  if (styles[0]) return { id: 'style ' + styles[0].name, gives: ['style'] }
}
const comment = (line) => /^\s*#(?!:)/.test(line)
/** Save lines under one part name. The newest drawing of a letter wins, in whatever file it was. */
export async function save(folder, part, text, scratch) {
  if (!/^[a-z][a-z0-9-]*$/i.test(part)) throw Error('Name the part with letters, digits or a hyphen')
  mkdirSync(folder, { recursive: true })
  const incoming = logicalRows(text)
  const authored = new Map(incoming.filter(row=>row.clauses || (row.code.includes('path ') && !row.control && !row.literal))
    .map(row=>[row.text,row.original]))
  text = incoming.map(row=>row.text).join('\n')
  const invalid = unread(text),
    bad = new Set(invalid.map((b) => b.line)),
    // Scratch rejects the entire submission, so keep unread rows in the diagnostic copy.
    fresh = text.split('\n').filter((l) => l.trim() && (scratch || !bad.has(l))),
    mine = new Set(fresh.map(owner).filter(Boolean))
  const controls = new Set(fresh.map(l => l.match(/^\s*# @control\s+(\w+)/)?.[1]).filter(Boolean))
  const again = new Map(),
    remarks = new Set(fresh.filter(comment).map((l) => l.trim()))
  for (const d of fresh.map(declared).filter(Boolean))
    again.set(d.id, new Set([...(again.get(d.id) ?? []), ...d.gives]))
  const bases=fresh.filter(l=>designLine.test(l))
  if(bases.length>1)throw Error('Choose one foundation per design')
  const patches=fresh.filter(l=>/^\s*replace(?:\s|$)/.test(l))
  if(patches.some(l=>!editOf(l)))throw Error('Write replace R.leg: &bowl[waist] 475,0 e=flat')
  const edits=patches.map(editOf)
  if(new Set(edits.map(e=>e.id)).size!==edits.length)throw Error('Give each replacement once per edit')
  return locked(folder, () => {
    const staged=new Map()
    const target = part + '.letters',
      declarations = parse(fresh.filter((l) => !owner(l)).join('\n')),
      settings = Object.keys(declarations.bindings)
    const state=scratch?.scratchBase(folder,part,scratch.replace)
    const originals=state?new Map([[target,state.base]]):new Map(files(folder).map(f=>[f,readFileSync(join(folder,f),'utf8')]))
    if(!originals.has(target))originals.set(target,'')
    // Merge under the folder lock. A second adjustment keeps both a prior
    // partial override and a hand-drawn replacement, even in another file.
    const prior=new Map()
    if(edits.length)for(const old of originals.values()){
      for(const {text:line} of logicalRows(old)){
        const edit=editOf(line)
        if(edit && edit.expression!=='default')prior.set(edit.id,edit.expression)
      }
    }
    const additions=fresh.flatMap(line=>{
      const edit=editOf(line)
      if(!edit)return [scratch?.fit ? line : authored.get(line) ?? line]
      if(edit.expression==='default')return []
      if(!prior.has(edit.id))return [line]
      const next=reviseExpression(prior.get(edit.id),edit.expression)
      if(next===edit.expression)return [line]
      const start=line.indexOf(edit.expression,line.indexOf(':')+1)
      return [line.slice(0,start)+next+line.slice(start+edit.expression.length)]
    })
    for (const [f,old] of originals) {
      const path = join(folder, f),
        kept = logicalRows(old).flatMap(({text:l,original,control}) => {
          // A control lowers to metadata and a let. Retain the declaration
          // verbatim until one of those two fields is deliberately changed.
          const input = control && original.match(/^\s*control\s+(\w+)/)?.[1]
          if (input && !controls.has(input) && !Object.hasOwn(declarations.inputs,input))
            return l.startsWith('let ') ? [] : [original]
          const unchanged = control ? l : original
          const key = owner(l)
          if (key) return mine.has(key) ? [] : [unchanged]
          if (controls.has(l.match(/^\s*# @control\s+(\w+)/)?.[1])) return []
          if (comment(l)) return f === target && remarks.has(l.trim()) ? [] : [unchanged]
          // Updating a subset must leave the other explicit counts intact.
          const counts=l.match(/^\s*counters\s+(\S+)(\s+\d+)?\s*$/u)
          if(counts && declarations.counters.size){
            const keep=[...counts[1]].filter(k=>!declarations.counters.has(k)).join('')
            if(!keep)return []
            if(keep!==counts[1])return ['counters '+keep+(counts[2]??'')]
          }
          const d = declared(l),
            given = d && again.get(d.id)
          if (given) {
            // A rule can give both w and past. The one not given again stays.
            if (d.gives.every((g) => given.has(g))) return []
            return [l.replace(/\s+(w|past)=\S+/g, (t, g) => (given.has(g) ? '' : t))]
          }
          if (/^\s*let\s/.test(l) && Object.keys(declarations.inputs).length) {
            const inputs=Object.entries(parse(l).inputs)
            const kept=inputs.filter(([name])=>!Object.hasOwn(declarations.inputs,name))
            if(kept.length===inputs.length)return [unchanged]
            return kept.length ? ['let '+kept.map(parts=>parts.join('=')).join(' ')] : []
          }
          // A setting given again leaves the old line. The others on it stay.
          const was = settings.length && l.trim() && !l.trim().startsWith('#') ? parse(l).bindings : {},
            left = Object.entries(was).filter(([k]) => !settings.includes(k))
          return left.length === Object.keys(was).length ? [unchanged] : left.length ? [left.flat().join(' ')] : []
        })
      const next = (f === target ? [...kept.filter((l, i) => l.trim() || i < kept.length - 1), ...additions] : kept)
        .join('\n')
        .replace(/\n*$/, '\n')
        .replace(/^\n+/, '')
      if(bases.length&&old.startsWith('# Runery foundation v1 '))throw Error('This folder has a managed foundation. Retune it with the foundation command.')
      staged.set(path,{old,next})
    }
    if (state) return scratch.stageScratch(state, staged.get(state.path).next, invalid.flatMap(b => b.errors), causes, scratch.fit)
    if(controls.size||edits.length||bases.length||Object.keys(declarations.inputs).length) {
      // Resolve the complete proposal before writing to the folder. A typo
      // in a part name must never remove the working version of another part.
      const text=[...staged].sort(([a],[b])=>a<b?-1:a>b?1:0).map(([,entry])=>entry.next).join('\n')
      const preview=parse(text)
      const designProblem=preview.errors.find(e=>e.startsWith('Foundation — ')||e.startsWith('Control — ')||e.startsWith('Cannot edit '))
      if(designProblem)throw Error(designProblem)
      const changed=new Map()
      // Retuning a base or a measurement can invalidate an earlier override.
      // Check every surviving override against the proposed source first.
      for(const edit of [...preview.edits.values(), ...edits.filter(e=>e.expression==='default')]){
        authoredPart(preview.source,edit)
        if(!edit.expression||edit.expression.includes(';'))throw Error('Give '+edit.id+' one drawing expression or default')
        if(edit.expression!=='default'){
          const [,key,style]=edit.key.match(/^(.+?)(?:\/([A-Za-z]\w*))?$/u)
          if(!changed.has(style))changed.set(style,new Set())
          changed.get(style).add(key)
        }
      }
      for (const [style,keys] of changed) {
        const proposed=letters(text,{style,only:[...keys],unspaced:true,cache:false})
        for(const key of keys)proposed.extract([key])
      }
    }
    for(const [path,{old,next}] of staged) {
      if (next === old) continue
      const temp = path + '.' + process.pid + '.tmp'
      writeFileSync(temp, next)
      renameSync(temp, path)
    }
    return [...new Set([...mine].filter(k=>k!=='foundation').map((k) => (k.startsWith('replace ')?k.slice(8,k.lastIndexOf('.')):k).replace(/(.)\/[A-Za-z]\w*$/su, '$1')))]
  })
}

const portOf = (v) => {
  if (!/^\d+$/.test(v) || +v > 65535) throw Error('Use --serve with a port, or 0 for any free one')
  return +v
}
const log = (folder, data) => {
  // A single .letters file has no folder of its own to keep a log in.
  if (!statSync(folder).isDirectory()) return
  const dir = join(folder, '.runery')
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, '.gitignore'), '*\n')
  }
  appendFileSync(join(dir, 'log.jsonl'), JSON.stringify({ at: Date.now(), ...data }) + '\n')
}
const stdin = async () => {
  if (process.stdin.isTTY) throw Error("Send the letter lines on standard input, for example with <<'E' ... E")
  const chunks = []
  for await (const c of process.stdin) chunks.push(c)
  return Buffer.concat(chunks).toString('utf8')
}
const shown = (path) => {
  const r = relative(process.cwd(), path)
  return r.startsWith('..') ? path : r
}
const problems = (L, keys) => {
  const mine = keys && new Set(keys)
  for(const d of L.diagnostics) if (d.affected?.some(k=>mine?.has(k))) mine.add(d.key)
  return L.errors.filter((e) => !mine || !L.source.source.has(e.split(':')[0]) || mine.has(e.split(':')[0]))
}

/** The characters a font is asked to hold, from --chars and --text. */
export function wanted({ chars, text, latin }) {
  if (chars === undefined && text === undefined) return
  if (latin) throw Error('Use --latin for the full set, or --chars and --text for some of it')
  const list = (chars ?? '') + (text === undefined ? '' : readFileSync(text, 'utf8'))
  if (!list.trim()) throw Error('No characters in ' + (text ?? '--chars'))
  return list
}
/** The letters as drawn, the full set, or only some characters. */
export function choose(drawing, options) {
  const list = wanted(options)
  return list ? characters(drawing, list) : options.latin ? latin(drawing) : drawing
}
const undrawn = (L) =>
  L.undrawn?.length ? 'Still to draw for this: ' + L.undrawn.map(name).join(' ') : undefined
/** The letter findings, and only the pairs that meet in these words. */
function near(L, findings, words) {
  const pairs = new Set(
      words.flatMap((w) => {
        const run = L.shape(w)
        return run.slice(1).map((k, i) => run[i] + '\0' + k)
      }),
    ),
    here = (h) => !(h.left && h.right) || pairs.has(h.left + '\0' + h.right)
  return { shown: findings.filter(here), later: findings.filter((h) => !here(h) && h.severity !== 'note') }
}

/** draw, show, sheet, logo, wait, links and family. Returns false for any other command. */
export async function lettersCommand(options) {
  const {
    pos: [cmd, requested, ...rest],
    json,
    style,
  } = options
  const folder = cmd === 'foundation' && options.schema ? foundationId(requested) : requested
  if(cmd==='plan'||cmd==='make'){
    const {runWord}=await import('./make.mjs')
    await runWord(options,stdin)
    return true
  }
  if (
    !['foundation', 'draw', 'show', 'sheet', 'logo', 'wait', 'catalog', 'inspect', 'links', 'family'].includes(
      cmd,
    )
  )
    return false
  if (cmd === 'foundation' && options.schema) {
    if (options.pos.length > 2 || options.sheet || options.count || options.preset || options.vary || options.randomize || options.lock || Object.keys(options.patch).length)
      throw Error('Use foundation --schema without a folder or edits')
    const { registry } = await import('../compose/foundation.mjs')
    if (folder && !Object.hasOwn(registry, folder)) throw Error('Choose ' + Object.keys(registry).join(', ') + ' for --schema')
    if (!folder || json) console.log(JSON.stringify(folder ? registry[folder] : registry, null, json ? 0 : 2))
    else {
      const groups = new Map()
      for (const [key, spec] of Object.entries(registry[folder])) {
        const fields = groups.get(spec.group) ?? []
        const range = spec.choices ? spec.choices.join('|') : spec.min + '..' + spec.max + '/' + spec.step
        const depends = spec.dependsOn ? ' if ' + spec.dependsOn + (spec.when ? '=' + spec.when : '') : ''
        fields.push(key + '=' + spec.default + ' (' + range + depends + ')')
        groups.set(spec.group, fields)
      }
      console.log((foundationNames[folder] ?? folder) + ' · foundation ' + folder + ' · defaults (min..max/step or choices)')
      for (const [group, fields] of groups) console.log(group + ' · ' + fields.join(' '))
    }
    return true
  }
  if(cmd==='foundation' && options.sheet){
    const {gallery}=await import('./foundation-gallery.mjs')
    const report=await gallery(options)
    console.log(json?JSON.stringify(report):report.count+' checked variations in '+report.path)
    return true
  }
  if(cmd==='foundation' && options.count)throw Error('Use --count with --sheet for a variation gallery')
  if (!folder) throw Error('Name the folder of your letters')
  const say = (data, lines) => {
    // A successful draw can still have warnings. Its PNG is for the live workflow.
    if (['draw', 'sheet', 'foundation'].includes(cmd) && (!data.ok || data.groups?.length)) {
      const guidance = 'Resolve findings and rerun checks before screenshots or visual review.'
      lines.push(guidance)
      data.guidance = guidance
    }
    console.log(json ? JSON.stringify(data) : lines.filter(Boolean).join('\n'))
  }
  const t0 = performance.now(),
    dir = resolve(folder)
  if (cmd === 'foundation') {
    const { generate } = await import('./foundation.mjs')
    return generate(dir, rest, options, say, { locked, owner, picture, inspectKeys, causes, causeLines })
  }
  if (cmd === 'draw') {
    const [part, ...words] = rest
    if (!part) throw Error('Name your part, for example runery draw myfont caps')
    const input = await stdin()
    const text = logicalRows(input).map(row => row.text).join('\n')
    checkAuthoring(text)
    if (options.scratch || options.replace || options.fit || existsSync(join(dir, draftFile))) {
      if(!text.trim())throw Error('Supply drawing rows on stdin.')
      const scratch=await import('./scratch-draw.mjs')
      const r=await save(dir,part,input,{...scratch,replace:options.replace,fit:options.fit})
      say(r,[r.have+'/52 · '+r.tokens+' tokens · '+r.action,...r.changes.map(c=>"Fitted "+c.after),...r.errors,...causeLines(r.groups,Infinity),...r.hints])
      if(!r.ok)process.exitCode=1
      return true
    }
    const keys = await save(dir, part, input),
      at = stamp(dir),
      L = letters(dir, { style })
    // Show the letters first. Nothing below can hold them up.
    if (!style && (await locked(dir, () => updateView(dir, L, at))))
      log(dir, { what: 'view', part, have: L.keys.length })
    const done = keys.filter((k) => L.keys.includes(k)),
      // Follow intermediate edits, including named endings and measured points.
      globalEdit = /^\s*(derive|serif|counters|motif)\s/m.test(text) || text.split('\n').some((line) => designLine.test(line) || (line.trim() && !owner(line) && !line.trim().startsWith('#'))),
      affected = globalEdit ? [...L.source.source.keys(), ...L.keys] : L.affected(keys),
      changed = new Set(affected),
      also = L.keys.filter((k) => !done.includes(k) && changed.has(k)),
      groups = causes(L, [...inspectKeys(L, [...done, ...also]), ...inspectConnections(L,[...done,...also])]),
      out = resolve(options.out ?? join(dir, part + '.png')),
      errors = [...unread(text).flatMap((b) => b.errors), ...problems(L, [...keys, ...affected])]
    let file
    if (done.length || also.length) {
      writeFileSync(
        out,
        picture(
          L,
          done.length ? done : also,
          (words.length ? words : [L.keys.slice(0, 16).join('')]).map((w) => [w, 0.1]),
        ),
      )
      file = out
    }
    const hints = !errors.length && !groups.length && !L.errors.length
      ? (await import('./reuse.mjs')).feedback(L, readSource(dir).text) : []
    const have = alphabet.filter((k) => L.keys.includes(k)).length,
      ms = Math.round(performance.now() - t0)
    log(dir, {
      what: 'draw',
      part,
      chars: text.length,
      keys: done,
      have,
      ms,
      open: groups.length + errors.length,
    })
    say(
      {
        ok: !errors.length && !groups.some((g) => g.severity === 'error'),
        file,
        drawn: done,
        diagnostics: L.diagnostics,
        reused: L.report.reused,
        hints,
        cachedGlyphs: L.report.reused,
        ...(!L.errors.length && {linkedParts:L.links().linked}),
        changed: also,
        have,
        errors,
        groups,
        ms,
      },
      [
        ...(errors.length ? ['PROBLEMS', ...errors] : []),
        ...L.diagnostics.filter(d=>d.severity==='warning').map(d=>d.message+' at '+(d.file??'line')+':'+d.line),
        ...causeLines(groups),
        ...hints,
        !errors.length && !groups.length && done.length && 'All checks pass on ' + done.map(name).join(' '),
        also.length && (globalEdit ? 'Rechecked after settings: ' : 'Changed through links: ') + also.join(' '),
        (file ? 'picture: ' + shown(file) + '  ' : '') + `(${L.keys.length} drawn so far, ${ms} ms)`,
      ],
    )
    return true
  }
  if (cmd === 'show') {
    const word = rest.length ? rest.join(' ') : undefined,
      begun = existsSync(dir) && files(dir).length > 0
    if (options.out) {
      if (!/\.html$/i.test(options.out)) throw Error('Choose a filename ending in .html')
      const L = letters(dir, { style })
      writeFileSync(resolve(options.out), standalone(L, word))
      say({ ok: true, file: resolve(options.out) }, [
        'Saved ' + shown(resolve(options.out)) + ', ready to send',
      ])
      return true
    }
    mkdirSync(dir, { recursive: true })
    const file = createView(dir, word)
    if (begun) {
      const at = stamp(dir),
        L = letters(dir, { style })
      await locked(dir, () => updateView(dir, L, at + 0.001))
    }
    const url = options.serve === undefined ? undefined : await serveView(dir, portOf(options.serve))
    if (!options['no-open']) openView(url ?? file)
    log(dir, { what: 'show' })
    say({ ok: true, file, url, live: true }, [
      'Live view: ' + (url ?? shown(file)),
      begun ? 'It follows every draw.' : 'It fills in with your first draw.',
    ])
    return true
  }
  if (cmd === 'logo') {
    if (!rest.length) throw Error('Name the word, for example runery logo mark "Hello"')
    const text = rest.join(' '),
      out = resolve(options.out ?? join(dir, 'logo.svg'))
    if (!/\.svg$/i.test(out)) throw Error('Choose a filename ending in .svg')
    const r = logo(letters(dir, { style }), text),
      groups = causes(r.letters, r.findings)
    if (r.ok) {
      writeFileSync(out, r.svg)
      writeFileSync(out.replace(/\.svg$/i, '.png'), picture(r.letters, [], [[text, 0.3]]))
    }
    const ms = Math.round(performance.now() - t0)
    log(dir, { what: 'logo', ok: r.ok, ms })
    say(
      {
        ok: r.ok,
        file: r.ok ? out : undefined,
        width: r.width,
        height: r.height,
        errors: r.errors,
        groups,
        ms,
      },
      [
        ...r.errors,
        ...causeLines(groups),
        r.ok ? `${shown(out)}  ${r.width} × ${r.height}, one path  (${ms} ms)` : 'No file written',
      ],
    )
    if (!r.ok) process.exitCode = 1
    return true
  }
  if (cmd === 'wait') {
    const [what = 'all'] = rest,
      need = what === 'all' ? alphabet : [...what],
      limit = Date.now() + 110000
    let left
    for (;;) {
      const have = existsSync(dir)
        ? parse(
            files(dir)
              .map((f) => readFileSync(join(dir, f), 'utf8'))
              .join('\n'),
          ).source
        : new Map()
      left = need.filter((k) => !have.has(k))
      if (!left.length || Date.now() > limit) break
      await wait(40)
    }
    if (left.length) {
      say({ ok: false, missing: left }, ['Still missing ' + left.join(' ') + '. Run this again.'])
      process.exitCode = 1
      return true
    }
    const text = files(dir)
      .map((f) => readFileSync(join(dir, f), 'utf8'))
      .join('\n')
    say({ ok: true, source: what === 'all' ? undefined : text }, [
      what === 'all' ? 'All 52 letters exist' : text.trimEnd(),
    ])
    return true
  }
  if (cmd === 'family') {
    if (rest.length) throw Error('Unexpected ' + rest[0] + '. Name the styles in the letters, with style lines')
    if (!options.out) throw Error('Choose a directory with --out')
    return familyCommand(dir, options, say)
  }
  if (cmd==='links' && rest[1]==='fields'){
    const id=rest[0],edit=editOf('replace '+id+':')
    if(!edit||rest.length!==2)throw Error('Use links folder R.leg fields')
    const info=letters(dir,{style,only:[edit.key],unspaced:true}).fields(id)
    const entries=Object.entries(info.fields)
    const summary=entries.map(([name,f])=>name+'='+(typeof f.value==='number'?+f.value.toFixed(7):f.value)+
      (f.choices?'['+f.choices.join('|')+']':''))
    const lines=[info.id+(info.kind?' · '+info.kind:'')]
    if(summary.length)lines.push(summary.join(' '))
    if(info.optional.length)lines.push('Optional '+info.optional.join(' '))
    if(!summary.length&&!info.optional.length)lines.push('No local fields. Use links '+dir+' '+id+' source for the expression.')
    else lines.push('replace '+info.id+': with(name=value)')
    say(info,lines)
    return true
  }
  if (cmd==='links' && rest[1]==='source') {
    if(rest.length!==2) throw Error('Use links folder R source')
    const key=rest[0]
    const edit=editOf('replace '+key+':')
    const drawing=letters(dir,{style,only: edit?[edit.key]:key.startsWith('_')?[key]:key,unspaced:true})
    const source=drawing.extract(key)
    say({key,source,characters:source.length},[source.trimEnd()])
    return true
  }
  const drawing = letters(dir, { style, unspaced: cmd === 'catalog' || cmd === 'inspect' }),
    L = choose(drawing, options)
  if (cmd === 'catalog' || cmd === 'inspect') {
    const { describe, proof } = await import('../compose/inspector.mjs')
    const detail = cmd === 'inspect',
      ref = rest[0]
    if (rest.length > 1 || (detail && !ref)) throw Error('Give one drawing or part, such as n or n.arch')
    const result = L.catalog()
    const exact = result.drawings.find((d) => d.key === ref)
    const selected = ref
      ? result.drawings.flatMap((d) => {
          if (exact) return d === exact ? [d] : []
          const parts = d.parts.filter((p) => p.id === ref)
          return parts.length ? [{ ...d, users: parts[0].users, parts }] : []
        })
      : result.drawings
    if (!selected.length && ref)
      throw Error('No drawing or part ' + ref + '. Try runery catalog. ' + result.errors.join(' '))
    const duplicates = result.duplicates.filter(
      (d) => !ref || selected.some((s) => s.parts.some((p) => p.id === d.part || p.id === d.source)),
    )
    const errors = [...new Set([...L.errors, ...result.errors])]
    if (options.out) {
      if (!/\.svg$/i.test(options.out)) throw Error('Use --out drawing.svg')
      if (selected.length !== 1 || !L.keys.includes(selected[0].key))
        throw Error('Choose a drawn letter or its part for the proof')
      writeFileSync(options.out, proof(L, selected[0].key, exact ? undefined : selected[0].parts[0].name))
    }
    say({ drawings: selected, duplicates, errors, file: options.out }, [
      ...selected.flatMap((d) => describe(d, detail)),
      ...duplicates.map(
        (d) =>
          'Match  ' +
          d.part +
          ' = ' +
          d.source +
          (d.transform ? ' ' + d.transform : '') +
          ' +' +
          d.offset.join(','),
      ),
      ...errors,
      options.out && 'picture: ' + shown(options.out),
    ])
    if (errors.length) process.exitCode = 1
    return true
  }
  if (cmd === 'links') {
    if (rest.length) {
      const [key, form = 'strokes'] = rest
      if (!['strokes', 'outline'].includes(form)) throw Error('Print a letter as source, strokes or outline')
      const text = form === 'outline' ? L.outline(key) : L.write(key)
      say({ key, source: text }, [text])
      return true
    }
    const r = L.links()
    const reuse=L.discoverReuse?.()??[]
    const similar=L.relatedParts?.()??[]
    const { inventory, suggestions, terminalReview } = await import('./reuse.mjs')
    const parts = inventory(L)
    const shorter = suggestions(L, readSource(dir).text, reuse)
    const review = terminalReview(L)
    say({...r,reuse,similar,inventory:parts,shorter,review}, [
      ...review,
      ...shorter.map(row=>'Same ink, shorter · '+row),
      'Available '+parts.map(p=>p.name).join(' '),
      ...similar.map(q=>'Related '+q.part+' and '+q.source+' scale '+q.sx.toFixed(2)+' × '+q.sy.toFixed(2)+' residual '+q.rms.toFixed(4)),
      ...reuse.map(q=>'Shared geometry '+q.part+' matches '+q.source+(q.halfTurn?' rotated 180°':'')+' offset '+q.offset.join(',')),
      `${r.using} of ${r.letters} letters borrow a piece. ${r.linked} of ${r.parts} strokes are linked.`,
      `${r.written} characters written, ${r.spelled} if every stroke were spelled out.`,
      ...r.rows
        .filter((q) => q.reads.length || q.linked)
        .map((q) => q.key + '  ' + q.reads.join(' ') + '   origins ' + q.from.join(' ')),
    ])
    return true
  }
  const report = L.review(),
    some = L.undrawn !== undefined,
    texts = rest.length ? rest : samples(L).map(([w]) => w),
    // Every letter is checked, and every pair you can see. An export checks the rest.
    { shown: findings, later } =
      options.latin || some ? { shown: report.findings, later: [] } : near(L, report.findings, texts),
    groups = causes(L, findings),
    missing = alphabet.filter((k) => !L.keys.includes(k)),
    sheetChars = new Set(rest.join('').replace(/\s/g, '')),
    need = some
      ? L.undrawn
      : options.latin
        ? [...sheetChars].filter((key) => !L.font.keys.includes(key))
        : drawing.missing(sheetChars),
    ok = !findings.some((h) => h.severity !== 'note') && !L.errors.length && !need.length,
    all =
      (options.latin || some) && !L.errors.length
        ? L.font.keys.filter((k) => L.font.get(k).layers.length)
        : L.keys,
    out = resolve(options.out ?? join(dir, 'sheet.png')),
    words = rest.length
      ? rest.flatMap((w) => [
          [w, 0.11],
          [w, 0.05],
        ])
      : samples(L)
  if (L.keys.length) writeFileSync(out, picture(L, order(all), words))
  const ms = Math.round(performance.now() - t0),
    intended = report.findings.filter((h) => h.intended).length
  const wordsToCheck=ok && L.stemRhythm ? rest.filter(w=>[...w].every(k=>L.font.keys.includes(k))):[]
  const stemRhythm=wordsToCheck.map(w=>L.stemRhythm(w))
  const observations=[]
  if(wordsToCheck.length && L.joinJumps){
    const {wordReview}=await import('../compose/word-review.mjs')
    for(const w of wordsToCheck)for(const finding of wordReview(L,w).observations)
      observations.push({word:w,...finding})
  }
  log(dir, { what: 'sheet', have: 52 - missing.length, ms, open: groups.length + L.errors.length })
  say(
    {
      ok,
      file: L.keys.length ? out : undefined,
      missing,
      needed: need,
      ...(stemRhythm.length && {stemRhythm}),
      ...(observations.length && {observations}),
      errors: L.errors,
      groups,
      later: later.length,
      intended,
      ms,
    },
    [
      ...(L.errors.length ? ['PROBLEMS', ...L.errors] : []),
      need.length && 'Still to draw for this: ' + need.map(name).join(' '),
      !some && !rest.length && missing.length && 'Not drawn yet, if you want them: ' + missing.join(' '),
      ...causeLines(groups, 24),
      intended && intended + ' findings are declared as intended',
      ...report.findings.filter((h) => h.rule === 'unused_intent').map((h) => h.detail),
      ...observations.map(o=>'Review '+JSON.stringify(o)),
      ...stemRhythm.flatMap(r=>r.groups.flatMap(g=>g.outliers.map(o=>'Rhythm observation '+r.text+' '+o.pair+' '+(g.internal?'inside':'between')+' stems '+o.gap+' vs median '+g.median))),
      ok && 'PASS, every check on ' + all.length + ' letters',
      later.length &&
        `An export would also stop at ${new Set(later.map((h) => h.left + h.right)).size} pairs outside these words`,
      L.keys.length && `picture: ${shown(out)}  (${ms} ms)`,
    ],
  )
  if (!ok) process.exitCode = 1
  return true
}
async function familyCommand(dir, options, say) {
  const { writeFont } = await import('./export.mjs'),
    out = resolve(options.out),
    first = letters(dir),
    made = []
  mkdirSync(out, { recursive: true })
  let ok = true
  for (const style of [undefined, ...first.styles]) {
    const t = performance.now(),
      drawing = style ? letters(dir, { style }) : first,
      L = choose(drawing, options),
      name = first.name.replace(/[^\w-]/g, '') + '-' + (style ?? 'Regular'),
      record = { style: style ?? 'Regular' }
    made.push(record)
    try {
      if (L.errors.length) throw Error(L.errors.join('\n'))
      if (L.undrawn?.length) throw Error(undrawn(L))
      const settings = { policy: L.policy, opentype: L.opentype, strict: true },
        report = writeFont(join(out, name + '.otf'), L.font, settings)
      writeFileSync(join(out, name + '.png'), picture(L, order(L.keys), samples(L)))
      Object.assign(record, { file: join(out, name + '.otf'), glyphs: report.glyphs, pairs: report.pairs })
    } catch (e) {
      ok = false
      record.error = e.findings?.length ? causeLines(causes(L, e.findings)).join('\n') : e.message
    }
    record.ms = Math.round(performance.now() - t)
  }
  log(dir, { what: 'family', made: made.map(({ style, ms, error }) => ({ style, ms, ok: !error })) })
  say(
    { ok, styles: made },
    made.map((r) =>
      r.error
        ? `${r.style} not written\n${r.error}`
        : `${shown(r.file)}  ${r.glyphs} glyphs, ${r.pairs} kerning pairs  (${r.ms} ms)`,
    ),
  )
  if (!ok) process.exitCode = 1
  return true
}
const order = (keys) => [
  ...alphabet.filter((k) => keys.includes(k)),
  ...keys.filter((k) => !alphabet.includes(k)),
]
const samples = (L) => {
  const list = [
    ['Hamburgefonstiv quick jumps', 0.1],
    ['The lazy dog vexed Jack Quimby with blowzy figs', 0.06],
    ['Sphinx of Black Quartz Judge My Vow', 0.06],
    ['HAMBURG KEY WAX', 0.06],
  ]
  // A short set gets words it can spell.
  const whole = list.filter(([w]) => [...w].every((k) => L.font.keys.includes(k)))
  return whole.length ? whole : [[wordFor(L.keys), 0.1]]
}
