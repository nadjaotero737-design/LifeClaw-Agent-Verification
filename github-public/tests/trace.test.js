'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {filter}=require('../trace/telemetry'),{eligible}=require('../trace/compact')
const {spawnSync}=require('node:child_process')
const path=require('node:path')
test('Sentry transport strips device, prompt, raw parameters, errors and host',()=>{
  const forbidden='CANARY',data={'gen_ai.usage.input_tokens':15,'gen_ai.input.messages':forbidden,'lc.unknown':forbidden}
  const out=filter([{dsn:forbidden,trace:{user_id:forbidden}},[
    [{type:'transaction'},{contexts:{trace:{data},os:{name:forbidden}},user:forbidden,server_name:forbidden,
      request:{url:forbidden},spans:[{description:'SQLite verify calendar',data}]}],
    [{type:'span'},{version:2,items:[{attributes:data,links:forbidden}]}],
    [{type:'event'},{message:forbidden}]
  ]])
  assert(!JSON.stringify(out).includes(forbidden))
  assert.equal(out[1].length,2)
  assert.equal(out[1][0][1].spans.length,1)
  assert.equal(out[1][1][1].items[0].attributes['gen_ai.usage.input_tokens'],15)
})
test('Controller rejects stale, duplicate, destructive, unchecked and mismatched mutations',()=>{
  const c={constraints:{day:'2026-12-21',start:'17:30'},candidates:[]}
  const a={...c.constraints,messageId:'sample',agreed:true,intent:'create'}
  const box={message:{id:a.messageId},proposal:{rev:3,args:a},checked:{...a,rev:2},
    steps:[{name:'get_context'},{name:'check_conflicts',conflict:false}]}
  assert(eligible(box,3,c))
  for(const change of [{applied:true},{checked:null},{checked:{...a,rev:1}},{steps:[]},
    {proposal:{rev:3,args:{...a,intent:'cancel'}}},{proposal:{rev:3,args:{...a,start:'17:31'}}}]){
    assert(!eligible({...box,...change},3,c))
  }
  assert(!eligible(box,4,c))
  assert(!eligible(box,3,{...c,constraints:{...c.constraints,blocked:'negative'}}))
})
test('Proposal-only MCP profile refuses application even when addressed directly',()=>{
  const input=[{id:1,method:'tools/list'},{id:2,method:'tools/call',params:{name:'apply_proposal',arguments:{messageId:'x',proposalId:'y'}}}].map(x=>JSON.stringify(x)+'\n').join('')
  const result=spawnSync(process.execPath,[path.join(__dirname,'../integration/mcp.js'),'--memory','--verify='+'1'.repeat(32),'--propose-only'],{input,encoding:'utf8'})
  assert.equal(result.status,0)
  const [list,call]=result.stdout.trim().split('\n').map(l=>JSON.parse(l).result)
  assert.deepEqual(list.tools.map(t=>t.name),['get_context','check_conflicts','submit_interpretation'])
  assert(call.isError)
})
