// Each question asks about a visible defect. Avoid inferences about metrics
// or other letters from a single isolated image.
const specific = {
  A: 'Apex|The apex has an unintended flat or spike.;Legs|The two slopes look optically unbalanced.;Crossbar|The crossbar joins form dark lumps.;Counter|The triangular opening is cramped.',
  B: 'Upper bowl|The upper curve flattens abruptly.;Lower bowl|The lower curve flattens abruptly.;Waist|The central join clots with ink.;Counters|The two openings feel disproportionate.',
  C: 'Aperture|The mouth looks pinched shut.;Terminals|The two ends have conflicting cuts.;Spine|The left curve has a visible flat spot.',
  D: 'Bowl|The curve has a squarish shoulder.;Joins|The bowl meets the stem in a thick knot.;Counter|The inner curve bulges unevenly.',
  E: 'Arms|The three arm lengths feel unbalanced.;Middle arm|The middle arm looks misplaced vertically.;Corners|The inner corners appear clogged.',
  F: 'Arms|The middle arm crowds the top arm.;Stem|The upright appears bowed.;Terminals|The arm endings have inconsistent cuts.',
  G: 'Spur|The spur interrupts the curve awkwardly.;Bar|The bar looks off center vertically.;Bowl|The bottom has an abrupt flat patch.;Aperture|The upper terminal crowds the bar.',
  H: 'Stems|The uprights differ unintentionally in weight.;Bar|The crossbar sits awkwardly high or low.;Joins|The crossbar connections look swollen.',
  I: 'Stem|The upright tapers unintentionally.;Ends|The upper and lower endings feel unbalanced.',
  J: 'Hook|The bottom turn appears angular.;Terminal|The hook ends in an awkward cut.;Stem|The upright kinks before the turn.',
  K: 'Crotch|The diagonal junction looks congested.;Leg|The lower leg looks too heavy.;Arm|The upper arm looks weak at the stem.',
  L: 'Elbow|The inside corner clots.;Foot|The foot feels too long or too short for the upright.',
  M: 'Vertex|The central valley is clogged.;Stems|The outside stems differ in weight.;Diagonals|The inner strokes feel unbalanced.;Peaks|The top joins have stray spikes.',
  N: 'Diagonal|The diagonal looks too heavy beside the stems.;Joins|The acute corners are plugged.;Stems|The two uprights appear uneven.',
  O: 'Bowl|The outside curve has a flat patch.;Counter|The inner curve looks off center.;Stress|The thickest parts sit on conflicting axes.',
  P: 'Bowl|The top right turn looks boxy.;Counter|The opening feels cramped.;Join|The lower return creates a dark lump at the stem.',
  Q: 'Bowl|The lower curve flattens abruptly.;Tail|The tail looks awkwardly attached.;Intersection|The crossing creates a dark blot.;Counter|The tail intrudes too far into the opening.',
  R: 'Bowl|The top right turn looks boxy.;Waist|The bowl and leg create a dense knot.;Leg|The leg looks too heavy for the stem.;Foot|The leg ends in a ragged cut.',
  S: 'Spine|The central sweep has a kink.;Lobes|The top is visually too large for the bottom.;Apertures|One opening appears choked.;Terminals|The end cuts conflict.',
  T: 'Bar|The top bar looks lopsided.;Stem|The main stem looks off center.;Junction|The central join swells.',
  U: 'Turn|The bottom curve has an abrupt flat.;Stems|The uprights feel uneven in weight.;Counter|The inner turn looks pinched.',
  V: 'Vertex|The bottom point clots.;Arms|The two diagonals feel unbalanced.;Terminals|The top ends look uneven in height.',
  W: 'Valleys|The two lower points feel mismatched.;Middle|The middle junction clots.;Arms|The four diagonals have inconsistent rhythm.',
  X: 'Crossing|The intersection is too dark.;Diagonals|A diagonal appears broken at the crossing.;Arms|The upper and lower spans look unbalanced.',
  Y: 'Fork|The fork appears off center over the stem.;Arms|The two arms feel unbalanced.;Stem|The fork creates a dark spot at the stem.',
  Z: 'Diagonal|The diagonal feels weak against the bars.;Corners|The acute corners look clogged.;Bars|The bar lengths feel unbalanced.',
  a: 'Bowl|The lower bowl looks mechanically flattened.;Counter|The white space inside the bowl is squeezed vertically.;Join|The bowl collides awkwardly with the right stem.;Stem|The right stem has an unintended bend.;Foot|The lower right ending has a small accidental ledge.;Balance|The bowl looks too wide for the rest of the letter.',
  n: 'Shoulder|The rising shoulder looks like a straight ramp.;Crest|The shoulder peaks in a pointed kink.;Entry|The top of the left stem merges into the arch without a clear notch.;Counter|The inside of the arch turns abruptly at the left stem.;Exit|The arch bulges where it becomes the right stem.;Stems|The two uprights look uneven in weight.',
  u: 'Turn|The bottom turn looks pointed.;Join|The curve merges with the right stem without a distinct notch.;Counter|The inside turn meets the right stem at a harsh angle.;Foot|The right foot appears swallowed by the bowl.;Stems|The two upright endings look uneven.',
  m: 'First shoulder|The first arch looks pinched.;Second shoulder|The second arch looks pinched.;Rhythm|The two openings look unintentionally mismatched.;Middle stem|The middle stem looks too heavy.;Joins|The arches clot at their junctions.',
  h: 'Ascender|The tall stem looks bent.;Shoulder|The arch has an angular peak.;Join|The arch leaves the stem in a harsh diagonal.;Counter|The inner arch is cramped.;Exit|The right stem thickens abruptly at the turn.',
  r: 'Shoulder|The rising curve looks pinched.;Join|The arm gets lost in the top of the stem.;Terminal|The tip looks crudely chopped off.;Overhang|The arm looks disproportionately short.',
  y: 'Arms|The two upper strokes feel optically unbalanced.;Fork|The inside of the fork looks clogged.;Junction|A small spur sticks out where the left stroke joins the descender.;Descender|The descending stroke changes direction abruptly.;Tail|The tail ending looks awkwardly cut.;Heads|The top ends look misaligned.',
  e: 'Eye|The eye above the crossbar is cramped.;Crossbar|A ledge sticks out where the bar meets the curve.;Bar weight|The crossbar looks too heavy.;Aperture|The lower opening is too tight.;Terminal|The lower end has an awkward cut.;Bowl|The left curve has a flat spot.',
  f: 'Hook|The top curve appears pinched.;Crossbar|The bar merges awkwardly with the stem.;Terminal|The upper ending looks swollen.',
  g: 'Counter|The upper opening feels cramped.;Join|The lower connection clots.;Descender|The lower sweep has a kink.',
  i: 'Dot|The dot looks too heavy for the stem.;Alignment|The dot looks horizontally misplaced.;Separation|The dot nearly touches the stem.',
  j: 'Dot|The dot looks off center over the stem.;Hook|The lower curve turns abruptly.;Terminal|The tail ends in a crude cut.',
  k: 'Junction|The diagonal join clots.;Arm|The upper arm appears too thin.;Leg|The lower leg exits at an awkward angle.',
  l: 'Ascender|The tall stroke appears bent.;Foot|The lower ending looks unbalanced.',
  t: 'Crossbar|The crossbar is crowded against the top.;Foot|The lower curve ends abruptly.;Join|The bar creates a visibly heavy junction.',
  0: 'Counter|The interior is too narrow.;Sides|The sides flatten abruptly.;Curves|The top and bottom curves feel mismatched.',
  1: 'Flag|The entry stroke is cramped against the stem.;Stem|The stem changes weight abruptly.;Base|The bottom ending looks unbalanced.',
  2: 'Crown|The top turn is angular.;Spine|The curve breaks into the diagonal awkwardly.;Foot|The diagonal and base form a dark knot.',
  3: 'Waist|The central join is pinched.;Lobes|The two lobes feel disproportionate.;Terminals|The two open ends conflict.',
  4: 'Counter|The triangular space is blocked.;Junction|The bar and upright form a dark spot.;Diagonal|The diagonal looks too weak.',
  5: 'Top|The top bar feels too short.;Elbow|The upper stroke meets the bowl awkwardly.;Bowl|The lower curve turns unevenly.',
  6: 'Counter|The opening is squeezed.;Join|The upper stroke meets the bowl in a dark spot.;Terminal|The top end looks bluntly chopped.',
  7: 'Bar|The top bar feels unbalanced.;Corner|The upper right turn looks swollen.;Diagonal|The descending stroke changes weight abruptly.',
  8: 'Waist|The center is clogged.;Counters|The two openings look disproportionate.;Curves|The lobes turn unevenly.',
  9: 'Counter|The opening is squeezed.;Join|The descending stroke meets the bowl in a dark spot.;Terminal|The bottom end looks bluntly chopped.',
}
for (const k of 'bdpq')
  specific[k] =
    'Bowl|The outside curve has a flat spot.;Counter|The opening appears off center.;Stem|The long stem appears bent.;Join|The bowl and stem create a dark joint.'
