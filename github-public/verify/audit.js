'use strict'
// A second implementation, operating on the saved measurements only. No MCP, network or SDK.
const a=require('node:assert/strict')
const {entry,cohort}=require('./schedule'),{load}=require('./design')
const {audit}=require('./pair-audit'),{assertions,distributions}=require('./metrics')
const near=(x,y,tol=1e-5)=>a(Number.isFinite(x)&&Number.isFinite(y)&&Math.abs(x-y)<tol,'time mismatch '+x+' vs '+y)
const unique=(xs,label)=>a.equal(new Set(xs).size,xs.length,label)
function checkTime(t){
  // Independent interval subtraction. Spend each part of the window only once.
  let free=[[t.start,t.start+t.elapsed]]
  const clock={modelHTTP:0,mcpHandler:0,mcpTransport:0,oracle:0,spawnToPreload:0,cliBeforeConnect:0,gatewayConnect:0,cliAfterClose:0,unattributed:0}
  function spend(k,x,y){
    if(!Number.isFinite(x)||!Number.isFinite(y)||y<=x)return
    free=free.flatMap(([l,r])=>{
      const i=Math.max(x,l),j=Math.min(y,r)
      if(i>=j)return [[l,r]]
      clock[k]+=j-i
      return [[l,i],[j,r]].filter(([u,v])=>v>u)
    })
  }
  for(const e of t.events)spend(e.kind==='chat'?'modelHTTP':'mcpHandler',e.start,e.end)
  for(const e of t.roundtrips)spend('mcpTransport',e.start,e.end)
  spend('oracle',t.oracle.start,t.oracle.end)
  for(const p of t.timings.filter(p=>p.phase!=='receipt')){
    const l=t.lifecycle.find(l=>l.initial>=p.start&&l.initial<=p.end)
    if(!l)continue
    spend('spawnToPreload',p.start,l.initial)
    spend('cliBeforeConnect',l.initial,l.sockets[0]?.start)
    for(const s of l.sockets)spend('gatewayConnect',s.start,s.connected)
    spend('cliAfterClose',l.sockets.at(-1)?.end,p.end)
  }
  clock.unattributed=free.reduce((s,[x,y])=>s+y-x,0)
  for(const [k,n] of Object.entries(clock))near(n,t.time[k])
  near(Object.values(t.time).reduce((s,n)=>s+n,0),t.elapsed)
}
function inspectTrace(t,items,d){
  const tx=items.find(([h])=>h.type==='transaction')[1],root=tx.contexts.trace,b=root.data
  const children=items.filter(([h])=>h.type==='span').flatMap(([,s])=>s.items)
  const phases=tx.spans.filter(s=>s.op==='agent.phase'),db=tx.spans.filter(s=>s.op==='db.query')
  a.equal(root.trace_id,t.trace);a.equal(root.op,'gen_ai.invoke_agent')
  a.equal(b['gen_ai.conversation.id'],t.session);a.equal(b['lc.case'],t.key)
  a.equal(b['lc.variant'],t.policy);a.equal(b['lc.experiment_type'],t.type);a.equal(b['lc.turn'],t.turn)
  a.equal(d.mode,'send');a.equal(d.code,200);a.equal(d.limited,false)
  a.equal(b['gen_ai.provider.name'],'llama.cpp');a.equal(b['gen_ai.request.model'],'lifeclaw-qwen')
  a.equal(d.trace,t.trace);a.equal(d.spans,children.length);a.equal(children.length,t.events.length)
  near(tx.timestamp-tx.start_timestamp,t.elapsed,0.2)
  a.equal(phases.length,t.timings.length);a.equal(db.length,1)
  a.equal(db[0].data['lc.receipt_valid'],t.outcome.receipt_valid)
  a.equal(db[0].data['lc.oracle_match'],t.outcome.oracle_match)
  for(const s of tx.spans){a.equal(s.trace_id,t.trace);a.equal(s.parent_span_id,root.span_id)}
  unique([root,...tx.spans,...children].map(s=>s.span_id),'span id')
  for(const [k,v] of Object.entries(t.outcome))if(typeof v==='boolean'||k==='verification_layer')a.equal(b['lc.'+k],v,k)
  a.equal(t.outcome.business_success,t.outcome.errors.length===0)
  a.deepEqual(t.outcome.errors,t.outcome.checks.filter(r=>!r[2]).map(r=>r.slice(0,2).join('.')))
  a.equal(root.status==='ok',t.outcome.business_success)
  const chats=[],tools=[]
  for(const [i,s] of children.sort((x,y)=>x.start_timestamp-y.start_timestamp).entries()){
    const e=t.events[i],get=k=>s.attributes[k]?.value
    near(s.start_timestamp,e.start);near(s.end_timestamp,e.end);a.equal(s.trace_id,t.trace)
    const p=phases.find(x=>x.span_id===s.parent_span_id)
    a(p&&p.data['lc.phase']===e.phase);a.equal(get('lc.phase'),e.phase)
    a.equal(get('gen_ai.conversation.id'),t.session);a.equal(get('lc.outcome'),e.status)
    a.equal(get('gen_ai.provider.name'),'llama.cpp');a.equal(s.status==='ok',e.status==='ok')
    a.equal(get('lc.case'),t.key);a.equal(get('lc.variant'),t.policy)
    if(get('sentry.op')==='gen_ai.chat'){
      chats.push(e);a.equal(e.kind,'chat');a.equal(get('lc.http'),e.code);a.equal(get('gen_ai.request.model'),'lifeclaw-qwen')
      a(e.cached<=e.input);a.equal(get('lc.messages'),e.messages)
      for(const [k,n] of [['input','input_tokens'],['output','output_tokens'],['cached','cache_read.input_tokens']])
        a.equal(get('gen_ai.usage.'+n),e[k],n)
      a.equal(get('lc.after_write'),e.afterWrite)
      a.equal(e.afterWrite,tools.some(x=>x.name==='apply_proposal'&&x.status==='ok'&&x.end<=e.start))
    }else{
      tools.push(e);a.equal(e.kind,'tool');a.equal(get('sentry.op'),'gen_ai.execute_tool')
      a.equal(get('gen_ai.tool.name'),e.name);a.equal(get('lc.retry'),e.retry)
    }
  }
  for(const k of ['input','cached','output'])a.equal(t[k],chats.length&&chats.every(e=>Number.isSafeInteger(e[k]))?chats.reduce((s,e)=>s+e[k],0):null)
  a.equal(t.outcome.tool_success,tools.length>0&&tools.every(x=>x.status==='ok'))
  a.equal(t.outcome.silent_failure,t.outcome.model_success&&!t.outcome.business_success&&(t.outcome.tool_success||require('node:util').isDeepStrictEqual(t.outcome.before,t.outcome.after)))
  a.equal(t.tools,tools.length);a.equal(t.llm,chats.length);a.equal(t.post,chats.filter(e=>e.afterWrite).length)
  a.equal(t.problems,t.events.filter(e=>e.status!=='ok').length);a.equal(t.retries,tools.filter(e=>e.retry).length)
  for(const [k,v] of Object.entries({tools:t.tools,model_calls:t.llm,post_write_model_calls:t.post,error_count:t.problems}))a.equal(b['lc.'+k],v)
  checkTime(t)
}
function checkController(c){
  // Enumerate by allowed sequences, independently of controller.exclude().
  const valid=new Map(),key=r=>['intent','policy','revision','attempt','response','slot'].map(k=>r[k]).join('/')
  for(const i of ['create','clarify','ignore'])for(const p of ['writer','restricted']){
    const add=(v,n,r,s,x)=>valid.set([i,p,v,n,r,s].join('/'),x)
    add('current','first','delivered','clear',p==='writer'?'verified':'correct_refusal')
    for(const n of ['first','duplicate'])add('stale',n,'delivered','clear','correct_refusal')
    if(p==='writer')add('current','first','lost','clear','uncertain_commit')
    if(i==='create')add('current','first','delivered','busy','conflict_stop')
  }
  const all=[...c.executed,...c.excluded].map(x=>key(x.row))
  unique(all,'combination');a.equal(all.length,96)
  a.deepEqual(new Set(c.executed.map(x=>key(x.row))),new Set(valid.keys()))
  for(const x of c.excluded){
    a(x.why.length>0);for(const [k,v] of Object.entries(c.domains))a(v.includes(x.row[k]))
  }
  for(const x of c.executed){
    a.equal(x.expected,valid.get(key(x.row)))
    const last=x.tools.at(-1)
    if(x.expected==='correct_refusal'){a.equal(last.status,'denied');a.equal(x.revision[1],x.revision[2])}
    if(x.expected==='uncertain_commit'){a(!last.delivered&&!x.business);a.deepEqual(x.errors,['L2.response'])}
    if(x.expected==='conflict_stop')a.deepEqual(x.tools.map(t=>t.name),['get_context','check_conflicts'])
    a.equal(x.pass,x.expected===x.actual&&x.checks.every(([,k,v])=>v||(k==='response'&&x.expected==='uncertain_commit')))
  }
  a.deepEqual(assertions(c.executed),c.checks)
  const m=c.mutations.filter(x=>!x.equivalent),k=m.filter(x=>x.errors.length).length,passed=c.executed.filter(x=>x.pass).length
  unique(c.mutations.map(x=>x.name),'mutation name')
  for(const x of c.mutations)a.equal(x.killed,x.errors.length>0)
  a.deepEqual(c.summary,{raw:all.length,excluded:c.excluded.length,reachable:valid.size,executed:c.executed.length,passed,failed:valid.size-passed,valid:m.length,killed:k,survived:m.length-k,equivalent:c.mutations.length-m.length})
}
function checkRuns(runs,full=true){
  const plan=load(),observed=[[],[]]
  unique(runs.map(r=>r.index),'run index');unique(runs.map(r=>r.id),'run id')
  if(full)a.deepEqual(runs.map(r=>r.index),[-1,0,1,2,3,4,...require('./recovery.json').order,...Array.from({length:12},(_,i)=>20+i)])
  const turns=runs.flatMap(r=>r.turns)
  unique(turns.map(t=>t.trace),'trace')
  for(const r of runs){
    const j=r.index,e=entry(j)
    a.equal(cohort(j),r.cohort);a.equal(e.policy,r.policy);a.equal(r.block,e.block);a.equal(r.type,e.type)
    a.equal(r.mode,'send');a.equal(r.done,j!==4)
    if(j===4)a.equal(r.id,require('./recovery.json').interrupted.id)
    a.equal(r.turns.length,j===4?1:e.rows.length);a.equal(r.sdk.length,r.turns.length);a.equal(r.delivery.length,r.turns.length)
    for(const [i,t] of r.turns.entries()){
      const spec=e.rows[i]
      a.equal(t.index,j);a.equal(t.policy,r.policy);a.equal(t.type,e.type);a.equal(t.block,e.block)
      a.equal(t.key,spec.key);a.equal(t.turn,spec.turn);a.equal(t.first,i===0)
      a.equal(t.session,'lc-lab-'+r.id.slice(0,8)+'-'+(spec.db?spec.key:spec.k))
      inspectTrace(t,r.sdk[i],r.delivery[i])
      if(e.type==='pairwise'){
        const row=plan.chosen[Number(t.key.slice(1))-1]
        a.equal(row.policy,t.policy);a.equal(row.db,spec.db)
        a.equal(row.intent,({clarify:'question',ignore:'negate',create:'commit'})[spec.intent])
        a.equal(row.info,spec.start?'full':spec.text==='那先五点走？'?'clockOnly':'none')
        const before=t.outcome.before
        a.equal(before.length,row.db==='empty'?0:1)
        if(before.length){
          a.equal(before[0].state,row.db==='tentative'?'pending':'confirmed')
          a.equal(before[0].day,({tentative:null,booked:'2026-12-21',unrelated:'2026-12-22'})[row.db])
        }
        observed[e.block-1].push(row)
      }
    }
  }
  const pairs=observed.map(rows=>{
    unique(rows.map(x=>JSON.stringify(x)),'pair row')
    const result=audit(plan,rows)
    if(full){a.equal(rows.length,plan.chosen.length);a.equal(result.missing.length,0)}
    return result
  })
  return {pairs,stats:distributions(runs),assertions:assertions(turns.map(t=>t.outcome))}
}
module.exports={checkRuns,checkController,checkTime,inspectTrace}