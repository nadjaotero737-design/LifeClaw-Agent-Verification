'use strict'
const fs=require('node:fs'),path=require('node:path'),net=require('node:net')
const {fork}=require('node:child_process'),{once}=require('node:events')
const delay=require('node:timers/promises').setTimeout
const {DatabaseSync}=require('node:sqlite')
const {runtime,model}=require('../tools/runtime')
const store=require('../lifeclaw/store'),flow=require('../tools/workflow')
const {folder,now}=require('../trace/bridge'),telemetry=require('../trace/telemetry')
const {stage,seed}=require('../verify/fixtures'),{fixed,load}=require('../verify/design')
const {breakdown}=require('../verify/measure')
const id=process.env.LIFECLAW_LAB=crypto.randomUUID().replaceAll('-',''),dir=folder(id)
const index=Number(process.argv[2]),mode=process.argv[3]||'local'
const {read,score}=require('../verify/oracle'),{auditRow,classify}=require('./observation')
const {policy,block,type,rows,parser,guard}=require('./'+process.argv[4]+'.json').runs.find(r=>r.index===index)
if(!['local','send'].includes(mode))throw Error('invalid telemetry')
const variant=process.env.LIFECLAW_VARIANT='compact'
process.env.LIFECLAW_FROZEN='yes'
process.env.LIFECLAW_INSTRUMENT='yes'
delete process.env.LIFECLAW_FILM
const append=(name,obj)=>fs.appendFileSync(path.join(dir,name+'.jsonl'),JSON.stringify(obj)+'\n')
const lines=f=>fs.existsSync(f)?fs.readFileSync(f,'utf8').trim().split('\n').filter(Boolean).map(JSON.parse):[]
const children=[]
function own(child){children.push(child);return child}
function stop(){for(const child of children.reverse())if(child.exitCode===null&&!child.killed)child.kill()}
process.once('exit',stop)
process.once('SIGINT',()=>process.exit(130))
async function vacant(port){
  const server=net.createServer().listen(port,'127.0.0.1')
  await once(server,'listening')
  await new Promise(resolve=>server.close(resolve))
}
async function ready(port,child){
  for(let i=0;i<180;i++){
    if(child.exitCode!==null)throw Error('startup '+port+' exit '+child.exitCode)
    if(await fetch('http://127.0.0.1:'+port+'/health',{signal:AbortSignal.timeout(1000)}).then(r=>r.ok,()=>false))return now()
    await delay(500)
  }
  throw Error('timeout '+port)
}
async function main(){
  fs.mkdirSync(dir,{recursive:true})
  const lab={id,index,type,block,policy,mode,scoreboard:'agenda-aware',guard,parser,pid:process.pid,at:new Date()}
  console.log(JSON.stringify(lab))
  const state=()=>fs.writeFileSync(path.join(dir,'run.json'),JSON.stringify(lab,null,2))
  state()
  const r=runtime('verify')
  r.controllerArgs.push('--guard='+guard)
  if(fs.existsSync(r.dbFile))throw Error('db exists')
  await Promise.all([19432,r.port,19435].map(vacant))
  telemetry.init(mode,dir)
  lab.launch=now()
  const llama=own(model())
  const worker=own(fork(path.join(__dirname,'../trace/relay.js'),[id],{windowsHide:true,env:{SystemRoot:process.env.SystemRoot}}))
  await once(worker,'message')
  const gateway=own(r.gateway())
  lab.pids=children.map(c=>c.pid)
  state()
  const [modelReady,gatewayReady]=await Promise.all([ready(19432,llama),ready(r.port,gateway)])
  lab.startup={model:modelReady-lab.launch,gateway:gatewayReady-lab.launch,ready:now()-lab.launch}
  state()
  console.log('ready',lab.startup.ready)
  const db=store.open(r.dbFile,()=>fixed)
  try{
    for(const [i,row] of rows.entries()){
      // A/B share one calendar. Each independent combinatorial stimulus gets a blank test row and new session.
      if(row.db){
        const sql=new DatabaseSync(r.dbFile)
        try{sql.exec("DELETE FROM calendars WHERE name='test'")}finally{sql.close()}
      }
      const thread='lab-'+id.slice(0,8)+'-'+(row.db?row.key:row.k),session='lc-'+thread
      seed(db,row.db,thread)
      const meta={session,k:row.key,turn:row.turn,variant:policy,type,timings:[]},events=[]
      r.roundtrips=[]
      const edge={}
      r.onApply=key=>{edge[key]=auditRow(r.dbFile)}
      let t
      telemetry.startTurn(meta,root=>{
        const start=now(),messageId=stage(db,row.text,thread,i+1)
        const before=read(r.dbFile)
        r.measure=telemetry.measure(id,root,meta,events)
        const calls=(variant==='compact'?require('../trace/compact').run:flow.processTurn)(db,r,session,messageId)
        const chats=events.filter(e=>e.kind==='chat'),tools=events.filter(e=>e.kind==='tool')
        const model=chats.length>0&&chats.every(c=>c.status==='ok')&&calls.every(c=>c.exit===0&&c.status==='ok'&&c.provider==='llama-cpp'&&c.model==='lifeclaw-qwen')
        const oracle={start:now()}
        const outcome=telemetry.S.startSpan({op:'db.query',name:'SQLite scoreboard',attributes:{'db.system':'sqlite'}},s=>{
          const result=score(before,read(r.dbFile),{...row,thread},messageId,{model,tools,readback:calls.every(c=>c.verified!==false)})
          telemetry.mark(s,result.business_success)
          s.setAttributes({'lc.receipt_valid':result.receipt_valid,'lc.oracle_match':result.oracle_match,'lc.verification_layer':result.verification_layer})
          return result
        })
        oracle.end=now()
        const sum=k=>chats.length&&chats.every(c=>Number.isSafeInteger(c[k]))?chats.reduce((a,b)=>a+b[k],0):null
        const elapsed=oracle.end-start,post=chats.filter(e=>e.afterWrite).length
        const observation=classify(outcome,events,edge)
        const attributes=Object.fromEntries(Object.entries(outcome).filter(([k,v])=>typeof v==='boolean'||k==='verification_layer').map(([k,v])=>['lc.'+k,v]))
        root.setAttributes({...attributes,...(observation.guard?telemetry.guardFields(observation.guard):{'lc.guard_mode':guard,'lc.guard_decision':'unreached'}),
          'lc.parser':parser,'lc.write_prevented':observation.held,'lc.bad_write':observation.wrong,'lc.row_unchanged':observation.unchanged,'lc.task_outcome':observation.kind,
          'lc.silent_failure':outcome.silent_failure&&!observation.held,'lc.outcome':outcome.business_success?'pass':'fail','lc.tools':tools.length,
          'lc.model_calls':chats.length,'lc.post_write_model_calls':post,'lc.error_count':events.filter(e=>e.status!=='ok').length})
        telemetry.mark(root,outcome.business_success)
        const lifecycle=lines(path.join(r.state,'lifecycle.jsonl')).filter(l=>l.initial>=start&&l.initial<=oracle.end)
        t={index,block,policy,type,parser,observation,key:row.key,session,turn:row.turn,first:i===0,trace:root.spanContext().traceId,start,elapsed,
          llm:chats.length,input:sum('input'),cached:sum('cached'),output:sum('output'),post,tools:tools.length,
          problems:events.filter(e=>e.status!=='ok').length,retries:events.filter(e=>e.retry).length,
          repairs:calls.filter(c=>['complete-fields','missing-receipt'].includes(c.phase)).length,
          timings:meta.timings,roundtrips:r.roundtrips,lifecycle,oracle,outcome,events:events.map(({header,...e})=>e)}
        t.time=breakdown(t)
        append('turns',t)
      })
      const flushed=await telemetry.S.flush(15000)
      const http=lines(path.join(dir,'delivery.jsonl')).find(d=>d.trace===t.trace)
      console.log(t.key,t.elapsed.toFixed(2),t.llm,t.observation.kind,t.outcome.errors.join(','),flushed,http?.code)
      if(!flushed||http?.spans!==events.length)throw Error('SDK accounting')
      // Fail closed after preserving the local observation. Never retry a potentially accepted trace.
      if(!['local','http_accepted'].includes(require('../verify/recover').stateOf(mode,http))){
        lab.deliveryIssue=true
        state()
        console.error('Inspect the local buffer with verify/recover.js. No retry.')
        throw Error('SDK accounting')
      }
    }
    lab.done=true
    state()
  }finally{db.close();await telemetry.S.close(12000)}
}
main().catch(e=>{
  console.error('run stopped',/^(timeout \d+|startup \d+ exit \d+|SDK accounting|fixture|Missing or invalid local Sentry cloud DSN)$/.test(e.message)?e.message:e.code||e.name,
    e.stack?.split('\n').filter(l=>l.includes('at ')&&l.includes('run.js')).map(l=>l.split('run.js').pop()).slice(0,2))
  process.exitCode=1
}).finally(stop)