for (const k of 'cosvwxz') specific[k] = specific[k.toUpperCase()]
const common =
  'Silhouette|The letter is hard to recognize.;Contour|There is an unintended bump on the outline.;Weight|One region looks disproportionately dark after allowing for intentional stroke contrast.;Finish|There is a stray projection or sliver of ink.'
export function rubric({ letter, serif, double, geometric, roundU }) {
  if (!Object.hasOwn(specific, letter)) throw Error('Unknown letter')
  const rounded = 'Turn|The bottom turn looks pointed.;Floor|The stroke at the center of the bottom turn nearly disappears.;Counter|The inner turn has a harsh corner.;Stems|The two upright endings look uneven.'
  const groups = [letter==='u' && roundU ? rounded : specific[letter], common]
  if (double && letter === 'a')
    groups.unshift(
      'Upper arch|The upper arch is too small in relation to the lower bowl.;Aperture|The opening beneath the arch looks pinched.;Terminal|The top left stroke ends at an awkward angle.;Neck|The white gap between arch and bowl changes width abruptly.;Spine|The arch flows into the right stem with a visible kink.',
    )
  if (double && letter === 'g')
    groups.push(
      'Ear|The ear crowds the upper bowl.;Link|The link looks pinched.;Loop|The lower loop feels too heavy.',
    )
  if (geometric && letter === 'y')
    groups.unshift(
      'Arm thickness|The upper diagonals differ visibly in thickness measured perpendicular to each stroke away from the fork.',
    )
  if (serif)
    groups.push(
      'Serif reach|A serif projects too far beyond its stroke.;Bracketing|A serif merges into the main stroke with a visible lump.;Serif weight|A serif is disproportionately thin relative to its stem.',
    )
  return groups
    .join(';')
    .split(';')
    .map((s) => s.split('|'))
}

import { parameters } from '../../compose/foundation.mjs'
export function rubricOptions(name,values,letter) {
  const v=parameters(name,values)
  const geometric=name==='geometric'
  return {
    geometric,
    roundU:letter==='u'&&v.uForm==='round',
    double:(letter==='g'?v.gForm:v.aForm)==='double',
    serif: geometric
      ? !!v.serif && 'ABDEFHIJKLMNPRTVWXYabdhiklmnpqrtuvwxy14'.includes(letter)
      : 'ABDEFHIJKLMNPRTVWXYZbdhijklmnpqrtuwxy14'.includes(letter),
  }
}
