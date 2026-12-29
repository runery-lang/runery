import { bases as all } from '../compose/latin.mjs'
import { area as contourArea } from '../compose/draw.mjs'

export const bases = [...all],
  area = (s) => Math.abs(s.contours.reduce((n, c) => n + contourArea(c), 0))
// Every test letter is a plain block, so none of them is a proposal for a letter.
const tall = (k) => /[A-Z0-9&ÆŒÐÞbdfhklßðþ]/.test(k)
export const blocks = (skip = '') =>
  'cap 700 x 500 thick 90 thin 60 gap 90\n' +
  bases
    .filter((k) => !skip.includes(k))
    .map((k) =>
      k === 'i' || k === 'j'
        ? `${k}: a=50,0 50,500; dot=50,600 50,690`
        : 'lLCcSs'.includes(k)
          ? `${k}: a=50,0 50,${tall(k) ? 700 : 500}`
          : `${k}: a=50,0 50,${tall(k) ? 700 : 500}; b=250,0 250,${tall(k) ? 700 : 500}; c=50,250 250,250`,
    )
    .join('\n') +
  '\n'
