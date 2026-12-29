// Check relative Markdown links including images and heading fragments. For the
// installed-package check, the root is the actual extracted npm tarball.
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, relative, resolve, sep } from 'node:path'
const read = (file) => readFileSync(file, 'utf8')
function slug(heading) {
  return heading
    .toLowerCase()
    .trim()
    .replace(/[^\p{L}\p{N} _-]/gu, '')
    .replace(/ /g, '-')
}

export function checkLinks(root, files) {
  const broken = []
  let count = 0
  for (const file of files) {
    const path = resolve(root, file)
    const text = read(path).replace(/^`{3}[^\n]*\n[\s\S]*?^`{3}\s*$/gm, '')
    for (const result of text.matchAll(/\]\(([^)\n]+)\)|<img[^>]*\ssrc="([^"]+)"/g)) {
      const link = result[1] ?? result[2]
      if (/^(?:https?:|mailto:)/.test(link)) continue
      count++
      const [target, fragment] = link.split('#')
      const dest = target ? resolve(dirname(path), decodeURIComponent(target)) : path
      const rel = relative(root, dest)
      if (rel === '..' || rel.startsWith('..' + sep) || !existsSync(dest)) {
        broken.push(file + ' → ' + link)
        continue
      }
      if (fragment && dest.endsWith('.md')) {
        const doc = read(dest)
        const titles = Array.from(doc.matchAll(/^#{1,6}\s+(.+)$/gm), (m) => slug(m[1]))
        if (!titles.includes(decodeURIComponent(fragment)) && !doc.includes('id="' + fragment + '"'))
          broken.push(file + ' → ' + link + ' (heading)')
      }
    }
  }
  assert.deepEqual(broken, [], 'Broken documentation targets:\n' + broken.join('\n'))
  return count
}
