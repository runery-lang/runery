// The option names the parser accepts are also available to tool builders.
// JSON help is local data and never imports a user design.
export const flags = {
  axes: ['control=tag,...', 'Map continuous controls to compatible variable font axes.'],
  fit: [null, 'Fit local numeric dimensions of short parts within 20 units, replay all fast checks and report every change.'],
  scratch: [null, 'Stage one-file alphabet edits. Keep the last clean drawing on failure.'],
  replace: [null, 'Check a complete new single-file scratch drawing instead of merging.'],
  set: ['name=value', 'Edit a control. Repeat or use a comma-separated list.'],
  randomize: ['seed', 'Explore a distinct foundation design. Keep --set values and --lock controls.'],
  vary: ['seed','Make small changes around the current design without swapping constructions.'],
  preset: ['file.json', 'Load a complete matching preset before any --set edits.'],
  against: ['original.mjs', 'Capture this program first. A preset applies to both programs.'],
  out: ['file', 'Write the requested file. Create its parent directory first.'],
  css: ['file.css', 'Write a stylesheet with a relative URL to the web font.'],
  sheet: ['choices.html', 'Save an offline comparison with a preset for each passing proposal.'],
  report: ['file.json', 'Save candidate decisions and the accepted preset.'],
  kind: ['control|part', 'Resolve a name shared by a control and a part.'],
  features: ['liga=0,ss01=1', 'Disable or enable features, or select a numbered alternate.'],
  at: ['wght=640,wdth=96', 'Set variable coordinates. Unspecified axes use their defaults.'],
  size: ['px', 'Pixels per em from 8 to 2048. The default fits the lines to one image.'],
  direction: ['ltr|rtl', 'Specify the horizontal direction of the text run.'],
  script: ['Latn', 'Specify a four-letter script code.'],
  language: ['en', 'Set the language of this run.'],
  lock: ['name[,name]', 'Keep these controls fixed. Use with --schema on brief.'],
  proposals: ['file.json', 'Read patches in priority order. Use in place of seeded sampling.'],
  count: ['N', 'Number of proposals. Defaults to 20 for foundation and 12 for explore.'],
  seed: ['N', 'Sampling seed, default 1.'],
  amount: ['N', 'Sampling amount, default 0.45.'],
  schema: [null, 'Emit a JSON Schema for ordered patches. Honors --set and --lock.'],
  strict: [null, 'Block on curve warnings except those marked advisory.'],
  fair: [null, 'Try local handle repairs within eight units.'],
  fast: [null, 'Skip long curve and pair sweeps for a quick non-strict check.'],
  group: [null, 'Group repeated findings by rule, owner and evidence. Include shared controls and parts.'],
  notes: [null, 'Include optional construction observations.'],
  measure: [null, 'Include measurements for checks that pass.'],
  style: ['Bold', 'Draw one of the styles declared in a folder of letters.'],
  latin: [null, 'Complete a folder of letters to the 271-character western set.'],
  chars: ['"Abc 123"', 'Keep only these characters from a folder of letters.'],
  text: ['copy.txt', 'Keep only the characters in this plain text file.'],
  serve: ['port', 'Serve the live view on this computer until stopped. 0 takes any free port.'],
  'no-open': [null, 'Write the live view without opening a browser.'],
  profile: ['name','Upright serif comparison profile. Choose pooled, book, display or slab.'],
  json: [null, 'Print machine-readable results and errors.'],
  help: [null, 'Show help without reading the design.'],
}
function entry(summary, usage, options, ...examples) {
  const names = options ? options.split(' ') : []
  return { summary, usage, options: [...names, 'json', 'help'], examples }
}
const read = 'set preset out style latin chars text',
  draw = read + ' fair',
  trial = draw + ' lock proposals count seed amount strict'
