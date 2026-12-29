import { section } from '../dist/index.js'

// Structural checks for the decorative Latin constructions. Test the visible
// cross sections independently of which components generated the cap.
export function motifChecks(key, glyph, settings, layers) {
  const { cap, motif } = settings
  if (!motif) return []
  if (key === 'H') {
    for (const y of [cap * 0.25, cap * 0.75]) {
      const ink = glyph.layers.flatMap((s) => section(s, [0, y]).ink)
      if (ink.length < 2)
        return [
          {
            rule: 'missing_uprights',
            at: [glyph.advance / 2, y],
            detail:
              `Motif profile expects two separate ink spans at y=${y}. Found ${ink.length}.`,
          },
        ]
    }
  }
  if (key === 'n') {
    const parts = layers().filter(({ q }) => !q.cut)
    const foot = parts.find(({ q }) => q.name === 'foot')
    const end = parts.find(({ q }) => q.name === 'end')
    if (foot && end && foot.shape.d === end.shape.d)
      return [
        {
          rule: 'stacked_feet',
          at: [glyph.bounds.left, 0],
          detail:
            'n.end and n.foot occupy the same position with identical outlines. Check their placement.',
        },
      ]
  }
  return []
}
