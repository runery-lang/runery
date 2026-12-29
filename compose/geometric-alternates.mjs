import { path } from '../dist/index.js'
import { stem } from './parts.mjs'

const form = (label, group, choices, description) =>
  Object.freeze({ label, group, default: choices[0], choices: Object.freeze(choices), description })
const measure = (label, initial, min, max, step, description) =>
  Object.freeze({ label, group: 'Capitals', default: initial, min, max, step, description })
export const geometricAlternates = Object.freeze({
  legForm: form(
    'R leg',
    'Capitals',
    ['straight', 'curved', 'swept'],
    'Change how R leaves the bowl and approaches the baseline.',
  ),
  tailForm: form(
    'Q tail',
    'Capitals',
    ['crossing', 'outward', 'swept'],
    'Cross the counter, start in the rim or sweep under the bowl.',
  ),
  tailLength: measure(
    'Q tail length',
    1,
    0.8,
    1.4,
    0.01,
    'Length of the exposed tail relative to its normal cut.',
  ),
  iBars: form(
    'I bars',
    'Capitals',
    ['natural', 'barred'],
    'Keep the family stem or add wide top and bottom bars.',
  ),
  gSpur: form('G spur', 'Capitals', ['plain', 'spurred'], 'Choose a smooth bowl or a projecting right spur.'),
  mVertex: measure('M vertex', 64, 0, 240, 1, 'Height of the center join, in units at a cap height of 700.'),
  oneFlag: form(
    '1 flag',
    'Figures',
    ['diagonal', 'short', 'beaked'],
    'Choose a long, compact or vertically cut flag.',
  ),
  fourForm: form(
    '4 construction',
    'Figures',
    ['closed', 'open'],
    'Keep the triangle or separate the strokes at the top.',
  ),
  sevenBar: form(
    '7 crossbar',
    'Figures',
    ['plain', 'crossed'],
    'Add a horizontal crossbar through the diagonal.',
  ),
  zeroForm: form('Zero', 'Figures', ['plain', 'slashed', 'dotted'], 'Distinguish zero from the capital O.'),
})

const n = (value) => +value.toFixed(3)
const point = (x, y) => n(x) + ',' + n(y)
const defaults = Object.fromEntries(Object.entries(geometricAlternates).map(([key, f]) => [key, f.default]))

