import { fields } from './validation.js'
import type { SpacingPolicy } from './spacing.js'
import { Shape, finite, type Bounds, type Anchors, type Point } from './geometry.js'

export interface Control {
  readonly value: number
  readonly min: number
  readonly max: number
  readonly step: number
}
export function range(value: number, min: number, max: number, step = 1): Control {
  if (!(finite(min) <= finite(value) && value <= finite(max) && finite(step) > 0))
    throw Error('Use range(default, min, max, positiveStep) with min ≤ default ≤ max')
  return Object.freeze({ value, min, max, step })
}

export class Glyph {
  readonly advance: number
  readonly layers: readonly Shape[]
  #bounds?: Bounds
  readonly anchors: Anchors
  constructor(advance: number, layers: readonly Shape[], anchors: Anchors = {}) {
    if (finite(advance, 'advance') < 0) throw Error('Expected a nonnegative advance')
    this.advance = advance
    for (const layer of layers) {
      if (!(layer instanceof Shape))
        throw Error('Pass shapes to glyph(advance, ...layers). End each pen with .close()')
      if (layer.contours.some((c) => !c.closed))
        throw Error('Open contour in glyph. Append it to a pen and close the outline first')
    }
    this.anchors = Object.freeze(
      Object.fromEntries(
        Object.entries(anchors).map(([k, [x, y]]) => [k, Object.freeze([finite(x), finite(y)] as const)]),
      ),
    )
    this.layers = Object.freeze([...layers])
    Object.freeze(this)
  }
  anchor(name: string, x: number, y: number) {
    if (!name) throw Error('Name your anchor')
    return new Glyph(
      this.advance,
      this.layers,
      Object.freeze({ ...this.anchors, [name]: Object.freeze([finite(x), finite(y)] as const) }),
    )
  }
  get(name: string): Point {
    if (!Object.hasOwn(this.anchors, name))
      throw Error('Unknown glyph anchor "' + name + '". Available: ' + Object.keys(this.anchors).join(', '))
    return this.anchors[name]
  }
  get bounds(): Bounds | undefined {
    if (!this.layers.length) return undefined
    if (this.#bounds) return this.#bounds
    const all = this.layers.map((s) => s.bounds)
    return (this.#bounds ??= Object.freeze({
      left: Math.min(...all.map((b) => b.left)),
      right: Math.max(...all.map((b) => b.right)),
      top: Math.max(...all.map((b) => b.top)),
      bottom: Math.min(...all.map((b) => b.bottom)),
    }))
  }
}
/** Layers are additive. Use outer.compound(inner.reverse()) for a counter. */
export const glyph = (advance: number, ...layers: Shape[]) => new Glyph(advance, layers)

export type Ink = Shape | readonly Shape[]
export type Letter<S extends Schema> = (
  key: string,
  recipe: (p: Values<S>) => Ink | Glyph,
  bearings?: Bearings | ((p: Values<S>) => Bearings),
) => void
/** Use a number or a pair for page bounds. The object measures along a slanted writing axis.
 * Slant is horizontal travel per unit of rise, positive to the right. */
export type Bearings =
  | number
  | readonly [left: number, right: number]
  | Readonly<{ left: number; right: number; slant: number }>

function bearingFrame(bearings: Bearings): [left: number, right: number, slant: number] {
  if (typeof bearings === 'number') return [bearings, bearings, 0]
  if (Array.isArray(bearings)) {
    if (bearings.length !== 2) throw Error('Use [left, right] or { left, right, slant } for bearings')
    return [bearings[0], bearings[1], 0]
  }
  fields(bearings, ['left', 'right', 'slant'], 'bearings')
  if (!('slant' in bearings)) throw Error('Specify slant or use [left, right] for page bounds')
  const { left, right, slant } = bearings
  if (!Number.isFinite(slant) || Math.abs(slant) > 1)
    throw Error('Use a slant between -1 and 1, in horizontal units per vertical unit')
  return [left, right, slant]
}

