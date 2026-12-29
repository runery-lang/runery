// A two-storey construction. Its ear and link are located in the ink of
// the upper ring. Both families retain independent pen and alignment values.
const numeric = (label, min, max, description, base = 1, step = 0.01) =>
  Object.freeze({
    label,
    min,
    max,
    step,
    description,
    default: base,
    group: 'Lowercase g',
    dependsOn: 'gForm',
    when: 'double',
  })
export const loopControls = Object.freeze({
  gEyeHeight: numeric('Upper bowl height', 0.92, 1.07, 'Height of the ring above the link.'),
  gLoopWidth: numeric('Loop width', 0.87, 1.13, 'Width of the lower loop, centered below the bowl.'),
  gLoopWeight: numeric('Loop weight', 0.82, 1.18, 'Weight at the sides of the lower loop.'),
  gLinkWeight: numeric('Link weight', 0.8, 1.16, 'Weight of the bridge between both counters.'),
  earLength: numeric('Ear length', 0.86, 1.27, 'Extend the ear from the right edge of the upper bowl.'),
  earLift: numeric('Ear lift', -14, 14, 'Vertical position of the ear above its root.', 0, 1),
  earForm: Object.freeze({
    default: 'ball',
    choices: Object.freeze(['ball', 'wedge', 'flag']),
    group: 'Lowercase g',
    label: 'Ear shape',
    description: 'Turn the upper stroke into a drop, a pointed flare or a flat flag.',
    dependsOn: 'gForm',
    when: 'double',
  }),
})

const earForms = {
  ball: [
    'let crest=$(rise+lift) low=$(rise-2*bulb-3+lift*.20) mid=$((crest+low)/2) rad=$(mid-low) throat=$(low+.71*rad)',
    'let lead=$(.58*bulb*sqrt(crest/rad*.42/.43)) endPull=$(.52*bulb*sqrt((throat+13)/(.71*rad)))',
    'stroke=path M0 0 C$(reach*.285) $(crest*.58) $(reach-lead) $crest $reach $crest ' +
      'X$(reach+bulb) $mid .58 .57 Y$reach $low .57 .58 ' +
      'C$(reach-bulb*.745) $low $(reach-bulb*.82) $throat $(reach-bulb*1.34) $throat ' +
      'C$(reach-bulb*1.34-endPull) $throat 18 -13 6 -18 Z',
  ],
  wedge: [
    'let crest=$(rise+lift) right=$(reach+bulb*.82) low=$(rise-2*bulb-4+lift*.24) notch=$(low+bulb*.87)',
    'stroke=path M0 0 C$(reach*.4) $(crest*.7) $reach $crest $right $crest L$(right-bulb*.41) $low ' +
      'C$(right-bulb*1.62) $notch $(reach*.39) $notch 6 -18 Z',
  ],
  flag: [
    'let crest=$(rise*.9+lift) end=$(reach+bulb*.82) low=$(rise-2*bulb-5+lift*.13) notch=$(crest-bulb*.71)',
    'stroke=path M0 0 C$(reach*.29) $(crest*.66) $(reach*.62) $crest $reach $crest H$end V$low H$(reach-bulb*.42) V$notch ' +
      'C$(reach*.56) $notch $(reach*.39) $(notch-5) 6 -18 Z',
  ],
}

