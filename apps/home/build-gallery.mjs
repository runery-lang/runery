// node apps/home/build-gallery.mjs — static specimens, also usable from file://
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { layout } from 'runery-lang'
import { letters } from 'runery-lang/letters'
import { ops } from 'runery-lang/compose'

const repeat = (n, draw) => Array.from({ length: n }, (_, i) => draw(i)).join('')
const mirror = art => art + '<g transform="translate(600 0) scale(-1 1)">' + art + '</g>'
const label = (text, y, tracking = 4) =>
  `<text x="300" y="${y}" text-anchor="middle" font-family="Arial,sans-serif" font-size="13" font-weight="bold" letter-spacing="${tracking}">${text}</text>`
const star = (x,y,r) => `<path transform="translate(${x} ${y}) scale(${r})" d="M0 -1Q.07 -.07 1 0Q.07 .07 0 1Q-.07 .07 -1 0Q-.07 -.07 0 -1"/>`

function lettering(name) {
  const design = letters('foundation ' + name)
  assert.deepEqual(design.errors, [])
  assert.deepEqual(design.review().findings, [])
  // Resolve ligatures and contextual joins before positioning the outlines.
  const run = layout(design.font, design.shape(name))
  if (name === 'Musgrove') assert.equal(run.items[0].key, 'M.with_u')
  const paths = run.items.map(({ glyph, x, d }) =>
    `<path transform="translate(${x} 0)" d="${d ?? ops.outline(glyph).d.replace(/-?\d+\.\d+/g, n => +Number(n).toFixed(2))}"/>`).join('\n')
  return { run, paths }
}

// A mid-century bowling poster. Keep the word and its offset ink plate in register.
const navy = '#142e4c', ivory = '#fff6dd', scarlet = '#e73e24'
const pin = (x, y, angle, scale) => `<g transform="translate(${x} ${y}) rotate(${angle}) scale(${scale})">
  <path fill="${ivory}" stroke="${navy}" stroke-width="3" d="M-27 0C-51 -70 -35 -94 -21 -133C-7 -172 -12 -185 -19 -212C-30 -253 30 -253 19 -212C12 -185 7 -172 21 -133C35 -94 51 -70 27 0Q0 7 -27 0Z"/>
  <path fill="${navy}" d="M-27 0Q-53 -74 -21 -133Q-41 -68 -14 2Z"/>
  <path fill="${scarlet}" d="M-14 -187Q0 -182 14 -187L13 -175Q0 -170 -13 -175ZM-13 -168Q0 -163 13 -168L16 -156Q0 -151 -16 -156Z"/>
</g>`
const ball = (x, y, scale) => `<g transform="translate(${x} ${y}) scale(${scale})">
  <circle r="99" fill="${navy}"/>
  <g fill="${ivory}"><ellipse cx="-52" cy="-42" rx="10" ry="13" transform="rotate(42 -52 -42)"/>
  <circle cx="-16" cy="-55" r="12"/><circle cx="-22" cy="-16" r="14"/>
  <path d="M80 -22Q98 48 27 78Q87 42 80 -22Z"/></g>
</g>`

