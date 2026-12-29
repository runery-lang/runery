import { figures } from './musgrove-figures.mjs'
import { capitalsFor } from './musgrove-capitals.mjs'
import { measure } from './foundation-controls.mjs'
export const scriptRegistry = Object.freeze({
  xHeight: measure('X-height', 'Proportions', 390, 388, 394, 1, 'Height of short stems.'),
  ascender: measure('Ascender', 'Proportions', 875, 815, 935, 1, 'Upper loop height.'),
  descender: measure('Descender depth', 'Proportions', 501, 484, 518, 1, 'Depth below the baseline.'),
  weight: measure('Stem weight', 'Strokes', 52, 46, 58, 1, 'Width of shared lowercase stems.'),
  hair: measure('Hairline', 'Strokes', 13, 11, 15, 1, 'Arch and bowl crown thickness.'),
  loopWidth: measure('Upper loop width', 'Loops', 169, 162, 175, 1, 'Width from the left stem edge.'),
  tailWidth: measure('Lower loop width', 'Loops', 313, 312, 320, 1, 'Loop width in f, g, j and y.'),
  aperture: measure('Opening', 'Details', 0, -10, 3, 1, 'Open c and e.'),
  terminalCut: measure('Terminal cut', 'Details', 17, 8, 22, 1, 'Cut angle set by rise across the stem.'),
  entry: measure('Entry lift', 'Connections', 248, 248, 266, 1, 'Entry handle height.'),
  exit: measure('Exit reach', 'Connections', 43, 42, 44, 1, 'Foot to join distance.'),
  tension: measure('Join tension', 'Connections', 0, -1, 2, 1, 'Pull the rise toward the foot.'),
  flourish: measure('Capital flourish', 'Capitals', 1, .94, 1.06, .01, 'Left sweep of A, C, L, M, N, O, Q and V.'),
  capGap: measure('Capital spacing', 'Spacing', 0, -12, 24, 1, 'Extra space before lowercase entries.'),
  pitch: measure(
    'Stem spacing',
    'Proportions',
    212,
    204,
    220,
    1,
    'Distance between the repeating stems of minimum.',
  ),
  dotScale: measure('Dot size', 'Details', 1, 0.87, 1.13, 0.01, 'Scale both dots about their centers.'),
  dotLift: measure('Dot lift', 'Details', 0, -30, 38, 1, 'Raise the i and j dots together.'),
  wordSpace: measure('Word space', 'Spacing', 240, 200, 345, 1, 'Advance of the space character.'),
})
const defaults = Object.fromEntries(Object.entries(scriptRegistry).map(([k, v]) => [k, v.default]))