// The two lower turns share one tangent at the floor. Put the horizontal
// extremum in the ratio of the square roots of the two drops. That makes
// the left and right curvatures meet even on a deep, asymmetric loop.
const loop = [
  'params enter=153 join=207 leave=177 exit=198 width=1 pressure=1 bridge=1 base=24 wgt=94 rail=62 pen=$thin',
  'let depth=$(-desc) bottom=$desc floor=$(bottom+pen)',
  'let a=$(240-222*width) b=$(240+246*width) side=$(pressure*rail)',
  'let left=$(a+side) right=$(b-side*.93) top=$(min(base+bridge*(49+wgt*.23),join-40,exit-40)) fold=$(base+bridge*14)',
  'let ly=$(-depth*.37) ry=$(top-(top-bottom)*.438) center=$(base-(base-floor)*.445)',
  'let bot=$(a+(b-a)*sqrt(ly-bottom)/(sqrt(ly-bottom)+sqrt(ry-bottom)))',
  'let mid=$((left+right)/2) ltan=$((ly-bottom)*.56*sqrt(46*width/((bot-a)*.45)))',
  'let u=$(240-108*width) v=$(240+70*width) start=$(left+(right-left)*.455) end=$(left+(right-left)*.545)',
  'let low=$(min(join,exit)-top) dx=$(low*.37) at=$(leave-low*.11)',
  'ink=path M$enter $join C$(enter-118) $(join-low*.47) $(u-102) $(fold+18) $u $fold ' +
    'C$(u-68*width) $(fold-(fold-ly)*.21) $a $(ly+ltan) $a $ly ' +
    'Y$bot $bottom .56 .55 X$b $ry .55 .56 Y$v $top .56 .60 ' +
    'H$at C$(leave-dx*1.45) $top $(leave-dx) $(top+low*.375) $leave $exit Z ' +
    'M$start $base H$end X$right $center .575 .56 Y$mid $floor .56 .55 X$left $center .55 .56 Y$start $base .56 .575 Z',
]

const n = (v) => +v.toFixed(7)
export function loopRows(name, p) {
  const e = name === 'editorial'
  const [cx, radius, top, fraction, side, line, bulb, base] = e
    ? [245, 178, 11, 0.65106, 0.82143, 0.9375, 43, 0]
    : [235.5, 187.5, 10, 0.65918, 0.84766, 0.84, 39, 26]
  const k = e ? 0.55 + (p.roundness - 1) * 0.24 : 0.553 + (p.roundness - 0.553) * 0.6
  const selected = {
    ...Object.fromEntries(Object.entries(loopControls).map(([id, f]) => [id, f.default])),
    ...p,
  }
  const def = [
    'params wd=' +
      p.width +
      ' height=' +
      selected.gEyeHeight +
      ' span=' +
      selected.gLoopWidth +
      ' pressure=' +
      selected.gLoopWeight +
      ' bridge=' +
      selected.gLinkWeight +
      ' reach=' +
      selected.earLength +
      ' lift=' +
      selected.earLift,
    'let ry=$(x*' + fraction + '*height/2) cy=$(x+' + top + '-ry) stem=$(thick/wd)',
    'bowl=ring(' +
      cx +
      ',$cy,' +
      radius +
      ',$ry,weight=$(stem*' +
      side +
      '),thin=$(thin*' +
      line +
      '),k=' +
      n(k) +
      ',inner=' +
      n(0.553 + (k - 0.55) * 0.29) +
      ') scale=$wd,1',
    'let ax=$(&bowl[south28%].x/wd) ay=$(&bowl[south28%].outer+4) bx=$(&bowl[south35%].x/wd) by=$(&bowl[south35%].outer+4)',
    'lower=_lowerLoop(enter=$ax,join=$ay,leave=$bx,exit=$by,width=$span,pressure=$pressure,bridge=$bridge,base=' +
      base +
      ',wgt=$stem,rail=' +
      (e ? '$((5+111*stem/112)/1.93)' : '$(54+stem*.1),pen=$(thin*.95)') +
      ') scale=$wd,1',
    'ear=_ear(reach=$(reach*96+54),lift=$lift,rise=$(ry*.44+' +
      (e ? 18 : 4) +
      '),bulb=' +
      bulb +
      ') scale=$wd,1 pin 0,0 at $(&bowl[east78%].outer-39*wd),$(&bowl[east78%].y)',
  ]
  return [
    '_ear: params reach=138 lift=0 rise=84 bulb=39; ' + earForms[selected.earForm].join('; '),
    '_lowerLoop: ' + loop.join('; '),
    '_twoStorey: ' + def.join('; '),
    'g: body=_twoStorey',
  ].join('\n')
}
