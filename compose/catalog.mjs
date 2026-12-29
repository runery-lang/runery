// Preserve direct references separately from the first author of the ink.
import { box, designBox, move, isPiece } from './notation.mjs'

function closure(keys, next) {
  const seen = new Set(keys)
  for (const key of seen) for (const k of next(key) ?? []) seen.add(k)
  for (const key of keys) seen.delete(key)
  return [...seen]
}
export function graph(deps) {
  const inputs = (key) => closure([key], (k) => deps.get(k)?.values())
  function reverseIndex() {
    const reverse = new Map()
    const register = (ref, key) => {
      if (!reverse.has(ref)) reverse.set(ref, new Set())
      reverse.get(ref).add(key)
    }
    for (const [key, refs] of deps)
      for (const [ref, k] of refs) {
        register(k, key)
        if (ref !== k) register(ref, key)
        else register(k + '.*', key)
      }
    // A read of an entire drawing may use any part. Later hops are conservative.
    return (keys) =>
      closure([...keys], (k) => {
        if (deps.has(k)) return reverse.get(k)
        const dot = k.lastIndexOf('.')
        return dot < 0
          ? reverse.get(k)
          : [...(reverse.get(k) ?? []), ...(reverse.get(k.slice(0, dot) + '.*') ?? [])]
      })
  }
  const users = (keys) => reverseIndex()(keys)
  return { inputs, users, reverseIndex, reads: (key) => [...(deps.get(key)?.keys() ?? [])] }
}

// Normalize the drawing, including pen settings and polarity, around its first
// point. Never infer equivalence from a bounding box or a rendered thumbnail.
function signature(q) {
  const [x, y] = q.path ? q.path.contours[0].edges[0][0] : q.k[0]
  const relative = move(q, [1, 0, 0, 1, -x, -y])
  const { k, path, s, e, w, t, loop, fill, cut, soft, plain } = relative
  return [
    JSON.stringify(
      [
        path
          ? path.contours.map((c) => c.edges)
          : k.map(([a, b, h, o]) => [a, b, h, o.d, o.b, o.l, o.r, o.join]),
        s,
        e,
        w,
        t,
        q.oval,
        !!loop,
        !!fill,
        !!cut,
        soft,
        !!plain,
      ],
      (_, v) => (typeof v === 'number' ? +v.toFixed(7) : v),
    ),
    x,
    y,
  ]
}
function duplicates(entries, network) {
  const known = new Map(),
    found = []
  for (const { key, id, item } of entries) {
    const [sig, x, y] = signature(item)
    const old = known.get(sig)
    if (old && !network.inputs(old.key).includes(key)) {
      const dx = +(x - old.x).toFixed(7),
        dy = +(y - old.y).toFixed(7)
      found.push({ part: id, source: old.id, transform: old.op, offset: [dx, dy] })
      continue
    }
    for (const [op, sx, sy] of [
      ['', 1, 1],
      ['fx', -1, 1],
      ['fy', 1, -1],
      ['rot', -1, -1],
    ]) {
      const [a, b, c, d] = box([item])
      // Match the notation's mirror pivot (path knots for path shapes).
      const [sig, x, y] = signature(
        op ? move(item, [sx, 0, 0, sy, sx < 0 ? a + c : 0, sy < 0 ? b + d : 0]) : item,
      )
      if (!known.has(sig)) known.set(sig, { key, id, op, x, y })
    }
  }
  return found
}
export function catalog(F, resolve, network, style) {
  const keys = [...new Set([...F.source.keys()].map((k) => k.replace(/(.)\/[A-Za-z]\w*$/su, '$1')))]
  const plans = new Map(),
    errors = []
  for (const key of keys) {
    if (!F.source.has(key) && !(style && F.source.has(key + '/' + style))) continue
    try {
      plans.set(key, resolve(key))
    } catch (e) {
      errors.push(key + ': ' + e.message)
    }
  }
  const entries = [],
    drawings = [],
    users = network.reverseIndex()
  for (const [key, plan] of plans) {
    const names = new Map()
    for (const q of plan.items) names.set(q.name, (names.get(q.name) ?? 0) + 1)
    const parts = plan.items.map((q) => {
      const id = key + '.' + q.name
      if (q.from === id && names.get(q.name) === 1) entries.push({ key, id, item: q })
      const bounds = designBox([q])
      return {
        id,
        users: users([id]),
        name: q.name,
        from: q.from,
        kind: q.path ? 'path' : q.fill ? 'fill' : q.loop ? 'loop' : 'stroke',
        cut: !!q.cut,
        bounds,
        width: bounds[2] - bounds[0],
        height: bounds[3] - bounds[1],
        points: q.k.map(([x, y, w, o]) => ({ x, y, weight: w ?? q.t, heading: o?.d, name: o?.name }))
          .concat(Object.entries(q.landmarks??{}).map(([name,[x,y]])=>({name,x,y}))),
        scale: q.w ?? 1,
      }
    })
    drawings.push({
      key,
      piece: isPiece(key),
      reads: network.reads(key),
      inputs: network.inputs(key),
      users: users([key]),
      parts,
    })
  }
  return { drawings, duplicates: duplicates(entries, network), errors }
}