/** Translate ink to the requested left bearing and round the advance to a whole unit.
 * For already slanted ink, { left, right, slant } measures x − slant × y.
 * Use glyph() for exact metrics or blank glyphs. */
export function withBearings(ink: Ink, bearings: Bearings = 24) {
  return placeInk(ink, bearings).glyph
}

/** @internal Shared by family.letter and the grouped drawing adapter. */
export function placeInk(ink: Ink, bearings: Bearings, scale = 1, tracking = 0) {
  const layers = ink instanceof Shape ? [ink] : ink
  if (!Array.isArray(layers) || !layers.length || layers.some((s) => !(s instanceof Shape)))
    throw Error('Expected a shape or nonempty array of closed outline layers. For a blank use glyph(advance)')
  const [left, right, slant] = bearingFrame(bearings)
  finite(left, 'left bearing')
  finite(right, 'right bearing')
  if (!(finite(scale, 'width scale') > 0)) throw Error('Expected positive width')
  finite(tracking, 'tracking')
  // Extrema can move inside a cubic after projection. Measure the curves in
  // the writing frame but place the original layers and their anchors.
  const measured = slant ? layers.map((s) => s.transform([1, 0, -slant, 1, 0, 0])) : layers
  const a = Math.min(...measured.map((s) => s.bounds.left))
  const b = Math.max(...measured.map((s) => s.bounds.right))
  const shift = left - a
  return {
    shift,
    scale,
    glyph: glyph(
      Math.round((b - a + left + right) * scale + tracking),
      ...layers.map((s) => {
        const placed = shift ? s.translate(shift, 0) : s
        return scale === 1 ? placed : placed.scale(scale, 1)
      }),
    ),
  }
}

export type Schema = Record<string, Control | number>
export type Values<S extends Schema> = { readonly [K in keyof S]: number }
export type Patch<S extends Schema> = Partial<Values<S>>
export type FairSettings = Readonly<{ kind: 'fair'; limit: number; budget: number }>
export type Preset<S extends Schema> = {
  format: 'counterform/1'
  family: string
  values: Values<S>
  finish?: FairSettings
}
export type GlyphFinisher<S extends Schema> = ((key: string, g: Glyph, p: Values<S>) => Glyph) & {
  settings?: FairSettings
}
export type PartValue = Shape | Glyph | number
export type PartArguments = Record<string, number | string | boolean>
export type PartRecipe<S extends Schema, A extends PartArguments, T extends PartValue> = (
  p: Values<S>,
  args: Readonly<A>,
) => T
export type PartParameters<A extends PartArguments> = {} extends A ? [args?: A] : [args: A]
export interface BindingOptions {
  /** The default passes bindings to nested part calls. 'self' changes only direct reads. */
  scope?: 'tree' | 'self'
}
export interface BoundPart<S extends Schema, A extends unknown[], T extends PartValue> {
  (...args: A): T
  /** Override a local control without changing the family. Inner bindings win. */
  with(patch: Patch<S>, options?: BindingOptions): BoundPart<S, A, T>
}
export type Part<S extends Schema, A extends PartArguments, T extends PartValue> = BoundPart<
  S,
  PartParameters<A>,
  T
> & {
  replace(fn: PartRecipe<S, A, T>): void
}
export type DefaultPart<S extends Schema, A extends PartArguments, T extends PartValue> = BoundPart<
  S,
  [args?: Partial<A>],
  T
> & {
  replace(fn: PartRecipe<S, A, T>): void
}
export type PartBindings = Readonly<Record<string, number>>
const empty: PartBindings = Object.freeze(Object.create(null))
const merge = (base: PartBindings, patch: PartBindings) =>
  patch === empty ? base : base === empty ? patch : (record({ ...base, ...patch }) as PartBindings)

