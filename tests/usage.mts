// Type inference for authors and for generated design modules.
import {
  project,
  contracts,
  createSpacer,
  briefFindings,
  evaluate,
  type Edition,
  type Module,
} from 'runery-lang/compose'
import { D, C, stem, O, H, range, glyph, sweep, route, part, family } from 'runery-lang/draw'

const design = project({
  name: 'Station',
  keys: 'IO',
  controls: { w: range(90, 80, 110), reach: 62 },
  groups: { stems: 'I', round: 'O' },
  parts: ({ p, stem }) => ({
    post: (x = 0) => stem([x, 0], [x, 700], p.w, { top: { reach: p.reach, lip: 25, rise: 50 } }),
  }),
  policy: contracts({ classes: [['O', { counters: 1 }]], separated: true }),
  spacing: { mode: 'fit', minimum: 20 },
})
const draw = {
  stems: ({ G, post }) => G('I', post(80)),
  round: ({ G, C, O, p, lock }) => {
    G('O', C(O(0, 350, 300, 358), O(0, 350, 300 - p.w, 314)))
    lock('O')
  },
} satisfies Parameters<typeof design.render>[0]
const first = design.render(draw, { w: 93 })
const report = first.review()
const ok: boolean = report.ok
const summary: string = briefFindings(report)
const s = createSpacer()(first.font, { mode: 'guard' })
const k: number = s.explain('I', 'O').kern
const held = createSpacer()(first.font, { mode: 'preserve' })
const count: number = held.report.changed
evaluate(design, draw, [{}, { reach: 50 }], { verify: (edition) => edition.review().ok })
const loop = route([0, 0], { stem: [[0, 500]], turn: [H(166, 334)] })
const open = loop.replace({ turn: [[150, 380, 166, 334, 166, 334]] }).open()
const arc = D([0, 0], ...sweep([0, 0, 'N'], [300, 300, 'E']), [300, 0])
const end = part({ reach: 53, lip: 23, rise: 55 }, (p) => p)
const outline = stem([40, 0], [63, 700], 100, { top: end({ lip: 21 }) })
const f = family('Demo', {}).glyph('I', () => glyph(442, outline))
const moduleA: Module = ({ G }) => G('i', arc)
const wrong = () => {
  // @ts-expect-error unknown control
  design.render(draw, { weight: 80 })
  // @ts-expect-error region name must match
  loop.part('other')
  // @ts-expect-error unsupported direction
  sweep([0, 0, 'east'], [80, 80, 'S'])
  // @ts-expect-error named parts use known arguments
  end({ reaach: 80 })
}
