'use strict'
const path=require('node:path'),fs=require('node:fs'),net=require('node:net')
const {fork}=require('node:child_process'),{once}=require('node:events')
const {setTimeout:delay}=require('node:timers/promises')
const {runtime,model}=require('../tools/runtime')
const store=require('../lifeclaw/store'),semantic=require('../lifeclaw/semantic')
const flow=require('../tools/workflow'),{inspect}=require('./oracle')
const {folder,now}=require('./bridge')
const clock=()=>Date.parse('2026-12-20T08:00:00Z')
const log=(dir,name,obj)=>fs.appendFileSync(path.join(dir,name+'.jsonl'),JSON.stringify(obj)+'\n')
const arg=(key,defaultValue)=>process.argv.find(a=>a.startsWith('--'+key+'='))?.split('=')[1]||defaultValue
const variant=arg('variant','baseline'),mode=arg('telemetry','off'),cases=arg('cases','AB')
const lab=process.env.LIFECLAW_LAB=crypto.randomUUID().replaceAll('-','')
const dir=folder(lab),label=lab.slice(0,8)
const children=[]
async function vacant(port){
  const server=net.createServer().listen(port,'127.0.0.1')
  await once(server,'listening')
  await new Promise(resolve=>server.close(resolve))
}
async function ready(port,child){
  for(let i=0;i<120;i++){
    if(child.exitCode!==null)throw Error('startup '+port+' exit '+child.exitCode)
    if(await fetch('http://127.0.0.1:'+port+'/health',{signal:AbortSignal.timeout(1000)}).then(r=>r.ok,()=>false))return
    await delay(500)
  }
  throw Error('timeout '+port)
}
function own(child){children.push(child);return child}
function stop(){for(const child of children.reverse())if(child.exitCode===null&&!child.killed)child.kill()}
process.once('exit',stop)
process.once('SIGINT',()=>process.exit(130))
async function main(){
  if(!['off','local','send'].includes(mode)||!['baseline','compact'].includes(variant)||!/^A$|^B$|^AB$|^BA$/.test(cases))throw Error('options')
  process.env.LIFECLAW_VARIANT=variant
  process.env.LIFECLAW_FROZEN='yes'
  process.env.LIFECLAW_INSTRUMENT=mode==='off'?'no':'yes'
  delete process.env.LIFECLAW_FILM
  fs.mkdirSync(dir,{recursive:true})
  const telemetry=mode==='off'?null:require('./telemetry')
  telemetry?.init(mode,dir)
  const r=runtime('verify')
  if(fs.existsSync(r.dbFile))throw Error('db exists')
  console.log('LifeClaw',label,variant,mode,cases)
  await Promise.all([19432,r.port,...(telemetry?[19435]:[])].map(vacant))
  const llama=own(model())
  if(telemetry){
    const worker=own(fork(path.join(__dirname,'relay.js'),[lab],{windowsHide:true,env:{SystemRoot:process.env.SystemRoot}}))
    await once(worker,'message')
  }
  const gateway=own(r.gateway())
  await Promise.all([ready(19432,llama),ready(r.port,gateway)])
  console.log('Ready. OpenClaw 2026.12.17 / Qwen3 4B / llama.cpp')
  const db=store.open(r.dbFile,clock)
  try{
    for(const k of cases){
      const thread='lab-'+label+'-'+k,session='lc-'+thread
      for(const [i,text] of flow.cases[k].entries()){
        const meta={session,k,turn:i+1,variant},events=[]
        function run(root){
          const start=now(),previous=db.read('test'),before=flow.snapshot(previous,thread)
          const {messageId}=db.transaction('test',data=>semantic.stage(data,{text,thread,measure:true},clock()+1000*(2*cases.indexOf(k)+i))).result
          if(root)r.measure=telemetry.measure(lab,root,meta,events)
          const calls=(variant==='compact'?require('./compact').run:flow.processTurn)(db,r,session,messageId)
          const verify=()=>inspect(r.dbFile,thread,messageId,before,k,i,calls,previous.events)
          const outcome=root?telemetry.S.startSpan({op:'db.query',name:'SQLite verify calendar',attributes:{'db.system':'sqlite'}},s=>{
            const o=verify()
            telemetry.mark(s,!o.errors.length)
            s.setAttributes({'lc.count':o.count,'lc.version':o.version,'lc.state':o.state,'lc.stable_identity':o.stable,
              'lc.applied':o.applied,'lc.intent':o.intent,'lc.receipts':o.steps.length,'lc.outcome':o.errors.length?'fail':'pass'})
            return o
          }):verify()
          const elapsed=now()-start
          const chats=events.filter(r=>r.kind==='chat'),tools=events.filter(r=>r.kind==='tool')
          const trace=root?.spanContext().traceId
          const sum=k=>chats.every(c=>Number.isSafeInteger(c[k]))&&chats.length?chats.reduce((a,b)=>a+b[k],0):null
          const complete=!!root&&chats.length>0&&sum('input')!==null&&sum('output')!==null&&
            calls.every(c=>chats.some(x=>x.phase===c.phase))&&outcome.steps.filter(n=>n!=='rejected').every(n=>tools.some(t=>t.name===n&&t.status==='ok'))
          const summary={...meta,trace,start,elapsed,mode,complete,phases:calls.map(c=>c.phase),llm:chats.length,
            input:sum('input'),output:sum('output'),wait:chats.reduce((v,c)=>v+c.end-c.start,0),
            tools:tools.map(t=>t.name+':'+t.status),failures:events.filter(e=>e.status!=='ok').length,
            errors:outcome.errors,state:outcome.state,version:outcome.version,stable:outcome.stable,intent:outcome.intent,applied:outcome.applied}
          // In off mode there is no measurement. A zero would imply no work occurred.
          if(!root)Object.assign(summary,{complete:null,llm:null,wait:null,tools:null,failures:null})
          if(root){
            root.setAttributes({'lc.outcome':outcome.errors.length?'fail':'pass','lc.tools':tools.length,'lc.model_calls':chats.length,'lc.error_count':summary.failures})
            telemetry.mark(root,!outcome.errors.length&&complete)
          }
          log(dir,'turns',{...summary,events})
          console.log(JSON.stringify(summary))
          if(outcome.errors.length||root&&!complete)process.exitCode=2
        }
        if(telemetry)telemetry.startTurn(meta,run)
        else run()
        if(telemetry){
          const flushed=await telemetry.S.flush(15000)
          const status=fs.existsSync(path.join(dir,'delivery.jsonl'))?
            JSON.parse(fs.readFileSync(path.join(dir,'delivery.jsonl'),'utf8').trim().split('\n').at(-1)):null
          const last=JSON.parse(fs.readFileSync(path.join(dir,'turns.jsonl'),'utf8').trim().split('\n').at(-1))
          if(!flushed||status?.trace!==last.trace||status.spans!==events.length)throw Error('SDK accounting')
          if(mode==='send'){
            console.log('Sentry HTTP',status.code,'limited',status.limited)
            if(status.code<200||status.code>=300||status.limited)throw Error('ingestion unconfirmed')
          }
        }
      }
    }
  }finally{db.close();if(telemetry)await telemetry.S.close(10000)}
}
main().catch(e=>{
  const msg=/^(options|SDK accounting|ingestion unconfirmed|timeout \d+|startup \d+ exit \d+|Missing or invalid local Sentry cloud DSN|db exists|invalid trace)$/.test(e.message)?e.message:e.code||e.name
  console.error('Lab stopped',msg,e.stack?.split('\n').filter(l=>l.includes('at ')&&l.includes('trace\\')).map(l=>l.split('trace\\').pop()).slice(0,2))
  process.exitCode=1
}).finally(stop)
