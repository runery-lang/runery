import { measure, form } from './foundation-controls.mjs'

export const harvilleRegistry = Object.freeze({
  width: measure('Width','Proportions',1,.9,1.07,.01,'Scale horizontal outlines and bearings.'),
  weight: measure('Weight','Stroke',86,78,100,1,'Stem thickness in font units.'),
  pitch: measure('Arch pitch','Proportions',312,299,325,1,'Distance between the stems of n and related shoulders.'),
  bevel: measure('Entry bevel','Details',18,10,26,1,'Depth of angled stem entries.'),
  cross: measure('H crossbar','Capitals',315,285,350,1,'Height of the lower edge of the bar.'),
  slant: measure('Slant','Posture',0,0,2,1,'Oblique angle in degrees.'),
  aForm: form('Lowercase a','Construction',['double','single'],'Choose a two-storey or round single-storey a.'),
})

// Keep references in drawing space. Apply the width once at the visible glyph.
const piece = key => '_drawing' + key.codePointAt(0)
export function harville(p) {
  const rows = drawing.split('\n')
  const roundA = rows.find(row => row.startsWith('d:')).slice(3).replaceAll('asc','x')
  const output = [`let designWidth=${p.width}\nslant ${p.slant} embolden ${p.weight-86}`]
  for (const row of rows) {
    const glyph = row.match(/^(.): (.*)$/u)
    if (glyph) {
      const [,key,body] = glyph
      const path = key==='a' && p.aForm==='single' ? roundA : body
      const id = piece(key)
      output.push(
        id + ': ' + path.replace(/(^|; )([a-zA-Z0-9])(?=[ .;]|$)/g, (_,sep,k) => sep+piece(k)),
        `${id}Fit: params span=1; ${id} sx=$span`,
        `${key}: body=${id}Fit(span=${p.width})`,
      )
    } else if (row.startsWith('sides ') || row.startsWith('gap ')) {
      output.push(row.replace(/([=, ])(-?\d+)(?![\d=])/g, (_,sep,n) => sep+Math.round(n*p.width)))
    } else if (row.startsWith('thick ')) {
      output.push(`thick ${p.weight} thin ${55+(p.weight-86)*.65}`)
    } else {
      output.push(row.replace(/^let (pitch|bevel|cross)=.*$/, (_,k) => 'let '+k+'='+p[k]))
    }
  }
  return output.join('\n')
}

