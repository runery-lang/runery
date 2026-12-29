import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { randomInt } from 'node:crypto'
import { letters } from '../compose/letters.mjs'
import { read } from '../compose/sources.mjs'
import { audit, checked } from '../compose/family-review.mjs'
import { alphabet } from '../compose/family-metrics.mjs'
import { compact, equivalent, tokens } from '../compose/compact.mjs'
import { optimize } from '../compose/craft.mjs'
import { picture } from './letters.mjs'
import { specimen } from './craft-proof.mjs'

export async function craftCommand(options) {
  const {
    pos: [cmd, input, ...rest],
    out,
    json,
    against,
  } = options
  if (!input || rest.length) throw Error('Use runery ' + cmd + ' INPUT')
  if (cmd !== 'audit' && !out) throw Error('Choose a fresh destination with --out')
  const write = (name, text) => writeFileSync(join(out, name), text, { flag: 'wx' })
  const emit = (data, lines) => console.log(json ? JSON.stringify(data) : lines.join('\n'))
  const start = performance.now()
  if (cmd === 'pack') {
    const d = checked(letters(input)).d
    const { source, ...cost } = compact(read(input).text, d)
    const replay = checked(source).d
    if (!equivalent(d, replay)) throw Error('Cannot preserve this project as one static file.')
    if (!out.endsWith('.letters')) throw Error('Use a new .letters file for --out')
    writeFileSync(out, source, { flag: 'wx' })
    return emit(cost, [
      cost.original +
        ' → ' +
        cost.tokens +
        ' tokens · checked ' +
        cost.advances +
        ' advances and ' +
        cost.pairs +
        ' pairs',
    ])
  }
  if (out && existsSync(out) && readdirSync(out).length) throw Error('Choose a fresh report directory')
  let source,
    run,
    d,
    profile = options.profile ?? 'pooled'
  if (cmd === 'craft') {
    const original = read(input).text
    const parsed = letters(input)
    if (parsed.errors.length) throw Error(parsed.errors.join('\n'))
    if (!equivalent(parsed, letters(original))) throw Error('Use a self-contained scratch drawing')
    run = optimize(original, Number(options.count ?? 0), profile, options.lock?.split(',') ?? [])
    source = run.source
    d = letters(source)
  } else {
    d = letters(input)
    source = read(input).text
  }
  const metrics = audit(d, profile)
  const report = { ...metrics, tokens: tokens(source), ...(run && { run }) }
  const core = ['Hamburgevons', 'minimum', 'HOOH SHOP HORROR', 'WAVE AVATAR', 'Quick Jazz Typography']
  if (out) {
    const others = against ? letters(against) : null
    const old = others ? audit(others, profile) : null
    const png = picture(
      d,
      [...alphabet],
      core.map((w) => [w, 0.11]),
    )
    const side = others ? randomInt(2) : 0
    const studies = [{ d, report, source, name: 'Current' }]
    if (others) studies.push({ d: others, report: old, source: read(against).text, name: 'Reference' })
    if (side) studies.reverse()
    report.ms = Math.round(performance.now() - start)
    const html = specimen(studies)
    mkdirSync(out, { recursive: true })
    if (run) {
      write('design.letters', source)
    }
    write('sheet.png', png)
    write('index.html', html)
    write('report.json', JSON.stringify(report, null, 2))
  }
  const { score, target, issues, categories, gates, coverage, total } = report
  const summary = {
    score,
    target,
    coverage,
    total,
    gates,
    categories,
    issues: issues.slice(0, 10),
    tokens: report.tokens,
    ms: report.ms,
    out,
  }
  emit(options.measure ? report : summary, [
    metrics.version +
      ' · ' +
      profile +
      ' · ' +
      score +
      '/100 · ' +
      coverage +
      '/' +
      total +
      ' measured · ' +
      (target ? 'numeric target reached' : 'review needed'),
    ...gates.map((g) => 'Ceiling ' + g.limit + ' · ' + (g.key ?? 'family') + ' ' + g.rule),
    ...summary.issues.map(
      (q) => q.key + ' ' + q.rule + ' ' + (q.value ?? 'missing') + ' [' + q.min + ', ' + q.max + '] ' + q.tip,
    ),
    ...(issues.length > 10 ? [issues.length - 10 + ' more groups in the full report'] : []),
    ...(out ? [join(out, 'index.html')] : []),
  ])
}