function bowlingPoster(mobile) {
  const { run, paths } = lettering('Woodhouse')
  const [w, h, y, size] = mobile ? [640, 800, 214, 578] : [1500, 600, 270, 940]
  const scale = size / (run.right - run.left)
  const lanes = repeat(3, i => `<path stroke="${[scarlet,'#ffb626',ivory][i]}" stroke-width="34"
    transform="translate(0 ${i*34})" d="M-30 ${h-164}Q${w*.55} ${h-22} ${w+30} ${h-220}"/>`)
  const art = mobile
    ? pin(183,637,-29,1.03) + pin(225,583,9,1.1) + pin(257,665,35,.96) +
      ball(490,597,1.24) + star(94,372,28) + star(521,392,44) + star(437,427,14)
    : pin(86,410,-11,1.12) + pin(124,351,10,1.17) + pin(145,435,26,.91) +
      ball(1357,322,1.21) + star(284,119,39) + star(365,147,13) +
      star(1198,396,32) + star(1301,144,24) + star(1101,95,13) + star(378,412,21)
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" fill="${navy}">
<title>Woodhouse</title>
<rect width="${w}" height="${h}" fill="#87c9c6"/>
<g fill="none">${lanes}</g>
<g fill="${ivory}">${art}</g>
<g transform="translate(${w/2} ${y})">
  <g id="word" transform="scale(${scale} -${scale}) translate(${-(run.left+run.right)/2} ${-(run.top+run.bottom)/2})">
    ${paths}
  </g>
  <use href="#word" fill="${scarlet}" x="-${size*.005}" y="-${size*.009}"/>
  <g transform="translate(0 ${mobile ? -108 : -146})" text-anchor="middle" font-family="Arial,sans-serif" font-size="${mobile ? 20 : 21}" font-weight="bold" letter-spacing="5">
    <text>MADE WITH RUNERY</text>
    <path d="M-174 -9H-258L-174 -4ZM174 -9H258L174 -4Z"/>
  </g>
</g>
</svg>\n`
  writeFileSync(new URL('gallery/Woodhouse' + (mobile ? '-mobile' : '') + '.svg', import.meta.url), svg)
}
bowlingPoster(false)
bowlingPoster(true)

function card(name, paper, ink, width, y, art) {
  const { run, paths } = lettering(name)
  const scale = width / (run.right - run.left)
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 340" fill="${ink}">
<title>${name}</title>
<rect width="600" height="340" fill="${paper}"/>
${art}
<g transform="translate(300 ${y}) scale(${scale} -${scale}) translate(${-(run.left+run.right)/2} ${-(run.top+run.bottom)/2})">
${paths}
</g></svg>\n`
  writeFileSync(new URL('gallery/' + name + '.svg', import.meta.url), svg)
}

// A folded ribbon of offset discs.
card('Tilney', '#ff4926', '#211914', 388, 187, `
  ${repeat(12, i => `<ellipse cx="${46*i+46}" cy="-16" rx="70" ry="84" transform="rotate(${i*14} ${46*i+46} -16)" fill="${i%2?'#ffb598':'#211914'}"/>`)}
  ${label('GEOMETRIC SANS', 101)}
  ${repeat(12, i => `<ellipse cx="${46*i+46}" cy="366" rx="70" ry="84" transform="rotate(${i*14} ${46*i+46} 366)" fill="${i%2?'#211914':'#ffb598'}"/>`)}
`)

// A pair of swans on the lake.
const swan = `<g fill="#fff9e9">
  <path d="M-6 226Q20 245 54 239C109 225 78 184 65 156C35 96 83 61 112 100L105 111C73 86 66 121 87 152C144 229 122 272 50 267Q11 264 -6 226"/>
  <path d="M-4 180Q18 201 53 221Q90 239 77 257Q31 268 -4 180"/>
  <circle cx="102" cy="101" r="2.5" fill="#294491"/>
  <path fill="#f96d43" d="M111 99L126 124L104 110Z"/>
  <path fill="none" stroke="#f8bebb" stroke-width="2" d="M4 212Q36 252 63 246M8 201Q45 239 64 238M12 232Q31 255 53 254"/>
  <path d="M-5 273H161L55 277ZM25 285H115L75 288ZM-5 295H62L15 298Z"/>
</g>`
card('Musgrove', '#fac9c7', '#263e86', 350, 171, `
  ${mirror(swan)}
  ${mirror(star(165,80,11)+star(48,50,6)+star(185,254,7)+star(224,57,5))}
  ${star(300,49,17)}
  ${label('CONNECTED SCRIPT', 292,3)}
`)

