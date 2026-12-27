'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {metrics}=require('../trace/relay')
test('Fragmented SSE retains last non-null usage including zeros and drops all content',()=>{
  const text=[
    {choices:[{delta:{content:'CANARY'},finish_reason:null}],usage:{prompt_tokens:2}},
    {choices:[{delta:{tool_calls:[{arguments:'CANARY'}]},finish_reason:'tool_calls'}]},
    {usage:{prompt_tokens:30,completion_tokens:0,prompt_tokens_details:{cached_tokens:0}},timings:{prompt_ms:3,predicted_ms:0}},
    {usage:null}].map(o=>'data: '+JSON.stringify(o)+'\r\n\r\n').join('')+'data: [DONE]'
  for(const size of [1,2,7,23,2000]){
    const m=metrics()
    for(let i=0;i<text.length;i+=size)m.add(text.slice(i,i+size))
    const row=m.read()
    assert.deepEqual([row.input,row.output,row.cached,row.prefill,row.decode,row.finish],[30,0,0,3,0,'tool_calls'])
    assert.equal(row.tool,true)
    assert(!JSON.stringify(row).includes('CANARY'))
  }
})
test('Missing accounting stays missing. Never estimate from prompt length.',()=>{
  const m=metrics()
  m.add('data: {bad}\n\ndata: {"usage":null}\n\ndata: [DONE]')
  assert.equal(m.read().input,undefined)
  const n=metrics()
  n.add('{"usage":{"prompt_tokens":35,"completion_tokens":12}}')
  assert.equal(n.read().output,12)
})
