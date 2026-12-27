'use strict'
const fs=require('node:fs'),path=require('node:path')
const root=path.resolve(process.argv[2]||'.')
const read=f=>fs.readFileSync(path.join(root,'evidence',f),'utf8')
const json=f=>JSON.parse(read(f+'.json'))
const runs=json('runs'),summary=json('summary')
const audit=require('./check.cjs')
const a=require('node:assert/strict')
a.deepEqual(audit.audit(runs,!process.argv.includes('--preview')),summary)
a.deepEqual(audit.interrupted(json('interrupted'),runs),['verified','verified','held'])
const plans=audit.plans(),cases={},cloud={}
for(const row of plans.values())for(const c of row.rows)cases[c.key]=c
for(const k of ['A','B','D','Guard','Matched'])cloud[k]=fs.readFileSync(path.join(root,'evidence/cloud',k+'.png')).toString('base64')
const extra=json('revocation')
const later=require('./revocation.cjs').review(extra,[...runs,json('interrupted')])
runs.push(...extra)
const injected=json('injected')
for(const row of later.cases)cases[row.key]=row
summary.groups.push(...later.groups)
summary.performance.push(...later.performance)
const source=fs.readFileSync(path.join(__dirname,'../lab/pilot-code/interlock.js'),'utf8')
// Exact original pure proposal predicate runs in the browser. No answer key or benchmark import.
const live=source.slice(source.indexOf('const pad='),source.indexOf('function verifyImage'))
a(live.includes('function decide(')&&!live.includes('require('))
const veto=fs.readFileSync(path.join(__dirname,'../lab/withdraw/interlock.js'),'utf8')
const prior=fs.readFileSync(path.join(__dirname,'../lab/consent/interlock.js'),'utf8')
const fn=t=>'(()=>{'+t.slice(t.indexOf('const pad='),t.indexOf('function verifyImage'))+';return decide})()'
const predicates='const oldCheck='+fn(prior)+',newCheck='+fn(veto)+';'
const make=require('./retract.cjs').make
const dropped=json('interrupted')
const raw=[...runs.filter(r=>r.type==='lc17_matched'),dropped].flatMap(r=>r.turns.map((t,i)=>({
 trace:t.trace,key:t.key,policy:t.policy,block:t.block,excluded:r===dropped,
 attrs:r.sdk[i].find(([h])=>h.type==='transaction')[1].contexts.trace.data
})))
const cells=[['would_hold / wrong_time / minute_mismatch',12],['pass / verified / match',91],
 ['would_hold / verified / identity',7],['hold / held / minute_mismatch',12],
 ['hold / held / identity',8],['unreached / no_commit / none',1]]
