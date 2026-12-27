// Historical bench only. Do not mix these records into V1.7 trace selectors.
let historic='fde7a007dfb742db842c156939a11b69',hitCell=''
const covSections=['matrix','controller','mutations','ablation','meeting','bench']
function jumpCoverage(name){
 const target=document.getElementById('cov-'+name)
 if(target){target.focus({preventScroll:true});target.scrollIntoView({block:'start'})}
}
function coveragePanel(id,heading,content){
 return panel('<div id="cov-'+id+'" class="covpart" tabindex="-1">'+eyebrow('V1.6  /  '+heading[0])+'<h2>'+heading[1]+'</h2>'+content+'</div>')
}
function archive(){
 const {controller:c,pairs,workloads,probes:extra}=data.history
 const {controllers,pass,chosen,turns:pt,work,abl}=data.coverage
 const navLinks=['Pairwise','Controller','Mutations','Ablation','Meeting trace','Architecture'].map((s,i)=>btn('jump:'+covSections[i],s)).join('')
 const lead=head('06 / Verification coverage · V1.6','What does 100% coverage buy you?','Two bounded input models exercised different parts of LifeClaw. Their results stay separate from the V1.7 guard trials.')+
 '<div class="covstats">'+[['23/23','reachable sequences passed'],['48/48','legal pairs in each pass'],['19/26','model turns accepted'],['15/15','original corruptions found']].map(([n,s])=>'<div><b>'+n+'</b>'+s+'</div>').join('')+'</div><div class="flex pad covjump">'+navLinks+'</div>'
 const [one,two]=pairs,keys=[...new Set(one.cells.map(z=>z.x+'/'+z.y))]
 const xy=pair.split('/'),items=one.cells.filter(z=>z.x+'/'+z.y===pair)
 const vals=k=>[...new Set(items.map(z=>z[k]))]
 const selected=items.find(z=>z.legal&&z.a+'/'+z.b===hitCell)||items.find(z=>z.legal&&z.a==='negate')||items.find(z=>z.legal)
 const at=(r,z)=>r[z.x]===z.a&&r[z.y]===z.b
 const matrix=table([xy.join(' × '),...vals('b')],vals('a').map(x=>[esc(x),...vals('b').map(y=>{
  const z=items.find(v=>v.a===x&&v.b===y)
  if(!z.legal)return '<span class="impossible" title="No legal full scenario">—</span>'
  const h=two.cells.find(q=>q.x===z.x&&q.y===z.y&&q.a===x&&q.b===y).hits
  return btn('covcell:'+x+'/'+y,z.hits+' / '+h,sel(z===selected)+' aria-label="'+esc(x+' and '+y+', '+z.hits+' and '+h+' hits')+'"')
 })]))
 const hits=pt.filter(t=>at(chosen[+t.key.slice(1)-1],selected))
 const ref=t=>btn('hist:'+t.trace,t.key+' · '+t.policy+' / '+t.block+' · '+(t.ok?'pass':'fail'),t.ok?'':'class="failref"')
 const histRows=chosen.map((row,i)=>{
  const k='P'+(i+1),ts=pt.filter(t=>t.key===k)
  return [k,...['intent','info','db','policy'].map(f=>esc(row[f])),...ts.map(ref)]
 })
 const coverage=coveragePanel('matrix',['Black-box agent · OpenClaw + Qwen3','Pairwise Coverage Matrix'],
 '<p>Intent × time information × prior database state × policy gives 3 × 3 × 4 × 3 = 108 combinations. Constraints leave 24 legal scenarios. A greedy covering array selects 13. Both passes ran those same 13 in different orders.</p>'+
 '<div class="flex pad covpairs">'+keys.map(v=>btn('pair:'+v,v.replace('/',' × '),sel(v===pair))).join('')+'</div>'+
 grid('<div class="covmatrix">'+matrix+'<small>Hits in pass 1 / pass 2. A dash means the pair has no legal completion. Choose a cell.</small></div>',
 '<div class="box" id="cov-hits" aria-live="polite">'+eyebrow('Matching model turns')+'<h3>'+esc(selected.a+' × '+selected.b)+'</h3><div class="flex">'+hits.map(ref).join('')+'</div><p class="pad">Pick a turn to inspect its original trace ID, calls and state.</p></div>')+
 '<p class="pad"><b>100% functional coverage does not imply 100% functional correctness.</b> Pass 1 verified '+pass[0]+'/13. Pass 2 verified '+pass[1]+'/13. The policies saw different subsets. This array cannot rank them or prove minimum size.</p><details><summary>Inspect the 13 selected scenarios and all 26 turns</summary>'+table(['ID','Intent','Time info','Prior state','Policy','Pass 1','Pass 2'],histRows)+'</details>')
 const visit=pt.find(t=>t.trace===historic),screenshot=data.oldShots[visit.trace]
 const showState=ev=>ev.map(x=>esc(x.id)+' · v'+x.version+' · '+esc(x.state)+' · '+esc(x.start)).join('<br>')||'Empty'
 const trace=coveragePanel('meeting',['Recorded trace · '+visit.key+' / '+visit.policy+' · pass '+visit.block,visit.key==='P4'||visit.key==='P10'?'The meeting is still on. Was it processed?':'Inspect a historical model turn'],
 '<div class="flex pad">'+btn('hist:fde7a007dfb742db842c156939a11b69','P4 · Denied submit',sel(historic.startsWith('fde7a0')))+btn('hist:af94001f93f9437d8c56b724fdca6f49','P10 · Recorded no-op',sel(historic.startsWith('af9400')))+btn('jump:matrix','Return to matrix')+'</div>'+
 row('<code>'+visit.trace+'</code>',badge(visit.ok?'Verified':'Failed',visit.ok?'good':'bad'))+
 (['P4','P10'].includes(visit.key)?'<blockquote>会议没有取消，照常进行。<br>The meeting hasn’t been cancelled. It’s still on.</blockquote>':'')+
 grid(table(['Call','Status'],visit.steps.map(([op,status])=>[esc(op),badge(status,status==='ok'?'good':'bad')])),
 '<div class="box"><b>Before</b><p>'+showState(visit.before)+'</p><b>After</b><p>'+showState(visit.after)+'</p><b>Receipt</b><p>Applied '+visit.receipt.applied+' · acknowledged '+visit.receipt.acknowledged+'</p></div>')+
 (screenshot?'<p class="pad">P4 and P10 end with the same meeting. Only P10 records the intentional no-op. Both images are historical Sentry captures.</p>'+btn('oldshot','<img alt="Sentry capture for '+visit.key+'" src="data:image/png;base64,'+screenshot+'">','class="proof histimage" aria-label="Enlarge historical Sentry capture"'):'')+
 '<details><summary>Read the archived turn projection</summary>'+json(visit)+'</details><p>Compare <b>Pilot A</b> in V1.7. Every call passed and the calendar was wrong.</p>'+sub(pilot('A'),'Open the 07:00 trace'))
 const trials=c.executed.concat(c.excluded).filter(t=>t.row.intent===pool)
 const state=coveragePanel('controller',['Bounded protocol · zero model calls','Controller State Coverage'],
 '<p>96 raw combinations, 73 excluded with reasons, 23 reachable sequences executed and 23 passed. Real MCP over stdio, isolated SQLite and a local Sentry SDK transaction per sequence. No cloud delivery.</p>'+
 '<div class="covout">'+[['3','verified'],['15','correct refusals'],['2','conflict stops'],['3','uncertain commits']].map(([n,k])=>badge(n+' '+k)).join(' ')+'</div>'+
 '<p class="pad">Each lost reply was deliberately discarded after apply. Passing meant reporting uncertainty. No success was assumed.</p><div class="flex pad">'+c.domains.intent.map(v=>btn('pool:'+v,v,sel(v===pool))).join('')+'</div>'+
 table(['Permission','Revision','Attempt','Reply','Slot','Result or exclusion'],trials.sort((x,y)=>Number(!!x.why)-Number(!!y.why)).map(t=>[...['policy','revision','attempt','response','slot'].map(k=>esc(t.row[k])),t.why?'<small>'+esc(t.why.join(' '))+'</small>':'<details><summary>'+esc(t.actual)+'</summary><code>'+controllers[c.executed.indexOf(t)]+'</code>'+json({checks:t.checks,tools:t.tools})+'</details>']))+
 '<small>Expand a result for the local SDK trace ID, tools and assertions. Exclusions apply to this protocol only.</small>')
 const mutation=coveragePanel('mutations',['Challenge the checker','Mutation Testing'],
 '<p>The scoreboard detected all 15 original non-equivalent persisted-state mutations. The one equivalent control reordered JSON keys and passed. Each trial changed one saved fixture, then reread it through SQLite.</p>'+
 table(['Intent','Change','Result','Detected by'],c.mutations.map(m=>[m.intent,esc(m.name),m.equivalent?'Equivalent control':m.killed?'Detected':'Survived',esc(m.errors.join(', '))]))+
 '<h3 class="pad">Four later edits escaped the original checker</h3>'+table(['Follow-up','Original scorer','Additional check'],extra.map(x=>[esc(x.name),x.name==='control'?'Pass':x.frozen.length?'Detected':'Missed',x.extra.join(', ')||'Pass']))+'<p class="pad">The added checks are reported separately. The original score stays frozen.</p>')
 const ablation=coveragePanel('ablation',['Controller comparison · V0 / V1 / V2','Ablation Study'],
 '<p>Six runs per version, each with four ordered messages. Time is the median of six workload totals from staging through read-only verification. Post-apply counts are sums over all six runs.</p>'+
 table(['Version','Runs','Median / run','Accepted','Post-apply chats','All chats','Output tokens','Tools'],abl.map(([v,sec,n,post])=>[v,6,sec+' s',n+' / 24',post,...['llm','output','tools'].map(k=>num(workloads[v].reduce((s,w)=>s+w[k],0)))]))+
 '<p class="pad">V0 exposed eight tools. V1 shortened the prompt and narrowed it to five tools. V2 exposed three, consolidated proposal work and delegated apply and review to a deterministic MCP client.</p>'+
 '<p>Three primary and three replication blocks per version share inputs. The combined median is descriptive. Prompt, tool visibility and call sequencing changed together. No single change gets causal credit.</p>'+
 Object.entries(work).map(([v,rows])=>'<details><summary>'+v+' · six workloads and 24 trace IDs</summary>'+table(['Run','Block','Cohort','Time','Accepted','Post-apply','Trace IDs'],rows.map(r=>[r.index,r.block,r.cohort,fixed(r.wall,3)+' s',r.ok+'/4',r.post,'<code>'+r.traces.join('<br>')+'</code>']))+'</details>').join(''))
 const diagram=coveragePanel('bench',['Verification architecture','How I Tested the Agent Like a Chip'],
 '<p>Follow one fixture into the design under test and the independent reference path. Only the scoreboard receives the expected answer.</p>'+btn('diagram','<img alt="Verification paths and coverage results" src="data:image/svg+xml;base64,'+data.blueprint+'">','class="proof archimage" aria-label="Enlarge architecture diagram"')+
 '<p class="pad">Recompute the historical checks from the extracted source tree with Node 26.</p><code>node review/coverage.cjs evidence</code>')
 return lead+coverage+trace+state+mutation+ablation+diagram
}
