// Both cases use the same two live diagonal posts. Their axes cross at
// mid-height. Pressure is normal to the final, inclined direction.
const n = (value) => Number(value.toFixed(6))

export function editorialCrosses(p, part, substitutions) {
  const { width, serifStyle, tension } = p
  const slab = serifStyle === 'slab'
  const lip = p.lip + (slab ? 8 : 0)
  const rise = p.bracket * (slab ? 0.45 : serifStyle === 'flare' ? 1.2 : 1)
  const shear = Math.tan((p.slant * Math.PI) / 180)
  const diagonal = part(
    'crossStroke',
    'params arm=222 height=$cap stroke=$thick reach=62 depth=25; ' +
      'ink=post($arm,0,$(-arm),$height,pressure=$stroke,reach=$reach,lip=' +
      lip +
      ',rise=$depth,profile=' +
      serifStyle +
      ',tension=' +
      tension +
      ')',
  )

  function pair(key, halfSpan, heavy, fine, reach, projection) {
    const cap = key === 'X',
      height = cap ? p.capHeight : p.xHeight
    const shoulder = height / 2 - lip
    const span = halfSpan * width,
      down = p.reach * width * reach,
      up = p.reach * width * projection
    const stem = (p.stem * width * heavy) / 112,
      hair = (p.hair * width * fine) / 16

    // Balance the four extremities, not the centre lines. Keep four
    // units of overhang on the fine side. Redistributing the span
    // alters both slopes and hence the horizontal thickness at the
    // lip. Repeating the projection converges to sub-unit accuracy.
    let shift = 0
    for (let i = 0; i < 6; i++) {
      const left = down + (stem / 2) * Math.hypot(1, shear - (span - shift) / shoulder)
      const right = up + (hair / 2) * Math.hypot(1, shear + (span + shift) / shoulder)
      shift = (left - right + 4) / 2
    }

    function arm(x, stroke, run) {
      // Give a long wing more room to turn into its rail. The slab
      // already has a horizontal ledge and a small rounded corner.
      const depth = slab ? rise : Math.hypot(rise, 0.34 * run)
      const length = n((x * height) / (2 * shoulder))
      return (
        diagonal +
        '(arm=' +
        length +
        ',height=' +
        (cap ? '$cap' : '$x') +
        ',stroke=' +
        stroke +
        ',reach=' +
        n(run) +
        ',depth=' +
        n(depth) +
        ')'
      )
    }
    const falling = arm(span - shift, '$(thick*' + n(heavy / 112) + ')', down)
    const rising = arm(-span - shift, '$(thin*' + n((width * fine) / 16) + ')', up)
    substitutions.set(key, part(cap ? 'capitalX' : 'lowerX', 'down=' + falling + '; up=' + rising))
  }
  pair('X', 224, 110, 20, 0.72, 1.185)
  pair('x', 148, 90, 17, (0.76 * 57) / 74, (1.11 * 57) / 74)
}
