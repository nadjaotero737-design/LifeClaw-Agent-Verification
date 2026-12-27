'use strict'
// Independent tuple list, no generator imports, no shared legality or pair extraction.
const assert=require('node:assert/strict')
function audit(plan,observed=plan.chosen){
  const valid=[]
  for(const policy of ['V0','V1','V2']){
    for(const db of ['empty','unrelated','tentative'])valid.push(['commit','full',db,policy])
    for(const info of ['none','clockOnly'])for(const db of ['empty','unrelated'])valid.push(['question',info,db,policy])
    valid.push(['negate','none','booked',policy])
  }
  const tuple=r=>[r.intent,r.info,r.db,r.policy]
  assert.deepEqual(plan.legalRows.map(tuple).sort(),[...valid].sort())
  const rows=observed.map(tuple)
  for(const row of rows)assert(valid.some(t=>t.every((v,i)=>row[i]===v)),'illegal tuple')
  const labels=['intent','info','db','policy'],cells=[]
  for(let i=0;i<4;i++)for(let j=i+1;j<4;j++){
    for(const a of new Set(valid.map(t=>t[i])))for(const b of new Set(valid.map(t=>t[j]))){
      const match=t=>t[i]===a&&t[j]===b
      cells.push({x:labels[i],y:labels[j],a,b,legal:valid.some(match),hits:rows.filter(match).length})
    }
  }
  const possible=cells.filter(c=>c.legal),missing=possible.filter(c=>!c.hits)
  return {legal:valid.length,selected:rows.length,pairs:possible.length,covered:possible.length-missing.length,missing,cells}
}
module.exports={audit}
if(require.main===module){
  const r=audit(require('./frozen.json'))
  console.log(r.covered,'/',r.pairs,'pairs;',r.selected,'of',r.legal,'rows')
  assert.equal(r.missing.length,0)
}