export const commands = {
  scout: entry('Estimate optional reuse with a conventional Latin model.', '[folder]', '', 'scout', 'scout study'),
  audit: entry('Check a complete upright serif alphabet. Write a new report folder or show the highest priorities.', 'folder', 'out profile measure against','audit study --out results'),
  craft: entry('Check, tune and pack a from-scratch upright serif alphabet.', 'folder', 'out count measure against profile lock', 'craft drawing --out study --count 8'),
  pack: entry('Compress a static drawing with replay verification.', 'folder', 'out','pack study --out short.letters'),
  foundation: entry(
    'Generate or retune an editable family. Clear findings before visual review. Choose Tilney, Ferrars, Younge, Yates, Harville, Woodhouse, Annesley or Musgrove. Discover controls with foundation --schema --json.',
    '[folder [family] [--preset file.json] [--set name=value]] | text [family] --sheet choices.html [--count N] | [family] --schema',
    'set preset schema randomize vary lock sheet count',
    'foundation geometric --schema',
    'foundation --schema --json',
    'foundation signs geometric --set xHeight=515,aForm=double',
    'foundation myfont geometric',
    'foundation myfont --set width=.8,serif=48,cup=10',
    'foundation book editorial --set cup=8',
    'foundation signs geometric --randomize 12 --set width=.9',
    'foundation signs --vary 13 --lock weight,width',
    'foundation Runery --sheet choices.html --count 20',
    'foundation Runery roman --sheet reader.html --randomize 17 --set aForm=double',
  ),
  init: entry(
    'Start a blank project with no letters. Name a folder, or an .mjs file for a JavaScript design.',
    '[myfont]',
    '',
    'init myfont',
    'init type.mjs',
  ),
  studio: entry('Open a trusted Runery project in Studio to review glyphs and adjust controls, or inspect a compiled font read-only. Use --out for a self-contained HTML specimen. Without a design, copy Studio and Docs for offline use.', '[design | new-directory]', 'no-open serve schema out preset set axes', 'studio annesley', 'studio my-studio', 'studio examples/portico.mjs', 'studio signage --out signage.html'),
  doctor: entry('Check Node geometry and the optional Python compiler.', '', '', 'doctor --json'),
  docs: entry(
    'Search the installed Docs for commands, API entries and examples.',
    '[name or topic]',
    '',
    'docs Family.part',
    'docs Part.with --json',
  ),
  plan: entry('Show an optional assembly recipe. Start timing with --out in an empty folder.', 'word', 'out style', 'plan minimum --out study', 'plan Hamburgevons --style split'),
  make: entry('Draw from stdin or assemble editable rows with --style and --set. Check all glyphs and pairs and write a proof.', 'folder word', 'style set', 'make study minimum < draft.letters', 'make study Hones --style split --set thick=125,thin=64'),
  agent: entry('Read the drawing card, a construction, or the complete guide. Checks first, visual review second.', '[parts | construction | full | quality | alphabet [folder]]', 'scratch', 'agent full --scratch', 'agent', 'agent parts', 'agent arch', 'agent full'),
  draw: entry(
    'Add letters written in notation from standard input and check them. Resolve errors and warnings before opening the PNG.',
    'folder part [words ...]',
    'out style scratch replace fit',
    'draw myfont caps "HOT" < lines.txt',
  ),
  show: entry(
    'Open a live view of your letters. It shows each one the moment it is drawn.',
    'folder [words ...]',
    'no-open serve out style',
    'show myfont',
    'show mylogo "Company Name"',
    'show myfont --serve 4400',
    'show myfont --out letters.html',
  ),
  logo: entry(
    'Save a word as one clean SVG path. It needs only the letters in that word.',
    'folder word',
    'out style',
    'logo mylogo "Company Name" --out logo.svg',
  ),
  sheet: entry(
    'Check letters and sample words. Review the sheet only after checks pass.',
    'folder [words ...]',
    'out style latin chars text',
    'sheet myfont',
    'sheet myfont --latin',
    'sheet myfont "Hello there" --style Bold --out bold.png',
  ),
  wait: entry(
    'Wait until teammates have drawn some letters, then print the source.',
    'folder [letters | all]',
    '',
    'wait myfont nHoO',
  ),
  family: entry(
    'Write every style of a folder of letters as an installable font, with a picture of each.',
    'folder --out directory',
    'out latin chars text',
    'family myfont --out fonts',
    'family myfont --latin --out fonts',
    'family myfont --text homepage.txt --out fonts',
  ),
  catalog: entry(
    'List reusable geometry, readers and possible duplicate parts.',
    'folder [letter]',
    'style',
    'catalog myfont',
    'catalog myfont n --json',
  ),
  inspect: entry(
    'Inspect a drawing or part. Save a color construction proof with --out.',
    'folder letter[.part]',
    'style out',
    'inspect myfont n.arch --out arch.svg',
  ),
  "smooth-joins": entry("Print a checked joint fit of shared script port handles without changing the input.", "file.letters", "", "smooth-joins script.letters"),
  fmt: entry('Print formatted .letters source without changing the input.', 'file.letters', '', 'fmt myfont/caps.letters'),
  links: entry(
    'Show which letters borrow pieces, or print one letter with its links spelled out.',
    'folder [letters [source | fields | strokes | outline]]',
    'style',
    'links myfont',
    'links myfont h',
    'links myfont Rn source',
    'links myfont R.leg source',
    'links myfont R.leg fields',
    'links myfont h outline',
  ),
  info: entry('List glyph keys and current controls.', '[design]', read, 'info Ferrars'),
  brief: entry(
    'Show control ranges, users, pinned parts and group ownership.',
    '[design]',
    read + ' schema lock',
    'brief type.mjs',
    'brief type.mjs --schema --lock stem,hair --out proposals.schema.json',
  ),
  users: entry(
    'List letters that use a parameter or part.',
    'design name',
    read + ' kind',
    'users examples/portico.mjs reach',
    'users type.mjs post --kind part',
  ),
  explain: entry('Summarize the ingredients of a glyph.', 'design key', read, 'explain examples/portico.mjs H'),
  trace: entry('Return a graph of calls, bindings and source sites.', 'design key', read, 'trace type.mjs I'),
  diff: entry(
    'Compare drawings, anchors, advances and pairs.',
    '[design] (--set name=value | --against original.mjs)',
    read + ' against',
    'diff type.mjs --set reach=78',
    'diff Tilney --against Ferrars',
  ),
  check: entry(
    'Review a complete design against its rules.',
    '[design]',
    draw + ' strict fast measure notes group',
    'check Ferrars --strict',
    'check type.mjs --strict --group --json',
    'check Ferrars --strict --fair --set stem=101,hair=25 --json',
  ),
  proof: entry(
    'Save an offline interactive comparison, even for a blocked review. Open only after checks pass.',
    '[design] [text] --out proof.html',
    read + ' strict against',
    'proof type.mjs OHIO --set reach=78 --strict --out proof.html',
    'proof Tilney Kiosk --against Ferrars --out cuts.html',
  ),
  svg: entry(
    'Draw a line of source keys with rounded OpenType metrics.',
    '[design] [text]',
    draw + ' strict',
    'svg Ferrars Kiosk --set reach=80 --out my.svg',
  ),
  look: entry(
    'Preview source keys as a PNG, one argument per line, without review or compilation. Run strict checks first.',
    '[design] [text ...] --out look.png',
    draw + ' size at',
    'look type.mjs OHIO HOHO --set reach=78 --out look.png',
    'look Ferrars "Type & Form" "AV WA" --size 180 --out lines.png',
    'look ferry.mjs FLEET --at wght=650,wdth=96 --out fleet.png',
  ),
  shape: entry(
    'Shape one Unicode run from a compiled static or variable design.',
    'design text',
    draw + ' strict features at direction script language',
    'shape floe.mjs office --features liga=0,ss01=1 --out office.svg',
    'shape ferry.mjs QUAY --at wght=650,wdth=96 --json',
  ),
  preset: entry(
    'Save control values and any handle adjustment settings.',
    '[design]',
    draw,
    'preset examples/portico.mjs --set reach=80 --out my.json',
  ),
  snapshot: entry(
    'Save outlines, anchors, pairs and settings as JSON.',
    '[design]',
    draw,
    'snapshot examples/portico.mjs --out curves.json',
  ),
  suggest: entry(
    'Search near a requested edit for a strict pass.',
    '[design]',
    draw + ' lock strict',
    'suggest examples/portico.mjs --set reach=78 --out clean.json',
  ),
  explore: entry(
    'Review each independent patch and report accepted settings.',
    '[design] [text with --sheet]',
    trial + ' sheet',
    'explore type.mjs OHIO --proposals choices.json --lock stem,hair --strict --sheet choices.html',
    'explore examples/portico.mjs --seed 27 --count 12 --amount .5 --out trials.json',
  ),
  generate: entry(
    'Write the first candidate that passes strict checks and compilation.',
    '[design] --out file',
    trial + ' css report',
    'generate examples/portico.mjs --set stem=100 --fair --out new.otf --report new.json',
    'generate type.mjs --lock stem,hair --proposals choices.json --out test.woff2 --css fonts.css',
  ),
  font: entry(
    'Write a verified static OTF, WOFF2 or WOFF.',
    '[design] --out file',
    draw + ' strict css',
    'font type.mjs --strict --out Portico.woff2 --css fonts.css',
    'font Tilney --out display.otf',
    'font tilney --latin --strict --out Tilney.otf',
  ),
  ufo: entry(
    'Write a static editable UFO 3 to a new directory.',
    '[design] --out Source.ufo',
    draw + ' strict',
    'ufo type.mjs --strict --out Source.ufo',
  ),
  compatibility: entry(
    'Inspect variable masters, topology and interpolation samples.',
    'module.mjs',
    'strict',
    'compatibility type.mjs --json',
  ),
  variable: entry(
    'Compile a CFF2 variable OTF, WOFF2 or WOFF.',
    'module.mjs --out file',
    'strict out css',
    'variable type.mjs --out Face.woff2 --css face.css',
  ),
}
export function showHelp(version, designs, topic, json) {
  if (topic && !Object.hasOwn(commands, topic))
    throw Error('Unknown command ' + topic + '. Use runery --help to list commands.')
  const heading = 'Runery ' + version + '  ·  A programming language for type design'
  const builtins = designs
  const name = (cmd) => 'runery ' + cmd + (commands[cmd].usage ? ' ' + commands[cmd].usage : '')
  const option = (key) => '--' + key + (flags[key][0] ? ' ' + flags[key][0] : '')
  if (json) {
    const selected = topic ? { [topic]: commands[topic] } : commands
    const required = new Set(Object.values(selected).flatMap((spec) => spec.options))
    const options = Object.fromEntries(
      [...required].map((k) => [k, { value: flags[k][0], description: flags[k][1] }]),
    )
    console.log(
      JSON.stringify({ version, designs: builtins, defaultDesign: 'Tilney', commands: selected, options }),
    )
    return
  }
  const start = ['agent', 'show myfont', 'draw myfont keys', 'sheet myfont']
  const examples = (items) => items.map((item) => '  runery ' + item)
  const details = topic ? commands[topic] : null
  const lines = details
    ? [
        heading,
        '',
        name(topic),
        details.summary,
        '',
        ...details.options.map((key) => '  ' + option(key).padEnd(28) + flags[key][1]),
        '',
        ...examples(details.examples),
      ]
    : [
        heading,
        '',
        'runery COMMAND [DESIGN | MODULE] [TEXT | KEY] [options]',
        '',
        ...Object.entries(commands).map(([key, d]) => '  ' + key.padEnd(16) + d.summary),
        '',
        'Try a first design',
        '',
        ...examples(start),
        '',
        'Use runery COMMAND --help for examples and options, or --help --json for the complete command index.',
        'Built-in designs include ' + builtins.join(', ') + '. The default is Tilney.',
        'Design files are executable JavaScript. Load only trusted .mjs or ES module .js files.',
      ]
  console.log(lines.join('\n'))
}
