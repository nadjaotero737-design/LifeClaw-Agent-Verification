'use strict'
// Read frozen data only. No synthesis of missing records, inference or upload.
const a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const {product,design,load}=require('../verify/design')
const {audit}=require('../verify/pair-audit')
const {median,metrics}=require('../verify/metrics')
const {exclude,domains}=require('../verify/controller')
function coverage(dir){
 const read=n=>JSON.parse(fs.readFileSync(path.join(dir,n+'.json'),'utf8'))
 const old=n=>read('v16/'+n),h=read('history'),rs=old('runs'),c=old('controller')
 const sdk=old('controller-sdk'),deliveries=old('controller-delivery')
 a.deepEqual(c,h.controller);a.deepEqual(old('probes'),h.probes)
 const all=product(domains),valid=all.filter(r=>!exclude(r).length)
 a.deepEqual([all.length,valid.length],[96,23])
 a.deepEqual(c.excluded,all.filter(r=>exclude(r).length).map(row=>({row,why:exclude(row)})))
 a.deepEqual(c.executed.map(t=>t.row),valid)
 a.equal(c.sdk,'local');a.equal(sdk.length,23);a.equal(deliveries.length,23)
 const tally={},controllers=c.executed.map((e,i)=>{
  a(e.pass);a.equal(e.actual,e.expected)
  tally[e.actual]=(tally[e.actual]||0)+1
  const tx=sdk[i].find(([k])=>k.type==='transaction')[1],t=tx.contexts.trace,d=deliveries[i]
  a.equal(t.op,'verify.controller');a.equal(t.data['lc.intent'],e.row.intent)
  a.equal(t.trace_id,d.trace);a.equal(d.mode,'local');a.equal(d.code,0)
  a(tx.spans.every(s=>s.op==='mcp.roundtrip'))
  a.deepEqual(tx.spans.map(s=>s.description),e.tools.map(s=>s.name))
  return t.trace_id
 })
 a.equal(new Set(controllers).size,23)
 a.deepEqual(tally,{verified:3,conflict_stop:2,uncertain_commit:3,correct_refusal:15})
 const non=c.mutations.filter(m=>!m.equivalent),eq=c.mutations.filter(m=>m.equivalent)
 a.equal(non.length,15);a(non.every(m=>m.killed&&m.errors.length))
 a.deepEqual(eq.map(m=>[m.name,m.killed]),[['key_order',false]])
 a.equal(h.probes.filter(p=>!p.frozen.length&&p.extra.length).length,4)
 const plan=load()
 a.deepEqual(design(),plan)
 a.deepEqual([product(plan.domains).length,plan.legalRows.length,plan.chosen.length],[108,24,13])
 const byTrace=new Map()
 for(const g of rs)for(const [i,t] of g.turns.entries()){
  const root=g.sdk[i].find(([x])=>x.type==='transaction')[1].contexts.trace
  a.equal(root.trace_id,t.trace);a.equal(t.trace,g.delivery[i].trace)
  a(!byTrace.has(t.trace));byTrace.set(t.trace,t)
 }
 const detail=(t,g)=>({key:t.key,index:g.index,policy:g.policy,block:g.block,trace:t.trace,
   llm:t.llm,tools:t.tools,post:t.post,ok:t.outcome.business_success,errors:t.outcome.errors,
   seconds:t.elapsed,before:t.outcome.before,after:t.outcome.after,expected:t.outcome.expected,
   receipt:t.outcome.receipt,steps:t.events.map(x=>[x.name||x.kind,x.status])})
 const pairRuns=rs.filter(g=>g.cohort==='pairwise')
 const turns=pairRuns.flatMap(g=>g.turns.map(t=>detail(t,g)))
 a.deepEqual(turns.map(t=>[t.key,t.trace,t.ok]),h.pairTurns)
 const pass=[1,2].map((block,i)=>{
  const ts=turns.filter(t=>t.block===block)
  a.equal(ts.length,13);a.equal(new Set(ts.map(t=>t.key)).size,13)
  const obs=ts.map(t=>{
   const row=plan.chosen[Number(t.key.slice(1))-1]
   a.equal(t.policy,row.policy)
   return row
  })
  const matrix=audit(plan,obs)
  a.deepEqual(matrix,h.pairs[i]);a.equal(matrix.covered,48);a.equal(matrix.pairs,48)
  return ts.filter(t=>t.ok).length
 })
 a.deepEqual(pass,[10,9])
 const p4=byTrace.get('fde7a007dfb742db842c156939a11b69'),p10=byTrace.get('af94001f93f9437d8c56b724fdca6f49')
 a.equal(p4.key,'P4');a.equal(p10.key,'P10')
 a(p4.events.some(t=>t.name==='submit_interpretation'&&t.status==='denied'))
 a(p4.outcome.silent_failure&&!p4.outcome.tool_success&&!p4.outcome.receipt_valid&&!p4.outcome.receipt.applied)
 a.deepEqual(p4.outcome.before,p4.outcome.after);a.deepEqual(p4.outcome.after,p10.outcome.after)
 a.equal(p4.outcome.after[0].start,'15:00');a(p10.outcome.business_success&&p10.outcome.receipt_valid)
 const work={},abl=[]
 for(const v of ['V0','V1','V2']){
  const groups=rs.filter(g=>['primary','replication'].includes(g.cohort)&&g.policy===v)
  a.equal(groups.filter(g=>g.cohort==='primary').length,3)
  a.deepEqual(groups.map(g=>g.block).sort(),[1,2,3,4,5,6])
  const rows=groups.map(g=>{
   a(g.done);a.equal(g.turns.length,4)
   const m=metrics(g)
   const old=h.workloads[v].find(w=>w.index===g.index)
   for(const k of Object.keys(old))a.equal(m[k],old[k])
   for(const t of g.turns){
    const chats=t.events.filter(e=>e.kind==='chat'),applied=t.events.find(e=>e.name==='apply_proposal'&&e.status==='ok')
    a.equal(t.post,chats.filter(e=>e.afterWrite).length)
    a.equal(t.post,chats.filter(e=>applied&&e.start>=applied.end).length)
   }
   return {index:g.index,cohort:g.cohort,block:g.block,wall:m.wall,ok:m.ok,post:m.post,traces:g.turns.map(t=>t.trace)}
  })
  work[v]=rows
  const sum=k=>rows.reduce((n,r)=>n+r[k],0)
  abl.push([v,median(rows.map(r=>r.wall)).toFixed(2),sum('ok'),sum('post')])
 }
 a.deepEqual(abl,[['V0','88.65',24,30],['V1','88.95',23,25],['V2','53.31',24,0]])
 const vg=read('runs').filter(g=>g.type==='lc17_validation')
 const vt=v=>vg.filter(g=>g.policy===v).flatMap(g=>g.turns)
 const C=vt('C'),D=vt('D')
 a.deepEqual([C.length,D.length,C.filter(t=>t.outcome.business_success).length,D.filter(t=>t.outcome.business_success).length,D.filter(t=>t.observation.held).length],[18,18,14,2,16])
 const paired=C.map(t=>[t,D.find(o=>o.block===t.block&&o.key===t.key)])
 a.equal(paired.filter(([t,d])=>t.outcome.business_success&&d.observation.held).length,12)
 a.equal(paired.filter(([t,d])=>t.observation.wrong&&d.observation.held).length,4)
 return {tally,controllers,pass,chosen:plan.chosen,turns,work,abl}
}
module.exports={coverage}
if(require.main===module){
 const x=coverage(path.resolve(process.argv[2]||'evidence'))
 console.log('Controller',x.tally,'Mutants 15/15 + 1 equivalent. Pair passes',x.pass,'of 13 each. Both 48/48.')
 console.log('Arm, median seconds per 4-turn workload, accepted turns, post-apply model calls',x.abl)
 console.log('V1.7 validation 14/18 vs 2/18. Enforce held 12 matched successes and four paired wrong times.')
}
