'use strict'
// Check a separate read-only SQLite connection, not the model's final prose.
const {DatabaseSync}=require('node:sqlite')
const {snapshot}=require('../tools/workflow')
function inspect(file,thread,id,before,k,i,calls,previous){
  const db=new DatabaseSync(file,{readOnly:true})
  let data
  try{
    if(db.prepare('PRAGMA quick_check').get().quick_check!=='ok')throw Error('integrity')
    const row=db.prepare("SELECT rev,data FROM calendars WHERE name='test'").get()
    data=JSON.parse(row.data)
    if(row.rev!==data.rev)throw Error('revision')
  }finally{db.close()}
  const after=snapshot(data,thread),box=data.inbox.find(x=>x.message.id===id)
  const steps=box.steps||[],names=steps.map(s=>s.name),event=after[0],prior=before[0]
  const intent=box.proposal?.args?.intent,errors=[]
  const check=(condition,code)=>{if(!condition)errors.push(code)}
  check(calls.length>0&&calls.every(c=>c.exit===0&&c.status==='ok'&&c.provider==='llama-cpp'&&c.model==='lifeclaw-qwen'),'agent')
  check(calls.every(c=>c.verified!==false),'readback')
  check(names.includes('get_context'),'context')
  check(box.applied===true&&!!box.proposal,'application')
  for(const name of ['submit_interpretation','apply_proposal'])check(names.filter(x=>x===name).length===1,name)
  check(names.indexOf('get_context')<names.indexOf('submit_interpretation')&&names.indexOf('submit_interpretation')<names.indexOf('apply_proposal'),'order')
  const other=previous.filter(e=>!e.threads.includes('openclaw:'+thread))
  check(other.every(e=>JSON.stringify(e)===JSON.stringify(data.events.find(x=>x.id===e.id))),'other_threads')
  check(data.events.length===other.length+1&&after.length===1&&!!event&&!event.draft,'one_event')
  if(i)check(prior&&prior.id===event?.id,'identity')
  if(k==='A'&&!i){
    check(event?.state==='pending'&&!event.day&&!event.start&&!event.end,'pending')
    check(intent==='clarify'&&!box.proposal.args.agreed,'uncertainty')
  }else{
    check(event?.state==='confirmed'&&event.day==='2026-12-21'&&event.start===(k==='B'?'15:00':'17:30'),'confirmed_time')
    if(k==='B'&&i){
      check(intent==='ignore'&&box.proposal.args.agreed===false,'negation')
      check(JSON.stringify(before)===JSON.stringify(after),'unchanged')
    }else{
      check(intent==='create'&&box.proposal.args.agreed===true,'agreement')
      check(steps.some(s=>s.name==='check_conflicts'&&s.conflict===false&&s.range?.day===event?.day&&s.range?.start===event?.start),'conflict_check')
      if(i)check(prior&&event?.version===prior.version+1,'version')
    }
  }
  return {errors,intent,state:event?.state,version:event?.version,count:after.length,
    stable:i?!!prior&&prior.id===event?.id:undefined,applied:!!box.applied,steps:names,after}
}
module.exports={inspect}