export const drawing = `cap 680 x 468 asc 710 desc -218
let stroke=86
let pitch=312
let bevel=18
let cross=315
let overshoot=12 crown=$(x+overshoot) floor=$(-overshoot) archEnd=$(pitch+stroke) hair=55
thick $stroke thin $hair
gap 98 stemGap 132
sides H=77,61 n=62,59 m=62,59 u=59,62 b=62,35 r=62,18 i=51,51 o=39,39 e=38,35 a=36,52 g=27,16 f=14,-22 t=13,24 s=35,32 v=14,14
counters oabe
counters g 2
_capPost: path M0 0 V$cap H$(stroke+6) V0 Z
H: _capPost; _capPost +418,0; path M50 $cross H466 V$(cross+65) H50 Z
_entry: path M0 0 V$(x-bevel) L$(stroke-13) $x C$(stroke-4) 442 $stroke 410 $stroke 370 V0 Z
_arch: path M45 364 C115 440 $(pitch-129) $crown $(pitch-63) $crown C$(pitch+39) $crown $archEnd 416 $archEnd 307 V0 H$pitch V288 C$pitch 373 $(pitch-31) 410 $(pitch-100) 410 C$(pitch-152) 410 106 379 45 317 Z
n: _entry; _arch
let compression=.928
_mShoulder: _arch sx=$compression
m: _entry; _mShoulder; _mShoulder +$(pitch*compression),0
u: n rot around 200,234
i: path M0 0 V$(x-bevel) L$stroke $x V0 Z; path M-13 623 C-13 655 11 682 45 682 C77 682 99 659 99 626 C99 594 75 567 41 567 C9 567 -13 590 -13 623 Z
r: _entry; path M50 343 C114 441 158 $crown 220 $crown C239 $crown 259 476 273 468 L254 385 C237 394 214 399 196 399 C141 399 103 347 50 289 Z
o: path M0 224 C0 380 102 $crown 239 $crown C374 $crown 461 380 461 244 C461 88 359 $floor 222 $floor C87 $floor 0 88 0 224 Z; cut path M92 248 C92 125 149 41 237 41 C320 41 369 114 369 220 C369 343 312 427 224 427 C141 427 92 354 92 248 Z
b: path M0 27 V$(asc-bevel) L$stroke $asc V410 C129 453 185 $crown 246 $crown C360 $crown 435 389 435 257 C435 92 326 $floor 178 $floor C114 $floor 56 1 0 27 Z; cut path M$stroke 76 C115 54 148 42 189 42 C286 42 343 120 343 232 C343 348 290 415 211 415 C162 415 122 395 $stroke 363 Z
e: path M91 205 C100 109 161 52 255 52 C306 52 354 69 394 99 L411 55 C363 13 302 $floor 231 $floor C89 $floor 0 83 0 224 C0 377 96 $crown 225 $crown C344 $crown 408 402 414 262 Z; cut path M90 253 L324 295 C318 379 279 429 216 429 C145 429 95 363 90 253 Z
a: path M27 417 C81 456 144 $crown 211 $crown C321 $crown $(284+stroke) 422 $(284+stroke) 312 V125 C$(284+stroke) 77 $(287+stroke) 34 $(294+stroke) 0 H301 L289 58 C245 14 197 $floor 135 $floor C54 $floor 0 39 0 112 C0 212 93 263 284 287 V309 C284 391 260 417 188 417 C139 417 91 397 52 367 Z; cut path M284 241 C143 218 88 186 88 126 C88 78 121 51 167 51 C210 51 250 71 284 105 Z
v: path M0 $x H95 L230 92 L362 $x H431 L247 -4 H189 Z
let barBase=$(x-hair) barReach=281 barCut=12
f: path M60 0 V498 C60 639 128 721 254 721 C289 721 320 714 343 703 L326 644 C306 654 281 660 258 660 C182 660 $(60+stroke) 613 $(60+stroke) 510 V0 Z; path M0 $barBase V$x H$barReach L$(barReach-barCut) $barBase Z
t: path M0 $barBase V445 L68 488 L124 601 L$(59+stroke) 605 V$x H$(barReach+8) L$(barReach+8-barCut) $barBase H$(59+stroke) V149 C$(59+stroke) $(74+70*max(0,1-designWidth)) 166 52 215 52 C242 52 267 61 294 78 L309 30 C274 4 229 $floor 184 $floor C101 $floor 59 26 59 133 V$barBase Z
s: path M0 33 L23 89 C68 59 116 43 163 43 C224 43 261 74 261 114 C261 217 8 190 8 343 C8 427 82 $crown 181 $crown C236 $crown 289 466 326 445 L305 391 C265 413 224 426 183 426 C125 426 91 401 91 362 C91 264 346 291 346 133 C346 43 272 $floor 163 $floor C100 $floor 43 5 0 33 Z
g: path M46 313 C46 408 124 $crown 238 $crown C271 $crown 316 475 351 451 L499 486 L486 411 L402 415 C422 389 432 357 432 326 C432 227 351 163 237 163 C214 163 193 166 176 170 C150 154 138 140 138 121 C138 96 159 86 211 83 L334 76 C438 70 482 32 482 -39 C482 -139 365 -221 203 -221 C76 -221 0 -175 0 -104 C0 -53 37 -14 106 18 C77 33 61 54 61 83 C61 119 91 151 143 182 C82 206 46 253 46 313 Z; cut path M134 329 C134 260 176 211 247 211 C310 211 344 254 344 315 C344 384 302 432 231 432 C168 432 134 390 134 329 Z; cut path M151 6 C107 -27 82 -51 82 -83 C82 -136 136 -169 223 -169 C322 -169 401 -115 401 -68 C401 -29 347 -9 302 -5 Z
sides c=39,34 d=40,62 h=62,59 j=-48,52 k=62,18 l=62,62 p=62,40 q=40,62 w=14,14 x=16,16 y=13,13 z=30,30
counters dpq
_tall: path M0 0 V$(asc-bevel) L$stroke $asc V0 Z
l: _tall
h: _tall; _arch
j: path M0 $(x-bevel) L$stroke $x V-38 C$stroke -157 26 -226 -79 -226 C-101 -226 -122 -223 -139 -218 L-129 -164 C-113 -168 -99 -170 -85 -170 C-23 -170 0 -130 0 -48 Z; i.part2
k: _tall; path M55 252 H$stroke L287 $x H374 L173 254 L401 0 H289 L$stroke 219 H55 Z
c: path M404 436 L380 377 C342 404 300 420 254 420 C154 420 92 343 92 232 C92 122 156 52 257 52 C302 52 347 67 388 96 L405 49 C356 8 $(304-40*max(0,designWidth-1)) $floor 232 $floor C$(94+40*max(0,designWidth-1)) $floor 0 79 0 220 C0 375 106 $crown 251 $crown C312 $crown 366 464 404 436 Z
d: path M349 $(asc-bevel) L$(349+stroke) $asc V0 H360 L352 53 C313 12 258 $floor 194 $floor C75 $floor 0 79 0 214 C0 372 108 $crown 257 $crown C292 $crown 322 475 349 466 Z; cut path M349 408 C320 421 291 427 257 427 C156 427 92 350 92 236 C92 123 144 53 225 53 C273 53 315 75 349 103 Z
p: path M0 $desc V$(x-bevel) L74 $x L83 409 C129 453 185 $crown 246 $crown C360 $crown 435 389 435 257 C435 92 326 $floor 178 $floor C145 $floor 112 -8 $stroke 0 V$desc Z; b.part2
q: path M349 $desc V53 C313 12 258 $floor 194 $floor C75 $floor 0 79 0 214 C0 372 108 $crown 257 $crown C302 $crown 345 469 378 452 L$(349+stroke) 477 V$desc Z; d.part2
w: path M0 $x H91 L194 107 L308 $x H369 L481 107 L587 $x H654 L505 -4 H443 L330 345 L215 -4 H154 Z
x: path M0 0 L338 $x H413 L75 0 Z; path M6 $x H108 L441 0 H339 Z
y: path M0 $x H95 L230 101 L362 $x H431 L233 -46 C185 -170 131 -226 36 -226 C14 -226 -3 -223 -21 -217 L-10 -157 C3 -161 17 -163 31 -163 C94 -163 133 -117 165 -37 L182 6 Z
z: path M0 0 V37 L265 $barBase H18 V$x H377 V431 L112 $hair H390 L380 0 Z
let capStem=$(stroke+6) capBar=65 vault=$(cap+overshoot)
sides A=14,14 B=77,51 C=46,46 D=77,49 E=77,45 F=77,25 G=46,63 I=77,77 J=1,67 K=77,21 L=77,19 M=67,67 N=77,77 O=49,49 P=77,35 Q=49,-15 R=77,23 S=43,46 T=17,17 U=72,72 V=14,14 W=15,15 X=19,19 Y=13,13 Z=35,35
counters ADOPQR
counters B 2
A: path M0 0 L275 687 H334 L608 0 H506 L427 204 H155 L76 0 Z; cut path M179 267 H403 L292 562 Z
I: _capPost
_lowerArm: params extent=391; path M44 0 V$capBar H$extent L$(extent-barCut) 0 Z
L: _capPost; _lowerArm
_upperArm: path M44 $cap V$(cap-capBar) H382 L394 $cap Z
_middleArm: path M44 322 H354 V385 H44 Z
F: _capPost; _upperArm; _middleArm
E: F; _lowerArm(extent=410)
T: _capPost +232,0; path M0 615 V$cap H556 V615 Z
J: path M0 1 L13 63 C35 56 56 53 77 53 C156 53 188 102 188 200 V$cap H$(188+capStem) V203 C$(188+capStem) 62 205 $floor 82 $floor C50 $floor 24 -8 0 1 Z
K: _capPost; path M48 372 H$capStem L366 $cap H466 L187 363 L500 0 H379 L$capStem 330 H48 Z
N: path M0 0 V$cap H74 L464 153 V$cap H536 V-5 H477 L72 541 V0 Z
M: path M0 0 L49 $cap H133 L363 144 L589 $cap H672 L723 0 H631 L597 525 L376 -5 H324 L103 525 L71 0 Z
U: path M0 $cap H$capStem V272 C$capStem 127 156 57 282 57 C407 57 474 135 474 272 V$cap H548 V266 C548 82 440 $floor 271 $floor C102 $floor 0 71 0 258 Z
V: path M0 $cap H102 L311 129 L521 $cap H599 L324 -7 H272 Z
W: path M0 $cap H101 L264 136 L440 $cap H505 L680 136 L845 $cap H920 L704 -7 H638 L462 526 L286 -7 H221 Z
X: path M0 0 L451 $cap H535 L84 0 Z; path M11 $cap H121 L568 0 H458 Z
Y: path M0 $cap H106 L289 362 L475 $cap H560 L324 291 V0 H232 V287 Z
Z: path M0 0 V39 L395 615 H26 V$cap H523 V641 L128 $capBar H547 L535 0 Z
O: path M0 330 C0 544 144 $vault 343 $vault C540 $vault 664 546 664 350 C664 136 520 $floor 321 $floor C124 $floor 0 134 0 330 Z; cut path M101 355 C101 177 194 49 344 49 C483 49 563 165 563 325 C563 503 470 631 320 631 C181 631 101 515 101 355 Z
Q: O; path M390 50 L470 63 C544 -2 634 -56 743 -76 L724 -128 C611 -119 475 -53 390 50 Z
D: path M0 0 V$cap H203 C462 $cap 595 560 595 352 C595 137 443 0 207 0 Z; cut path M$capStem 65 H210 C392 65 494 166 494 337 C494 526 390 615 201 615 H$capStem Z
C: path M594 638 L569 570 C519 604 458 625 387 625 C217 625 101 513 101 338 C101 170 210 57 377 57 C454 57 524 82 580 121 L599 61 C539 16 457 $floor 360 $floor C148 $floor 0 125 0 325 C0 543 157 $vault 379 $vault C463 $vault 537 672 594 638 Z
G: path M594 638 L569 570 C519 604 458 625 387 625 C217 625 101 513 101 338 C101 170 210 54 382 54 C433 54 474 62 510 76 V270 H367 V333 H600 V36 C534 6 459 $floor 366 $floor C148 $floor 0 125 0 325 C0 543 157 $vault 379 $vault C463 $vault 537 672 594 638 Z
P: path M0 0 V$cap H189 C362 $cap 451 608 451 483 C451 339 346 258 179 258 H$capStem V0 Z; cut path M$capStem 319 H175 C293 319 353 374 353 469 C353 572 297 618 182 618 H$capStem Z
R: path M0 0 V$cap H194 C359 $cap 443 611 443 497 C443 401 378 331 284 303 L514 0 H399 L195 284 H$capStem V0 Z; cut path M$capStem 344 H178 C281 344 346 394 346 485 C346 575 292 618 188 618 H$capStem Z
B: path M0 0 V$cap H203 C355 $cap 439 620 439 520 C439 439 387 382 315 362 C420 345 484 285 484 193 C484 68 387 0 215 0 Z; cut path M$capStem 391 H182 C286 391 344 435 344 516 C344 585 300 620 199 620 H$capStem Z; cut path M$capStem 61 H211 C330 61 385 103 385 191 C385 277 324 330 193 330 H$capStem Z
S: path M0 48 L26 112 C77 76 141 52 208 52 C299 52 356 96 356 168 C356 323 14 294 14 508 C14 619 108 $vault 245 $vault C313 $vault 383 673 429 646 L405 584 C357 612 302 629 244 629 C158 629 105 589 105 526 C105 377 449 407 449 185 C449 65 350 $floor 204 $floor C118 $floor 45 14 0 48 Z
sides 0=42,42 1=78,99 2=45,42 3=45,48 4=26,34 5=48,47 6=43,43 7=40,34 8=43,43 9=43,43
counters 0469
counters 8 2
0: path M0 328 C0 555 97 $vault 253 $vault C410 $vault 493 558 493 352 C493 125 396 $floor 240 $floor C83 $floor 0 122 0 328 Z; cut path M94 356 C94 163 147 47 250 47 C344 47 399 150 399 324 C399 517 346 633 243 633 C149 633 94 530 94 356 Z
1: path M0 564 L214 687 H243 V0 H154 V576 L25 513 Z
2: path M0 0 V43 C198 238 318 377 318 495 C318 581 272 625 193 625 C138 625 82 599 35 556 L6 604 C66 662 138 $vault 219 $vault C340 $vault 414 624 414 514 C414 381 302 252 116 68 H442 L428 0 Z
3: path M0 48 L27 102 C76 68 132 51 194 51 C293 51 356 105 356 188 C356 280 283 326 164 326 H110 V385 H155 C261 385 324 436 324 517 C324 587 280 630 203 630 C144 630 90 608 42 570 L15 620 C71 667 141 $vault 221 $vault C343 $vault 417 628 417 531 C417 449 361 386 275 358 C382 342 452 279 452 186 C452 63 347 $floor 196 $floor C115 $floor 49 12 0 48 Z
4: path M0 169 V218 L333 687 H392 V232 H495 V169 H392 V0 H306 V169 Z; cut path M86 232 H306 V545 Z
5: path M0 44 L25 99 C71 68 130 51 184 51 C282 51 344 111 344 203 C344 313 260 363 112 363 C86 363 55 361 28 358 L51 $cap H415 L401 611 H117 L101 427 C315 438 440 362 440 211 C440 78 336 $floor 188 $floor C116 $floor 49 13 0 44 Z
6: path M419 677 L404 620 C226 615 116 513 95 338 C136 379 194 403 258 403 C380 403 465 327 465 207 C465 78 367 $floor 238 $floor C92 $floor 0 91 0 277 C0 510 144 677 419 677 Z; cut path M92 280 C92 130 150 46 242 46 C320 46 373 108 373 198 C373 286 322 341 235 341 C180 341 128 319 92 280 Z
7: path M0 $cap H466 V638 L185 0 H88 L372 611 H0 Z
8: path M0 157 C0 243 61 309 161 355 C72 401 32 451 32 523 C32 623 119 $vault 240 $vault C363 $vault 445 626 445 532 C445 461 393 401 308 359 C414 308 472 254 472 169 C472 61 374 $floor 229 $floor C92 $floor 0 56 0 157 Z; cut path M207 329 C137 290 92 238 92 171 C92 94 149 45 236 45 C321 45 378 90 378 159 C378 225 330 272 207 329 Z; cut path M261 384 C320 419 357 466 357 526 C357 592 311 637 237 637 C166 637 121 595 121 535 C121 473 164 431 261 384 Z
9: 6 rot around 232.5,340
sides Æ=10,45 æ=36,35 Œ=49,45 œ=39,35 ß=62,34 Ð=17,49 ð=39,39 Þ=77,35 þ=62,40 &=43,23
counters ÆŒÐðÞþ
counters æœ& 2
Æ: E +382,0; path M0 0 L396 $cap H460 V0 H382 V204 H200 L84 0 Z; cut path M236 267 H382 V526 Z
Œ: E +490,0; path M0 333 C0 545 157 $cap 407 $cap H546 V0 H403 C149 0 0 122 0 333 Z; cut path M490 615 H406 C208 615 101 515 101 346 C101 157 213 65 416 65 H490 Z
œ: o; e +377,0
æ: e +282,0; path M27 417 C81 456 144 $crown 211 $crown C298 $crown 346 440 362 365 L357 137 C311 40 230 $floor 135 $floor C54 $floor 0 39 0 112 C0 179 57 198 284 237 V293 C284 380 260 417 188 417 C139 417 91 397 52 367 Z; cut path M284 190 C146 167 88 151 88 111 C88 74 121 51 167 51 C215 51 266 76 300 129 C292 151 287 170 284 190 Z
ß: path M0 0 V491 C0 638 79 721 216 721 C329 721 395 662 395 574 C395 474 279 434 279 369 C279 296 450 260 450 133 C450 41 378 $floor 279 $floor C230 $floor 185 0 149 21 L169 76 C201 57 235 46 270 46 C324 46 362 72 362 117 C362 203 195 246 195 352 C195 440 307 479 307 567 C307 629 272 664 212 664 C132 664 $stroke 606 $stroke 502 V0 Z
Ð: D; path M$(-68/min(1,designWidth)) 317 V375 H234 V317 Z
Þ: _capPost; path M43 544 H189 C362 544 451 472 451 347 C451 203 346 122 179 122 H43 Z; P.part2 +0,-136
þ: path M0 $desc V$(asc-bevel) L$stroke $asc V410 C129 453 185 $crown 246 $crown C360 $crown 435 389 435 257 C435 92 326 $floor 178 $floor C145 $floor 112 -8 $stroke 0 V$desc Z; b.part2
ð: path M93 672 L126 721 C170 702 213 679 253 649 L359 709 L385 670 L293 618 C401 524 461 389 461 246 C461 85 363 $floor 225 $floor C91 $floor 0 85 0 216 C0 347 94 449 225 449 C270 449 310 438 343 416 C322 483 285 537 236 585 L119 519 L95 558 L197 615 C166 638 133 657 93 672 Z; cut path M92 227 C92 117 150 42 237 42 C319 42 369 112 369 223 C369 335 312 394 228 394 C146 394 92 326 92 227 Z
&: path M0 166 C0 253 63 321 163 370 C112 438 87 488 87 538 C87 628 164 $vault 270 $vault C367 $vault 433 640 433 560 C433 481 373 423 272 371 C325 305 399 229 474 166 C516 219 540 286 545 367 H617 C609 271 574 187 523 126 C577 85 627 56 674 35 L646 -19 C581 2 522 35 463 78 C398 19 314 $floor 221 $floor C86 $floor 0 56 0 166 Z; cut path M200 326 C133 286 95 241 95 178 C95 102 151 53 241 53 C305 53 365 74 413 116 C329 185 256 257 200 326 Z; cut path M239 413 C311 453 352 495 352 555 C352 606 319 640 266 640 C209 640 173 602 173 548 C173 509 196 466 239 413 Z
`
