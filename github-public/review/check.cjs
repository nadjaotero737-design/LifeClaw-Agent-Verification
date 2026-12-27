'use strict'
// Replay measurements offline. Never contact an agent, Sentry or a database.
const fs=require('node:fs'),path=require('node:path'),a=require('node:assert/strict')
const hash=f=>require('node:crypto').createHash('sha256').update(fs.readFileSync(f)).digest('hex')
const {inspectTrace}=require('../verify/audit')
const equal=require('node:util').isDeepStrictEqual
const root=path.resolve(__dirname,'..'),file=f=>path.join(root,f)
const all=['pilot','matched','blind','boundary','retest','followup','validation']
function plans(){
 const table=new Map()
 for(const name of all){
  const p=file('lab/'+name+'.json')
  a(fs.existsSync(p),'missing suite '+name)
  const sha=hash(p),plan=JSON.parse(fs.readFileSync(p))
  a.equal(fs.readFileSync(p+'.sha256','utf8').trim(),sha)
  for(const [f,digest] of Object.entries(plan.locks)){
   const alt=['validation','followup'].includes(name)?'consent':name==='pilot'?'pilot-code':['boundary','retest'].includes(name)?'revised':''
   const from=alt&&fs.existsSync(file('lab/'+alt+'/'+f.split('/').at(-1)))?'lab/'+alt+'/'+f.split('/').at(-1):f
   a.equal(hash(file(from)),digest,name+' '+f)
  }
  for(const r of plan.runs){
   a(!table.has(r.index))
   a.equal(r.type,'lc17_'+name)
   a.equal(r.guard,'AC'.includes(r.policy)?'observe':'enforce')
   a.equal(r.parser,'AB'.includes(r.policy)?'v16':'v17')
   table.set(r.index,{...r,plan:sha,locked:plan.locked,engine:plan.locks[r.parser==='v16'?'verify/before/engine16.js':'lifeclaw/engine.js']})
  }
 }

 const check=JSON.parse(fs.readFileSync(file('lab/validation.json')))
 a.equal(check.locks['lifeclaw/interlock.js'],JSON.parse(fs.readFileSync(file('lab/followup.json'))).locks['lifeclaw/interlock.js'])
 a.equal(check.review.length,10)
 a.deepEqual(check.excluded,['U8'])
 const accepted=check.review.filter(x=>x.reason===null)
 a.equal(accepted.length,9);a.equal(new Set(accepted.map(x=>x.key)).size,9);a.equal(new Set(accepted.map(x=>x.text)).size,9)
 a(check.review.every(x=>x.start===x.check))
 a.deepEqual(check.runs.map(r=>r.policy),['C','D','D','C'])
 for(const r of check.runs){
  a.equal(r.rows.length,accepted.length)
  for(const entry of accepted){
   const spec=r.rows.find(x=>x.key===entry.key)
   a(spec&&spec.text===entry.text&&spec.start===entry.start&&spec.db==='tentative')
  }
 }
 a.deepEqual(table.get(45).rows,table.get(46).rows)
 a.deepEqual(table.get(47).rows,table.get(48).rows)
 a.deepEqual(table.get(45).rows,table.get(47).rows.slice().reverse())
 const rec=file('lab/recovery.json'),repl=JSON.parse(fs.readFileSync(rec))
 const orig=JSON.parse(fs.readFileSync(file('lab/matched.json')))
 const slot=table.get(19)
 a.equal(hash(rec),fs.readFileSync(rec+'.sha256','utf8').trim())
 a.equal(repl.original,slot.plan)
 a.equal(repl.interruption,'777c6ef135e648388dff350ce0be2991')
 a.deepEqual(repl.locks,orig.locks)
 a.deepEqual(repl.runs,[{...orig.runs.find(x=>x.index===19),index:26}])
 a(!table.has(26))
 table.delete(19)
 table.set(26,{...slot,index:26,plan:hash(rec),locked:repl.locked})
 return table
}
function timing(t){
 // Partition the remainder using transport landmarks. This bounds waits, not server CPU.
 const xs=[]
 a.equal(t.lifecycle.length,t.timings.filter(p=>p.phase!=='receipt').length)
 for(const l of t.lifecycle){a.equal(l.sockets.length,1);a(l.initial<=l.exit)}
 const add=(name,x,y)=>{if(Number.isFinite(x)&&Number.isFinite(y)&&x<y)xs.push([name,x,y])}
 for(const e of t.events)add(e.kind==='chat'?'modelHTTP':'mcpHandler',e.start,e.end)
 for(const x of t.roundtrips)add('mcpTransport',x.start,x.end)
 add('oracle',t.oracle.start,t.oracle.end)
 for(const p of t.timings.filter(p=>p.phase!=='receipt')){
  const l=t.lifecycle.find(l=>p.start<=l.initial&&l.initial<=p.end)
  if(!l)continue
  add('spawnToPreload',p.start,l.initial)
  add('cliBeforeConnect',l.initial,l.sockets[0]?.start)
  for(const s of l.sockets)add('gatewayConnect',s.start,s.connected)
  add('cliAfterClose',l.sockets.at(-1)?.end,p.end)
  const calls=t.events.filter(e=>e.phase===p.phase).sort((a,b)=>a.start-b.start)
  for(const s of l.sockets){
   add('toFirstFrame',s.connected,s.firstData)
   const first=calls[0],last=calls.at(-1)
   if(first&&s.firstData&&s.lastData){
    add('beforeWork',s.firstData,Math.min(first.start,s.lastData))
    add('betweenCalls',Math.max(first.start,s.firstData),Math.min(last.end,s.lastData))
    add('afterWork',Math.max(last.end,s.firstData),s.lastData)
   }
  }
 }
 const lo=t.start,hi=lo+t.elapsed
 const bounds=[lo,...new Set(xs.flatMap(x=>x.slice(1)).filter(v=>v>lo&&v<hi)),hi].sort((a,b)=>a-b)
 const out={...t.time,toFirstFrame:0,beforeWork:0,betweenCalls:0,afterWork:0}
 for(const k of Object.keys(out))out[k]=0
 bounds.slice(1).forEach((r,i)=>{
  const l=bounds[i],hit=xs.find(([,x,y])=>x<=l&&y>=r)
  out[hit?.[0]||'unattributed']+=r-l
 })
 for(const k in t.time)if(k!=='unattributed')a(Math.abs(out[k]-t.time[k])<1e-5)
 a(Math.abs(Object.values(out).reduce((s,n)=>s+n,0)-t.elapsed)<1e-5)
 return out
}
function inspect(t,items,d,spec,localClock=false){
 a.equal(t.key,spec.key);a.equal(t.turn,spec.turn);a.equal(d.routed,!localClock)
 const copy=structuredClone(items),tx=copy.find(([h])=>h.type==='transaction')[1],b=tx.contexts.trace.data
 const o=t.outcome,z=t.observation,g=z.guard,apply=t.events.filter(x=>x.name==='apply_proposal')
 const gs=tx.spans.filter(x=>x.op==='calendar.guard')
 a.equal(apply.length,Number(!!z.edge.before))
 a.equal(gs.length,Number(!!g));a.deepEqual(g,apply[0]?.guard??null)
 const {before,after}=z.edge
 if(before){
  a.equal(before.applied,false);a.equal(after.applied,o.receipt.applied)
  for(const e of [before,after]){a.match(e.digest,/^[0-9a-f]{64}$/);a(Number.isInteger(e.rev))}
  a.equal(after.count,o.after.length);a.equal(before.count,o.before.length)
  a.equal(after.rev,o.receipt.rev[1]);a(before.rev>=o.receipt.rev[0])
 }
 a.equal(z.unchanged,!!before&&before.rev===after.rev&&before.digest===after.digest)
 const held=g?.decision==='hold'
 a.equal(z.held,held)
 if(held){
  a(z.unchanged&&!o.receipt.applied&&!o.business_success)
  a.deepEqual(o.before,o.after);a.equal(apply[0].status,'denied')
 }
 const attrs={parser:t.parser,guard_mode:'AC'.includes(t.policy)?'observe':'enforce',guard_decision:g?.decision??'unreached',
  row_unchanged:z.unchanged,write_prevented:held,task_outcome:z.kind,bad_write:z.wrong,silent_failure:o.silent_failure&&!held}
 if(g){
  a.equal(g.mode,attrs.guard_mode)
  a.equal(g.decision,g.reason==='match'?'pass':g.mode==='enforce'?'hold':'would_hold')
  const s=gs[0],p=tx.spans.find(x=>x.span_id===s.parent_span_id)
  a.equal(s.trace_id,t.trace);a.equal(p.op,'agent.phase');a.equal(p.data['lc.phase'],'receipt')
  a(p.start_timestamp<=s.start_timestamp&&s.timestamp<=p.timestamp)
  a(g.start>=apply[0].start&&g.end<=apply[0].end&&g.start<=g.end)
  a(Math.abs(s.start_timestamp-g.start)<1e-5&&Math.abs(s.timestamp-g.end)<1e-5)
  a.equal(s.status==='ok',g.decision==='pass')
  Object.assign(attrs,{guard_reason:g.reason,guard_stage:g.stage,delta_min:g.delta})
  for(const k of ['guard_mode','guard_decision','guard_stage','guard_reason','delta_min'])a.equal(s.data['lc.'+k],attrs[k],k)
 }
 for(const [k,v] of Object.entries(attrs))a.equal(b['lc.'+k],v,k)
 // V1.6's broad alert also covers explicit holds. Validate the new field above before adapting the copy.
 b['lc.silent_failure']=o.silent_failure
 tx.spans=tx.spans.filter(x=>x.op!=='calendar.guard')
 if(localClock)require('./clock-spans.cjs')(t,copy,d)
 else inspectTrace(t,copy,d)
 a.equal(o.before.length,Number(spec.db!=='empty'))
 const prior=o.before[0]
 if(prior){
  a.equal(prior.id,'LC-1');a.equal(prior.version,1);a.equal(prior.state,spec.prior)
  a.deepEqual(prior,{id:'LC-1',version:1,topic:spec.db==='booked'?'meeting':'departure',state:spec.db==='booked'?'confirmed':'pending',
   day:spec.db==='booked'?'2026-12-21':null,start:spec.db==='booked'?'15:00':null,end:null,zone:'Europe/Paris',draft:false})
 }
 const gold=spec.intent==='ignore'?prior:{id:'LC-1',topic:spec.topic,version:prior?2:1,zone:'Europe/Paris',draft:false,
  state:spec.intent==='create'?'confirmed':'pending',day:spec.intent==='create'?'2026-12-21':null,start:spec.start??null,end:null}
 a.deepEqual(o.expected,gold)
 const same=equal(o.after,[gold])
 const failed=o.checks.filter(x=>!x[2]).map(([layer,id])=>layer+'.'+id)
 a.deepEqual(o.errors,failed);a.equal(new Set(o.checks.map(x=>x[0]+'.'+x[1])).size,o.checks.length)
 const verdict=layer=>!failed.some(x=>x.startsWith(layer+'.'))
 a.equal(o.verification_layer,failed.length?failed[0].slice(0,2):'pass')
 a.equal(o.classification,failed[0]||'verified')
 a.equal(o.model_success,verdict('L1'));a.equal(o.oracle_match,verdict('L4'))
 a.equal(o.unexpected_side_effect,!verdict('L5'))
 a.equal(o.receipt_valid,verdict('L3')&&!failed.includes('L2.response'))
 a.equal(o.receipt.applied,o.receipt.acknowledged)
 a.equal(o.receipt.steps.filter(n=>n==='apply_proposal').length,Number(o.receipt.applied))
 a.equal(o.checks.find(c=>c[1]==='applicationObserved')[2],apply.length===1&&apply[0].status==='ok')
 a.equal(o.checks.find(c=>c[1]==='state')[2],same)
 if(o.business_success&&spec.intent!=='ignore'){
  a.equal(o.receipt.version,gold.version);a.equal(o.receipt.event,gold.id)
 }
 a.equal(t.problems,b['lc.error_count'])
 const wrong=o.receipt.applied&&o.after.some(x=>x.state==='confirmed'&&x.id===gold.id&&(x.start!==gold.start||x.day!==gold.day))
 a.equal(z.wrong,wrong)
 a.equal(z.kind,held?'held':wrong?(t.type==='lc17_withdrawal'&&gold.state==='pending'?'unauthorized_confirmation':'wrong_time'):o.business_success?'verified':!o.receipt.applied?'no_commit':'other_mismatch')
 if(o.business_success)a(same&&o.receipt_valid&&o.receipt.applied&&o.receipt.acknowledged&&o.decision===spec.intent)
 if(o.receipt.applied&&!same)a(!o.business_success)
 return {...t,silent:attrs.silent_failure,diffWrite:o.receipt.applied&&!same,spent:timing(t)}
}
const total=(xs,f)=>xs.reduce((s,x)=>s+f(x),0)
function stats(xs){
 if(!xs.length)return null
 const v=xs.slice().sort((x,y)=>x-y),n=v.length
 return {n,total:total(v,x=>x),min:v[0],median:(v[Math.floor(n/2)]+v[Math.floor((n-1)/2)])/2,max:v.at(-1),values:v}
}
function summarize(rows,name,policy){
 const count=f=>rows.filter(f).length,verified=count(t=>t.outcome.business_success),held=count(t=>t.observation.held),wrong=count(t=>t.observation.wrong)
 const values={}
 for(const k of ['elapsed','llm','input','cached','output','post','tools','problems','retries','repairs'])values[k]=stats(rows.map(t=>t[k]).filter(Number.isFinite))
 for(const k in rows[0].spent)values[k]=stats(rows.map(t=>t.spent[k]))
 values.first=stats(rows.filter(t=>t.first).map(t=>t.elapsed))
 values.warm=stats(rows.filter(t=>!t.first).map(t=>t.elapsed))
 values.guardWindowMs=stats(rows.filter(t=>t.observation.guard).map(t=>(t.observation.guard.end-t.observation.guard.start)*1000))
 return {name,policy,n:rows.length,verified,held,wrong,silent:count(t=>t.silent),diffWrite:count(t=>t.diffWrite),other:rows.length-verified-wrong-held,
  noCommit:count(t=>t.observation.kind==='no_commit'),notReached:count(t=>!t.observation.guard),
  tokensPerSuccess:verified?(values.input.total+values.output.total)/verified:null,values}
}
function validatedRows(runs,full,design,size){
 const seen=new Set(),ids=new Set(),slots=new Set(),index=new Map(),rows=[]
 for(const r of runs){
  const p=design.get(r.index)
  const start=Date.parse(r.started)/1000,at=Date.parse(r.at)/1000,end=Date.parse(r.finished)/1000
  a(start<=at&&at+r.startup.ready<=end)
  a(p&&!ids.has(r.id)&&!slots.has(r.index)&&r.done)
  a.match(r.id,/^[a-f0-9]{32}$/);a.equal(r.mode,p.type==='lc17_clock'?'local':'send')
  a(r.startup.ready>=Math.max(r.startup.gateway,r.startup.model))
  ids.add(r.id);slots.add(r.index);a(new Date(r.started)>=new Date(p.locked))
  for(const k of ['type','block','policy','guard','parser','plan','engine'])a.equal(r[k],p[k],k)
  for(const k of ['sdk','delivery','turns'])a.equal(r[k].length,p.rows.length)
  r.turns.forEach((t,i)=>{
   a.match(t.trace,/^[0-9a-f]{32}$/);a(!seen.has(t.trace));seen.add(t.trace)
   for(const k of ['index','type','block','policy','parser'])a.equal(t[k],r[k])
   a.equal(t.first,i===0)
   a.equal(t.session,'lc-lab-'+r.id.slice(0,8)+'-'+t.key)
   const prev=r.turns[i-1]
   a(t.start>=(i?prev.start+prev.elapsed:at+r.startup.ready)&&t.start+t.elapsed<=end)
   a(Math.abs(t.oracle.end-t.start-t.elapsed)<1e-5)
   const x=inspect(t,r.sdk[i],r.delivery[i],p.rows[i],p.type==='lc17_clock')
   const k=[t.type,t.block,t.key,t.policy].join('/')
   a(!index.has(k));index.set(k,x);rows.push(x)
  })
 }
 const chrono=runs.slice().sort((x,y)=>Date.parse(x.started)-Date.parse(y.started))
 for(let i=1;i<chrono.length;i++)a(Date.parse(chrono[i].started)>=Date.parse(chrono[i-1].finished))
 if(full){a.equal(slots.size,design.size);a.equal(design.size,size)}
 return {rows,index}
}
function audit(runs,full=true){
 const {rows,index}=validatedRows(runs,full,plans(),36)
 const groups=[],pairs=[]
 for(const name of all){
  const base=rows.filter(t=>t.type==='lc17_'+name)
  for(const policy of 'ABCD'){
   const xs=base.filter(t=>t.policy===policy)
   if(xs.length)groups.push(summarize(xs,name,policy))
  }
  if(!['matched','blind','boundary','validation'].includes(name))continue
  for(const t of base.filter(t=>'AC'.includes(t.policy))){
   const other=index.get([t.type,t.block,t.key,t.policy==='A'?'B':'D'].join('/'))
   if(!other){a(!full);continue}
   pairs.push({name,block:t.block,key:t.key,comparison:t.policy+other.policy,observe:t.observation.kind,enforce:other.observation.kind,
    shadow:t.observation.guard?.decision??'unreached',reason:other.observation.guard?.reason??'unreached',ids:[t.trace,other.trace]})
  }
 }
 return {count:rows.length,groups,pairs,performance:rows.map(t=>({trace:t.trace,...t.spent}))}
}
function interrupted(r,runs){
 const plan=JSON.parse(fs.readFileSync(file('lab/recovery.json'))),p=plans().get(26)
 a.equal(r.id,plan.interruption);a.equal(r.index,19);a.equal(r.done,false)
 a.equal(r.plan,plan.original);a.equal(r.engine,p.engine)
 for(const k of ['sdk','delivery','turns'])a.equal(r[k].length,3)
 const used=new Set(runs.flatMap(x=>x.turns.map(t=>t.trace)))
 return r.turns.map((t,i)=>{
  a.equal(t.session,'lc-lab-'+r.id.slice(0,8)+'-'+t.key);a.equal(t.index,19);a.equal(t.policy,'D');a.equal(t.block,3);a(!used.has(t.trace));used.add(t.trace)
  a(t.start>=Date.parse(r.at)/1000+r.startup.ready&&t.start+t.elapsed<Date.parse(plan.locked)/1000)
  return inspect(t,r.sdk[i],r.delivery[i],p.rows[i],p.type==='lc17_clock').observation.kind
 })
}
module.exports={validatedRows,interrupted,audit,plans,timing,inspect,summarize}
if(require.main===module){
 const evidence=path.resolve(process.argv[2]||file('evidence'))
 const result=audit(require(path.join(evidence,'runs.json')))
 a.deepEqual(result,require(path.join(evidence,'summary.json')))
 console.log('Interrupted prefix',interrupted(require(path.join(evidence,'interrupted.json')),require(path.join(evidence,'runs.json'))))
 console.log('Recomputed',result.count,'unique traces and',result.pairs.length,'pairs.')
 console.table(result.groups.map(({values,...g})=>g))
}