import { foundationNames } from './foundation-names.mjs'
// Reuse one spacing cache across edits. The history stores plain recipes only.
import { reviseExpression } from './part-options.mjs'
import { recipe, renderRecipe, registry, varyRecipe } from './foundation.mjs'
import { createLetterSession } from './letters.mjs'

export function createFoundationSession(input) {
  let active = recipe(input)
  const back = [],
    forward = [],
    locks = new Set(),
    draw = createLetterSession()
  function move(from, to) {
    if (!from.length) return false
    to.push(active)
    active = from.pop()
    return true
  }
  function change(next) {
    const checked = recipe(next)
    if (JSON.stringify(checked) === JSON.stringify(active)) return false
    back.push(active)
    if (back.length > 100) back.shift()
    forward.length = 0
    active = checked
    return true
  }
  return {
    snapshot: () => recipe(active),
    lock(key, locked = true) {
      if (!Object.hasOwn(registry[active.name], key)) throw Error('Unknown control ' + key)
      if (locked) locks.add(key)
      else locks.delete(key)
    },
    set(patch) {
      const values = { ...active.values, ...(patch.serif === 0 ? { cup: 0 } : {}), ...patch }
      for (const k of locks) if (values[k] !== active.values[k]) throw Error(k + ' is locked')
      return change({ ...active, values })
    },
    async vary(seed,mode='vary') {
      const start=active
      const chosen=await varyRecipe(start,{seed,mode,locks})
      if(active!==start)throw Error('The drawing changed during variation. Retry with the current recipe.')
      for(const k of locks)if(chosen.values[k]!==active.values[k])throw Error(k+' is locked')
      return change(chosen)
    },
    replace(key, expression) {
      const parts = { ...active.parts }
      if (expression === null) delete parts[key]
      else parts[key] = Object.hasOwn(parts,key) ? reviseExpression(parts[key],expression) : expression
      return change({ ...active, parts })
    },
    undo: () => move(back, forward),
    redo: () => move(forward, back),
    async render() {
      const current = recipe(active)
      const source = await renderRecipe(current)
      const drawing = draw(source, { name: foundationNames[current.name] })
      if (drawing.errors.length) throw Error(drawing.errors.join('\n'))
      return { recipe: current, source, drawing }
    },
  }
}
