// All three tails use the live, upright O. Measure the rim before slant
// and let the compositor incline the welded drawing once.
const forms = Object.freeze(['native', 'crossing', 'outward', 'swept'])
const dimensions = Object.freeze(forms.slice(1))
const axis = (label, min, max, description) =>
  Object.freeze({
    label,
    group: 'Capitals',
    default: 1,
    min,
    max,
    step: 0.01,
    description,
    dependsOn: 'tailForm',
    when: dimensions,
  })
export const serifTailControls = Object.freeze({
  tailForm: Object.freeze({
    label: 'Q tail',
    group: 'Capitals',
    default: 'native',
    choices: forms,
    description: 'Keep the family cut, cross the counter, branch from the rim or sweep below the bowl.',
  }),
  tailDrop: axis('Q tail drop', 0.72, 1.38, 'Lower or raise the free end without moving its attachment.'),
  tailWeight: axis('Q tail weight', 0.72, 1.28, 'Adjust the pressure of the tail independently of the bowl.'),
})

// The dimensions are local to the reusable stroke. The caller supplies
// the bowl's own radius, never a fixed x position from either family.
const params = 'params radius=310 length=1 drop=1 pressure=1'
const radius = 'radius=$(&bowl[east].x-&bowl[center].x)'
const formsByName = {
  crossing: {
    name: '_qBlade',
    at: 'south64%',
    clauses: [
      params,
      'let left=$(radius*-.32) high=$(cap*.17) right=$(radius*length*.46) low=$(drop*cap*-.15)',
      'let ink=$(thick*pressure*.53)',
      'stroke=fill $(left-ink*.47),$(high-ink*.24) $(left+ink*.47),$(high+ink*.24) ' +
        '$(right+ink*.61),$(low+ink*.27) $(right-ink*.61),$(low-ink*.27)',
    ],
  },
  outward: {
    name: '_qQuill',
    // Seat the two sides inside the lower rim. This tail leaves the
    // counter completely untouched, including on a high-contrast O.
    at: 'south55%',
    extra: 'rim=$(&bowl[south67%].y-&bowl[south55%].y)',
    clauses: [
      params + ' rim=45',
      'let shoulder=$(radius*.24) reach=$(radius*.62*length) fall=$((cap*.06+radius*.135)*drop)',
      'let end=$(shoulder+reach) lip=$(thin*pressure*.7) swell=$(thick*pressure*.54)',
      'stroke=path M0 0 L$shoulder $rim ' +
        'C$(shoulder+reach*.24) $(rim-(fall+rim)*.53) $(end-reach*.38) $(-fall) $end $(-fall) ' +
        'L$(end+lip*.1) $(-fall-lip) ' +
        'C$(end-reach*.55) $(-fall-lip-swell*.5) $(shoulder*(.70-pressure*.18)) $(-fall*.78-swell*.45) 0 0 Z',
    ],
  },
  swept: {
    name: '_qRibbon',
    // Two stations along the crossing, one for each edge of the nib.
    // Keep the inflection in the rim and give both exposed arcs a
    // horizontal tangent at their free ends. The underside of a long,
    // shallow exit needs extra travel before flattening into the tip.
    at: 'south56%',
    extra: 'rise=$(&bowl[south68%].y-&bowl[south56%].y)',
    clauses: [
      params + ' rise=36',
      'let left=$(radius*-.38) high=$(cap*.08+radius*.18) right=$(radius*(.50+length*.74)) low=$(-drop*high)',
      'let lip=$(thin*pressure*.36) span=$((radius*.06+thick*.46)*pressure) rim=$(rise*span/(radius*.24))',
      'let top=$(high+lip) deep=$(low-lip) up=$(high-lip) foot=$(low+lip)',
      'let slope=$(1.55*max((top-rim)/(span-left),(rim-foot)/(right-span))) reverse=$(1.55*max(up/-left,-deep/right))',
      'let arc=$((top-rim)*.53) sweep=$((rim-foot)*.53) heel=$(-deep*min(.88,.49+.068*right/-deep)) lift=$(up*.53)',
      'stroke=path M$left $top C$(left+(span-left)*.34) $top $(span-arc/slope) $(rim+arc) $span $rim ' +
        'C$(span+sweep/slope) $(rim-sweep) $(right-(right-span)*.34) $foot $right $foot ' +
        'L$(right+lip*.4) $deep C$(right*.66) $deep $(heel/reverse) $(-heel) 0 0 ' +
        'C$(-lift/reverse) $lift $(left*.66) $up $(left+lip*.4) $up Z',
    ],
  },
}

export function applySerifTail(source, values) {
  const { tailForm = 'native', tailLength = 1, tailDrop = 1, tailWeight = 1 } = values
  if (tailForm === 'native') return source
  const { name, at, extra, clauses } = formsByName[tailForm]
  const args = [radius, extra, 'length=' + tailLength, 'drop=' + tailDrop, 'pressure=' + tailWeight]
  const place = name + '(' + args.filter(Boolean).join(',') + ') pin 0,0 at &bowl[' + at + ']'
  const definition = name + ': ' + clauses.join('; ') + '\n_tailedRing: bowl=O.body; tail=' + place
  // Editorial already exposes a named tail. Retain its address and
  // publish the same one for Roman while keeping Q.body replaceable.
  return source.includes('\n_tailedRing: ')
    ? source.replace(/^_tailedRing: .*$/m, () => definition)
    : source.replace(/^Q: .*$/m, () => definition + '\nQ: body=_tailedRing')
}
