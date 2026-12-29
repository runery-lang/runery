import { contracts } from '../../compose/index.mjs'
import { core } from '../repertoire.mjs'

export const theme = { cap: 700, x: 470, stem: 112, hair: 16, slant: 0, mark: 'round', word: 236 }

export default {
  name: 'Aubade',
  keys: core,
  groups: { art: core },
  repair: true,
  spacing: { mode: 'fit', minimum: 26 },
  bearings: (k) => ('COQGocedbq0'.includes(k) ? [34, 34] : [20, 20]),
  policy: contracts({
    defaults: { bodies: 1, counters: 0, top: [698, 718], bottom: [-15, 0], minCounterArea: 2500 },
    classes: [
      ['abcdefghijklmnopqrstuvwxyzæœþßð', { top: [468, 486], bottom: [-14, 0] }],
      ['bdfhklßþð', { top: [710, 742] }],
      ['ij', { bodies: 2, top: [680, 703] }],
      ['g', { top: [480, 508] }],
      ['t', { top: [590, 646] }],
      ['gjpqyþ', { bottom: [-236, -190] }],
      ['Q', { bottom: [-166, -82] }],
      ['ADOPQRabdeopq0469ÆŒÐðÞþ', { counters: 1 }],
      ['B8g&æœ', { counters: 2 }],
      [
        'H',
        {
          rows: [
            { y: 180, ink: [112, 112], tolerance: 0.01 },
            { y: 325, count: 1 },
          ],
        },
      ],
      ['O', { top: 712, bottom: -12, rows: [{ y: 350, ink: [122, 122], tolerance: 0.01 }] }],
      ['o', { top: 481, bottom: -11, rows: [{ y: 235, ink: [101, 101], tolerance: 0.01 }] }],
      ['n', { rows: [{ y: 184, ink: [94, 94], tolerance: 0.01 }] }],
    ],
    unique: true,
    separated: true,
  }),
}
