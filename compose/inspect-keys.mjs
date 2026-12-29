import { designFindings } from './design-review.mjs'
import { inspect, pairConnection } from '../dist/index.js'
import { applyIntents } from '../dist/review.js'
import { ops } from '../scripts/runtime.mjs'
import { strays, strayDetail, pinches, pinchDetail } from './weld.mjs'
import { finding } from '../dist/metrics.js'

/** Every single-letter check, on just these letters. */
export function inspectKeys(L, keys, { anatomy = true } = {}) {
  const findings = keys.flatMap((key) => {
    const g = L.font.get(key),
      loose = strays(g).map(({ at, size, contour }) =>
        Object.assign(finding('stray_piece', at, contour, strayDetail, { actual: size, min: 12 }), { key }),
      ),
      pinched = pinches(g).map(({ at, contour }) =>
        Object.assign(finding('pinched_point', at, contour, pinchDetail, { actual: 0, min: 1 }), { key }),
      )
    const counters=L.counters?.(key,g)
    const issues=[...(counters?.expected===undefined?[]:counters.findings),...(L.motifIssues?.(key,g)??[])].map(q=>({...q,key,contour:0,severity:'error'}))
    return [...issues,...(L.brushIssues?.(key,g)??[]),...inspect(key, g, { ops }).findings.map((h) => ({ ...h, key })), ...loose, ...pinched]
  })
  if (anatomy) findings.push(...designFindings(L, keys, findings))
  return applyIntents(findings, L.policy.intended ?? [], L.keys).filter((h) => h.rule !== 'unused_intent')
}

// A connector is shared by all its neighbors. Report the failed contract
// once per rule with the affected pairs, including on a partial redraw.
export function inspectConnections(d,keys) {
  if (!d.joins?.size || !d.policy.connections) return []
  const changed=new Set(keys), findings=[]
  for (const {left,right,geometry} of d.policy.connections()){
    const receivers=[...right]
    for (const a of left) for(const b of receivers){
      if (!changed.has(a) && !changed.has(b)) continue
      for (const hit of pairConnection(d.font,a,b,ops,geometry).findings)
        findings.push({...hit,key:a+b,left:a,right:b,scope:'connector'})
    }
  }
  return findings
}
