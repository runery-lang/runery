// Finds the .letters files behind a typeface.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join as at, resolve, basename } from 'node:path'

const order = (a, b) => (a < b ? -1 : a > b ? 1 : 0)
export const draftFile = '.runery-draft'
export function files(folder, { allowDraft = false } = {}) {
  const entries = readdirSync(folder)
  if (!allowDraft && entries.includes(draftFile))
    throw Error('Pending edits. Repair with draw or resubmit the complete source using draw --replace before proofing.')
  return entries.filter((f) => f.endsWith('.letters')).sort(order)
}
export function read(source) {
  if (/\n|:\s|^\s*\S+\s*\{/.test(source) || (/^\s*foundation\s+\S/.test(source) && !existsSync(source)))
    return { text: source }
  const path = resolve(source)
  if (!existsSync(path)) throw Error('No letters at ' + source)
  if (!statSync(path).isDirectory())
    return { text: readFileSync(path, 'utf8'), name: basename(path).replace(/\.\w+$/, ''), files: [{name:basename(path),start:1,end:Infinity}] }
  const list = files(path)
  if (!list.length) throw Error('No .letters files in ' + source)
  const sources = list.map((f) => readFileSync(at(path, f), 'utf8'))
  let start=1
  const filesByLine=sources.map((text,i)=>{
    const first=start
    start+=text.split('\n').length
    return {name:list[i],start:first,end:start-1}
  })
  const managed = sources[list.indexOf('foundation.letters')]
  return {
    files: filesByLine,
    text: sources.join('\n'),
    ...(managed && { managed }),
    name: basename(path),
    folder: path,
  }
}
