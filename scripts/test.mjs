// Run the tests a change needs. Unknown files get the full suite, and unlisted
// tests run for every code change, so a missing entry costs time, not coverage.
import { spawnSync } from 'node:child_process'
import { readdirSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
export const levels = ['quick', 'language', 'all']

// Prose and the website. These tests read the guides and the packaged file list.
const prose = [/^docs\//, /^apps\/home\//, /^[^/]+\.(md|txt)$/, /^compose\/[^/]+\.md$/, /^LICENSE$/, /^\.git(ignore|attributes)$/]
const quick = /^(core|distribution|guide|start|alphabet-roadmap|agent-guidance|drawing-card|local-measurements|part-options)$/

// Studies of the eight foundation fonts. They take about two thirds of the suite.
const foundations =
  /^(foundation|editorial|geometric|humanist|mono|oldstyle|roman)-|-correspondence$|-refinement$|^(bowl-joins|cap-turns|cupped-serifs|descender|diagonal-branches|double-storey|figure-anatomy|figure-one|fork-spur|harville|hook-descent|hook-parts|musgrove|pressure-parts|return-curvature|return-terminals|round-tips|serif-loop|serif-open|serif-tail|terminal-geometry|tilney-black|uprights|woodhouse)$/

// Tools that report on or present finished ink. They never change a drawing.
const tools = [
  /^scripts\/(?!foundation)/,
  /^apps\/studio\//,
  /^brand\//,
  /^\.github\//,
  /^runery\.mjs$/,
  // Dependency changes also edit the lock file, which runs everything.
  /^package\.json$/,
  /^compose\/[^/]+\.d\.mts$/,
  /^compose\/(catalog|cli|example|findings|inspector|scout|studio|studio-model|word-review)\.mjs$/,
]
const matches = (rules, file) => rules.some((rule) => rule.test(file))
const testName = (file) => /^tests\/([^/]+)\.test\.mjs$/.exec(file)?.[1]

export function levelFor(files) {
  if (!files.length) return 'all'
  const need = files.map((file) => {
    if (matches(prose, file)) return 0
    const test = testName(file)
    if (matches(tools, file) || (test && !foundations.test(test))) return 1
    return 2
  })
  return levels[Math.max(...need)]
}

export function testsFor(level, names = readdirSync(root + 'tests')) {
  if (!levels.includes(level)) throw Error(`Unknown test level "${level}". Choose ${levels.join(', ')}.`)
  return names
    .map((name) => testName('tests/' + name))
    .filter((name) => name && (level === 'all' || (level === 'quick' ? quick.test(name) : !foundations.test(name))))
    .map((name) => `tests/${name}.test.mjs`)
    .sort()
}

// Node leaves a core idle by default. On a two core machine that is half of it.
export const workers = (cores) => (cores > 4 ? cores - 1 : cores)

function main([command = 'all', base]) {
  if (command === 'level') {
    const git = (...args) => spawnSync('git', args, { cwd: root, encoding: 'utf8' })
    const diff = base ? git('diff', '--name-only', '--no-renames', base, 'HEAD') : { status: 1 }
    console.log(diff.status === 0 ? levelFor(diff.stdout.split('\n').filter(Boolean)) : 'all')
    return 0
  }
  const files = testsFor(command)
  console.log(`Running ${files.length} test files (${command})`)
  const run = spawnSync(process.execPath, ['--test', `--test-concurrency=${workers(availableParallelism())}`, ...files], {
    cwd: root,
    stdio: 'inherit',
  })
  if (run.error) throw run.error
  return run.status ?? 1
}
if (process.argv[1] === fileURLToPath(import.meta.url)) process.exitCode = main(process.argv.slice(2))
