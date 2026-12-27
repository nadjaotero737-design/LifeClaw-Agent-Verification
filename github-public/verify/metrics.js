'use strict'
// Every latency distribution has one sample per cold service run. No per-turn pseudoreplication.
const sum=(a,f=x=>x)=>a.every(x=>Number.isFinite(f(x)))?a.reduce((s,x)=>s+f(x),0):null
const median=a=>{
  if(!a.length||!a.every(Number.isFinite))return null
  const b=[...a].sort((a,b)=>a-b),k=b.length>>1
  return b.length%2?b[k]:(b[k-1]+b[k])/2
}
function metrics(run){
  if(!run.turns?.length)throw Error('empty run')
  const a=run.turns,events=a.flatMap(t=>t.events)
  const chats=events.filter(e=>e.kind==='chat'),post=chats.filter(e=>e.afterWrite)
  const cli=a.flatMap(t=>t.lifecycle),sockets=cli.flatMap(l=>l.sockets)
  const ok=a.filter(t=>t.outcome.business_success)
  const cost=x=>sum(x,t=>Number.isFinite(t.input)&&Number.isFinite(t.output)?t.input+t.output:null)
  const elapsed=t=>t.end-t.start,token=cost(a)
  return {index:run.index,block:run.block,policy:run.policy,cohort:run.cohort,
    n:a.length,ok:ok.length,silent:a.filter(t=>t.outcome.silent_failure).length,ready:run.startup.ready,
    wall:sum(a,t=>t.elapsed),cold:a[0]?.elapsed,warm:sum(a.slice(1),t=>t.elapsed),
    ...Object.fromEntries(['input','cached','output','llm','post','tools','problems','retries','repairs'].map(k=>[k,sum(a,t=>t[k])])),
    token,goodToken:cost(ok),perSuccess:ok.length&&token!==null?token/ok.length:null,
    cli:cli.length,sockets:sockets.length,controllerCalls:a.flatMap(t=>t.roundtrips).length,
    controllerSeconds:sum(a.flatMap(t=>t.roundtrips),elapsed),http:sum(chats,elapsed),
    toolSeconds:sum(events.filter(e=>e.kind==='tool'),elapsed),postSeconds:sum(post,elapsed),
    postInput:sum(post,e=>e.input),postCache:sum(post,e=>e.cached),postOutput:sum(post,e=>e.output),
    ...Object.fromEntries(Object.keys(a[0].time).map(k=>[k,sum(a,t=>t.time[k])]))}
}
function distributions(runs){
  const out={}
  for(const name of ['primary','replication','combined','pairwise','holdout','metamorphic','regression','targeted','calibration','interrupted','pilot']){
    out[name]={}
    for(const v of ['V0','V1','V2']){
      const rows=runs.filter(r=>r.policy===v&&(name==='combined'?['primary','replication'].includes(r.cohort):r.cohort===name)).map(metrics)
      if(!rows.length)continue
      const d=out[name][v]={rows,total:{},median:{},range:{}}
      for(const k of Object.keys(rows[0]).slice(4)){
        const values=rows.map(r=>r[k])
        d.total[k]=sum(values)
        d.median[k]=median(values)
        d.range[k]=values.every(Number.isFinite)?[Math.min(...values),Math.max(...values)]:null
      }
      const t=d.total
      d.total.perSuccess=t.ok&&t.token!==null?t.token/t.ok:null
      d.acceptedOnly=t.ok&&t.goodToken!==null?t.goodToken/t.ok:null
    }
  }
  return out
}
function assertions(rows){
  const a={}
  for(const r of rows)for(const [layer,check,pass] of r.checks){
    const c=a[layer+'.'+check]??={exercised:0,true:0,false:0}
    c.exercised++;c[pass]++
  }
  return a
}
module.exports={median,metrics,distributions,assertions}