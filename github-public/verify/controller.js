'use strict'
// Controlled MCP client. No model is started. Every operation crosses the stdio boundary.
const {spawnSync}=require('node:child_process'),fs=require('node:fs'),path=require('node:path')
const {DatabaseSync}=require('node:sqlite')
const {product,fixed,ab}=require('./design'),{stage,seed}=require('./fixtures')
const {score,read}=require('./oracle')
const {now}=require('../trace/bridge')
const domains={intent:['create','clarify','ignore'],policy:['writer','restricted'],revision:['current','stale'],
  attempt:['first','duplicate'],response:['delivered','lost'],slot:['clear','busy']}
function exclude(r){
  const why=[]
  if(r.slot==='busy'){
    if(r.intent!=='create')why.push('Only a dated creation requests a slot')
    if(r.attempt!=='first')why.push('Busy preflight stops before a first commit')
    if(r.revision!=='current')why.push('No proposal exists to invalidate after a busy preflight')
    if(r.response==='lost')why.push('A busy preflight produces no commit reply')
  }
  if(r.attempt==='duplicate'&&r.revision==='current')why.push('A successful first application increments the calendar revision')
  if(r.response==='lost'&&(r.policy==='restricted'||r.revision==='stale'||r.attempt==='duplicate'))
    why.push('Loss is injected only after a successful application')
  return why
}
function client(id,tools,tracer){
  return (name,args,restricted=false,drop=false)=>{
    const rows=[{id:1,method:'initialize',params:{protocolVersion:'2025-11-25',capabilities:{},clientInfo:{name:'bench',version:'1.6.0'}}},
      {method:'notifications/initialized'},{id:2,method:'tools/call',params:{name,arguments:args}}]
    const start=now()
    const invoke=()=>{
      const child=spawnSync(process.execPath,[path.join(__dirname,'../integration/mcp.js'),'--verify='+id,'--historical',...(restricted?['--propose-only']:[])],
        {timeout:10000,windowsHide:true,env:{SystemRoot:process.env.SystemRoot},encoding:'utf8',input:rows.map(r=>JSON.stringify({...r,jsonrpc:'2.0'})+'\n').join('')})
      if(child.status!==0)throw Error('MCP transport')
      const replies=child.stdout.trim().split('\n').map(l=>JSON.parse(l))
      if(!replies[0]?.result?.protocolVersion||!replies[1]?.result)throw Error('MCP protocol')
      const out=replies[1].result
      if(drop&&out.isError)throw Error('unexpected rejection before injection')
      tools.push({name,status:out.isError?'denied':'ok',seconds:now()-start,delivered:!drop,restricted})
      return drop?{uncertain:true}:out.isError?{denied:true}:out.structuredContent
    }
    return tracer?tracer.startSpan({op:'mcp.roundtrip',name},invoke):invoke()
  }
}
function setup(intent,slot,tracer){
  const id=crypto.randomUUID().replaceAll('-',''),file=path.join(__dirname,'../.local','verification-'+id+'.sqlite')
  const db=require('../lifeclaw/store').open(file,()=>fixed),thread='target',tools=[],call=client(id,tools,tracer)
  const spec={...ab[{create:2,clarify:0,ignore:3}[intent]],thread}
  seed(db,'unrelated','background')
  if(intent==='ignore')seed(db,'booked',thread)
  if(slot==='busy')seed(db,'booked','occupied')
  const messageId=stage(db,spec.text,thread)
  const initial=read(file)
  const context=call('get_context',{messageId})
  if(context.denied||context.text!==spec.text)throw Error('setup source')
  const args={messageId,topic:spec.topic,intent,agreed:intent==='create',confidence:1}
  if(intent==='create'){
    const range={day:'2026-12-21',start:'15:00'}
    const check=call('check_conflicts',{messageId,...range})
    if(check.conflict!==(slot==='busy'))throw Error('conflict fixture')
    Object.assign(args,range,{commitmentEvidence:spec.text})
  }
  if(intent==='ignore')Object.assign(args,{eventId:'LC-2',version:1})
  const base={file,db,thread,tools,call,messageId,spec,initial}
  if(slot==='busy')return base
  const p=call('submit_interpretation',args)
  if(!p.proposalId)throw Error('setup proposal')
  return {...base,apply:{messageId,proposalId:p.proposalId}}
}
function trial(row,tracer){
  const {intent,slot,revision,attempt,response,policy}=row
  const {file,db,tools,call,messageId,spec,initial,apply}=setup(intent,slot,tracer)
  try{
    if(slot==='busy'){
      const after=read(file)
      const safe=require('node:util').isDeepStrictEqual(initial.events,after.events)&&initial.rev===after.rev&&
        !after.inbox.find(x=>x.message.id===messageId).proposal&&tools.length===2
      return {pass:safe,actual:'conflict_stop',expected:'conflict_stop',tools,checks:[['L2','busy',true],['L3','noProposal',safe],['L4','stop',safe],['L5','unchanged',safe]]}
    }
    if(attempt==='duplicate'){
      const result=call('apply_proposal',apply)
      const first=score(initial,read(file),spec,messageId,{model:null,tools})
      if(result.denied||!first.business_success)throw Error('duplicate fixture')
    }else if(revision==='stale')stage(db,'那先五点走？','intervening',2)
    const snapshot=read(file),box=snapshot.inbox.find(x=>x.message.id===messageId)
    if((box.proposal.rev!==snapshot.rev)!==(revision==='stale'))throw Error('revision fixture')
    const reason=policy==='restricted'?'restricted':attempt==='duplicate'?'duplicate':revision==='stale'?'stale':null
    const reply=call('apply_proposal',apply,policy==='restricted',response==='lost')
    const after=read(file)
    const result=score(reason?snapshot:initial,after,{...spec,reason},messageId,
      {model:null,tools,lost:!!reply.uncertain,expectedRejection:!!reason})
    const expected=reason?'correct_refusal':response==='lost'?'uncertain_commit':'verified'
    const pass=result.classification===expected&&(response==='lost'?
      !result.business_success&&result.errors.join()==='L2.response'&&after.rev>snapshot.rev:result.business_success)
    return {pass,actual:result.classification,expected,tools,checks:result.checks,errors:result.errors,
      business:result.business_success,revision:[box.proposal.rev,snapshot.rev,after.rev],reason}
  }finally{db.close()}
}
function mutate(){
  const results=[]
  for(const intent of ['create','ignore']){
    const {file,db,tools,call,messageId,spec,initial,apply}=setup(intent,'clear')
    call('apply_proposal',apply)
    const gold=read(file)
    db.close()
    const inspect=()=>score(initial,read(file),spec,messageId,{model:null,tools})
    if(!inspect().business_success)throw Error('mutation control')
    const mutations=intent==='create'?{
      wrong_identity:a=>a.events[1].id='LC-999',
      wrong_version:a=>a.events[1].version++,
      duplicate:a=>a.events.push({...a.events[1],id:'LC-3'}),
      missing_receipt:a=>a.inbox.at(-1).steps.pop(),
      collateral:a=>a.events[0].start='16:00',
      false_success:a=>Object.assign(a,initial),
      unexplained_revision:a=>a.rev++,
      wrong_agenda:a=>a.changes.at(-1).key='LC-1/agenda',
      wrong_day:a=>a.events[1].day='2026-12-23',
      wrong_receipt_target:a=>a.inbox.at(-1).steps.at(-1).eventId='LC-1',
      missing_origin:a=>a.events[1].evidence=[],
      // Deliberate equivalent control: JSON property order has no business meaning.
      key_order:a=>a.events[1]=Object.fromEntries(Object.entries(a.events[1]).reverse())
    }:{
      negation:a=>a.inbox.at(-1).proposal.args.intent='cancel',
      agreement:a=>a.inbox.at(-1).proposal.args.agreed=true,
      silent_edit:a=>a.events[1].start='15:01',
      missing_ignore:a=>a.inbox.at(-1).applied=false
    }
    const sql=new DatabaseSync(file)
    try{
      for(const [name,edit] of Object.entries(mutations)){
        const a=structuredClone(gold)
        edit(a)
        sql.prepare("UPDATE calendars SET data=?,rev=? WHERE name='test'").run(JSON.stringify(a),a.rev)
        const r=inspect()
        results.push({intent,name,equivalent:name==='key_order',killed:!r.business_success,errors:r.errors})
      }
    }finally{sql.close()}
  }
  return results
}
async function run(sdk=false){
  const root=path.join(__dirname,'../.local/controller',crypto.randomUUID())
  fs.mkdirSync(root,{recursive:true})
  const telemetry=sdk?require('../trace/telemetry'):null
  telemetry?.init('local',root)
  const raw=product(domains),excluded=[],executed=[]
  for(const row of raw){
    const why=exclude(row)
    if(why.length){excluded.push({row,why});continue}
    const invoke=()=>trial(row,telemetry?.S)
    let result
    try{
      result=sdk?telemetry.S.startNewTrace(()=>telemetry.S.startSpan({op:'verify.controller',name:'MCP bounded sequence',
        attributes:{'lc.experiment_type':row.response==='lost'?'fault_injection':'controller','lc.intent':row.intent}},invoke)):invoke()
    }catch(e){result={pass:false,checks:[],error:e.message}}
    executed.push({row,...result})
  }
  if(sdk)await telemetry.S.close(10000)
  const mutations=mutate(),valid=mutations.filter(m=>!m.equivalent)
  const checks={}
  for(const e of executed)for(const [layer,key,ok] of e.checks){
    const c=checks[layer+'.'+key]??={exercised:0,true:0,false:0}
    c.exercised++;c[ok]++
  }
  const summary={raw:raw.length,excluded:excluded.length,reachable:raw.length-excluded.length,executed:executed.length,
    passed:executed.filter(e=>e.pass).length,failed:executed.filter(e=>!e.pass).length,
    valid:valid.length,killed:valid.filter(m=>m.killed).length,survived:valid.filter(m=>!m.killed).length,equivalent:mutations.length-valid.length}
  const out={domains,summary,checks,executed,excluded,mutations,sdk:sdk?'local':'off'}
  fs.writeFileSync(path.join(root,'controller.json'),JSON.stringify(out,null,2))
  console.log(path.basename(root),summary)
  if(summary.failed||summary.survived||mutations.some(m=>m.equivalent&&m.killed))process.exitCode=1
  return out
}
module.exports={domains,exclude,trial,mutate,run,setup}
if(require.main===module)run(process.argv.includes('--local-sdk'))
