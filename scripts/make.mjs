import { checkAuthoring } from './authoring.mjs'
import { suggestions } from './reuse.mjs'
import { assemble } from '../compose/assemble.mjs'
import { Worker } from 'node:worker_threads'
import { once } from 'node:events'
import { mkdirSync, readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { reviewer } from '../dist/index.js'
import { ops } from './runtime.mjs'
import { pitchPolicy } from './export.mjs'
import { letters } from '../compose/letters.mjs'
import { inspectKeys } from '../compose/inspect-keys.mjs'
import { wordReview } from '../compose/word-review.mjs'
import { plan } from '../compose/derive.mjs'
import { picture, causes, causeLines } from './letters.mjs'

export async function runWord(options, stdin) {
  const {
    pos: [cmd, arg, word, ...extra],
    json,
    out,
  } = options
  if (!arg?.trim() || extra.length) throw Error('Use plan WORD or make FOLDER WORD')
  if (cmd === 'plan') {
    if (word !== undefined) throw Error('Quote the word')
    const result = plan(arg, options.style)
    if (out) {
      mkdirSync(out, { recursive: true })
      if (readdirSync(out).length) throw Error('Start the timer in an empty project')
      writeFileSync(join(out, 'plan.json'), JSON.stringify({ ...result, started: Date.now() }), {
        flag: 'wx',
      })
    }
    console.log(
      json
        ? JSON.stringify(result)
        : [
            'Optional assembly order · ' + result.order.join(' '),
            ...(result.style && !result.manual.length
              ? [
                  'Compose editable source and check it with runery make ' +
                    (out ?? 'study') +
                    ' ' +
                    arg +
                    ' --style ' +
                    result.style +
                    ' (optional --set overrides). No stdin.',
                ]
              : []),
            result.source,
            ...result.links,
            result.manual.length ? 'Draw manually ' + result.manual.join(' ') : '',
          ]
            .filter(Boolean)
            .join('\n'),
    )
    return
  }
  if (!word?.trim()) throw Error('Use make FOLDER WORD')
  const dir = resolve(arg),
    path = (name) => join(dir, name)
  const start = performance.now()
  if (!options.style && Object.keys(options.patch ?? {}).length)
    throw Error('Use --set with --style when assembling a word')
  const input = options.style ? assemble(word, options.style, options.patch) : await stdin()
  if (!options.style) checkAuthoring(input)
  if (!input.trim()) throw Error('Pipe a .letters drawing to make')
  const source = input.endsWith('\n') ? input : input + '\n'
  mkdirSync(dir, { recursive: true })
  if (readdirSync(dir).some((n) => n !== 'plan.json'))
    throw Error('Choose a fresh folder. For edits use draw.')
  const timer = existsSync(path('plan.json')) ? JSON.parse(readFileSync(path('plan.json'), 'utf8')) : null
  if (timer && timer.word !== word) throw Error('Use the planned word ' + timer.word)
  const tokenCount = once(
    new Worker(new URL('./count-source.mjs', import.meta.url), { workerData: source }),
    'message',
  )
  const d = letters(source, { word, cache: false })
  const missing = [...new Set([...word].filter((k) => !d.font.keys.includes(k)))]
  const errors = [...d.errors, ...missing.map((k) => 'Missing ' + k)]
  const fast = inspectKeys(d, d.keys)
  const strict = reviewer(pitchPolicy({ ...d.policy, ops, deep: true, strict: true }, d.opentype, d.font))(
    d.font,
  )
  const sheet = d.review()
  const findings = [
    ...new Map(
      [...fast, ...strict.findings, ...sheet.findings].map((f) => [
        JSON.stringify([f.key, f.left, f.right, f.rule, f.at, f.detail, f.severity]),
        f,
      ]),
    ).values(),
  ]
  const groups = causes(d, findings)
  const ok = !errors.length && !groups.length && strict.ok && sheet.ok
  const quality = ok ? wordReview(d, word) : null
  const observations = quality?.observations ?? []
  const links = ok ? d.links() : null
  const reuse = ok ? d.discoverReuse() : []
  const similar = ok ? d.relatedParts() : []
  const candidates = similar
    .filter((q) => !q.swap && !q.reflectX && !q.reflectY)
    .map((q) => ({ ...q, offset: [q.dx, q.dy] }))
  const shorter = ok ? await suggestions(d, source, [...reuse, ...candidates]) : []
  const png = ok
    ? picture(d, d.keys, [
        [word, 0.28],
        [word, 0.09],
        [word, 0.045],
      ])
    : null
  const [tokens] = await tokenCount
  const summary = {
    ok,
    word,
    tokens,
    glyphs: d.keys.length,
    pairs: strict.summary.pairs,
    linked: links?.linked,
    parts: links?.parts,
  }
  if (ok) {
    writeFileSync(path('design.letters'), source, { flag: 'wx' })
    writeFileSync(path('sheet.png'), png, { flag: 'wx' })
    summary.proof = path('sheet.png')
  }
  summary.ms = Math.round(performance.now() - start)
  if (timer && ok) summary.planToProofMs = Date.now() - timer.started
  const detail = {
    ...summary,
    ...(options.style && { assembly: { style: options.style, settings: options.patch } }),
    errors,
    groups,
    observations,
    reuse,
    shorter,
    similar,
    links,
    quality,
    strict,
    fast,
    sheet,
  }
  if (ok) writeFileSync(path('report.json'), JSON.stringify(detail), { flag: 'wx' })
  const compact = {
    ...summary,
    ...(errors.length && { errors }),
    ...(groups.length && { groups }),
    ...(observations.length && { observations }),
    ...(reuse.length && { reuse }),
    ...(shorter.length && { shorter }),
  }
  console.log(
    json
      ? JSON.stringify(compact)
      : [
          (ok ? 'PASS' : 'BLOCKED') +
            ' ' +
            word +
            ' · ' +
            summary.tokens +
            ' tokens · ' +
            summary.glyphs +
            ' glyphs · ' +
            summary.pairs +
            ' pairs' +
            (links ? ' · ' + links.linked + '/' + links.parts + ' layers linked' : '') +
            ' · ' +
            summary.ms +
            ' ms',
          ...errors,
          ...causeLines(groups, Infinity),
          ...observations.map((o) => 'Review ' + JSON.stringify(o)),
          ...shorter.map((row) => 'Try ' + row),
          ...reuse
            .filter((q) => !shorter.some((row) => row.startsWith(q.part.split('.')[0] + ':')))
            .map(
              (q) =>
                'Reuse ' +
                q.source +
                ' for ' +
                q.part +
                (q.halfTurn ? ' rotated 180°' : '') +
                ' offset ' +
                q.offset.join(','),
            ),
          summary.planToProofMs !== undefined ? 'Plan to proof ' + summary.planToProofMs + ' ms' : '',
          summary.proof,
        ]
          .filter(Boolean)
          .join('\n'),
  )
  if (!ok) process.exitCode = 1
}
