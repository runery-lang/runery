// Apply to incoming rows only. Existing drawings still use the legacy renderer.
export function checkAuthoring(text) {
  for (const row of text.split('\n')) {
    const code = row.split('#', 1)[0]
    if (/^\s*intend\s/.test(code)) continue
    if (/(?:[:;=→]|->)\s*brush\s+M/.test(code))
      throw Error('Use closed outlines (path M… C… Z or fill). The brush is retired.')
  }
}