/** The declaration site, when a runtime provides source locations. Never part of the cache key. */
export type SourceLocation = { file: string; line: number; column: number }
export type TraceNode = {
  kind: 'glyph' | 'part' | 'param'
  name: string
  label: string
  reads: number[]
  source?: SourceLocation
  owner?: string
  args?: Readonly<PartArguments>
  bindings?: PartBindings
  value?: number
}
export type Trace = { glyph: string; nodes: TraceNode[] }
function declaration(skip: Function) {
  const capture = (Error as ErrorConstructor & { captureStackTrace?: (holder: object, skip: Function) => void })
    .captureStackTrace
  if (!capture) return
  const site: { stack?: string } = {}
  capture(site, skip)
  return () => {
    if (typeof site.stack !== 'string') return
    const line = site.stack.split('\n')[1]?.trim()
    const found = line?.match(/(?:^at |\()((?:file:\/\/|https?:\/\/|\/|[A-Za-z]:[\\/]).+):(\d+):(\d+)\)?$/)
    if (found) return { file: found[1], line: Number(found[2]), column: Number(found[3]) }
  }
}
type Node = {
  kind: 'glyph' | 'part' | 'param'
  name: string
  label: string
  value?: PartValue
  deps: Set<Node>
  users: Set<Node>
  busy: boolean
  key?: string
  childScope?: PartBindings
  bindings?: PartBindings
  args?: Readonly<PartArguments>
  source?: ReturnType<typeof declaration>
}
function node(kind: Node['kind'], name: string, label = name): Node {
  return { kind, name, label, deps: new Set(), users: new Set(), busy: false }
}
function record(args: PartArguments) {
  if (!args || ![null, Object.prototype].includes(Object.getPrototypeOf(args)))
    throw Error('Pass a plain object of scalar part arguments')
  const result: PartArguments = Object.create(null)
  for (const k of Object.keys(args).sort()) {
    const v = args[k]
    if (typeof v === 'number') finite(v, 'part argument ' + k)
    else if (typeof v !== 'string' && typeof v !== 'boolean')
      throw Error('Use a number, string or boolean for part argument ' + k)
    result[k] = Object.is(v, -0) ? 0 : v
  }
  return Object.freeze(result)
}
function named(key: string, kind: string) {
  if (typeof key !== 'string' || !key.length) throw Error('Expected a nonempty ' + kind + ' name')
}
function listed(keys: Iterable<string>) {
  return Array.from(keys).slice(0, 40).join(', ') || '(none)'
}
export type Explanation = { glyph: string; controls: string[]; instances: string[]; dependsOn: string[] }
export type Stats = { glyphs: number; parts: number; hits: number; instances: number }
export type FamilyBuild<S extends Schema> = { preset: Preset<S>; glyphs: Record<string, Glyph>; stats: Stats }
// Recipes run synchronously. Reading a different live family would bypass invalidation.
let evaluating: object | undefined
export class Family<S extends Schema> {
  readonly name: string
  readonly controls: Readonly<{ [K in keyof S]: Control }>
  #params = new Map<string, Node>()
  #glyphs = new Map<string, { n: Node; fn: (p: Values<S>) => Glyph }>()
  #owners = new Map<string, string>()
  #groups = new Set<string>()
  #parts = new Map<string, Map<string, Node>>()
  #finish?: GlyphFinisher<S>
  #policy?: SpacingPolicy
  #kern = new Map<string, number>()
  #stack: Node[] = []
  #stats = { glyphs: 0, parts: 0, hits: 0 }
  #view: Values<S>
  constructor(name: string, schema: S) {
    named(name, 'family')
    this.name = name
    const specs = Object.entries(schema).map(([k, s]) => {
      named(k, 'parameter')
      const control =
        typeof s === 'number'
          ? range(s, -Number.MAX_VALUE, Number.MAX_VALUE)
          : range(s.value, s.min, s.max, s.step)
      const n = node('param', k)
      n.value = control.value
      this.#params.set(k, n)
      return [k, control] as const
    })
    this.controls = Object.freeze(Object.fromEntries(specs)) as Family<S>['controls']
    this.#view = this.#makeView({})
  }
  #makeView(patch: Record<string, number>): Values<S> {
    const view = Object.create(null)
    for (const [key, n] of this.#params) {
      Object.defineProperty(view, key, {
        enumerable: true,
        get: () => {
          if (Object.hasOwn(patch, key)) return patch[key]
          this.#link(n)
          return n.value
        },
      })
    }
    return new Proxy(Object.freeze(view), {
      get: (obj, key) => {
        if (typeof key === 'string' && !Object.hasOwn(obj, key)) throw Error(this.#unknown(key))
        return obj[key]
      },
    })
  }
  #unknown(k: string) {
    return 'Unknown parameter "' + k + '". Available: ' + listed(this.#params.keys())
  }
  #outside() {
    if (evaluating)
      throw Error('Recipes must be pure. Read parameters from p and edit the family outside the recipe')
  }
  #link(child: Node) {
    const parent = this.#stack.at(-1)
    if (parent) {
      child.users.add(parent)
      parent.deps.add(child)
    }
  }
  #evaluate<T extends PartValue>(n: Node, fn: () => T): T {
    if (evaluating && evaluating !== this)
      throw Error(
        'A recipe read another live family. Rebind its part factory to this family or capture an immutable shape first.',
      )
    if (n.busy) throw Error('Dependency cycle: ' + [...this.#stack, n].map((v) => v.label).join(' → '))
    if (this.#stack.length >= 100) throw Error('Part nesting exceeds 100. Check for recursion')
    if (n.value !== undefined) {
      this.#link(n)
      this.#stats.hits++
      return n.value as T
    }
    this.#detach(n)
    const previous = evaluating
    evaluating = this
    n.busy = true
    this.#stack.push(n)
    let value: T
    try {
      value = fn()
      if (n.kind === 'glyph' && !(value instanceof Glyph)) throw Error('Return glyph(advance, ...shapes)')
      if (typeof value === 'number') finite(value, 'derived value')
      else if (!(value instanceof Shape || value instanceof Glyph))
        throw Error('A part must return a Shape, Glyph or number')
    } catch (e) {
      this.#detach(n)
      throw Error(n.label + ' → ' + (e instanceof Error ? e.message : String(e)), { cause: e })
    } finally {
      this.#stack.pop()
      n.busy = false
      evaluating = previous
    }
    n.value = value
    this.#stats[n.kind === 'glyph' ? 'glyphs' : 'parts']++
    this.#link(n)
    return value
  }
  #detach(n: Node) {
    for (const child of n.deps) child.users.delete(n)
    n.deps.clear()
  }
  #invalidate(n: Node) {
    if (n.value === undefined) return
    n.value = undefined
    for (const user of n.users) this.#invalidate(user)
  }
  /** Bind a pure function to this family. Identical scalar arguments share one cached result. */
  part<A extends PartArguments, T extends PartValue>(
    name: string,
    defaults: A,
    recipe: PartRecipe<S, A, T>,
  ): DefaultPart<S, A, T>
  part<A extends PartArguments = {}, T extends PartValue = PartValue>(
    name: string,
    recipe: PartRecipe<S, A, T>,
  ): Part<S, A, T>
  part<A extends PartArguments, T extends PartValue>(
    name: string,
    initial: A | PartRecipe<S, A, T>,
    builder?: PartRecipe<S, A, T>,
  ) {
    let recipe = typeof initial === 'function' ? initial : builder!
    const defaults = typeof initial === 'function' ? null : record(initial)
    if (typeof recipe !== 'function') throw Error('Supply a part recipe')
    this.#outside()
    named(name, 'part')
    if (this.#parts.has(name)) throw Error('Duplicate part ' + name + '. Use its .replace() to revise it')
    const entries = new Map<string, Node>()
    this.#parts.set(name, entries)
    let source = declaration(this.part)
    const make = (tree: PartBindings, self: PartBindings): BoundPart<S, PartParameters<A>, T> => {
      const call = (...args: PartParameters<A>) => {
        if (args.length > 1 || args[0] === null) throw Error(name + ' accepts one argument object')
        let props = record(args[0] ?? {}) as A
        if (defaults) {
          for (const [k, v] of Object.entries(props)) {
            if (!Object.hasOwn(defaults, k))
              throw Error(name + ' has no argument ' + k + '. Available: ' + listed(Object.keys(defaults)))
            if (typeof v !== typeof defaults[k])
              throw Error(name + '.' + k + ' expects a ' + typeof defaults[k])
          }
          props = record({ ...defaults, ...props }) as A
        }
        // Glyph recipes start their own scope. A pinned part cannot change a
        // canonical glyph via get(), or leak a binding to a sibling call.
        const inherited = this.#stack.at(-1)?.childScope ?? empty
        const childScope = merge(inherited, tree)
        const patch = merge(childScope, self)
        const key = JSON.stringify([props, patch, childScope])
        let n = entries.get(key)
        if (!n) {
          const label =
            name +
            (Object.keys(props).length ? JSON.stringify(props) : '') +
            (Object.keys(patch).length ? ' with ' + JSON.stringify(patch) : '')
          n = node('part', name, label)
          n.key = key
          n.args = props
          n.bindings = patch
          n.childScope = childScope
          n.source = source
          entries.set(key, n)
        }
        return this.#evaluate(n, () => recipe(patch === empty ? this.#view : this.#makeView(patch), props))
      }
      return Object.assign(call, {
        with: (patch: Patch<S>, options: BindingOptions = {}) => {
          fields(options, ['scope'], 'binding option')
          const { scope = 'tree' } = options
          if (scope !== 'tree' && scope !== 'self') throw Error('Choose tree or self for the part scope')
          const pins = record(patch as PartArguments) as PartBindings
          this.#validate(pins as Patch<S>)
          if (scope === 'self') return make(tree, merge(self, pins))
          const rest = Object.fromEntries(Object.entries(self).filter(([k]) => !Object.hasOwn(pins, k)))
          return make(merge(tree, pins), Object.keys(rest).length ? rest : empty)
        },
      })
    }
    const replace = (fn: PartRecipe<S, A, T>) => {
      this.#outside()
      if (typeof fn !== 'function') throw Error('Supply a part recipe')
      source = declaration(replace)
      recipe = fn
      for (const n of entries.values()) {
        n.source = source
        this.#invalidate(n)
      }
    }
    return Object.assign(make(empty, empty), { replace })
  }
  #register(key: string, fn: (p: Values<S>) => Glyph, source: ReturnType<typeof declaration>) {
    this.#outside()
    named(key, 'glyph')
    if (typeof fn !== 'function') throw Error('Supply a glyph recipe for ' + key)
    if (this.#glyphs.has(key)) throw Error('Duplicate glyph ' + key + '. Use .redraw() to replace it')
    this.#glyphs.set(key, { n: { ...node('glyph', key), source }, fn })
    return this
  }
  #drawing(
    key: string,
    recipe: (p: Values<S>) => Ink | Glyph,
    bearings?: Bearings | ((p: Values<S>) => Bearings),
  ) {
    if (typeof recipe !== 'function') throw Error('Supply a letter recipe for ' + key)
    return (p: Values<S>) => {
      const result = recipe(p)
      if (result instanceof Glyph) {
        if (bearings !== undefined) throw Error('A Glyph already specifies its metrics')
        return result
      }
      return withBearings(result, typeof bearings === 'function' ? bearings(p) : bearings)
    }
  }
  /** Declare a drawing with automatic sidebearings or return an explicit Glyph. */
  letter(
    key: string,
    recipe: (p: Values<S>) => Ink | Glyph,
    bearings?: Bearings | ((p: Values<S>) => Bearings),
  ) {
    return this.#register(key, this.#drawing(key, recipe, bearings), declaration(this.letter))
  }
  /** Register a whole module together, checking coverage before adding any recipes. */
  group(name: string, keys: Iterable<string>, draw: (letter: Letter<S>) => void) {
    this.#outside()
    named(name, 'group')
    if (this.#groups.has(name)) throw Error('Duplicate group ' + name)
    const expected = [...keys],
      pending = new Set(expected)
    if (!pending.size || pending.size !== expected.length)
      throw Error('Group ' + name + ' needs unique glyph names')
    for (const key of expected) {
      named(key, 'glyph')
      if (this.#glyphs.has(key))
        throw Error(
          'Duplicate glyph ' + key + ' already registered' + (this.owner(key) ? ' by ' + this.owner(key) : ''),
        )
    }
    const queued = new Map<string, { fn: (p: Values<S>) => Glyph; source: ReturnType<typeof declaration> }>()
    const letter: Letter<S> = (...args) => {
      const key = args[0]
      if (!pending.has(key))
        throw Error((queued.has(key) ? 'Duplicate glyph ' : 'Unexpected glyph ') + key + ' in ' + name)
      queued.set(key, { fn: this.#drawing(...args), source: declaration(letter) })
      pending.delete(key)
    }
    const result: unknown = draw(letter)
    if (result && typeof (result as Promise<unknown>).then === 'function')
      throw Error('Declare group ' + name + ' synchronously')
    if (pending.size) throw Error('Group ' + name + ' missing ' + listed(pending))
    if (this.#groups.has(name) || expected.some((key) => this.#glyphs.has(key)))
      throw Error('Group ' + name + ' was changed during registration. Declare its members through letter().')
    this.#groups.add(name)
    for (const key of expected) {
      const { fn, source } = queued.get(key)!
      this.#register(key, fn, source)
      this.#owners.set(key, name)
    }
    return this
  }
  /** The authoring group responsible for a glyph, if one was declared. */
  owner(key: string) {
    return this.#owners.get(key)
  }
  /** Register a glyph recipe with exact metrics. */
  glyph(key: string, fn: (p: Values<S>) => Glyph) {
    return this.#register(key, fn, declaration(this.glyph))
  }
  /** Replace a letter and its spacing while keeping its key and group. */
  redraw(
    key: string,
    recipe: (p: Values<S>) => Ink | Glyph,
    bearings?: Bearings | ((p: Values<S>) => Bearings),
  ) {
    this.#outside()
    const entry = this.#entry(key)
    entry.fn = this.#drawing(key, recipe, bearings)
    entry.n.source = declaration(this.redraw)
    this.#invalidate(entry.n)
    return this
  }
  #entry(key: string) {
    const entry = this.#glyphs.get(key)
    if (!entry) throw Error('Unknown glyph "' + key + '". Available: ' + listed(this.#glyphs.keys()))
    return entry
  }
  /** Optional final pass per drawing. Derived letters see the revised base. */
  finish(fn?: GlyphFinisher<S>) {
    this.#outside()
    this.#finish = fn
    for (const { n } of this.#glyphs.values()) this.#invalidate(n)
    return this
  }
  get keys() {
    return [...this.#glyphs.keys()]
  }
  get values(): Values<S> {
    this.#outside()
    return Object.freeze({ ...this.#view })
  }
  get(key: string): Glyph {
    const { n, fn } = this.#entry(key)
    return this.#evaluate(n, () => {
      const view = n.childScope ? this.#makeView(n.childScope) : this.#view
      const g = fn(view)
      if (!(g instanceof Glyph)) throw Error('Return glyph(advance, ...shapes)')
      return this.#finish ? this.#finish(key, g, view) : g
    })
  }
  /** Replace a glyph's local controls. An empty patch rejoins the family. */
  bindGlyph(key: string, patch: Patch<S>) {
    this.#outside()
    const { n } = this.#entry(key)
    this.#validate(patch)
    const bindings = record(patch as PartArguments) as PartBindings
    if (JSON.stringify(n.bindings ?? {}) !== JSON.stringify(bindings)) {
      n.bindings = n.childScope = Object.keys(bindings).length ? bindings : undefined
      this.#invalidate(n)
    }
    return this
  }
  #validate(patch: Patch<S>) {
    if (
      patch === null ||
      typeof patch !== 'object' ||
      ![null, Object.prototype].includes(Object.getPrototypeOf(patch))
    )
      throw Error('Use a parameter object')
    for (const [k, v] of Object.entries(patch)) {
      if (!this.#params.has(k)) throw Error(this.#unknown(k))
      const c = this.controls[k]
      const x = finite(v as number, k)
      if (x < c.min || x > c.max) throw Error(k + ' must be in [' + c.min + ', ' + c.max + '], got ' + x)
    }
  }
  /** All bounds are checked before invalidating anything. Rebuild on demand. */
  set(patch: Patch<S>) {
    this.#outside()
    this.#validate(patch)
    const update = { ...patch }
    this.#validate(update)
    for (const [k, value] of Object.entries(update)) {
      const n = this.#params.get(k)!
      if (n.value !== value) {
        for (const user of n.users) this.#invalidate(user)
        n.value = value as number
      }
    }
    return this
  }
  preset(): Preset<S> {
    const finish = this.#finish?.settings
    return { format: 'counterform/1', family: this.name, values: this.values, ...(finish ? { finish } : {}) }
  }
  load(preset: Preset<S>) {
    if (
      preset?.format !== 'counterform/1' ||
      preset.family !== this.name ||
      !preset.values ||
      Object.keys(preset.values).length !== this.#params.size
    )
      throw Error('Expected a complete counterform/1 preset for ' + this.name)
    if (preset.finish !== undefined) {
      const s = this.#finish?.settings,
        d = preset.finish
      if (!s || d?.kind !== 'fair' || s.limit !== d.limit || s.budget !== d.budget)
        throw Error(
          'This preset requires its saved handle pass. Use restore(font, preset, ops) or configure the matching fairing pass first.',
        )
    }
    return this.set(preset.values)
  }
  kern(left: string, right: string, amount: number) {
    this.#outside()
    this.#entry(left)
    this.#entry(right)
    this.#kern.set(JSON.stringify([left, right]), finite(amount, 'pair adjustment'))
    return this
  }
  spacing(policy?: SpacingPolicy) {
    this.#outside()
    this.#policy = policy
    return this
  }
  adjustment(left: string, right: string) {
    this.#outside()
    const authored = this.#kern.get(JSON.stringify([left, right])) ?? 0
    const limit = this.#policy?.(this.get(left), this.get(right), left, right)
    if (limit !== undefined && (!limit || !Number.isFinite(limit.required)))
      throw Error(
        'Spacing policy for ' + left + ' / ' + right + ' must return a finite required adjustment or undefined',
      )
    const amount = limit ? Math.max(authored, limit.required) : authored
    return { left, right, authored, amount, limit }
  }
  pair(left: string, right: string) {
    return this.adjustment(left, right).amount
  }
  get pairs(): [string, string, number][] {
    if (!this.#policy)
      return [...this.#kern].map(([k, v]) => {
        const [a, b] = JSON.parse(k)
        return [a, b, v]
      })
    const output: [string, string, number][] = []
    const keys = this.keys
    for (const a of keys)
      for (const b of keys) {
        const v = this.pair(a, b)
        if (v) output.push([a, b, v])
      }
    return output
  }
  /** Drop specializations with no callers. Do this after a run of edits. */
  prune() {
    this.#outside()
    const unused: Node[] = []
    for (const entries of this.#parts.values())
      for (const n of entries.values()) if (!n.users.size) unused.push(n)
    let count = 0
    while (unused.length) {
      const n = unused.pop()!
      if (!this.#parts.get(n.name)!.delete(n.key!)) continue
      for (const child of n.deps) {
        child.users.delete(n)
        if (child.kind === 'part' && !child.users.size) unused.push(child)
      }
      count++
    }
    return count
  }
  get stats(): Stats {
    let instances = 0
    for (const map of this.#parts.values()) instances += map.size
    return { ...this.#stats, instances }
  }
  resetStats() {
    this.#outside()
    this.#stats = { glyphs: 0, parts: 0, hits: 0 }
  }
  build(keys: Iterable<string> = this.keys): FamilyBuild<S> {
    this.#outside()
    this.resetStats()
    const glyphs = Object.fromEntries(Array.from(keys, (k) => [k, this.get(k)]))
    this.prune()
    return { preset: this.preset(), glyphs, stats: this.stats }
  }
  /** Validate the whole family, restoring parameter values if a recipe fails. */
  edit(patch: Patch<S>): FamilyBuild<S> {
    const before = this.values
    this.set(patch)
    try {
      return this.build()
    } catch (e) {
      this.set(before)
      this.prune()
      throw e
    }
  }
  /** A JSON-friendly dependency graph, rooted at nodes[0]. Reads are indices into nodes. */
  trace(key: string): Trace {
    this.#outside()
    this.get(key)
    const indices = new Map<Node, number>()
    const nodes: TraceNode[] = []
    const visit = (n: Node): number => {
      const known = indices.get(n)
      if (known !== undefined) return known
      const id = nodes.length
      indices.set(n, id)
      const { kind, name, label, args, bindings } = n
      const item: TraceNode = { kind, name, label, reads: [] }
      const site = n.source?.()
      if (site) item.source = site
      if (kind === 'glyph' && this.#owners.has(name)) item.owner = this.#owners.get(name)
      if (args) item.args = args
      if (bindings && Object.keys(bindings).length) item.bindings = bindings
      if (typeof n.value === 'number') item.value = n.value
      nodes.push(item)
      item.reads = Array.from(n.deps, visit)
      return id
    }
    visit(this.#entry(key).n)
    return { glyph: key, nodes }
  }
  explain(key: string): Explanation {
    this.#outside()
    this.get(key)
    const seen = new Set<Node>()
    function visit(n: Node) {
      for (const d of n.deps)
        if (!seen.has(d)) {
          seen.add(d)
          visit(d)
        }
    }
    visit(this.#entry(key).n)
    const labels = (kind: Node['kind']) =>
      Array.from(seen)
        .filter((n) => n.kind === kind)
        .map((n) => n.label)
        .sort()
    return { glyph: key, controls: labels('param'), instances: labels('part'), dependsOn: labels('glyph') }
  }
  /** Exact active users after evaluating any pending edits, including nested glyphs. */
  users(name: string, kind?: 'control' | 'part') {
    this.#outside()
    if (kind !== undefined && kind !== 'part' && kind !== 'control')
      throw Error('Choose control or part for the dependency kind')
    const byControl = kind === 'control' || (kind === undefined && this.#params.has(name))
    if (!(byControl ? this.#params : this.#parts).has(name))
      throw Error('Unknown ' + (kind ?? 'control or part') + ' ' + name)
    for (const k of this.keys) this.get(k)
    const seen = new Set<Node>()
    function visit(n: Node) {
      if (!seen.has(n)) {
        seen.add(n)
        for (const u of n.users) visit(u)
      }
    }
    if (byControl) visit(this.#params.get(name)!)
    else for (const n of this.#parts.get(name)!.values()) visit(n)
    return this.keys.filter((k) => seen.has(this.#entry(k).n))
  }
}
/** Create an independent editable family. Supply controls for a parametric design. */
export function family(name: string): Family<{}>
export function family<S extends Schema>(name: string, controls: S): Family<S>
export function family(name: string, controls: Schema = {}) {
  return new Family(name, controls)
}
