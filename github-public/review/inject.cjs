'use strict'
// Test-only preload for an isolated stdio MCP worker. No changes to the operational handler.
const a=require('node:assert/strict')
a(process.argv.some(s=>/^--verify=[a-f0-9]{32}$/.test(s))&&process.argv.includes('--historical'))
const store=require('../lifeclaw/store'),open=store.open
const fault=process.env.PROBE
if(process.env.REVISED==='1'){
 const k=require.resolve('../lifeclaw/interlock')
 require(k)
 require.cache[k].exports=require('../lab/revised/interlock')
}
store.open=(...args)=>{
 const db=open(...args),original=db.transaction
 db.transaction=(name,fn,expected,inspect)=>original(name,data=>{
  const box=data.inbox.at(-1),q=box.proposal.args
  if(fault==='implicit'||fault==='implicit-stale'||fault==='two-targets'){
   delete q.eventId;delete q.version
   if(fault==='implicit-stale')q.version=0
   if(fault==='two-targets')data.events[0].threads.push(...data.events.at(-1).threads)
  }
  if(fault==='wrong-id')q.eventId='LC-1'
  if(fault==='old-version')q.version=0
  if(fault==='wrong-time')q.start='15:05'
  if(fault==='soft-no')box.message.text+='我还没确认。'
  if(fault==='stale')data.rev++
  return fn(data)
 },expected,db=>{
  const b=db.inbox.at(-1),e=db.events.at(-1)
  switch(fault){
   case 'other-event':db.events[0].day='2027-01-01';break
   case 'side-effect':db.preferences.unplanned=true;break
   case 'bad-ack':b.steps.at(-1).version=42;break
   case 'no-ack':b.steps.pop();break
   case 'no-flag':b.applied=false;break
   case 'other-inbox':db.inbox[0].applied=false;break
   case 'draft':e.draft={};break
   case 'shift':e.start='14:00';break
   case 'duplicate':db.events.push(structuredClone(e));break
   case 'id':e.id='LC-20';break
   case 'version':e.version++;break
   case 'no-proof':e.evidence=[];break
   case 'edit-proof':e.evidence.at(-1).text='forged';break
   case 'change-source':b.message.text='forged';break
   case 'seq':db.seq++;break
   case 'revision':db.rev++;break
   case 'proposal':b.proposal.args.agreed=false;break
   case 'recommendation':db.recommendations.at(-1).status='replaced';break
  }
  inspect(db)
 })
 return db
}