// Run after the skeleton transform. Horizontal coordinates are in physical
// units here, so changes in width leave stroke weights and disks intact.
export function applyAlternates(source, values, defaultProfile) {
  if (!Object.keys(defaults).some((k) => values[k] !== undefined && values[k] !== defaults[k])) return source
  const {
    weight: w,
    width,
    capHeight: cap,
    slant,
    contrast,
    serif: reach,
    serifBracket,
    serifWeight,
    serifTension,
    cup,
    legForm,
    tailForm,
    tailLength,
    iBars,
    gSpur,
    oneFlag,
    fourForm,
    sevenBar,
    zeroForm,
  } = { ...defaults, ...values }
  const X = (x) => n(x * width)
  const C = (y) => n((y * cap) / 700)
  const h = Math.round(w * (1 - contrast))
  const cos = Math.cos((slant * Math.PI) / 180)
  const span = (h + (w - h) * cos ** 1.4) / cos
  const rail = (reach ? w : span) / 2
  const lip = Math.round(w * serifWeight)
  const run = reach * Math.min(width, 1)
  const rim = (length = run, thickness = lip) => ({
    reach: length,
    lip: thickness,
    rise: Math.min(w * serifBracket, length * 3.5),
    cup,
    profile:
      defaultProfile ??
      ((length, rise) => {
        const across = length * serifTension
        const up = Math.max(rise * (1 - serifTension), across * 0.12)
        return path(0, 0)
          .cubic(across, 0, length, rise - up, length, rise)
          .open()
      }),
  })
  const diagonalSpan = (dx, dy) => Math.max(2 * rail, 0.96 * w * Math.hypot(1, dx / dy))

  // Attach the same turn to any P with a waist. Its height follows the
  // named measurement, so redrawing the bowl does not lift the foot.
  function leg() {
    const down=legForm==='curved'
    const distance=X((down?203:306)*(values.legLength??1))
    return 'bend('+distance+',$pBar,overlap='+X(14)+(down?'':',turn=out')+') pin 0,0 at &bowl[waist]'
  }

  function tail() {
    const scale = tailLength
    if (tailForm === 'crossing') {
      return `${X(380)},${C(192)} ${X(631 + 134 * (scale - 1))},${n(-48 - 125 * (scale - 1))}`
    }
    const center = X(315)
    const level = cap / 2
    if (tailForm === 'outward') {
      // Start inside the ring and project normally from the lower quadrant.
      const ry = level + 10 - h / 2
      const x = center * Math.SQRT1_2,
        y = -ry * Math.SQRT1_2
      const drop = (level + y + 66) * scale
      const dx = (drop * ry) / center
      return `${point(x, y)} ${point(x + dx, y - drop)} t=${n(0.92 * w)} pin 0,0 at &bowl[center]`
    }
    const start = X(268),
      high = Math.max(C(198), h * 2.08 + 16)
    const end = center * 2 + X(118) * scale,
      low = -C(60) * scale
    const thick = h * 0.44
    const turn = (end - start) * 0.39
    const curve = path(start, high + thick)
      .cubic(start + turn + w * 0.3, high + thick, end - turn + w * 0.3, low + thick, end, low + thick)
      .line(end, low - thick)
      .cubic(end - turn - w * 0.3, low - thick, start + turn - w * 0.3, high - thick, start, high - thick)
      .close()
    return 'path ' + curve.translate(-center, -level).d + ' pin 0,0 at &bowl[center]'
  }

  function capitalI(row) {
    const projection = X(109)
    if (reach) {
      const radius = Math.min(0.24 * w, Math.max(run, 0.18 * w))
      // Leave most of each arm flat. Turn a compact quarter circle at its root.
      const bar = {
        ...rim(projection, Math.max(lip, 0.69 * h)),
        rise: radius,
        profile: (length, height) => {
          const ledge = length - radius
          return path(0, 0)
            .line(ledge, 0)
            .cubic(ledge + radius * 0.5523, 0, length, height * 0.4477, length, height)
            .open()
        },
      }
      return 'I: post=path ' + stem([0, 0], [0, cap], w, { top: bar, bottom: bar }).d
    }
    const end = rail + projection
    return row + `; arm=${point(-end, cap - h / 2)} ${point(end, cap - h / 2)}; foot=arm +0,${h - cap}`
  }

  function spur() {
    const right = span / 2
    const high = h / 2
    const base = high - cap * 0.206
    return `fill ${point(right - 0.73 * w, high)} ${point(right, high)} ${point(right + 0.24 * w, base)}:tip ${point(right - 0.62 * w, base)} pin 0,0 at &bar[east]`
  }

  function flag() {
    const left = X(160) - rail
    const beaked = oneFlag === 'beaked'
    const dx = beaked ? X(135) + 0.63 * w : X(72) + 0.56 * w
    const dy = C(beaked ? 184 : 174)
    const angle = Math.atan2(dy, dx)
    const depth = h / Math.cos(angle)
    const cut = beaked ? 0 : h * Math.sin(angle)
    return (
      `fill ${point(left, cap)}:shoulder ${point(left - dx, cap - dy)}:tip ` +
      `${point(left - dx + cut, cap - dy - depth + (cut * dy) / dx)} ${point(X(160), cap - depth + (rail * dy) / dx)} ${point(X(160), cap)}`
    )
  }

  function openFour() {
    const y = C(220),
      ledge = y + h / 2,
      high = C(466)
    const x = Math.max(X(218), 0.415 * (cap - ledge))
    const stroke = diagonalSpan(x, cap - ledge)
    // Leave room where the upright stops, even on a heavy, narrow four.
    const gap = stroke + (x * (high - ledge)) / (cap - ledge) + w * 0.64
    const at = n(Math.max(X(350), gap + rail))
    const end = n(Math.max(X(500), at + 3 * rail))
    const leg = `fill ${point(0, ledge)} ${point(x, cap)}:tip ${point(x + stroke, cap)} ${point(stroke, ledge)}`
    const post = reach ? 'path ' + stem([at, 0], [at, high], w, { bottom: rim() }).d : `${at},0 ${at},${high}`
    return `4: stem=${post}; slant=${leg}; bar=0,${y} ${end},${y}`
  }

  function crossedSeven() {
    const half = n(Math.max(1.56 * w, X(151)))
    return `-${half},0 ${half},0 t=${n(h * 0.7)} pin 0,0 at &slash[center]`
  }

  function zero(row) {
    if (zeroForm === 'dotted') return row + '; dot=_dot pin 0,0 at &bowl[center]'
    const dx = X(219) * 0.62,
      dy = (cap / 2 + 10 - h / 2) * Math.sqrt(1 - 0.62 ** 2)
    return row + `; slash=${point(-dx, -dy)} ${point(dx, dy)} t=${n(h * 0.64)} pin 0,0 at &bowl[center]`
  }

  return source
    .split('\n')
    .map((row) => {
      if (row.startsWith('R: ') && legForm !== 'straight')
        return 'R: P; leg=' + leg()
      if (row.startsWith('Q: ') && (tailForm !== 'crossing' || tailLength !== 1)) return 'Q: O; tail=' + tail()
      if (row.startsWith('I: ') && iBars === 'barred') return capitalI(row)
      if (row.startsWith('G: ') && gSpur === 'spurred') return row + '; spur=' + spur()
      if (row.startsWith('1: ') && oneFlag !== 'diagonal') return row.split('; flag=')[0] + '; flag=' + flag()
      if (row.startsWith('4: ') && fourForm === 'open') return openFour()
      if (row.startsWith('7: ') && sevenBar === 'crossed') return row + '; bar=' + crossedSeven()
      if (row.startsWith('0: ') && zeroForm !== 'plain') return zero(row)
      return row
    })
    .join('\n')
}
