// Keep an expression in one token while reading settings, replacements
// and piece calls. Never turn two operands into a different valid number.
export function compactMeasures(text) {
  if (!text.includes('$(') || !/\s/.test(text)) return text
  let from = 0,
    result = ''
  for (let pos = text.indexOf('$('); pos >= 0; pos = text.indexOf('$(', from)) {
    result += text.slice(from, pos)
    from = pos + 2
    let depth = 1
    while (depth && from < text.length) {
      const ch = text[from++]
      if (ch === '(') depth++
      else if (ch === ')') depth--
    }
    if (depth) throw Error('Unclosed measurement ' + text.slice(pos, pos + 48))
    const term = text.slice(pos, from)
    if (/[\w.]\s+[\w.]/.test(term) || /[\r\n]/.test(term)) throw Error('Invalid measurement ' + term)
    result += term.replace(/\s+/g, '')
  }
  return result + text.slice(from)
}