// The master sweep and arches are the original “minimum” drawing.
export function script(settings = {}) {
  const {
    pitch, dotScale, dotLift, wordSpace, xHeight, ascender, descender,
    weight, hair, loopWidth, tailWidth, aperture, terminalCut, entry, exit,
    tension, flourish, capGap,
  } = { ...defaults, ...settings }
  const rise = xHeight - 390
  const ink = weight - 52
  const fine = hair - 13
  const loop = loopWidth - 169
  const depth = descender - 501
  const tailReach = tailWidth - 313
  const crown = xHeight + 8
  const inner = crown - hair
  const cut = xHeight - 13 + terminalCut
  // Signs and accents retain the master pen (52/9). Weight belongs to lowercase stems.
  const rows = `cap 760 asc ${ascender} desc -${descender} gap 45 minimum 16 space ${wordSpace}
x ${xHeight}
thick 52
thin 9
let lean=31
slant $lean
let pitch=${pitch}
let west=72
let east=$(west+${weight})
let toe=-${exit}
let pull=${tension}
let lowerBow=$(16-pull)
let upperBow=$(13-pull)
let heel=50
let lift=${entry}
let meeting=336
let swing=${129 + (entry - 248) / 2}
let branch=267
join sweep top($toe,4,$upperBow,4,$west,$lift,$west,$meeting) bottom($toe,-7,$lowerBow,-7,$heel,$swing,$west,$branch) high=154@29${capGap ? ' capGap=' + capGap : ''}
_in: params tip=${cut}; path sweepIn V${xHeight - 13} L$east $tip V243 H$west V$branch sweepBack Z
_stem: path M$west 265 H$east V12 L$west -3 Z
_arch: path M105 146 C148 ${317 + rise} 201 ${crown} 263 ${crown} C316 ${crown} $(pitch+east) ${356 + rise} $(pitch+east) 289 V243 H$(pitch+west) V304 C$(pitch+west) ${360 + rise - fine} 273 ${inner} 250 ${inner} C200 ${inner} $east ${260 + rise - fine} $east 128 Z
_out: path sweepOut($pitch) C$(pitch+toe-37) -7 $west 48 $west 144 V265 H$east V97 C$east 40 $(pitch+toe-22) 4 $(pitch+toe) 4 Z
_cup: path M$west 265 H$east V97 C$east 40 $(pitch+toe-22) 4 $(pitch+toe) 4 C$(pitch+upperBow) 4 $(pitch+west) $lift $(pitch+west) $meeting V${xHeight - 13} L$(pitch+east) ${cut} V243 H$(pitch+west) V$branch C$(pitch+heel) $swing $(pitch+lowerBow) -7 $(pitch+toe) -7 C$(pitch+toe-37) -7 $west 48 $west 144 Z
_dot: _seed sx=${dotScale} sy=${dotScale} +${Math.round(30 * (1 - dotScale))},${Math.round(32 * (1 - dotScale)) + dotLift + rise}
_seed: path M98 498 C81 498 68 512 68 530 C68 548 81 562 98 562 C115 562 128 548 128 530 C128 512 115 498 98 498 Z`
    .trim()
    .split('\n')
  // Each high exit ends at its connected advance. The short finishing
  // form keeps its original sidebearing when no letter follows.
  const roundExit = 448
  const loopExit = 304
  const qExit = 618
  const sExit = 356
  rows.push(
    '_high: params reach=94; path MentryHigh(top) CentryHigh(top,37) 55 191 $reach 201 L$reach 188 C55 178 entryHigh(bottom,37) entryHigh(bottom) Z',
    `_loop: params height=${ascender}; _ascender sy=$((height-256)/619)`,
    `_ascender: path M72 256 V527 C72 744 98 875 ${184 + loop / 2} 875 C${222 + loop} 875 ${241 + loop} 844 ${241 + loop} 788 C${241 + loop} 695 $east 566 $east 395 L${72 + weight - hair} 405 C${72 + weight - hair} 578 ${224 + loop} 705 ${224 + loop} 788 C${224 + loop} 833 ${210 + loop} ${875 - hair} ${184 + loop / 2} ${875 - hair} C136 ${875 - hair} $east 738 $east 543 V256 Z`,
    `_raised: params tip=${cut}; path M72 158 V${xHeight - 12} L$east $tip V158 Z`,
    `_capEntry: params tip=${cut}; _high; _raised(tip=$tip)`,
    `_lead: params head=${342 + rise}; path sweepIn V$head L102 ${302 + rise} V261 H72 sweepBack Z`,
    `_oval: path M195 ${crown} C263 ${crown} 280 ${342 + rise} 280 238 C280 109 215 -7 136 -7 C69 -7 39 59 39 171 C39 310 99 ${crown} 195 ${crown} Z M195 ${inner} C129 ${inner} ${98 + ink} ${301 + rise - fine} ${98 + ink} 152 C${98 + ink} 53 112 ${6 + fine} 143 ${6 + fine} C202 ${6 + fine} 265 122 265 238 C265 ${332 + rise - fine} 241 ${inner} 195 ${inner} Z`,
    `_under: path M124 292 V-68 C124 ${-317 - depth / 2} ${38 - tailReach} ${-501 - depth} ${-99 - tailReach} ${-501 - depth} C${-161 - tailReach} ${-501 - depth} ${-189 - tailReach} ${-438 - depth} ${-189 - tailReach} ${-361 - depth} C${-189 - tailReach} -168 -65 -40 88 -9 L95 -24 C-51 -53 ${-172 - tailReach} -178 ${-172 - tailReach} ${-361 - depth} C${-172 - tailReach} ${-433 - depth} ${-145 - tailReach} ${-487 - depth} ${-99 - tailReach} ${-487 - depth} C${7 - tailReach + depth / 8} ${-487 - depth} 72 ${-289 - depth / 2} 72 -68 V292 Z`,
    '_rise: params span=351; path M94 -7 C219 -7 exitHigh(bottom,$span,109) exitHigh(bottom,$span) LexitHigh(top,$span) CexitHigh(top,$span,109) 219 6 94 6 Z',
    '_thread: path M147 392 C-41 392 -3 272 124 272 C210 272 262 305 284 363 L270 363 C245 315 202 286 124 286 C16 286 -6 379 147 379 Z',
    `_return: path M91 -22 C167 -16 exitHigh(bottom,${loopExit},98) exitHigh(bottom,${loopExit}) LexitHigh(top,${loopExit}) CexitHigh(top,${loopExit},98) 161 0 91 -7 Z`,
    `_eye: path sweepOut(264) C177 -7 38 73 38 164 C38 347 105 ${crown} 202 ${crown} C249 ${crown} 273 ${372 + rise} 273 332 C273 255 204 ${192 - aperture} 80 ${171 - aperture} L80 ${185 - aperture} C187 ${207 - aperture} 246 275 246 337 C246 ${367 + rise - fine} 232 ${inner + 1} 202 ${inner + 1} C132 ${inner + 1} ${97 + ink} 280 ${97 + ink} 140 C${97 + ink} 48 $(264+toe-48) 4 $(264+toe) 4 Z`,
    `_foot: path sweepOut($pitch) C$(pitch+toe-37) -7 $west 48 $west 144 V150 H$east V97 C$east 40 $(pitch+toe-22) 4 $(pitch+toe) 4 Z`,
    `_long: path sweepOut($(pitch+82)) C$(pitch+82+toe-50) -7 72 86 72 206 V265 H$east V159 C$east 69 $(pitch+82+toe-38) 4 $(pitch+82+toe) 4 Z`,
    `_cross: path M7 364 C55 375 146 373 193 393 C154 385 55 393 7 364 Z`,
  )
  // Only the approach changes after a raised exit. The two entries share all other parts.
  function letter(
    key,
    advance,
    body,
    { high = false, ending = advance - 96, lead = '_in', upper = '_capEntry' } = {},
  ) {
    const stem = '_body' + key
    const parts = body.split('; ')
    const exit = high ? parts.find((p) => p.startsWith('exit=')) : undefined
    rows.push(stem + ': ' + parts.filter((p) => p !== exit).join('; '))
    const pair = (base, raised, ports, width, extra = '') => {
      const under =
        key === 's'
          ? 'anchor bottom 118,14; '
          : key === 'a'
            ? 'anchor bottom 126,12; '
            : 'ce'.includes(key)
              ? 'anchor bottom 135,24; '
              : ''
      const info = ': ports ' + ports + '; adv=' + width + '; ' + under
      rows.push(
        base + info + 'start=' + lead + '; form=' + stem + extra,
        raised + info + 'start=' + upper + '; form=' + stem + extra,
      )
    }
    if (high) {
      pair(key, key + '.high', 'in', ending)
      pair(key + '.next', key + '.raised', 'both.high', advance, '; ' + exit)
    } else pair(key, key + '.high', 'both', advance)
  }
  const arch = 'post=_stem; arch=_arch; '
  const end = 'exit=_out +$pitch,0'
  const longEnd = 'exit=_long +$pitch,0'
  const tail = 'turn=_under; exit=_return'
  const oval = { lead: '_lead', upper: '_high' }
  letter('m', pitch * 3, arch + 'second=_stem +$pitch,0; return=_arch +$pitch,0; exit=_out +$(2*pitch),0')
  letter('i', pitch, 'exit=_out; dot=_dot')
  letter('n', pitch * 2, arch + end)
  letter('u', pitch * 2, 'cup=_cup; ' + end)
  letter('l', pitch + 82, 'turn=_loop; exit=_long')
  letter('h', pitch * 2 + 82, 'turn=_loop; ' + arch + longEnd)
  letter('j', loopExit, tail + '; dot=_dot', { ending: 222, high: true })
  letter('f', loopExit, 'top=_loop; bar=_thread; ' + tail, { ending: 222, high: true, upper: '_high' })
  letter(`t`, pitch + 82, `post=path M72 262 V624 L$east 640 V262 Z; bar=_cross; exit=_long`, { upper: `_high` })
  letter('a', 192 + pitch + 82, 'bowl=_oval; rise=_raised +192,0; exit=_long +192,0', oval)
  letter('d', 192 + pitch + 82, 'bowl=_oval; rise=_loop +192,0; exit=_long +192,0', oval)
  letter('g', 192 + loopExit, 'bowl=_oval; rise=_raised +192,0; turn=_under +192,0; exit=_return +192,0', {
    ...oval,
    ending: 414,
    high: true,
  })
  letter('e', 264, 'eye=_eye', oval)
  rows.push(
    `_link: path M271 219 C344 108 exitHigh(bottom,${roundExit},53) exitHigh(bottom,${roundExit}) LexitHigh(top,${roundExit}) CexitHigh(top,${roundExit},51) 339 134 271 238 Z`,
  )
  rows.push(
    `_round: path M185 ${crown} C258 ${crown} 287 ${337 + rise} 287 235 C287 107 227 -7 140 -7 C70 -7 39 59 39 171 C39 311 99 ${crown} 185 ${crown} Z M185 ${inner} C127 ${inner} ${99 + ink} ${297 + rise - fine} ${99 + ink} 152 C${99 + ink} 56 111 ${6 + fine} 145 ${6 + fine} C196 ${6 + fine} 252 119 252 233 C252 ${320 + rise - fine} 239 ${inner} 185 ${inner} Z`,
  )
  letter('o', roundExit, 'bowl=_round; exit=_link', { ...oval, ending: 380, high: true })
  rows.push(
    '_tip: path M72 270 V125 C72 39 100 -7 151 -7 C247 -7 281 154 281 285 C281 368 263 402 236 402 C210 402 193 377 193 334 C193 286 230 242 271 219 L271 238 C242 257 216 288 216 334 C216 371 224 389 236 389 C254 389 266 351 266 285 C266 160 217 5 157 5 C132 5 124 39 124 109 V270 Z',
    '_short: path sweepIn V353 H96 V260 H72 sweepBack Z',
    '_up: path MentryHigh(top) CentryHigh(top,59) 52 205 72 350 H84 C62 204 entryHigh(bottom,59) entryHigh(bottom) Z',
  )
  letter('v', roundExit, 'cup=_tip; exit=_link', { ending: 380, high: true })
  letter('w', pitch + roundExit, 'cup=_cup; last=_tip +$pitch,0; exit=_link +$pitch,0', {
    ending: pitch + 380,
    high: true,
  })
  letter('b', roundExit, 'rise=_loop; cup=_tip; exit=_link', { ending: 380, high: true })
  letter('y', pitch + loopExit, 'cup=_cup; turn=_under +$pitch,0; exit=_return +$pitch,0', {
    ending: pitch + 222,
    high: true,
  })
  letter(
    'c',
    264,
    `open=path sweepOut(264) C177 -7 38 73 38 164 C38 347 105 ${crown} 202 ${crown} C257 ${crown} 275 ${365 + rise} 275 314 C275 ${278 + aperture} 261 ${257 + aperture} 241 ${257 + aperture} C222 ${257 + aperture} 219 ${280 + aperture} 232 ${306 + aperture} C253 ${348 + rise - fine} 239 ${inner + 1} 202 ${inner + 1} C132 ${inner + 1} ${97 + ink} 280 ${97 + ink} 140 C${97 + ink} 48 $(264+toe-48) 4 $(264+toe) 4 Z`,
    oval,
  )
  letter(
    'k',
    2 * pitch,
    `rise=_loop; post=path M72 265 H124 V12 L72 -3 Z; arm=path M113 165 C172 ${300 + rise} 223 ${crown + 2} 292 ${crown + 2} C326 ${crown + 2} 344 ${377 + rise} 344 338 C344 278 289 226 203 209 C291 203 $(pitch+east) 176 $(pitch+east) 108 V95 H$(pitch+72) V108 C$(pitch+72) 172 252 198 163 198 V215 C228 215 299 279 299 344 C299 ${371 + rise - fine} 292 ${inner} 276 ${inner} C228 ${inner} 135 ${265 + rise - fine} 124 116 Z; exit=_foot +$pitch,0`,
  )
  letter(
    'p',
    450,
    `stem=path M72 -440 L124 -426 V${383 + rise} L72 ${369 + rise} Z; bowl=path M121 138 C141 307 197 ${crown} 258 ${crown} C310 ${crown} 350 335 350 236 C350 99 290 -7 193 -7 C146 -7 119 23 119 66 H133 C133 30 156 6 193 6 C257 6 291 105 291 247 C291 338 278 ${inner} 252 ${inner} C211 ${inner} 142 267 124 97 Z; exit=_rise +99,0`,
    { high: true },
  )
  letter(
    'q',
    qExit,
    `bowl=_oval; rise=_raised +192,0; tail=path M264 272 V-262 C264 -428 271 -475 309 -475 C365 -475 423 -384 423 -251 C423 -128 369 -17 300 7 L300 -12 C355 -39 404 -126 404 -251 C404 -355 368 -459 337 -459 C308 -459 316 -365 316 -301 V272 Z; exit=path M300 -4 C386 -24 exitHigh(bottom,${qExit},92) exitHigh(bottom,${qExit}) LexitHigh(top,${qExit}) CexitHigh(top,${qExit},92) 381 -11 300 10 Z`,
    { ...oval, ending: 522, high: true },
  )
  // Bring the shoulder back over the incoming stroke on a raised join.
  const shoulder = 150
  const lowShift = 40
  const highShift = 70
  rows.push(
    '_rTurn: path M72 334 V378 C72 426 83 446 111 446 C131 446 145 430 145 401 C145 369 120 344 80 330 L80 343 C113 355 130 378 130 401 C130 421 121 434 111 434 C93 434 85 411 85 378 V334 Z',
    '_rFlag: path M85 376 C85 338 119 338 164 338 C235 338 274 302 274 216 V150 H222 V196 C222 300 231 322 153 322 C101 322 72 331 72 376 Z',
    `_bodyr: knot=_rTurn; flag=_rFlag; exit=_foot +${shoulder},0`,
    `r: ports both; adv=${shoulder + pitch - lowShift}; start=path sweepIn(32) V380 H45 V330 C45 300 44 281 44 267 sweepBack(44) Z; form=_bodyr -${lowShift},0`,
    `r.high: ports both; adv=${shoulder + pitch - highShift}; start=path MentryHigh(top) CentryHigh(top,25) 34 179 31 218 C28 252 2 268 2 330 V380 H15 V330 C15 268 41 250 44 216 C47 176 entryHigh(bottom,25) entryHigh(bottom) Z; form=_bodyr -${highShift},0`,
  )
  letter(
    's',
    sExit,
    `spine=path M72 318 C72 364 70 418 113 418 C147 418 139 368 95 348 C168 266 254 189 254 109 C254 35 209 -7 127 -7 C48 -7 19 25 19 68 C19 104 39 137 63 137 C83 137 82 115 65 92 C31 46 69 5 127 5 C180 5 201 39 201 86 C201 178 100 260 74 309 Z; exit=_rise(span=${sExit - 33}) +33,0`,
    { ending: 288, high: true, lead: '_short', upper: '_up' },
  )
  rows.push(
    '_diagonal: path M81 120 C69 91 93 4 122 4 C173 4 297 391 364 391 C397 391 441 296 414 296 C390 296 410 376 373 376 C305 376 188 -11 131 -11 C95 -11 25 91 81 120 Z',
    `_xbase: path sweepOut(437) C$(281+toe+43+pull) -7 186 376 124 376 C101 376 80 322 72 267 L72 336 C72 355 73 391 120 391 C269 391 $(437+toe-64) 4 $(437+toe) 4 Z`,
    '_xjoin: path sweepIn sweepBack Z',
    `_xrise: path sweepOut(437) C$(281+toe+43+pull) -7 186 376 124 376 C93 376 79 271 62 230 C43 184.2 entryHigh(bottom,46) entryHigh(bottom) LentryHigh(top) CentryHigh(top,35) 39 213 54 274 C68 318 89 391 140 391 C269 391 $(437+toe-64) 4 $(437+toe) 4 Z`,
    'x: ports both; adv=437; fall=_xbase; slash=_diagonal; start=_xjoin',
    'x.high: ports both; adv=437; fall=_xrise; slash=_diagonal',
  )
  rows.push(
    'z: flourish=path M-43 265 C-52 352 -10 402 48 402 C125 402 197 310 238 388 L250 381 L99 112 C179 149 279 91 327 11 C440 -178 367 -489 178 -489 C127 -489 81 -460 46 -402 C-63 -221 282 -11 382 149 L396 138 C302 -33 -44 -228 61 -402 C91 -453 126 -475 169 -475 C322 -475 349 -134 244 40 C183 141 101 98 66 47 L50 62 L192 308 C146 308 65 370 24 370 C-17 370 -33 308 -36 265 Z',
  )
  // A pair shares one curve from the left letter into the right.
  // Keep the entry free to accept a high stroke from a third letter.
  function pair(left, right, advance, bridge, lead = '_in', upper = '_capEntry') {
    const key = left + '.with_' + right
    const body = ': ports both; adv=' + advance + '; first=_body' + left + '; ' + bridge
    rows.push(key + body + '; start=' + lead, key + '_high' + body + '; start=' + upper)
  }
  rows.push(
    '_tipR: path M271 219 C351 178 413 184 413 330 V380 H400 V330 C400 183 342 192 271 238 Z',
    '_roundR: path M271 219 C338 108 413 170 413 330 V380 H400 V330 C400 181 337 126 271 238 Z',
    '_loopR: path M91 -22 C190 -19 257 134 257 330 V380 H244 V330 C244 143 186 -6 91 -7 Z',
  )
  for (const left of 'obvwgj') {
    const round = 'obvw'.includes(left)
    const shift = left === 'w' ? pitch : left === 'g' ? 192 : 0
    const origin = shift + (round ? 328 : 172)
    const link = (left === 'o' ? '_roundR' : round ? '_tipR' : '_loopR') + (shift ? ' +' + shift + ',0' : '')
    const lead = 'og'.includes(left) ? '_lead' : '_in'
    pair(
      left,
      'r',
      origin + shoulder + pitch,
      'link=' + link + '; last=_bodyr +' + origin + ',0',
      lead,
      'og'.includes(left) ? '_high' : '_capEntry',
    )
  }
  rows.push('_qRise: path M300 -4 C423 -28 495 125 495 290 V340 H482 V290 C482 127 417 -13 300 10 Z')
  for (const right of 'uin') {
    const offset = 410
    pair(
      'q',
      right,
      offset + (right === 'i' ? pitch : pitch * 2),
      'link=_qRise; post=_raised +' + offset + ',0; last=_body' + right + ' +' + offset + ',0',
      '_lead',
      '_high',
    )
  }
  rows.push(...capitalsFor(760, { flourish, weight, cut, xHeight }), ...figures)
  // Preserve the approved minimum and the pitch of its connecting strokes.
  rows.push('curveFit light fairKeys abcdefghjkloqrstvwxyzFGHS')
  return rows.join('\n') + '\n'
}
