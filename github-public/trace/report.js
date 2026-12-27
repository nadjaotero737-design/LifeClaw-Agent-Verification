'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const base=path.join(__dirname,'../.local/bench')
const sum=(list,f)=>list.reduce((v,row)=>v+f(row),0)
const lines=(d,k)=>fs.readFileSync(path.join(d,k+'.jsonl'),'utf8').trim().split('\n').map(l=>JSON.parse(l))
function audit(label){
  assert.match(label,/^[0-9a-f]{8}$/)
  const dirs=fs.readdirSync(base).filter(s=>s.startsWith(label))
  assert.equal(dirs.length,1)
  const dir=path.join(base,dirs[0])
  const turns=lines(dir,'turns'),sdk=lines(dir,'sdk'),delivery=lines(dir,'delivery')
  assert.equal(sdk.length,turns.length)
  assert.equal(delivery.length,turns.length)
  assert.equal(new Set(turns.map(t=>t.trace)).size,turns.length)
  for(const [i,t] of turns.entries()){
    const root=sdk[i].find(([h])=>h.type==='transaction')[1],trace=root.contexts.trace
    const ai=sdk[i].find(([h])=>h.type==='span')?.[1].items||[]
    assert.equal(trace.trace_id,t.trace)
    assert.equal(trace.data['gen_ai.conversation.id'],t.session)
    assert.equal(trace.op,'gen_ai.invoke_agent')
    assert.equal(delivery[i].trace,t.trace)
    assert.equal(delivery[i].mode,t.mode)
    if(t.mode==='send')assert(delivery[i].code>=200&&delivery[i].code<300&&!delivery[i].limited,'No clean ingestion receipt')
    const verify=root.spans.find(x=>x.op==='db.query')
    assert(verify)
    assert.equal(verify.data['lc.outcome'],t.errors.length?'fail':'pass')
    for(const s of root.spans){
      assert.equal(s.parent_span_id,trace.span_id)
      assert.equal(s.trace_id,t.trace)
    }
    assert.equal(ai.length,t.events.length)
    for(const e of t.events){
      const [id,pid]=e.header.split('-')
      assert.equal(id,t.trace)
      const parent=root.spans.find(s=>s.span_id===pid)
      assert(parent&&parent.op==='agent.phase')
      const s=ai.find(x=>x.parent_span_id===pid&&Math.abs(x.start_timestamp-e.start)<.001&&x.name===(e.kind==='chat'?'chat lifeclaw-qwen':'execute_tool '+e.name))
      assert(s&&s.trace_id===id)
      assert.equal(s.attributes['gen_ai.conversation.id'].value,t.session)
      assert.equal(s.attributes['lc.outcome'].value,e.status)
      assert(Math.abs(s.end_timestamp-e.end)<.001)
      if(e.kind==='chat'){
        assert.equal(s.attributes['gen_ai.usage.input_tokens'].value,e.input)
        assert.equal(s.attributes['gen_ai.usage.output_tokens'].value,e.output)
      }
    }
    assert(t.complete)
    const chat=t.events.filter(e=>e.kind==='chat')
    assert.equal(sum(chat,e=>e.input),t.input)
    assert.equal(sum(chat,e=>e.output),t.output)
    assert.equal(t.llm,chat.length)
  }
  for(const k of new Set(turns.map(t=>t.k))){
    const pair=turns.filter(t=>t.k===k)
    assert.deepEqual(pair.map(t=>t.turn),[1,2])
    assert.equal(pair[0].session,pair[1].session)
  }
  const events=turns.flatMap(t=>t.events)
  const chats=events.filter(e=>e.kind==='chat')
  const good=turns.filter(t=>!t.errors.length).length
  const result={label,variant:turns[0].variant,mode:turns[0].mode,order:turns.map(t=>t.k+t.turn).join('-'),
    turns:turns.length,good,seconds:sum(turns,t=>t.elapsed),wait:sum(turns,t=>t.wait),
    tools:events.length-chats.length,toolSeconds:sum(events.filter(e=>e.kind==='tool'),e=>e.end-e.start),
    llm:chats.length,input:sum(chats,c=>c.input),output:sum(chats,c=>c.output),
    cached:chats.every(c=>Number.isSafeInteger(c.cached))?sum(chats,c=>c.cached):null,
    afterWrite:chats.filter(e=>e.afterWrite).length,failures:sum(turns,t=>t.failures)}
  return {result,turns,delivery,sdk}
}
function median(rows,k){
  const values=rows.map(r=>r[k]).sort((a,b)=>a-b),mid=values.length>>1
  return values.length%2?values[mid]:(values[mid-1]+values[mid])/2
}
function report(labels){
  assert(labels.length&&new Set(labels).size===labels.length)
  const runs=labels.map(audit)
  const rows=runs.map(r=>r.result)
  const summaries={}
  for(const v of ['baseline','compact']){
    const list=rows.filter(r=>r.variant===v)
    if(!list.length)continue
    summaries[v]={runs:list.length,turns:sum(list,r=>r.turns),passed:sum(list,r=>r.good)}
    for(const k of ['seconds','wait','tools','toolSeconds','llm','input','output','cached','afterWrite','failures']){
      summaries[v][k]=median(list,k)
    }
  }
  return {summaries,rows,runs}
}
if(require.main===module){
  const {summaries,rows}=report(process.argv.slice(2))
  console.table(rows)
  console.table(summaries)
  if(rows.some(r=>r.turns!==r.good))process.exitCode=2
}
module.exports={audit,report,median,sum}
