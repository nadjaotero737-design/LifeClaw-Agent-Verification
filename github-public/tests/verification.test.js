'use strict'
const test=require('node:test'),a=require('node:assert/strict')
const {entry,cohort}=require('../verify/schedule')
const {design,load}=require('../verify/design')
const {median,metrics,distributions}=require('../verify/metrics')
const {audit}=require('../verify/pair-audit')
const {breakdown}=require('../verify/measure')
const {checkTime}=require('../verify/audit')
const {score}=require('../verify/oracle')
test('frozen plan matches generator and two complete independent order blocks',()=>{
  a.deepEqual(load(),design())
  a.equal(entry(19).policy,'V2');a.deepEqual(entry(19),entry(4))
  const ids=[3,19,5,6,7,8,16,17,18,20,21,22,23,24,25,26,27,28]
  const orders=[]
  for(let i=0;i<ids.length;i+=3){
    const block=ids.slice(i,i+3).map(entry)
    orders.push(block.map(x=>x.policy).join(''))
    for(const x of block)a.deepEqual(x.rows,entry(0).rows)
  }
  a.equal(new Set(orders).size,6);a.equal(cohort(4),'interrupted')
  a.throws(()=>entry(32));a.throws(()=>entry(2.2))
})
test('constrained selection covers feasible interactions and detects loss and illegal inputs',()=>{
  const plan=load(),r=audit(plan)
  a.deepEqual([r.legal,r.selected,r.covered,r.missing.length],[24,13,48,0])
  a(audit(plan,plan.chosen.filter(x=>x.db!=='booked')).missing.length>0)
  a.throws(()=>audit(plan,[{...plan.chosen[0],db:'booked'}]))
})
test('question without time and question with a clock keep separate stimuli',()=>{
  const p=load(),rows=p.schedule.filter(x=>x.type==='pairwise').flatMap(x=>x.rows)
  for(const [i,t] of p.chosen.entries()){
    const pair=rows.filter(x=>x.key==='P'+(i+1));a.equal(pair.length,2)
    if(t.intent==='question')a.equal(pair[0].text,t.info==='none'?'什么时候出发？':'那先五点走？')
  }
})
test('exclusive time survives nesting, clipping and overlap',()=>{
  const t={start:5,elapsed:10,events:[{kind:'chat',start:4,end:7},{kind:'tool',start:8,end:9}],
    roundtrips:[{start:6,end:11}],timings:[],oracle:{start:14,end:16}}
  t.time=breakdown(t);checkTime(t)
  a.deepEqual([t.time.modelHTTP,t.time.mcpHandler,t.time.mcpTransport,t.time.oracle,t.time.unattributed],[2,1,3,1,3])
  t.time.unattributed=2;a.throws(()=>checkTime(t))
})
test('no fabricated zero usage or finite token cost per success at zero passes',()=>{
  a.equal(median([3,5,2,9]),4);a.equal(median([3,null]),null)
  a.throws(()=>metrics({turns:[]}),/empty run/)
  const t={events:[],timings:[],lifecycle:[],roundtrips:[],outcome:{business_success:false},time:{},input:null,output:4}
  const run={cohort:'holdout',policy:'V2',turns:[t],startup:{ready:1}}
  a.equal(metrics(run).token,null)
  t.input=3;a.equal(metrics(run).perSuccess,null)
  run.turns.push({...t,outcome:{business_success:true}})
  const d=distributions([run]).holdout.V2
  a.equal(d.total.perSuccess,14);a.equal(d.acceptedOnly,7)
})
test('checker has no calendar or application imports',()=>{
  const js=require('node:fs').readFileSync(require.resolve('../verify/oracle'),'utf8')
  a.deepEqual([...js.matchAll(/require\('([^']+)'\)/g)].map(m=>m[1]),['node:sqlite','node:util'])
})
test('a calendar that still looks right cannot stand in for receipt evidence',()=>{
  const event={id:'LC-1',threads:['openclaw:sample'],topic:'meeting',state:'confirmed',version:1}
  const snapshot={seq:1,events:[event],inbox:[{message:{thread:'sample',id:'m'}}],recommendations:[],changes:[],rev:3}
  const spec={thread:'sample',intent:'ignore',prior:'confirmed'}
  const result=score(snapshot,structuredClone(snapshot),spec,'m',{model:true,tools:[{name:'apply_proposal',status:'ok'}]})
  a(result.tool_success&&result.model_success&&result.silent_failure)
  a(!result.business_success&&!result.receipt_valid);a(result.errors.includes('L3.receipt'))
})
test('an expected atomic refusal passes, an unexpected refusal fails',()=>{
  const x={seq:0,events:[],inbox:[{message:{id:'m',thread:'x'}}],changes:[],recommendations:[],rev:1}
  const monitor={model:null,tools:[{name:'apply_proposal',status:'denied'}],expectedRejection:true}
  const s={intent:'create',thread:'x',reason:'restricted'}
  a.equal(score(x,x,s,'m',monitor).classification,'correct_refusal')
  a(!score(x,x,s,'m',{...monitor,expectedRejection:false}).business_success)
  a(!score(x,{...x,rev:2},s,'m',monitor).business_success)
})


test('delivery accounting distinguishes offline, unknown, limited and HTTP-accepted responses',()=>{
  const {stateOf}=require('../verify/recover')
  const s=(code,limited=false)=>stateOf('send',{code,limited,mode:'send'})
  a.equal(stateOf('local',{code:0,mode:'local'}),'local')
  a.equal(stateOf('send',{code:0,mode:'local'}),'unknown')
  a.equal(s(0),'unknown')
  a.equal(s(503),'http_error')
  a.equal(s(200,true),'limit_signal')
  a.equal(s(429),'limit_signal')
  a.equal(s(200),'http_accepted')
})
test('offline recovery preserves completed rows and rejects truncated or duplicated receipts',t=>{
  const {recover}=require('../verify/recover'),fs=require('node:fs'),path=require('node:path')
  const trace='ab'.repeat(16)
  const files={
    'run.json':JSON.stringify({done:true,mode:'send'}),
    'turns.jsonl':JSON.stringify({trace,events:[{}]}),
    'sdk.jsonl':JSON.stringify([[{type:'transaction'},{contexts:{trace:{trace_id:trace}}}],[{type:'span'},{items:[{}]}]]),
    'delivery.jsonl':JSON.stringify({trace,mode:'send',code:200,spans:1,routed:true})
  }
  t.mock.method(fs,'existsSync',f=>Object.hasOwn(files,path.basename(f)))
  t.mock.method(fs,'readFileSync',f=>files[path.basename(f)])
  a.equal(recover('fixture').complete,true)
  const row=files['delivery.jsonl']
  for(const extra of ['{"truncated"',row]){
    files['delivery.jsonl']=row+'\n'+extra
    const result=recover('fixture')
    a.equal(result.complete,false)
    a.equal(result.traces[0].offline,true)
    a.equal(result.issues.length,1)
  }
  delete files['delivery.jsonl']
  const result=recover('fixture')
  a.equal(result.complete,false)
  a.equal(result.traces[0].delivery,'unknown')
  a.equal(result.traces[0].offline,true)
})
