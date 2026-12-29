import { path, rect, ribbon, type Shape } from 'runery-lang'
import { pens, weld, type Tools } from 'runery-lang/compose'

const arch = path(40, 80).cubic(900, 780, -450, 780, 420, 80).open()
const single: Shape = weld(ribbon(arch, 44))
const multiple: Shape = pens.weld(single, rect(120, 0, 64, 420))
const draw = ({ G, weld }: Tools) => G('a', weld(multiple, single))

// @ts-expect-error At least one shape is required.
weld()
// @ts-expect-error Use separate Shape arguments.
weld([single, multiple])
// @ts-expect-error The displacement bound is fixed.
weld(single, { tolerance: 2 })
