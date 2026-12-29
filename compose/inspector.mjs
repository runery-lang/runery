// Portable proof: the welded silhouette and the separate strokes before welding.
const escape = (s) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
const palette = ['#235ac0', '#d75c26', '#008577', '#7550ae', '#bb3668', '#91700e']
const rounded = (x) => +x.toFixed(2)
export function describe(d, detail = false) {
  return [
    [
      d.key,
      d.reads.length ? 'reads ' + d.reads.join(' ') : '',
      d.users.length ? 'used by ' + d.users.join(' ') : '',
    ]
      .filter(Boolean)
      .join('   '),
    ...d.parts.flatMap((p) => [
      [
        '  ' + p.id,
        p.from !== p.id ? '← ' + p.from : '',
        p.cut ? 'cut' : '',
        p.kind,
        rounded(p.width) + '×' + rounded(p.height),
        p.points
          .map((k) => k.name)
          .filter(Boolean)
          .join(' '),
      ]
        .filter(Boolean)
        .join(' '),
      ...(detail
        ? p.points.map(
            ({ x, y, name, heading, weight }, i) =>
              '    ' +
              (name ?? i) +
              '  ' +
              rounded(x) +
              ',' +
              rounded(y) +
              (weight == null ? '' : ',' + weight) +
              (heading == null ? '' : '@' + rounded(heading)),
          )
        : []),
    ]),
  ]
}
export function proof(L, key, focus) {
  const layers = L.layers(key),
    h = Math.max(460, 150 + layers.length * 31)
  const bound = (name, fn) => fn(...layers.map((l) => l.bounds[name]))
  const x = bound('left', Math.min),
    y = bound('bottom', Math.min),
    right = bound('right', Math.max),
    top = bound('top', Math.max)
  const scale = Math.min(284 / (right - x), 310 / (top - y))
  const transform = (c) =>
    'translate(' +
    c +
    ' ' +
    (h / 2 + 30) +
    ') scale(' +
    scale +
    ' ' +
    -scale +
    ') translate(' +
    -(right + x) / 2 +
    ' ' +
    -(top + y) / 2 +
    ')'
  const color = (i) => palette[i % palette.length]
  const label = (l, i) =>
    (l.cut ? '− ' : '') + l.name + (l.from && l.from !== key + '.' + l.name ? ' ← ' + l.from : '')
  const width = 755 + Math.max(275, ...layers.map((l, i) => label(l, i).length * 11))
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${h}" viewBox="0 0 ${width} ${h}">
  <title>${escape(key)} construction</title>
  <rect width="100%" height="100%" fill="#fff"/>
  <g font-family="system-ui,sans-serif" fill="#16202c">
  <text x="34" y="46" font-size="24" font-weight="600">${escape(key)} · Finished</text>
  <text x="379" y="46" font-size="24" font-weight="600">Construction</text>
  <text x="720" y="46" font-size="24" font-weight="600">Pieces</text>
  <path d="M34 68H${width - 34}" stroke="#c6cad1"/>
  <path transform="${transform(178)}" d="${L.outline(key).split('outline=path ')[1]}"/>
  <g transform="${transform(523)}">
  ${layers.map((l, i) => `<path d="${l.path}" fill="${color(i)}" fill-opacity="${l.cut ? 0.25 : 0.72}" stroke="${color(i)}" stroke-width="${1.8 / scale}" ${l.cut ? 'stroke-dasharray="' + 5 / scale + ' ' + 3 / scale + '"' : ''} opacity="${focus && focus !== l.name ? 0.14 : 1}"><title>${escape(label(l, i))}</title></path>`).join('\n')}
  </g>
  ${layers.map((l, i) => `<g transform="translate(720 ${107 + i * 31})" opacity="${focus && focus !== l.name ? 0.45 : 1}"><circle cy="-5" r="7" fill="${color(i)}"/><text x="19" font-size="16" font-family="monospace">${escape(label(l, i))}</text></g>`).join('\n')}
  </g></svg>`
}