// Trail poster with receding ridgelines.
const pine = (x,y,s) => `<path transform="translate(${x} ${y}) scale(${s})" d="M0 -118L-12 -75L-6 -79L-21 -46L-12 -50L-28 -16L-17 -20L-33 10H33L17 -20L28 -16L12 -50L21 -46L6 -79L12 -75Z"/>`
card('Harville', '#ffdf99', '#103b35', 430, 119, `
  ${label('HUMANIST SANS', 43)}
  <circle fill="#ff652e" cx="307" cy="251" r="71"/>
  <path fill="#e9904c" d="M0 203L90 224L181 187L253 223L298 248L412 192L466 218L600 158V340H0Z"/>
  <path fill="#678683" d="M0 170L116 213L188 235L264 270L365 239L403 240L510 201L600 195V340H0Z"/>
  <path fill="#27605a" d="M0 199L104 239L155 246L312 286L442 251L600 196V340H0Z"/>
  <path d="M0 223L231 317L342 306L600 223V340H0Z"/>
  ${repeat(38,i => pine(i*17,327-Math.abs(17-i)*4.4, (.23+Math.sin(i*21)*.10)*(1+Math.abs(17-i)*.092)))}
  ${pine(31,306,1.25)+pine(564,316,1.09)+pine(92,316,.74)}
`)

// Oscilloscope traces.
card('Yates', '#101735', '#beff84', 391, 135, `
  <g fill="#9a9fff">${repeat(47,i => `<circle cx="${i*139%600}" cy="${i*79%195 + (i*139%600>180 && i*139%600<420 ? 62 : 0)}" r="${i%3===0?1.4:.65}"/>`)}</g>
  ${star(55,83,10)+star(525,54,7)+star(555,178,13)}
  ${label('MONOSPACED', 55,6)}
  <g fill="none" transform="translate(0 16)" stroke="#858aff" stroke-width="1.5">
  ${repeat(28,i => `<path d="M-10 ${248+i*4}C98 ${75+i*10} 148 ${340-i*3} 311 ${259+i*4}S475 ${151+i*12} 618 ${248+i*4}"/>`)}
  </g>
`)

// Engraved pilasters and a sunburst.
const column = `<g>
  <path d="M0 60H91V69H0ZM0 74H86V79H0ZM0 82H80Q67 86 67 105H0ZM0 108H70V113H0ZM0 118H66L70 291H0ZM0 295H75V302H0ZM0 305H82V315H0ZM0 319H90V340H0Z"/>
  ${repeat(6,i=>`<path fill="#263d30" d="M${i*11} 289V128q3 -12 6 0l3 161Z"/>`)}
  <path d="M4 53L300 8V15L52 53ZM88 53L300 21V24L109 53Z"/>
</g>`
card('Ferrars', '#263d30', '#f5dfae', 400, 171, `
  ${mirror(column)}
  <g stroke="#f5dfae">${repeat(40,i=>`<path transform="rotate(${i*9} 300 76)" d="M300 62V${i%2?53:45}"/>`)}</g>
  <circle cx="300" cy="76" r="10"/>
  ${label('ROMAN SERIF',274)}
  <path d="M120 304H480V305H120ZM104 310H496V313H104Z"/>
`)

// Cut-paper anemones.
const bloom = (x,y,r,angle) => `<g transform="translate(${x} ${y}) rotate(${angle}) scale(${r})">
  ${repeat(7,i=>`<path fill="${i%2?'#ff683e':'#fc422b'}" transform="rotate(${i*51.43})" d="M0 0C-37 -10 -55 -76 -21 -76Q-4 -87 9 -79C59 -83 27 -17 0 0"/>`)}
  <circle r="21"/>${repeat(20,i=>`<circle transform="rotate(${18*i})" cy="${i%2?20:25}" r="2.5" fill="#ffdc67"/>`)}
</g>`
card('Younge', '#f7b2da', '#450d2f', 422, 172, `
  ${mirror('<path fill="#922458" d="M-10 65Q91 5 166 28Q97 69 -10 65M53 291Q71 235 126 252Q123 269 53 291M0 311Q81 266 181 332Q82 351 0 311"/>')}
  ${bloom(21,22,1.04,14)+bloom(529,-5,1.2,12)+bloom(591,87,.57,0)+bloom(17,305,1.05,22)+bloom(541,320,1.24,20)}
  ${label('EDITORIAL SERIF',82)}
`)
