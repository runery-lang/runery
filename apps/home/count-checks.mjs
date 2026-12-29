// Lower bound for the homepage. Count distinct literal diagnostic IDs, excluding
// optional notes, computed names, user policies and word-review observations.
import ts from 'typescript'
import { readFileSync } from 'node:fs'

const rules = new Set()
const core = ['lint', 'structural', 'intersections', 'continuity', 'flow', 'weight', 'rules', 'section', 'spacing']
const reviews = ['base', 'stem', 'rail', 'foundation', 'mono', 'oldstyle', 'humanist', 'editorial', 'roman']
for (const file of [
  ...core.map(name => 'src/' + name + '.ts'),
  'compose/inspect-keys.mjs',
  ...['fairness', 'amp-fair', 'outline-review', 'script-join'].map(name => 'compose/' + name + '.mjs'),
  ...reviews.map(name => 'compose/' + name + '-review.mjs')
]) {
  const source = ts.createSourceFile(file, readFileSync(new URL('../../' + file, import.meta.url), 'utf8'), ts.ScriptTarget.Latest)
  const slots = new Map([['finding', 0], ['emit', 0], ['check', 1], ['flag', 1], ['fail', file.endsWith('/stem-review.mjs') ? 0 : 1]])
  function visit(node) {
    if (file === 'compose/fairness.mjs' && ts.isFunctionDeclaration(node) && node.name?.text === 'diagnostics') return
    let id
    if (file === 'compose/script-join.mjs' && ts.isCallExpression(node) && node.expression.getText(source) === 'findings.push') {
      id = node.arguments[0]
    }
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && slots.has(node.expression.text)) {
      if (!node.arguments.some(arg => ts.isStringLiteral(arg) && arg.text === 'note')) {
        id = node.arguments[slots.get(node.expression.text)]
      }
    }
    if (ts.isPropertyAssignment(node) && node.name.getText(source) === 'rule') id = node.initializer
    if (id && ts.isStringLiteral(id)) rules.add(id.text)
    ts.forEachChild(node, visit)
  }
  visit(source)
}
console.log(rules.size, [...rules].sort().join(' '))
