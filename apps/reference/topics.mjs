import { foundationNames } from '../../compose/foundation-names.mjs'
// Editorial order and the short definitions shown by both the CLI and offline manual.
// The build fails if a runtime export lacks a topic or a type declaration.
export const sections = {
  'Family & controls': {
    family:
      'Create a live family. Register letters and shared parts, then evaluate them at any setting. Controls can be numbers or bounded ranges.',
    range:
      'Give a control a default, minimum, maximum and optional sampling step. The step guides variations. You may still choose a fractional value inside the range.',
    Family:
      'A live, independent graph of recipes and their active dependencies. Start with family(). Use one instance per independently editable typeface.',
    'Family.part':
      'Register a named, cached recipe that returns a number, Shape or Glyph. Read controls from p. Use optional scalar defaults to validate arguments and make settings discoverable.',
    'Part.with':
      'Pin selected controls for this part and its nested parts. Inner bindings win. Pass { scope: "self" } for direct reads only. A call to font.get() always refers to the registered glyph.',
    'Part.replace':
      'Change the shared recipe and invalidate all its users, including pinned instances. Call replace on the original part.',
    'Family.letter':
      'Register a shape, additive layers or a complete Glyph. Give a distance, [left, right] or { left, right, slant } for italic bearings. The default is 24 units per side.',
    'Family.group':
      'Reserve a set of letters and declare them together. Use an array for keys like f_i. Each registered recipe still has its own dependencies and cache.',
    'Family.glyph':
      'Register a recipe returning a Glyph with an explicit advance. Use this for whitespace, combining marks and exact positioning.',
    'Family.owner':
      'Find the group responsible for a letter. Returns undefined for individually registered drawings.',
    'Family.redraw':
      'Replace a drawing and its spacing with the same inputs as letter. New shapes default to 24 units on each side. The group stays the same and derived letters update on the next read.',
    'Family.bindGlyph': 'Set local controls for one glyph and its parts. Pass an empty object to follow the family again.',
    'Family.get':
      'Build one glyph lazily. Calling this inside another recipe creates a dependency between the two glyphs.',
    'Family.set':
      'Validate a patch, keep other current values and invalidate only affected recipes. Evaluation happens on the next read.',
    'Family.edit':
      'Set controls and rebuild the family. Drawing errors roll back the controls. Use guard().edit() to roll back a design-rule failure as well.',
    'Family.build':
      'Return the requested glyphs, a settings preset and work counters. Omit keys for a full build. Reclaims unused part specializations.',
    'Family.trace':
      'Return a graph rooted at nodes[0]. Each reads array points to other nodes by index. Includes bindings, arguments, owners and declaration sites where available.',
    'Family.explain': 'Summarize live controls, part calls and other glyphs behind one drawing.',
    'Family.users':
      'List active dependents. If a control and a part share a name, the control wins. Pass “part” as a second argument to select the part.',
    'Family.finish':
      'Run a pure final pass after each glyph recipe. Derived drawings see the finished base. Omit the function to clear the pass.',
    'Family.preset':
      'Serialize the current family settings and any recorded handle pass. Keep the JavaScript source alongside the preset.',
    'Family.load': 'Apply a complete matching settings record. Use restore() to re-create a saved handle pass.',
    'Family.prune': 'Discard cached part specializations with no callers. Full builds do this automatically.',
    'Family.resetStats': 'Reset work counters without clearing the drawing cache.',
    'Family.stats': 'Look up glyph and part evaluations, cache hits and retained instances.',
    'Family.name': 'Family name used in presets and by default on export.',
    'Family.keys':
      'Registered glyph keys in declaration order. A key can represent one character or a named drawing.',
    'Family.controls': 'Inspect the normalized control ranges and defaults.',
    'Family.values':
      'Read a frozen snapshot outside recipes. Inside a recipe, read p instead so edits propagate.',
    checkpoint:
      'Capture the current drawings and spacing in memory. Call .compare(nextFamily) after replacing a recipe or loading another module. Added and removed keys are listed separately.',
    changes:
      'Preview a patch without committing it. Reports actual changed contours, anchors, metrics and effective pairs, separately from the number rebuilt.',
    interpolate:
      'Interpolate through numeric stops, linearly between adjacent values. Values outside the domain are rejected.',
    zones:
      'Specify bottom and top flats and one overshoot or a [below, above] pair. Get the round extrema, center and radius for bowls.',
    strokeWidth:
      'Measure the normal weight of an elliptical pen along a chord. Optional diagonal correction is strongest at 45 degrees.',
  },
  'Agents & decisions': {
    designBrief:
      'Summarize current controls, their active users, letter groups, parts and local overrides. Works directly on a live Family.',
    proposalSchema:
      'Build a JSON Schema for an ordered array of edits. Each patch inherits unspecified values. Locked controls accept only their current value.',
    compareProposals:
      'Try ordered control patches independently. Reject changes to locked controls and show measured failures and declaration sites. Reviews strictly by default and restores the family.',
    selectFont:
      'Save the first proposed setting that passes strict source and emitted-font checks. A successful result is also a replayable preset. With no passing candidate the previous file stays intact.',
  },
  Drawing: {
    outline:
      'Draw one closed contour. Start at a point, then add absolute lines, bows, fitted profiles and cubics. Alias D.',
    point: 'A point at an absolute x and y. Work in a 1000-unit em with the baseline at zero and y upward.',
    line: 'Draw a straight edge to an absolute endpoint. Equivalent to [x, y].',
    bow: 'Draw a cubic with the requested midpoint displacement. Positive values bend to the right of travel.',
    cubic: 'Supply the outgoing handle, incoming handle and destination, all in absolute coordinates.',
    horizontal:
      'Leave the current position horizontally and reach the destination vertically. The default handle ratio is 0.55. Alias H.',
    vertical: 'Leave vertically and arrive horizontally. Alias V.',
    sweep:
      'Pass directed knots and spread the returned cubic instructions into a pen. The first knot must be the current point. Give angles in degrees or N, E, S, W.',
    ribbon:
      'Draw a smooth open stroke or closed loop with changing pressure. Give one full width or a width at every knot. Choose round or butt ends.',
    stroke:
      'Draw an open section to fit, append or splice into another contour. Close it before using it as ink.',
    rect: 'Rectangle from the bottom left with positive width and height.',
    oval: 'Four-cubic oval about a center. Omit the vertical radius for a circle. Alias O.',
    punch:
      'Give enclosed counters the opposite winding of their outer contour. Use Boolean subtraction if a cut crosses the boundary. Alias C.',
    path: 'Begin a chainable Bézier pen at an absolute position. Finish with close() for ink or open() for a profile.',
    D: 'Short name for outline.',
    C: 'Short name for punch.',
    H: 'Short name for horizontal.',
    V: 'Short name for vertical.',
    O: 'Short name for oval.',
    Pen: 'Mutable working path. Finishing it captures an immutable shape.',
    'Pen.line': 'Draw a line to a point.',
    'Pen.cubic': 'Draw a cubic Bézier segment.',
    'Pen.quad': 'Convert a quadratic segment into an exact cubic.',
    'Pen.smooth':
      'Continue the last segment with matching tangent and curvature. Give an explicit handle length to match just the tangent.',
    'Pen.bend': 'Specify endpoint tangent angles in degrees and handle lengths in design units.',
    'Pen.append': 'Attach an open section whose start meets the current point.',
    'Pen.open': 'Snapshot an open profile.',
    'Pen.close': 'Snapshot a closed contour, adding a closing line if needed.',
    'Pen.current': 'Read the current pen position.',
  },
  'Components & joins': {
    part: 'Build a lightweight factory with typed scalar defaults and reusable argument overrides. Use font.part for live control binding and memoization.',
    stem: 'Seat optional serif caps against the true slope of a straight stroke. The default width is perpendicular to the stroke.',
    band: 'Construct the two rails of a straight stroke. They extend beyond the endpoints for computing joins.',
    serif: 'Draw an open end between two rails with independent reaches, bracket profile and rim.',
    capped: 'Join compatible bottom and top ends into a closed stem.',
    smoothBracket:
      'Build two cubics forming a tangent, curvature-matched bracket between a flat lip and an upright stem.',
    route:
      'Give regions of one contour names. Extract a section or substitute its edges while protecting neighboring attachment positions.',
    extract:
      'Lift contiguous edges, addressed from zero, as an open section. Wraparound is allowed on a closed contour.',
    profile:
      'Turn an open shape into a callable edge. Fit its chord to the next destination while preserving its depth by default.',
    bridge: 'Span a gap between open profiles with a cubic following the two neighboring tangents.',
    splice: 'Join open shapes into a longer section. Choose straight attachments for intentional corners.',
    crossing: 'Construct four cuts around a crossing, sharing the opposing tangent directions.',
    graft:
      'Trim a crossing feature into a closed body using transverse interior intersections. Use Boolean operations for disjoint or ambiguous ink.',
    joinError: 'Measure endpoint separation and tangent turn in degrees between two edges.',
    Rail: 'An infinitely extended straight edge with horizontal change per vertical unit.',
    'Rail.at': 'Find the point on a rail at a given height.',
    'Rail.atX': 'Find the point on a nonvertical rail at a given x.',
    'Rail.meet': 'Intersect two nonparallel rails.',
    'Rail.x': 'Origin x coordinate.',
    'Rail.y': 'Origin y coordinate.',
    'Rail.slope': 'Horizontal change for each unit of rise.',
  },
  'Shapes & geometry': {
    Shape: 'Immutable collection of contours with optional named anchors. Each transform returns a new shape.',
    'Shape.from': 'Build a shape from contiguous line or cubic edges. Each edge includes its start and end.',
    'Shape.contours': 'Read the closed flag and ordered edges of each contour.',
    'Shape.bounds': 'Exact coordinate bounds, including extrema between knots.',
    'Shape.start': 'Start point of the first contour.',
    'Shape.end': 'End point of the last contour.',
    'Shape.anchors': 'Read the named positions attached to the shape.',
    'Shape.d': 'SVG path data in y-up design units.',
    'Shape.compound': 'Combine closed contours using nonzero winding and keep the first shape’s anchors.',
    'Shape.reverse': 'Reverse the winding of each contour.',
    'Shape.anchor': 'Return a copy with a named point.',
    'Shape.get': 'Look up a named point.',
    'Shape.place': 'Translate an anchor to a destination point.',
    'Shape.translate': 'Move the whole drawing and its anchors.',
    'Shape.rotate': 'Rotate counterclockwise by degrees around a point, defaulting to the origin.',
    'Shape.scale': 'Scale or reflect about a point. The default y factor equals the x factor.',
    'Shape.transform': 'Apply a six-number affine matrix to knots, handles and anchors.',
    'Shape.map':
      'Map each control point and anchor with a pure function. Nonlinear maps need not preserve curve shape.',
    'Shape.fit': 'Fit an open profile’s chord to a new pair of points. Depth is a perpendicular scale factor.',
    at: 'Evaluate an edge at parameter t.',
    split: 'Split into two exact segments at an interior parameter.',
    portion: 'Extract or extend an exact subcurve. The parameters may also reverse its direction.',
    tangent: 'Unit tangent of the curve at t. A stationary point has no unique tangent.',
    curvature: 'Signed curvature of the curve at t.',
    extrema: 'Return internal parameters of horizontal and vertical extrema.',
    distance: 'Euclidean distance between points.',
    lerp: 'Linear interpolation between two numbers.',
    area: 'Signed area of one contour.',
    winding: 'Compute the winding number of a contour around an off-edge point.',
    contains: 'Check whether a shape has nonzero winding at a point.',
    crosscuts: 'Locate transverse interior intersections of two edges.',
    finite: 'Validate a finite numeric coordinate.',
    asset: 'Save a named shape as JSON-compatible data.',
    readAsset: 'Validate a saved shape, including its anchors, without evaluating JavaScript.',
    booleans: 'Adapt a PathKit instance for union, subtraction, intersection and XOR.',
    weld: 'Combine overlapping strokes into a single boundary. Remove only tiny generated fragments that pass geometric checks. Inspect the joined ink before exporting.',
    ops: 'Ready-to-use Node geometry operations. A Boolean operation can produce null when no ink remains.',
  },
}
Object.assign(sections, {
  'Drawing an alphabet': {
    fairness:
      'Measure curvature variation along smooth outline runs at several scales. Set profiles to true to include sampled curves.',
    ampFairness: 'Alias for fairness, retained for the original ampersand studies.',
    letters:
      'Build a typeface from short notation for strokes and linked pieces. Pass text, a .letters file or a folder. Run runery agent full for the notation guide.',
    createLetterSession:
      'Return a letters function that reuses the previous drawing and its spacing profiles. Use it for a live editor.',
    latin:
      'Finish 72 drawn letters and figures as the 271-character western set. Missing drawings are listed and never invented.',
    pen: 'Ink a fair curve through a few points, with a weight and heading at each. The stroke may cross itself.',
    fill: 'Draw a solid polygon from its corners.',
    soften: 'Round outer corners and fill crotches with curves that ease into both edges.',
    characters:
      'Keep only the characters in a text, for a font of just those. Accents and signs are made where the drawings allow it. The rest are listed in undrawn.',
    logo: 'Set a word as one clean SVG path, cropped to its ink. It needs only the letters in the word.',
    tidy: 'Fold away edges too short to see and report how far anything moved.',
    outline: 'Read absolute M, L, C and Z path data as a shape.',
    lean: 'Merge upright shapes, then slant the finished outline. No new points or slivers appear.',
  },
  Foundations: {
    foundation:
      'Start with an editable foundation and override any of its default controls. Available typefaces include ' + Object.values(foundationNames).join(', ') + '.',
    registry: 'Every foundation with its controls, their ranges or choices, defaults and descriptions.',
    controls: 'Sample values for each control: the default and limits, or the default and choices.',
    parameters: 'Check a set of controls and fill in the defaults. Unknown names and values out of range throw.',
    recipe: 'Validate a saved design. It holds a foundation name, control values and any redrawn parts.',
    program: 'Write a recipe as the shortest notation, listing only what differs from the defaults.',
    renderRecipe: 'Expand a recipe into its full drawing notation. Returns a promise.',
    sourceForRecipe: 'Expand a recipe into its full drawing notation immediately.',
    namedParts: 'List the named parts in generated notation with the expression that draws each one.',
    varyRecipe:
      'Propose a repeatable variation from a seed. Lock the controls to keep, and choose a small change or a full randomization.',
    createFoundationSession:
      'Edit a recipe with undo, redo and locked controls. Spacing profiles are reused between edits.',
  },
  'Glyphs & spacing': {
    glyph:
      'Build an immutable glyph with an explicit advance and additive closed layers. For a blank pass just an advance.',
    withBearings:
      'Derive an advance from the ink. Use [left, right] for asymmetric margins or { left, right, slant } to measure along a slanted writing axis.',
    placeInk:
      'Lower-level placement with a horizontal scale and tracking. Returns the glyph and its coordinate transform.',
    Glyph: 'A finished drawing with advance, ink layers and glyph-level anchors.',
    'Glyph.get': 'Read a glyph anchor by name.',
    'Glyph.anchor': 'Return a new glyph with a named attachment position.',
    'Glyph.anchors': 'Glyph-level anchors used by mark rules.',
    'Glyph.bounds': 'Ink bounds, or undefined for a blank.',
    'Glyph.layers': 'Closed additive shapes. A counter belongs inside its parent shape.',
    'Glyph.advance': 'Horizontal advance in design units.',
    'Family.kern': 'Set the horizontal adjustment for a specific pair. Both keys must already exist.',
    'Family.spacing':
      'Set an optional clearance policy for the whole family. Call without arguments to clear it.',
    'Family.pair': 'Effective adjustment including the minimum clearance, if configured.',
    'Family.pairs': 'Read pair adjustments as [left, right, amount] triples.',
    'Family.adjustment': 'Compare the authored and final adjustment and inspect the limiting gap.',
    clearance: 'Prevent an authored adjustment from violating a conservative minimum side gap.',
    collisions: 'Check positioned glyph pairs for intersecting ink with optional exclusions.',
    fitSpacing:
      'Produce a spaced edition and its measurements. Inspect the returned report before adopting a fit.',
    createSpacer: 'Reuse a spacing cache across edits. Use clear() when replacing a design.',
    walls: 'Sample left and right profiles at successive heights, accounting for slant.',
    opticalWidth: 'Compare two profiles with an aperture-sensitive optical spacing model.',
    analyze: 'Measure spacing profiles and optical gaps without applying a fit.',
    tripleAudit: 'Look for second-neighbor failures across three adjacent glyphs.',
    wordMeasure: 'Measure the proposed space between two letterforms separated by a word space.',
    measureRhythm: 'Measure excess optical space in the requested rhythm class.',
    rhythmRule: 'Turn an optical spacing limit into a repeatable design rule.',
    diskClearance: 'Create a guard based on the distance between two ink profiles.',
    pairKey: 'Encode a pair of source keys for spacing maps.',
  },
  'Checks & revisions': {
    findingAdvice: 'Read a short suggestion for fixing a named rule. Rules without one return undefined.',
    review:
      'Check a family with the Node geometry engine in one call. Supply a policy for intent, spacing and warning thresholds.',
    contracts:
      'Define expectations shared by glyph classes and apply them to the selected keys. Later matching classes override earlier measurements.',
    distinct:
      'Compare normalized cross-sections to detect unexpected repeated outlines. Explicitly permit intentional matches.',
    applyIntents:
      'Mark warnings you meant, with a reason. They stay in the report and stop counting against it. Errors are never excused.',
    reviewer:
      'Create a reusable family checker with an operations backend, drawing contracts, spacing checks and a strictness policy.',
    guard: 'Bind a checker to a family. An edit that fails a check restores the previous control values.',
    lint: 'Check a profile or outline locally without loading the Boolean backend.',
    inspect: 'Inspect one glyph against expectations. Include ops to measure the exposed union.',
    auditor: 'Create a checker that reuses results for unchanged glyphs.',
    visible: 'Inspect an exposed outline with counterclockwise bodies and clockwise holes.',
    section: 'Intersect a line with filled ink. The intervals are signed distances from the supplied origin.',
    measure: 'Measure a requested ink or space probe against the visible shape.',
    checkProbe: 'Produce findings when a probe is missing or outside its allowed range.',
    strokeProfile: 'Take perpendicular cross-sections along a stroke.',
    strokePinch: 'Detect a local contraction that recovers on both sides, using the declared hairline.',
    curveChecks: 'Look for optical problems over a complete curve run.',
    checkConnection: 'Compare ink across two neighboring script glyphs at a supplied advance.',
    pairConnection: 'Test the actual positioned cursive join in a family.',
    variations: 'Generate deterministic control patches within the declared ranges.',
    screen:
      'Test independent patches in order, preserving original values. Return trials and accepted presets.',
    suggest:
      'Search near a failing proposal and report an explicit alternative with any locked controls held fixed.',
    approach: 'Try intermediate patches from a target toward the current drawing.',
    handleBound: 'Bound the change to an entire cubic from the two control-point displacements.',
    fair: 'Adjust handle lengths within the given movement budget, preserving knots and tangents.',
    fairing: 'Make a bounded per-glyph finishing pass for font.finish().',
    restore: 'Load a matching preset and restore its recorded handle pass.',
    repairGlyph: 'Attempt an explicit local repair and return the corrected glyph and decision record.',
    groupFindings: 'Group repeated diagnostics by owner and failure for triage.',
    briefFindings: 'Format grouped feedback as compact text for a designer or agent.',
    tangentHint: 'Suggest control positions for a kink in the original drawing frame.',
  },
  Projects: {
    project:
      'Schedule independent drawing groups, cache their output and run fitting or repairs. Use font.group for simple ownership within one live family.',
    pens: 'Drawing tools available to each group, including the Node Boolean backend.',
    evaluate: 'Run a project over supplied patches and report per-setting measurements, repairs and failures.',
  },
  'Western Latin': {
    bases:
      'The 72 drawings for a full Latin build. Supply upper and lowercase, digits, ampersand, ligatures, thorn, eth and sharp s.',
    western:
      'The 271 characters in the standard collection set, including space, nonbreaking space, punctuation, currencies and arrows.',
    accents: 'Read the base letter and combining mark for each of the 103 supported precomposed characters.',
    baseLetter:
      'Return the unmarked base of a supported precomposed character. Pass through other glyph keys unchanged.',
    latinMarks:
      'Make punctuation and accent helpers for one design. Target a glyph anchor or use optical placement, preserving the advance and anchors. Build the signs separately for a joined script.',
    completeLatin:
      'Fit 72 base drawings into a static Western Latin family. Include custom signs and alternates and check all visible triples. Use fixedPitch for a constant cell.',
  },
  'Proof & output': {
    layout:
      'Place a sequence of source keys with pair adjustments. Choose otf metrics for compiler-style rounding. Use shape for actual OpenType shaping.',
    svg: 'Create a vector proof of source glyphs. Pass an array for named keys, or a string for code points.',
    snapshot: 'Capture source layers, anchors, settings and pair adjustments as portable data.',
    compile:
      'Build a static OpenType font in memory, then verify its CFF curves, positions and requested shaping proofs.',
    writeFont: 'Save checked static OTF, WOFF2 or WOFF bytes based on the file extension.',
    shape:
      'Shape Unicode text with the compiled font using HarfBuzz and inspect glyph keys, clusters, advances and offsets.',
    proofSVG: 'Draw a shaped run from compiled outlines with feature choices and variable coordinates.',
    ExportError: 'A failed font build. Inspect the stage, findings and available source locations.',
    axis: 'Define a user axis by tag, minimum, default and maximum, optionally adding master stops.',
    inspectVariable: 'Check correspondence and interpolated drawings without calling Python.',
    compileVariable: 'Build and read back a variable CFF2 font in memory from compatible master drawings.',
    writeVariable: 'Write a verified variable OTF, WOFF2 or WOFF to disk.',
    VariableError:
      'A blocked variable build with structured findings, sample locations and available drawing details.',
    webfont:
      'Compress compiled bytes as WOFF2 or WOFF. Reopen the data and check the decoded tables before returning the result.',
    fontFace:
      'Generate CSS from an actual web font report and its URL, including variable weight and width ranges.',
    saveFont: 'Write an existing compilation to disk. An output extension selects the container.',
    readUFO:
      'Read the default layer of a trusted UFO into a static family. Review warnings and external feature text before compiling.',
    writeUFO:
      'Export editable merged cubic contours, anchors, kerning and feature source to a new UFO 3 folder. Verify it before moving it into place.',
  },
})
