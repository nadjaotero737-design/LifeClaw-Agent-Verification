'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const path=require('node:path'),fs=require('node:fs')
const {spawnSync}=require('node:child_process')
const S=require('../lifeclaw/store'),M=require('../lifeclaw/semantic')
const flow=require('../tools/workflow'),compact=require('../trace/compact')
const clock=()=>Date.parse('2026-12-20T08:00:00Z')
function fixture(t,kind,turn){
  const id=crypto.randomUUID().replaceAll('-','')
  const file=path.resolve(__dirname,'../.local/verification-'+id+'.sqlite')
  fs.mkdirSync(path.dirname(file),{recursive:true})
  const store=S.open(file,clock)
  t.after(()=>{
    store.close()
    for(const suffix of ['','-wal','-shm'])fs.rmSync(file+suffix,{force:true})
  })
  const {messageId}=store.transaction('test',data=>M.stage(data,{thread:'guard',text:flow.cases[kind][turn],measure:true},clock())).result
  const read=()=>store.read('test').inbox.find(x=>x.message.id===messageId)
  function request(name,args={}){
    const req={jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:{messageId,...args}}}
    const result=spawnSync(process.execPath,[path.join(__dirname,'../integration/mcp.js'),'--verify='+id,'--historical','--propose-only'],
      {input:JSON.stringify(req)+'\n',encoding:'utf8',timeout:10000})
    assert.equal(result.status,0)
    return JSON.parse(result.stdout).result
  }
  return {store,messageId,read,request}
}
test('An invented date cannot persist even a proposal. A valid clarification can follow.',t=>{
  const {store,read,request}=fixture(t,'A',0)
  assert(request('get_context').structuredContent)
  const base={topic:'departure',confidence:.95}
  assert(request('submit_interpretation',{...base,day:'2026-12-21',start:'17:00',agreed:true,intent:'create'}).isError)
  assert.equal(read().steps.at(-1).cause,'ungrounded')
  assert(!read().proposal)
  assert(request('submit_interpretation',{...base,intent:'clarify',agreed:false}).structuredContent)
  assert.equal(read().proposal.args.intent,'clarify')
  assert(!read().applied)
  assert.equal(store.read('test').events.length,0)
})
test('Negation denies clarify before persistence and a repeatedly denied agent stops after one repair',t=>{
  const {store,read,request,messageId}=fixture(t,'B',1)
  let attempts=0
  // Local control-flow test double. No model, network, telemetry or benchmark records.
  const calls=compact.run(store,{call(){
    if(!attempts++)assert(request('get_context').structuredContent)
    assert(request('submit_interpretation',{topic:'meeting',confidence:.8,intent:'clarify',agreed:false}).isError)
    assert.equal(read().steps.at(-1).cause,'blocked')
    return {status:0,stdout:JSON.stringify({status:'ok'})}
  }},'guard',messageId)
  assert.deepEqual(calls.map(c=>c.phase),['propose','complete-fields'])
  assert.equal(attempts,2)
  assert(!read().proposal&&!read().applied)
  assert.equal(calls.at(-1).verified,false)
})
test('An uncertain result does not trigger a retry or a write',t=>{
  const {store,read,request,messageId}=fixture(t,'A',0)
  let attempts=0
  const calls=compact.run(store,{call(){
    attempts++
    assert(request('get_context').structuredContent)
    assert(request('submit_interpretation',{topic:'departure',confidence:.8,intent:'create',agreed:true}).isError)
    return {status:null,stdout:''}
  }},'guard',messageId)
  assert.equal(attempts,1)
  assert.equal(calls[0].verified,false)
  assert(!read().proposal&&!read().applied)
})
