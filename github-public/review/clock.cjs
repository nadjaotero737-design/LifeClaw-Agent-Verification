'use strict'
// Independent checks for the local-only extension. No model or network.
const a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const {plan,sha,files}=require('../lab/clock/launch.cjs')
const {validatedRows}=require('./check.cjs')
const minute=t=>60*Number(t.slice(0,2))+Number(t.slice(3))
const total=(xs,k)=>xs.reduce((n,t)=>n+t[k],0)
function check(runs,prior,full=true){
 const {p,digest}=plan()
 a.equal(digest,'5ecde1e86ac46ec068376cfcd6a180ed7e228ab45118d6652e820274a345c6f5')
 const {precommit,sealed,review,runs:design,...before}=p
 a.equal(sha(JSON.stringify(before,null,2)),precommit)
 a(Date.parse(sealed)>Date.parse(p.locked))
 a.deepEqual(design.map(x=>x.policy),[...'ABCDDCBA'])
 a.deepEqual(review.filter(x=>x.reason).map(x=>x.key),['N8'])
 const reference=design[0].rows
 a.deepEqual(reference.map(x=>x.key),['U7','U10','N1','N2','N3','N4','N5','N6','N7'])
 for(const spec of reference){
  const [,hr,m,tail]=spec.text.match(/\b(\d+):(\d\d) (.*)$/)
  const pm=/^p[.]m[.]|^in the afternoon/i.test(tail)
  a.equal(minute(spec.start),60*((+hr%12)+(pm?12:0))+(+m))
 }
 const table=new Map(design.map((e,i)=>{
  a.equal(e.index,60+i);a.equal(e.type,'lc17_clock')
  a.equal(e.guard,'AC'.includes(e.policy)?'observe':'enforce')
  a.equal(e.parser,'AB'.includes(e.policy)?'v17':'period')
  a.deepEqual(e.rows,i<4?reference:[...reference].reverse())
  return [e.index,{...e,plan:digest,locked:sealed,engine:sha(files(e.parser==='period')['lifeclaw/engine.js'])}]
 }))
 const {rows}=validatedRows(runs,full,table,8)
 const seen=new Set(prior.flatMap(r=>r.turns.map(t=>t.trace)))
 for(const r of runs)for(const [i,t] of r.turns.entries()){
  a(!seen.has(t.trace));seen.add(t.trace)
  const tx=r.sdk[i].find(([h])=>h.type==='transaction')[1],g=t.observation.guard
  const root=tx.contexts.trace.data
  const spec=table.get(t.index).rows[i]
  for(const s of [root,...tx.spans.filter(x=>x.op==='calendar.guard').map(x=>x.data)]){
   a.equal(s['lc.clock_agreement'],g?.clock);a.equal(s['lc.clock_gap_min'],g?.gap)
  }
  if(!g)continue
  if(g.clock==='unknown')a.equal(g.gap,undefined)
  else{
   a(Number.isInteger(g.gap)&&Math.abs(g.gap)<1440)
   a.equal(g.clock,g.gap===0?'agree':'disagree')
   if(g.reason==='minute_mismatch')a.equal(g.delta,g.gap)
   if(t.outcome.receipt.applied&&t.outcome.after[0]?.state==='confirmed')
    a.equal(g.gap,minute(t.outcome.after[0].start)-minute(spec.start))
  }
 }
 const groups=[]
 for(const sample of ['new','known'])for(const arm of 'ABCD'){
  const xs=rows.filter(t=>t.policy===arm&&t.key.startsWith(sample==='new'?'N':'U'))
  if(full)a.equal(xs.length,sample==='new'?14:4)
  const count=k=>xs.filter(t=>t.observation.kind===k).length
  const verified=count('verified'),held=count('held'),wrong=count('wrong_time')
  const times=xs.map(t=>t.elapsed).sort((a,b)=>a-b),mid=times.length/2
  groups.push({sample,arm,n:xs.length,verified,held,wrong,other:xs.length-verified-held-wrong,
   disagree:xs.filter(x=>x.observation.guard?.clock==='disagree').length,
   noGuard:xs.filter(x=>!x.observation.guard).length,
   calls:total(xs,'llm'),tools:total(xs,'tools'),tokens:total(xs,'input')+total(xs,'output'),
   median:xs.length?Number(((times[Math.floor(mid)]+times[Math.ceil(mid)-1])/2).toFixed(3)):null})
 }
 return {groups,rows,reference}
}
function load(base){
 const get=n=>JSON.parse(fs.readFileSync(path.join(base,n+'.json')))
 return [get('clock'),[...get('runs'),get('interrupted'),...get('revocation')]]
}
function csv(rows){
 const columns=['trace','index','block','policy','parser','key','sample','outcome','held','reason','clock','gap_min','expected','after','elapsed_s','model_calls','tools','input','cached','output','retries','transport']
 return [columns,...rows.map(t=>{
  const z=t.observation,g=z.guard
  return [t.trace,t.index,t.block,t.policy,t.parser,t.key,t.key.startsWith('N')?'new':'known',z.kind,z.held,
   g?.reason,g?.clock,g?.gap,t.outcome.expected.start,t.outcome.after[0]?.start,t.elapsed.toFixed(5),t.llm,t.tools,t.input,t.cached,t.output,t.retries,'local']
 })].map(row=>row.join(',')).join('\n')+'\n'
}
module.exports={check,load,csv}
if(require.main===module){
 const [runs,prior]=load(process.argv[2]||'evidence')
 const {groups,rows}=check(runs,prior)
 const out=path.join(process.argv[2]||'evidence','clock.csv')
 if(process.argv[3]==='--csv')fs.writeFileSync(out,csv(rows),{flag:'wx'})
 else a.equal(fs.readFileSync(out,'utf8'),csv(rows))
 console.table(groups);console.log(rows.length,'local SDK traces. Cloud sends: 0.')
 const bad=[
  t=>t.delivery[0].code=200,t=>t.delivery[0].mode='send',t=>t.delivery[0].routed=true,
  t=>t.turns[1].trace=t.turns[0].trace,t=>t.turns[0].trace=prior[0].turns[0].trace,
  t=>t.sdk[0][0][1].contexts.trace.data['lc.clock_gap_min']++,
  t=>t.sdk[0][0][1].spans.find(s=>s.op==='calendar.guard').data['lc.clock_agreement']='agree',
  t=>t.turns[0].observation.guard.gap=0,t=>t.turns[0].outcome.after[0].start='18:15',
  t=>t.turns[0].input++,t=>t.turns[0].outcome.expected.start='06:15',t=>t.turns.pop(),
  t=>t.sdk[0][1][1].items[0].parent_span_id='9999999999999999',t=>t.engine='drift',t=>t.plan='drift']
 for(const change of bad){
  const first=structuredClone(runs[0]);change(first)
  a.throws(()=>check([first,...runs.slice(1)],prior))
 }
 console.log('Rejected',bad.length,'corrupted local copies')
}
