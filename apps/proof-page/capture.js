// Shared by the CLI and Studio. The viewer receives measured data only.
export const escaped = (text) =>
  text.replace(/[<>&\u2028\u2029]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'))

function declaration(site) {
  if (!site) return
  let file = site.file.split(/[?#]/)[0]
  try {
    file = decodeURIComponent(file)
  } catch {
    /* A literal percent is legal in a filename. */
  }
  return { file: file.split(/[\\/]/).pop(), line: site.line, column: site.column }
}

export function capture(font, check, { sites = true } = {}) {
  const { glyphs, preset, stats } = font.build()
  const drawings = font.keys.map((key) => {
    const { advance, bounds, anchors, layers } = glyphs[key]
    const trace = font.trace(key).nodes.map(({ source, label, ...node }) => ({
      ...node,
      source: sites ? declaration(source) : undefined,
    }))
    return {
      key,
      advance,
      bounds,
      anchors,
      trace,
      // Retain full precision for change detection and for inspecting handles.
      layers: layers.map((shape) => shape.contours.map((contour) => contour.edges)),
    }
  })
  return {
    name: font.name,
    controls: font.controls,
    preset,
    drawings,
    pairs: font.pairs,
    review: check(font),
    rebuilt: stats.glyphs,
  }
}

export function proofDocument(template, font, { strict, keys, before, after }) {
  const visible = after.drawings.filter((d) => d.layers.length)
  const sample = keys ?? (visible.length ? visible : after.drawings).slice(0, 6).map((d) => d.key)
  const data = {
    format: 'runery-proof/1',
    name: font.name,
    controls: font.controls,
    strict,
    sample,
    before,
    after,
  }
  // No replacement metacharacters or further template passes on authored text.
  return template.replace('%%DATA%%', () => escaped(JSON.stringify(data)))
}
