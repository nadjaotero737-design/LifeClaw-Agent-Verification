'use strict'
// A local SDK buffer has no remote acknowledgment. Keep this validator separate
// from the locked audit for cloud deliveries, whose only accepted code is 200.
const a=require('node:assert/strict')
const near=(x,y,n=1e-5)=>a(Number.isFinite(x)&&Math.abs(x-y)<n)
const {checkTime}=require('../verify/audit')
module.exports=function inspectLocal(t,items,d){
 a.equal(t.type,'lc17_clock')
 a.deepEqual(d,{mode:'local',routed:false,limited:false,code:0,trace:t.trace,spans:t.events.length})
 const roots=items.filter(([h])=>h.type==='transaction')
 a.equal(roots.length,1)
 const tx=roots[0][1],root=tx.contexts.trace,b=root.data
 a.equal(root.trace_id,t.trace);a.equal(root.op,'gen_ai.invoke_agent')
 a.equal(root.status==='ok',t.outcome.business_success)
 a.equal(t.outcome.business_success,t.outcome.errors.length===0)
 near(tx.timestamp-tx.start_timestamp,t.elapsed,.2)
 const ai=items.filter(([h])=>h.type==='span').flatMap(([,s])=>s.items).sort((x,y)=>x.start_timestamp-y.start_timestamp)
 a.equal(ai.length,t.events.length)
 const ids=[root,...tx.spans,...ai].map(s=>s.span_id)
 a.equal(new Set(ids).size,ids.length)
 ids.forEach(id=>a.match(id,/^[a-f0-9]{16}$/))
 const phases=tx.spans.filter(s=>s.op==='agent.phase'),db=tx.spans.filter(s=>s.op==='db.query')
 a.equal(phases.length,t.timings.length);a.equal(db.length,1)
 for(const s of tx.spans){a.equal(s.trace_id,t.trace);a.equal(s.parent_span_id,root.span_id)}
 for(const k of ['receipt_valid','oracle_match'])a.equal(db[0].data['lc.'+k],t.outcome[k])
 for(const [k,v] of Object.entries(t.outcome))if(typeof v==='boolean'||k==='verification_layer')a.equal(b['lc.'+k],v)
 a.equal(b['gen_ai.conversation.id'],t.session);a.equal(b['gen_ai.request.model'],'lifeclaw-qwen')
 const chats=[],tools=[]
 for(const [i,s] of ai.entries()){
  const e=t.events[i],get=k=>s.attributes[k]?.value
  near(s.start_timestamp,e.start);near(s.end_timestamp,e.end);a.equal(s.trace_id,t.trace)
  const p=phases.find(x=>x.span_id===s.parent_span_id)
  a(p&&p.data['lc.phase']===e.phase);a.equal(get('lc.phase'),e.phase)
  a.equal(get('gen_ai.conversation.id'),t.session);a.equal(get('lc.outcome'),e.status)
  a.equal(get('gen_ai.provider.name'),'llama.cpp');a.equal(s.status==='ok',e.status==='ok')
  a.equal(get('lc.case'),t.key);a.equal(get('lc.variant'),t.policy)
  if(e.kind==='chat'){
   chats.push(e);a.equal(get('sentry.op'),'gen_ai.chat');a.equal(get('lc.http'),e.code)
   a.equal(get('gen_ai.request.model'),'lifeclaw-qwen');a.equal(get('lc.messages'),e.messages)
   for(const [k,n] of [['input','input_tokens'],['output','output_tokens'],['cached','cache_read.input_tokens']]){
    a.equal(get('gen_ai.usage.'+n),e[k]);a(Number.isSafeInteger(e[k])&&e[k]>=0)
   }
   a(e.cached<=e.input);a.equal(get('lc.after_write'),e.afterWrite)
   a.equal(e.afterWrite,tools.some(x=>x.name==='apply_proposal'&&x.status==='ok'&&x.end<=e.start))
  }else{
   a.equal(e.kind,'tool');tools.push(e);a.equal(get('sentry.op'),'gen_ai.execute_tool')
   a.equal(get('gen_ai.tool.name'),e.name);a.equal(get('lc.retry'),e.retry)
  }
 }
 for(const k of ['input','cached','output'])a.equal(t[k],chats.reduce((n,e)=>n+e[k],0))
 a.equal(t.tools,tools.length);a.equal(t.llm,chats.length);a.equal(t.post,chats.filter(e=>e.afterWrite).length)
 a.equal(t.problems,t.events.filter(e=>e.status!=='ok').length);a.equal(t.retries,tools.filter(e=>e.retry).length)
 a.equal(t.outcome.tool_success,tools.length>0&&tools.every(x=>x.status==='ok'))
 const o=t.outcome
 a.equal(o.silent_failure,o.model_success&&!o.business_success&&(o.tool_success||require('node:util').isDeepStrictEqual(o.before,o.after)))
 for(const [k,v] of Object.entries({tools:t.tools,model_calls:t.llm,post_write_model_calls:t.post,error_count:t.problems,variant:t.policy,experiment_type:t.type,case:t.key,turn:t.turn}))a.equal(b['lc.'+k],v)
 checkTime(t)
}
