'use strict'
// Node-only audit and human-readable evidence derived entirely from saved records.
const fs=require('node:fs'),path=require('node:path'),a=require('node:assert/strict')
const root=path.resolve(process.argv[2]||'.'),e=path.join(root,'evidence')
const read=k=>JSON.parse(fs.readFileSync(path.join(e,k+'.json')))
const runs=read('runs'),partial=read('interrupted'),probes=read('probes')
const {audit,plans,interrupted}=require('./check.cjs'),plan=plans()
const report=audit(runs,!process.argv.includes('--preview'))
a.deepEqual(report,read('summary'))
const prefix=interrupted(partial,runs)
const file=(name,text)=>{const f=path.join(root,name);if(process.argv.includes('--verify'))a.equal(fs.readFileSync(f,'utf8'),text,name);else fs.writeFileSync(f,text)}
const csv=(name,rows)=>file('evidence/'+name+'.csv',rows.map(r=>r.map(x=>typeof x==='number'||typeof x==='boolean'?String(x):'"'+String(x??'').replaceAll('"','""')+'"').join(',')).join('\n')+'\n')
const sum=(xs,f)=>xs.reduce((s,x)=>s+f(x),0)
const fmt=(x,n=2)=>Number.isFinite(x)?x.toFixed(n):'n/a'
const avg=(xs,f)=>sum(xs,f)/xs.length
const pct=(x,y)=>fmt(100*x/y)+'%'
const table=(h,rows)=>[h,h.map(()=> '---'),...rows].map(row=>'| '+row.join(' | ')+' |').join('\n')
const turn=r=>r.turns.map((t,i)=>({...t,sent:r.delivery[i],root:r.sdk[i].find(([h])=>h.type==='transaction')[1].contexts.trace.data}))
const all=runs.flatMap(turn)
const base=all.filter(t=>t.type==='lc17_matched')
const full=[...base,...turn(partial)]
const cloud=Object.groupBy(full,t=>[t.root['lc.guard_decision'],t.observation.kind,t.root['lc.guard_reason']??'none'].join('/'))
const variant=Object.groupBy(full,t=>[t.policy,t.observation.kind].join('/'))
const counts=o=>Object.fromEntries(Object.entries(o).map(([k,x])=>[k,x.length]))
a.deepEqual(counts(variant),{'A/verified':20,'B/verified':16,'C/verified':32,'D/verified':30,'B/held':15,'A/wrong_time':12,'D/held':5,'B/no_commit':1})
a.deepEqual(counts(cloud),{'pass/verified/match':91,'hold/held/minute_mismatch':12,'would_hold/wrong_time/minute_mismatch':12,'hold/held/identity':8,'would_hold/verified/identity':7,'unreached/no_commit/none':1})
const slots=Object.fromEntries([...plan].map(([i,p])=>[i,p.rows.map(r=>r.key)]))
const flags=t=>[t.observation.kind,t.observation.guard?.decision||'unreached',t.observation.guard?.reason,t.root['lc.silent_failure'],t.outcome.receipt_valid,t.outcome.business_success]
const index=t=>[t.trace,t.type,t.index,t.block,t.policy,t.key]
const header=['trace','suite','index','block','arm','case']
csv('turns',[[...header,'outcome','guard','reason','silent','receipt','verified','seconds','first','calls','prompt','cached','generated','tools','post','problems','repairs','http'],...all.map(t=>[...index(t),...flags(t),t.elapsed,t.first,t.llm,t.input,t.cached,t.output,t.tools,t.post,t.problems,t.repairs,t.sent.code])])
csv('pairs',[['suite','block','case','arms','observe','enforce','shadow','reason','trace_observe','trace_enforce'],...report.pairs.map(t=>[t.name,t.block,t.key,t.comparison,t.observe,t.enforce,t.shadow,t.reason,...t.ids])])
csv('time',[Object.keys(report.performance[0]),...report.performance.map(t=>Object.values(t))])
csv('assertions',[['trace','layer','name','pass'],...all.flatMap(t=>t.outcome.checks.map(x=>[t.trace,...x]))])
const stat=(xs)=>[xs.length,xs.filter(t=>t.outcome.business_success).length,xs.filter(t=>t.observation.held).length,xs.filter(t=>t.observation.wrong).length]
const order=f=>[...'ABCD'].map(k=>[k,...stat(base.filter(t=>t.policy===k&&f(t)))])
const results=report.groups.map(g=>[g.name,g.policy,g.n,g.verified,g.held,g.wrong,g.other,g.noCommit,g.diffWrite,g.silent,g.notReached])
const cohort=(name,keys)=>[...'ABCD'].map(k=>[name,k,...stat(all.filter(t=>t.policy===k&&t.type==='lc17_blind'&&keys.includes(+t.key.slice(1))))])
const slices=[...cohort('B1–B10',[1,2,3,4,5,6,7,8,9,10]),...cohort('B11–B16',[11,12,13,14,15,16]),...cohort('remove B1–4, B6–7, B9',[5,8,10,11,12,13,14,15,16])]
const alerts=Object.entries(cloud).map(([key,v])=>[...key.split('/'),v.length])
const tally=(v,f)=>probes.filter(r=>r.version===v&&f(r)).length
for(const r of probes){
 a.equal(r.correct,r.stage==='unattributed'?null:r.control!==r.held)
 if(r.held||r.correct===null)a.deepEqual(r.before,r.after)
 else a(r.after.applied&&r.before.digest!==r.after.digest)
}
for(const v of ['frozen','revised']){
 a.equal(new Set(probes.filter(r=>r.version===v).map(x=>x.intent+'/'+x.fault)).size,29)
 a.equal(tally(v,x=>x.control),4)
}
const probesTable=['frozen','revised'].map(v=>[v,tally(v,r=>!r.control&&r.held),tally(v,r=>!r.control&&r.correct===false),tally(v,r=>r.correct===null),tally(v,r=>r.control&&!r.held),tally(v,r=>r.control&&r.held)])
const nassert=all.flatMap(t=>t.outcome.checks)
const shadow=Object.entries(Object.groupBy(all.filter(t=>t.observation.guard?.decision==='would_hold'),
  t=>[t.type.slice(5),t.policy,t.observation.guard.reason].join('/'))).map(([k,xs])=>{
 const [,v,,w]=stat(xs)
 return [...k.split('/'),xs.length,v,w,xs.length-v-w]
})
const labels=read('consent'),limits=read('limits')
a.equal(labels.length,20);a.equal(limits.filter(x=>!x.correct).length,1)
a.equal(probes.length,58)
const leave=order(t=>t.block!==3)
file('review/RESULTS.md',`# What the monitor caught

Rebuilt from ${all.length} complete-run turns. Each has a distinct trace and a routed HTTP 200 without a rate-limit flag. Three interrupted turns are separately audited. An intake response alone cannot establish that every child span is visible in the cloud.

## Scoreboard

${table(['Suite','Arm','N','Verified','Held','Wrong time','Other','No commit','Different write','Alert','No guard'],results)}

The first four outcome columns after N partition the sample. No commit is a subset of Other. Different write compares the final event projection against gold after a receipt marked applied. It includes a review draft in place of a confirmed event. Wrong time requires a confirmed event with matching ID but incorrect time or day. A hold requires a guard report, the same revision and raw row digest, and no application. Alerts overlap outcomes. No guard means there was no guard record. The raw legacy scoreboard alert in runs.json includes some explicit holds. The new SDK root lc.silent_failure and the CSV exclude them.

A and B use the previous parser, C and D the repaired one. A and C observe, B and D enforce. No arm disables the monitor. Every trial uses the compact controller. Observing still runs checks. A comparison does not isolate the cost of simply installing a monitor.

* Pilot A/B/D are discovery runs, with an earlier frozen monitor. Replay pilot B with review/fork.cjs. It fixes both stored bytes and the serialized MCP call. Its result establishes a causal effect for this proposal only.
* Matched has four rotated orders ABDC, BCAD, CDBA and DACB. T1–T6 resolve a pending departure. T7 is a negated cancellation, T8 an open question. Each is repeated four times per policy. Diagnostic cases were known, selected for clock boundaries, and share a machine and model. All twelve A wrong-time turns pair with B holds. Seven correct observe turns pair with holds across both comparisons. A B-arm T8 lacked application. Raw pairs are in evidence/pairs.csv.
* Blind has 16 cases, one turn per arm each. The first ten survived separate labelling of fifteen prompts. Six further English prompts came with author labels. All were sealed before developer inspection. These workers use the same provider. B1–2 are indirect, B3–4 and B6–7 mix voices or questions and B9 includes a negative phrase. No labels were changed. The exploratory subsets below overlap. They are sensitivity checks, never replacements for the full results.
* Boundary follows the guard revision with eight new messages and separate author and label tasks. Four Chinese and four English inputs, D then C. H6 used a valid 24-hour time despite a meridiem request. Retest uses the revised guard on known D blocks 1 and 4. One retest turn was passively observed for the film. There is no independent population estimate or general language guarantee.

${table(['Blind subset','Arm','N','Verified','Held','Wrong time'],slices)}

## Would this alarm have helped?

${table(['Suite','Observed arm','Reason','Warnings','Verified','Wrong time','Other'],shadow)}

Only would_hold spans in observe mode are included here. The check and the result are from the same execution. This is stronger evidence about unnecessary holds than comparing two model responses that can differ. The exact counterfactual for one saved proposal is reproducible with review/fork.cjs.

## After changing the monitor

The identity rule was narrowed after the matched suite. On the new H inputs, observation C verified all eight, while D held four. The monitor inferred consent from fragments of words, including a Chinese character inside a word for travelling together. I changed the consent rule and reran the same eight in followup. All eight passed. The separate proposal unit checks in evidence/consent.json were developed during repair. They have no model call. No H result after that repair counts as held out.

Validation is a further transfer check with the same consent rule, frozen before the developer read its new inputs. Two worker jobs wrote ten prompts. Two other jobs per language supplied independent time labels using the same provider. Both excluded U8, which gives a deadline. See lab/validation.json in source for every decision. The nine remaining prompts were run C then D and D then C in reverse input order. U9 uses a 24-hour interpretation. Some statements imply consent. The frozen target expects confirmation in every case. A conservative hold counts as incomplete. This population is deliberately small and synthetic.

A separate negative test in evidence/limits.json shows a colloquial withdrawal surviving the consent predicate. This is a deliberately supplied proposal, not a live agent booking. The monitor stays experimental. An unrecognized request needs explicit confirmation before general deployment.

## Reconcile Sentry with the testbench

Trace Explorer filter ` + '\x60span.op:gen_ai.invoke_agent lc.experiment_type:lc17_matched\x60' + `. Group count(spans) by lc.guard_decision, lc.task_outcome, lc.guard_reason. The following computation checks all six cells against cloud/Guard.png, and the variant totals against cloud/Matched.png. This is a manual screenshot transcription checked against the local SDK records. In this account filtering directly on lc.silent_failure:true returned no rows. The boolean was visible in the individual trace. Use the categorical fields and local alert audit.

${table(['Decision','Outcome','Reason','Raw cloud count'],alerts)}

Run 19 stopped during workspace transition. Its three results are ${prefix.join(', ')} in evidence/interrupted.json. Run 26 replaced the entire D slot of block 3 under a fresh ID without changing the order or inputs. The raw cloud denominator is ${full.length}. The primary denominator is ${base.length}. Removing the entire affected block gives the sensitivity table below. No turns were resent.

${table(['Arm','N','Verified','Held','Wrong time'],leave)}

## Test the checker

${table(['Monitor','Corruptions held /25','Missed','Unattributed denial','Controls allowed /4','False holds'],probesTable)}

Each row uses the same labelled cases with new SQLite copies and real MCP subprocesses. No LLM, cloud ingestion or simulated success. A pre-existing denial without a monitor report has no credit. A clean baseline for each intent and an implicit no-op are the four controls. These cases influenced repairs. The six frozen escapes concern the receipt version, a missing acknowledgement, edited evidence, revision increment, altered proposal and recommendation status. The recheck is regression evidence.

The live outcomes produced ${nassert.length} individual assertions with ${nassert.filter(r=>!r[2]).length} failed assertions. Several assertions can fail on one turn. See evidence/assertions.csv and review/negative.cjs. Independent offline rejects are distinct from the 25 controller faults. The reviewer rechecks projections and span relationships, not private inference content. Full row snapshots are distributed for the three synthetic pilot turns only.
`)
const pmap=new Map(report.performance.map(p=>[p.trace,p]))
const m=report.groups.filter(g=>g.name!=='pilot')
const time=xs=>Object.keys(report.performance[0]).slice(1).map(k=>{
 const sec=sum(xs,t=>pmap.get(t.trace)[k])
 return [k,fmt(sec,3),pct(sec,sum(xs,t=>t.elapsed)),fmt(avg(xs.filter(t=>t.first),t=>pmap.get(t.trace)[k]),3),fmt(avg(xs.filter(t=>!t.first),t=>pmap.get(t.trace)[k]),3)]
})
const tm=m.map(g=>[g.name,g.policy,g.n,...['min','median','max','total'].map(k=>fmt(g.values.elapsed[k])),fmt(g.values.first.median),fmt(g.values.warm.median),fmt(g.values.modelHTTP.total),fmt(g.values.guardWindowMs?.median,3)])
const usage=m.map(g=>[g.name,g.policy,...['llm','input','cached','output','tools','post','problems','retries','repairs'].map(k=>g.values[k]?.total??'-'),fmt(g.tokensPerSuccess,0)])
const first=runs.filter(r=>r.type==='lc17_matched')
const medianOf=xs=>{
 const a=xs.slice().sort((x,y)=>x-y),n=a.length
 return n?(a[Math.floor(n/2)]+a[Math.floor((n-1)/2)])/2:null
}
const overhead=[]
for(const pair of ['AB','CD']){
 const observations=report.pairs.filter(p=>p.name==='matched'&&p.comparison===pair).map(p=>p.ids.map(id=>base.find(t=>t.trace===id)))
 a.equal(observations.length,32)
 for(const [label,subset] of [['all',observations],['both verified',observations.filter(ps=>ps.every(t=>t.outcome.business_success))],['enforce held',observations.filter(ps=>ps[1].observation.held)]]){
  const delta=f=>medianOf(subset.map(([x,y])=>f(y)-f(x)))
  overhead.push([pair,label,subset.length,fmt(delta(t=>t.elapsed),3),fmt(delta(t=>pmap.get(t.trace).modelHTTP),3),fmt(delta(t=>t.tools),1),fmt(delta(t=>t.input+t.output),1)])
 }
}
const history=Object.entries(read('history').workloads).map(([v,group])=>[v,group.length,fmt(medianOf(group.map(x=>x.wall))),...['n','ok','llm','input','output','tools','post'].map(k=>sum(group,x=>x[k]))])
file('review/PERFORMANCE.md',`# Where the time went

## Descriptive per-turn durations

All figures in seconds except the last column. Medians use individual turns. HTTP is cumulative. Guard interval is the median of observed guard windows only. It can include candidate generation and reconciliation, so it is neither exclusive guard CPU nor added latency.

${table(['Suite','Arm','N','Min','Median','Max','Sum','First median','Warm median','HTTP sum','Guard ms'],tm)}

First means the first measured turn after readiness in each process group. Warm means subsequent turns with shared processes, fresh CLI sessions and reset rows. Start is before message staging. Stop is after readback. The first launch readiness waited for llama.cpp and the gateway concurrently. In the matched study the mean wait was ${fmt(avg(first,r=>r.startup.ready))} s across ${first.length} groups, excluded from the turn timer. Sentry flush is also outside it. There are no hosted inference fees or estimates for electricity. Reports describe one laptop and mixed system load. The OS, CLI and model caches may vary.

## Model and MCP totals

${table(['Suite','Arm','Calls','Input','Cached','Generated','Tools','Post-apply calls','Non-OK calls','Retry','Repair phases','Tokens / verified'],usage)}

Cached is included in input. The final column divides input plus output from all turns by verified tasks only. Tool retries and controller repair phases are different counters. Holds can shorten work. The sample is clustered by prompt and block and too small to justify precise tail or confidence claims.

## What does a faster hold actually save?

${table(['Pair','Subset','Pairs','Median Δ wall s','Median Δ HTTP s','Median Δ tools','Median Δ tokens'],overhead)}

Subtract observation from enforcement within block, input and parser before taking each median. Negative means less work on the enforcing arm. Both monitors execute checks, independent model outputs can differ and the arms run in different process groups. Restricting to completed turns conditions on an outcome. A faster return after a refusal cannot be priced as a faster successful booking. The conditional rows do not partition the entire cohort.

## Exclusive intervals for the 128 matched turns

${table(['Window','Sum s','Time share','Mean first s','Mean warm s'],time(base))}

The time base is ${fmt(sum(base,t=>t.elapsed),3)} s. Split each turn at every measured boundary. Allocate each segment once to the first containing interval in this order.

1. Model HTTP or MCP handler, MCP transport outside its handler, then oracle.
2. Launch to Node preload, CLI until connection, gateway connection and CLI after close.
3. Connected to first frame, first frame to first observed work, gaps during work, and final work to last frame.
4. Any remainder stays unattributed.

Each observed CLI phase has a single sampled gateway socket. The reviewer rejects multiple sockets in this dataset. Before-work includes waiting for the first observable activity, not a server-side CPU profile. The observed 54.61% HTTP share belongs to this workload. Earlier claims from different controller workloads do not transfer. The guard lies inside an MCP call and is never added a second time. See evidence/time.csv for each turn of these suites and summary.json for sorted distributions.

## Historical context only

The 1.6 controller ablation used four turns per workload and six process groups per arm, three primary and three extension. V0 used the original workflow. V1 reduced prompt and tool exposure. V2 moved application and readback to a controller. These totals use the archived workload summaries, separate from the 1.7 per-turn experiments. A browser interaction is a different unit again.

${table(['1.6 arm','Groups','Median workload s','Turns','Verified','Calls','Input','Output','Tools','Post-apply calls'],history)}

Earlier figures from the archived draft, quoted here for provenance only, are not recomputed from 1.7 data. A scripted browser comparison reported 64% fewer interactions at 3.7 times the elapsed time. The separate 1.5 CLI study reported 29.9% lower median latency, 49.8% fewer median prompt tokens, 62.8% fewer aggregate output tokens and 18.6% more aggregate MCP calls. See the 1.6 archive tab for the later ablation. No cohort pooling.
`)
console.log('Verified records:',all.length,'primary plus supplementary,',full.length,'raw matched')
