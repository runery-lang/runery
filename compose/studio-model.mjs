// Shared by standalone studies, the local project server and the offline worker.
import { reviewer } from '../dist/index.js'
import { controlValues } from './foundation-controls.mjs'
import { validateFields } from './control-fields.mjs'

export const projectFormat = 'runery-studio/1'
const entries = Object.entries
const map = (object, fn) => Object.fromEntries(entries(object).map(([k, v]) => [k, fn(v, k)]))
const title = (key) => key.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, (c) => c.toUpperCase())

export function projectModel(kit, ops, drawing, buildDrawing) {
  const variable = !!kit.axes
  const initial = variable ? Object.fromEntries(kit.axes.map((a) => [a.tag, a.default])) : kit.font?.values
  const raw =
    drawing?.schema ??
    (variable
      ? Object.fromEntries(kit.axes.map((a) => [a.tag, { label: a.name, ...a, step: (a.max - a.min) / 200 }]))
      : map(kit.font.controls, (c, k) => ({ ...c, ...kit.parameters?.[k], default: initial[k] })))
  for (const k of Object.keys(kit.parameters ?? {}))
    if (!Object.hasOwn(raw, k)) throw Error('No drawing parameter named ' + k)
  const schema = validateFields(
    map(raw, (field, k) => ({ label: title(k), group: 'Design', step: 1, ...field })),
  )
  const defaults = controlValues('Studio', schema, {})
  let bound = new Set()
  function build(values, only) {
    if (drawing) return buildDrawing(values, only)
    if (variable)
      return {
        font: kit.draw(values),
        opentype: kit.opentype,
        policy: typeof kit.policy === 'function' ? kit.policy(values) : kit.policy,
      }
    kit.font.set(values)
    return kit
  }
  function design({ values = {}, pins = {} } = {}, only) {
    const current = controlValues('Studio', schema, values)
    const result = build(current, only)
    const { font } = result
    if (!pins || Array.isArray(pins) || typeof pins !== 'object') throw Error('Invalid glyph overrides')
    for (const k of bound) if (!Object.hasOwn(pins, k)) font.bindGlyph(k, {})
    bound = new Set()
    const variants = new Map()
    for (const [key, patch] of entries(pins)) {
      if (only && (!only.has(key) || !font.keys.includes(key))) continue
      if (!font.keys.includes(key)) throw Error('Unknown glyph ' + key)
      controlValues('Studio', schema, patch)
      if (!drawing && !variable) {
        font.bindGlyph(key, patch)
        bound.add(key)
      } else {
        const local = { ...current, ...patch }
        const id = JSON.stringify(local)
        if (!variants.has(id)) variants.set(id, build(local, only).font)
        const g = variants.get(id).get(key)
        font.redraw(key, () => g)
      }
    }
    return result
  }

  function outline(g) {
    return { d: g.layers.map((l) => l.d).join(' '), a: g.advance, bottom: g.bounds?.bottom }
  }
  function draft(state, word) {
    const keys = new Set(word)
    const { font } = design(state, keys)
    return Object.fromEntries(font.keys.filter((k) => keys.has(k)).map((k) => [k, outline(font.get(k))]))
  }

  function preview(state) {
    const result = design(state)
    const { font, policy } = result
    const findings = (result.review ? result.review() : reviewer({ ...policy, ops })(font)).findings.filter(
      (f) => f.severity !== 'note',
    )
    const glyphs = Object.fromEntries(
      font.keys.map((k) => {
        const g = font.get(k)
        const ink = outline(g)
        // Carry the last fitted bearings across frames while optical fitting is deferred.
        if (result.raw?.keys.includes(k) && k !== ' ' && !Object.hasOwn(state?.pins ?? {}, k)) {
          const raw = result.raw.get(k)
          ink.dx = g.bounds.left - raw.bounds.left
          ink.da = g.advance - raw.advance
        }
        return [k, ink]
      }),
    )
    const users = !drawing && !variable ? map(schema, (_, k) => font.users(k, 'control')) : undefined
    const source =
      drawing && !Object.keys(state?.pins ?? {}).length
        ? drawing.source({ ...defaults, ...state?.values })
        : undefined
    const height = (key) => (font.keys.includes(key) ? font.get(key).bounds?.top : undefined)
    return {
      name: font.name,
      glyphs,
      pairs: font.pairs.filter(([, , value]) => value),
      ...(result.joins?.size && {joins:[...result.joins],alternates:[...result.alternates]}),
      findings,
      users,
      word: kit.word,
      source,
      cap: state?.values?.capHeight ?? height('H') ?? height('I'),
      xHeight: state?.values?.xHeight ?? height('x'),
    }
  }
  return { schema, defaults, design, draft, preview, source: drawing?.source }
}
