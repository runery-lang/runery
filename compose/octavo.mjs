import { measure, form } from './foundation-controls.mjs'

// A compact book serif. Keep the Roman drawings and their named
// clauses live, including the hand-shaped turns of the numerals.
export function octavoControls(roman) {
  const book = {
    width: 0.96,
    xHeight: 466,
    ascender: 746,
    descender: 228,
    stem: 90,
    hair: 32,
    reach: 52,
    bracket: 49,
    cup: 3,
    lip: 0.94,
    tension: 0.69,
    roundness: 0.545,
    shoulder: 0.575,
    aperture: 6,
    crossbar: 314,
    tailForm: 'swept',
    tailLength: 1.09,
    dotScale: 0.91,
    spacing: 1.09,
    wordSpace: 1.04,
    oneFlag: 'diagonal',
    gEyeHeight: 0.96,
    earLength: 0.93,
  }
  const fields = Object.fromEntries(
    Object.entries(roman).map(([key, field]) => [
      key,
      Object.hasOwn(book, key) ? Object.freeze({ ...field, default: book[key] }) : field,
    ]),
  )
  return Object.freeze({
    ...fields,
    figureForm: form(
      'Numerals',
      'Figures',
      ['text', 'lining'],
      'Text figures follow the rhythm of the lowercase. Lining figures stand with capitals.',
    ),
    figureRise: measure(
      'Body rise',
      'Figures',
      22,
      0,
      56,
      1,
      'Height of short figures above the x-height.',
      'figureForm',
      'text',
    ),
    figureWidth: measure(
      'Figure width',
      'Figures',
      0.94,
      0.84,
      1.1,
      0.01,
      'Width of the numerals relative to the letters.',
    ),
  })
}

export function figureFit(key, p) {
  const top = p.xHeight + p.figureRise
  const text = p.figureForm === 'text'
  const drop = text && '34579'.includes(key) ? Math.min(p.descender, p.capHeight - top) : 0
  const height = text && !'68'.includes(key) ? top + drop : p.capHeight
  return { x: p.figureWidth, y: +(height / p.capHeight).toFixed(7), drop }
}

export function textFigures(source, p) {
  return source.replace(/^(\d): (.+)$/gm, (_, key, body) => {
    const { x, y, drop } = figureFit(key, p)
    const piece = '_octavo' + key
    return (
      piece +
      ': ' +
      body +
      '\n' +
      key +
      ': body=' +
      piece +
      ' sx=' +
      x +
      ' sy=' +
      y +
      (drop ? ' +0,-' + drop : '')
    )
  })
}