a.equal(raw.length,131)
for(const [sig,n] of cells)a.equal(raw.filter(x=>['guard_decision','task_outcome','guard_reason'].map(k=>x.attrs['lc.'+k]??'none').join(' / ')===sig).length,n)
const clockRuns=json('clock')
const {groups,reference}=require('./clock.cjs').check(clockRuns,[...runs,dropped])
for(const x of reference){
 if(cases[x.key])a.equal(x.text,cases[x.key].text)
 cases[x.key]=x
}
runs.push(...clockRuns)
// Project only existing SDK span relationships. Join by ID, never by overlap.
function spanTree(ss,turn){
 const tx=ss.find(([h])=>h.type==='transaction')[1],root=tx.contexts.trace
 const ai=ss.flatMap(([h,x])=>h.type==='span'?x.items:[]).sort((x,y)=>x.start_timestamp-y.start_timestamp)
 a.equal(ai.length,turn.events.length)
 const flat=[{...root,description:'LifeClaw',start_timestamp:tx.start_timestamp},...tx.spans,...ai.map((s,i)=>{
  const e=turn.events[i],op=s.attributes['sentry.op'].value
  a.equal(op,e.kind==='chat'?'gen_ai.chat':'gen_ai.execute_tool')
  if(e.kind==='tool')a.equal(s.attributes['gen_ai.tool.name'].value,e.name)
  a(Math.abs(s.start_timestamp-e.start)<.002)
  return {...s,op,call:i}
 })]
 const tree=[],visited=new Set()
 function walk(n,depth){
  a.equal(n.trace_id,turn.trace)
  a(n.span_id&&!visited.has(n.span_id)&&n.status)
  visited.add(n.span_id)
  tree.push({id:n.span_id,parent:n.parent_span_id,op:n.op,label:n.description||n.name,status:n.status,depth,call:n.call})
  for(const s of flat.filter(x=>x.parent_span_id===n.span_id).sort((x,y)=>x.start_timestamp-y.start_timestamp))walk(s,depth+1)
 }
 walk(flat[0],0)
 a.equal(tree.length,flat.length)
 return tree
}
const p=json('pilot/A'),box=p.inbox.at(-1),priorEvent=p.history.at(-1).before
const first=runs.find(r=>r.type==='lc17_pilot'&&r.policy==='A').turns[0]
const parseWith=f=>require(f).parse(box.message,priorEvent).fields.start
const [ctx,conflict,submit,apply,review]=box.steps
a.equal(priorEvent.state,'pending')
a.equal(cases[first.key].text,box.message.text)
a.deepEqual(box.steps.map(x=>x.name),first.events.filter(e=>e.kind==='tool').map(e=>e.name))
const chain={old:parseWith('../verify/before/engine16.js'),fixed:parseWith('../lifeclaw/engine.js'),
 checked:conflict.range.start,proposal:box.proposal.args.start,row:p.events.find(e=>e.id===box.event).start,
 receipt:Object.fromEntries(['eventId','version','state'].map(k=>[k,review[k]]))}
a.deepEqual([chain.old,chain.checked,box.checked.start,submit.start,chain.proposal,chain.row,chain.fixed],Array(6).fill('07:00').concat('07:20'))
for(const [k,v] of Object.entries(chain.receipt))a.equal(v,apply[k])
a.equal(apply.eventId,box.event)
a.equal(first.observation.guard.delta,-20)
const signals=require('./signals.cjs')
const coverage=require('./coverage.cjs').coverage(path.join(root,'evidence'))
const png=n=>fs.readFileSync(path.join(root,'evidence/v16',n+'.png')).toString('base64')
const oldShots={'fde7a007dfb742db842c156939a11b69':png('10-rejected'),'af94001f93f9437d8c56b724fdca6f49':png('11-verified')}
const blueprint=fs.readFileSync(path.join(root,'evidence/verification.svg')).toString('base64')
const data={coverage,oldShots,blueprint,groups:signals.select(runs),chain,forks:json('clock-fork'),strict:json('strict'),clock:{groups,reference},sweep:json('sweep'),raw,cells,injected,limits:json('limits'),history:json('history'),consent:json('consent'),cases,cloud,fork:json('fork'),row:read('pilot/B.json'),probes:json('probes'),summary,
 runs:runs.map(r=>({...r,trees:r.sdk.map((ss,i)=>spanTree(ss,r.turns[i])),sdk:r.sdk.map(ss=>ss.find(([h])=>h.type==='transaction')[1].contexts.trace.data)}))}
const get=f=>fs.readFileSync(path.join(__dirname,f),'utf8')
const out=get('view.html').replace('/*DATA*/',()=>JSON.stringify(data).replaceAll('<','\\u003c')).replace('/*GUARD*/',()=>live+'\n'+predicates+'\n'+make.toString()+'\n').replace('/*PAGE*/',()=>signals.scoreSignals.toString()+'\n'+get('drill.js')+'\n'+get('coverage-view.js')+'\n'+get('client.js'))
fs.writeFileSync(path.join(root,'Evidence-Explorer.html'),out)
console.log('Offline explorer',out.length,'characters')
