'use strict'
// Retrospective filters on recorded root attributes. This never provisions alerts.
const a=require('node:assert/strict'),path=require('node:path')
function scoreSignals(rows,pick){
 const tests=[
  x=>x['lc.error_count']>0,
  x=>x['lc.guard_decision']==='would_hold',
  x=>x['lc.guard_decision']==='would_hold'&&x['lc.guard_reason']==='minute_mismatch',
  x=>x['lc.clock_agreement']==='disagree'
 ]
 if(pick===3&&!rows.every(t=>Object.hasOwn(t.attrs,'lc.clock_agreement')))return null
 const hits=[],misses=[],correct=[],other=[]
 for(const t of rows){
  const alert=tests[pick](t.attrs)
  if(t.wrong)(alert?hits:misses).push(t)
  else if(alert)(t.verified?correct:other).push(t)
 }
 return {hits,misses,correct,other}
}
function select(runs){
 const groups=['matched','blind','validation','clock'].map(type=>{
  const rows=[]
  for(const r of runs.filter(g=>g.type==='lc17_'+type)){
   for(const [i,t] of r.turns.entries()){
    const root=r.sdk[i].find(([h])=>h.type==='transaction')[1].contexts.trace
    const x=root.data
    a.equal(t.trace,root.trace_id)
    a.equal(x['lc.guard_mode'],['A','C'].includes(t.policy)?'observe':'enforce')
    if(x['lc.guard_mode']!=='observe')continue
    a.equal(t.events.filter(e=>e.status!=='ok').length,x['lc.error_count'])
    a.equal(x['lc.bad_write'],t.observation.wrong)
    a.equal(x['lc.business_success'],t.outcome.business_success)
    if(t.observation.wrong){
     a(t.outcome.receipt_valid&&t.outcome.receipt.applied)
     a.equal(x['lc.error_count'],0)
     a(t.outcome.after.some(e=>e.id===t.outcome.expected.id&&e.state==='confirmed'&&e.start!==t.outcome.expected.start))
    }
    const attrs=Object.fromEntries(['error_count','guard_decision','guard_reason','clock_agreement'].map(k=>'lc.'+k).filter(k=>Object.hasOwn(x,k)).map(k=>[k,x[k]]))
    rows.push({attrs,wrong:t.observation.wrong,verified:t.outcome.business_success,key:t.key,policy:t.policy,block:t.block,trace:t.trace})
   }
  }
  return {type,rows}
 })
 a.deepEqual(groups.map(g=>g.rows.length),[64,32,18,36])
 const results=groups.map(g=>[0,1,2,3].map(p=>{
  const s=scoreSignals(g.rows,p)
  return s&&[s.hits.length,s.misses.length,s.correct.length,s.other.length]
 }))
 a.deepEqual(results,[
  [[0,12,0,0],[12,0,7,0],[12,0,0,0],null],
  [[0,1,0,2],[1,0,4,8],[1,0,0,0],null],
  [[0,4,0,0],[4,0,12,0],[0,4,0,0],null],
  [[0,10,0,0],[10,0,2,0],[8,2,0,0],[10,0,0,0]]
 ])
 return groups
}
module.exports={select,scoreSignals}
if(require.main===module){
 const dir=path.resolve(process.argv[2]||'evidence')
 const groups=select([...require(path.join(dir,'runs.json')),...require(path.join(dir,'clock.json'))])
 const rules=['call error','would hold','minute mismatch','clock disagreement']
 console.table(groups.flatMap(g=>rules.flatMap((rule,i)=>{
  const sets=scoreSignals(g.rows,i)
  return sets?[{set:g.type,n:g.rows.length,rule,...Object.fromEntries(Object.entries(sets).map(([k,v])=>[k,v.length]))}]:[]
 })))
 console.log('Observe only. Hits and misses refer to wrong times. Correct and other count flagged turns only.')
}
