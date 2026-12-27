// Group actual SDK root fields. Counts in the image are a manual transcription.
// The bitmap is never used as if it were a machine-readable cloud API.
let bucket=2, withPrefix=true, clockKey='U7', clockBlock=1
const signature=x=>['guard_decision','task_outcome','guard_reason'].map(k=>x['lc.'+k]??'none').join(' / ')
function drill(){
 const active=data.raw.filter(x=>withPrefix||!x.excluded)
 const cells=data.cells.map(([name,count])=>({name,count,items:active.filter(x=>signature(x.attrs)===name)}))
 const cell=cells[bucket],keep=cell.items.filter(x=>!x.excluded),drop=cell.items.filter(x=>x.excluded)
 const rows=cells.map((c,i)=>{
  const parts=c.name.split(' / ')
  return [btn('bucket:'+i,esc(parts[2]),sel(i===bucket)),esc(parts[0]),esc(parts[1]),c.count,c.items.length]
 })
 const cohort=btn('prefix:yes','All 131 roots',sel(withPrefix))+btn('prefix:no','128 complete',sel(!withPrefix))
 return panel(eyebrow('Rebuild the six Sentry groups')+row('<h2>Which warning was wrong?</h2>','<div class="stack">'+cohort+'</div>')+
 '<p>Choose a reason. The image column comes from the original capture. The last column counts local SDK roots with the same three attributes. Remove the interrupted run to see which counts change.</p>'+
 grid(table(['Reason','Decision','Task','Image','SDK'],rows),
 '<div class="box" id="matches" aria-live="polite">'+eyebrow('Selected group · '+cell.items.length)+'<h3>'+esc(cell.name)+'</h3><p>'+
 ['The monitor saw a time mismatch. All twelve bookings went through in observation. Compare each turn with B in its block.',
 'The monitor passed these proposals and the scoreboard agreed. Inspect the event version and time in any completed trace.',
 'All seven come from T7. “The meeting hasn’t been cancelled.” Keeping it unchanged was correct. Open any trace and compare the enforced run.',
 'These denials protected the row. The meeting or departure still needs an answer.',
 'These holds include the negated cancellation. A warning about identity alone cannot tell you whether it was justified.',
 'No proposal reached apply. A guard at the write boundary cannot rescue an unanswered question.'][bucket]+
 '</p><div class="flex">'+keep.slice(0,12).map(x=>sub(x,x.policy+' · '+x.key+' / '+x.block)).join('')+'</div>'+
 (keep.length>12?'<details><summary>Show '+(keep.length-12)+' more completed turns</summary><div class="flex">'+keep.slice(12).map(x=>sub(x,x.policy+' · '+x.key+' / '+x.block)).join('')+'</div></details>':'')+
 drop.map(x=>'<details><summary>Excluded #19 · '+esc(x.key)+'</summary>'+json(x)+'</details>').join('')+'</div>')+
 '<small>Image totals stay fixed. Only the SDK filter changes. Run 19 contributed two passes and one identity hold. Its replacement was a complete new run.</small>')
}
function clockLab(){
 const all=turns.filter(t=>t.type==='lc17_clock')
 const sample=all.filter(t=>t.block===clockBlock&&t.key===clockKey).sort((a,b)=>a.policy.localeCompare(b.policy))
 const example=cases[clockKey],newInput=clockKey.startsWith('N')
 const choices=data.clock.reference.map(x=>btn('stim:'+x.key,x.key,sel(clockKey===x.key))).join('')
 const sampleCards=sample.map((t,i)=>{
  const g=t.observation.guard,after=t.outcome.after[0],value=after?.start??'Pending'
  const mode=i%2?'Enforce':'Observe'
  const gap=g?.gap==null?'Unknown':(g.gap>0?'+':'')+g.gap+' min'
  return '<article>'+eyebrow(t.policy+' · '+mode)+
   '<div class="clockval">'+esc(value)+'</div>'+mark(t.observation.kind)+
   '<p>First reason<br><code>'+esc(g?.reason??'unreached')+'</code></p><p>Clock gap<br>'+badge(gap,g?.gap===0?'good':'bad')+'</p>'+
   sub(t,'Inspect '+t.policy+' →')+'</article>'
 }).join('')
 const stats=data.clock.groups.filter(g=>g.sample===(newInput?'new':'known'))
 const tableRows=stats.map((g,i)=>[g.arm+' · '+(i<2?'Original':'Repaired')+' / '+(i%2?'enforce':'observe'),g.n,g.verified,g.held,g.wrong,g.other])
 return head('Local SDK study · No cloud sends','Two holds, twelve hours apart','An intent check can fire first and hide a second bug. The monitor now records the clock difference independently, even on a denial.')+
 clockForks()+panel(row(eyebrow('Choose a message · U = known, N = new'),'<div class="stack">'+[1,2].map(n=>btn('order:'+n,'Block '+n,sel(n===clockBlock))).join('')+'</div>')+
 '<div class="flex pad">'+choices+'</div><div id="clock-case" aria-live="polite"><blockquote>'+esc(example.text)+'</blockquote>'+
 '<div class="flex">'+badge('Expected '+example.start,'good')+badge(newInput?'New wording':'Known regression')+'</div>'+
 '<div class="clockgrid"><strong>Original parser</strong><strong>Repaired parser</strong>'+sampleCards+'</div></div>'+
 '<p class="muted">Each column is a separate model run. The gap compares proposal time with a second reading of the message, even if the row stayed pending. A hold counts as incomplete.</p>')+
 panel(eyebrow('Both orders · selected sample')+'<h2>'+(newInput?'Seven new confirmations':'Two known regressions')+'</h2>'+
 table(['Clock study only','Turns','Verified','Held','Wrong time','Other'],tableRows)+
 '<p>All arms use the same revised monitor. Only the parser and enforcement mode vary. This experiment uses new arm definitions. The clock study ran locally after the cloud experiments.</p>'+
 '<details><summary>Check parser coverage without a model</summary><p>For each minute of the day the test generates equivalent strings. Day-part expressions omit hours 0 and 12. These cases measure parsing alone.</p>'+
 table(['Notation','Inputs','Original','Repaired','Old monitor','New monitor'],Object.entries(data.sweep.categories).map(([k,v])=>[esc(k),v.n,v.originalCorrect,v.repairedCorrect,v.priorMonitorCorrect,v.monitorCorrect]))+
 '<p><code>node review/sweep.cjs evidence</code></p></details>')+
 scopeLab()+row(btn('groupBack','Original holdout'),btn('cloud:Guard','Back to the cloud groups'))
}

let selectedScope='S4'
function scopeLab(){
 const x=data.strict.find(r=>r.key===selectedScope)
 const options=[['S1','Owner'],['S4','Brother'],['S2','Pacific time'],['S6','Condition'],['N5','Valid rewording']]
 const view=(item,title)=>'<div class="box">'+eyebrow(title)+'<h3>'+esc(item.start||'Pending')+'</h3>'+
 badge(item.committed?'Confirmed':'Held',item.committed===x.allow?'good':'bad')+
 '<p>'+esc(item.reason)+' · '+(item.unchanged?'identical row':'row changed')+'</p></div>'
 return panel(eyebrow('Fault injection · Two real databases · No model')+
 '<h2>Can both clocks agree and still be wrong?</h2><p>We supplied an affirmative proposal on purpose. Switch the message and compare the clock guard with an extra rule that accepts only a narrow first-person phrasing.</p>'+
 '<div class="flex pad">'+options.map(([k,label])=>btn('scope:'+k,label,sel(k===selectedScope))).join('')+'</div>'+
 '<div id="scope-result" aria-live="polite"><blockquote>'+esc(x.text)+'</blockquote>'+
 '<p>Supplied time <b>'+esc(x.start)+'</b> · Expected <b>'+(x.allow?'confirm':'hold for review')+'</b></p>'+
 grid(view(x.baseline,'Clock guard'),view(x.strict,'With phrase restriction'))+'</div>'+
 '<p>Two unsafe confirmations disappeared. Five valid requests also lost their confirmations. These are paired controller tests, separate from the model runs.</p>'+
 '<details><summary>Inspect the two branches and shared digests</summary>'+json(x)+'</details>')
}

let lifted=false
function clockForks(){
 const branch=x=>{
  const t=turns.find(t=>t.trace===x.source),arm=x.arms[lifted?0:1],gap=x.arms[0].gap
  return '<div class="box">'+eyebrow(x.policy==='B'?'B · Original parser':'D · Repaired parser')+
    '<p><code>guard_reason = '+esc(arm.reason)+'</code></p><div class="clockval">'+esc(arm.start||'Pending')+'</div>'+
    badge(lifted?(gap?'12 hours early':'Correct time'):'Revision 5 · No write',lifted?gap?'bad':'good':'')+
    '<p>Clock gap <b>'+gap+' min</b> · Revision 5 → '+arm.rev+'</p>'+
    sub(t,'See held trace '+x.policy)+
    '<details><summary>Inspect row and request hashes</summary>'+json(x)+'</details></div>'
 }
 return panel(eyebrow('U7 · “Tomorrow’s departure is settled: 6:15 p.m.”')+
   row('<h2>Same reason. Same consequence?</h2>',btn('lift',lifted?'Restore both holds':'Release both holds →',hi))+
   '<p>Both proposals were held for intent. Compare the results of applying each one to a copy of its own saved database row.</p>'+
   '<div id="forks" aria-live="polite">'+grid(...data.forks.map(branch))+'</div>'+
   '<small>Recorded MCP interventions on two local SDK cases from block 2. Each pair uses identical row and request bytes. The proposals differ between pairs. This page displays the outcomes offline.</small>')
}

// Distinguish Sentry's aggregate error card, the agent root and failed descendants.
function lineage(t,tree,attrs){
 const selected=tree.find(x=>x.call===ev),parent=tree.find(x=>x.id===selected?.parent)
 const route=selected?'<div class="spanpath">'+[tree[0],parent,selected].filter(Boolean).map(x=>'<span>'+esc(x.label)+' '+badge(x.status,x.status==='ok'?'good':'bad')+'</span>').join('<b>›</b>')+'</div>':''
 const graph='<ol class="spanlist">'+tree.map(x=>'<li class="'+(x.call!=null&&x.call===ev?'active':'')+'" style="--d:'+x.depth+'"><div>'+esc(x.label)+' <small>'+esc(x.op)+'</small></div>'+badge(x.status,x.status==='ok'?'good':'bad')+'<code>'+esc(x.id)+'</code></li>').join('')+'</ol>'
 const isA=t===pilot('A'),c=data.chain
 const line=(label,value)=>'<div><small>'+esc(label)+'</small><b>'+esc(value)+'</b></div>'
 const cause=isA?'<div id="origin">'+eyebrow('Pilot A · Same input, both parsers frozen')+'<h2>Where did the minutes disappear?</h2><div class="minpath">'+line('Original parser',c.old)+line('Conflict check',c.checked)+line('Proposal',c.proposal)+line('SQLite row',c.row)+line('Fixed parser',c.fixed)+'</div><p>I supplied the parsed time in the controller’s instruction before Qwen answered. The receipt compared just <b>'+esc(c.receipt.eventId)+' · v'+esc(c.receipt.version)+' · '+esc(c.receipt.state)+'</b>. No minute check.</p><small>The parser values come from rerunning both functions on the saved input when this page is built. The three middle values come from the Pilot A row. See trace/compact.js and evidence/pilot/A.json.</small></div>':''
 const explanation=isA?'<p>Agent Activity shows <b>Errors 1</b>. All nine calls succeeded. The guard flagged a mismatch in observation mode. The controller completed its receipt, then the SQLite scoreboard failed the task. The SDK marked the guard, scoreboard and root separately.</p>':'<p>The root shows whether the task succeeded. Each child has its own status. Pick a call above to follow its parent links.</p>'
 return panel(eyebrow('Sentry SDK · Recorded parent IDs')+row('<h2>From the root to this call</h2>',badge('lc.error_count = '+attrs['lc.error_count']))+route+explanation+'<details id="tree" '+(isA?'open':'')+'><summary>Inspect all '+tree.length+' spans and IDs</summary>'+graph+'<small>Ordered by start within each parent. Indentation follows parent_span_id. Labels and statuses come from the saved SDK export.</small><details><summary>Raw IDs and links</summary>'+json(tree)+'</details></details>'+cause)
}

let signalPick=2,signalSet=2
function signalLab(){
 const rules=['Call errors','Any warning','Minute mismatch','Clock disagreement']
 const fields=['lc.error_count > 0','lc.guard_decision = would_hold','lc.guard_decision = would_hold AND lc.guard_reason = minute_mismatch','lc.clock_agreement = disagree']
 const titles=['Matched','First holdout','Later wording','Local SDK']
 const notes=['A and C · eight known cases, four passes per arm.','A and C · sixteen held-out messages, once per arm. Other problems include missing commits.','C · nine new statements in two orders, after consent changes. U7 and U10 each failed twice.','A and C · seven new cases and two known regressions, twice per arm. Only these runs have a separate clock field.']
 const metrics=data.groups.map(g=>scoreSignals(g.rows,signalPick))
 const cards=data.groups.map((g,i)=>{
  const m=metrics[i],n=g.rows.filter(t=>t.wrong).length
  const body=m?'<b>'+m.hits.length+' / '+n+'</b><small>'+m.misses.length+' missed</small><small>'+m.correct.length+' verified turns flagged</small><small>'+m.other.length+' other failures flagged</small>':'<b>n/a</b><small>Field absent</small>'
  return btn('signalset:'+i,'<strong>'+titles[i]+' · '+g.rows.length+'</strong>'+body,sel(signalSet===i))
 }).join('')
 const selected=metrics[signalSet]
 const group=(title,ts,reason)=>'<div class="box"><h3>'+esc(title)+' · '+ts.length+'</h3><p>'+esc(reason)+'</p><div class="flex">'+ts.map(t=>sub(t,t.policy+' · '+t.key+' / '+t.block)).join('')+'</div></div>'
 const examples=selected?'<div class="signalgroup">'+group('Found',selected.hits,'Wrong booking with a matching signal.')+group('Missed',selected.misses,'Wrong booking without that signal.')+group('Correct but flagged',selected.correct,'Passed the independent scoreboard.')+group('Other failures flagged',selected.other,'The task failed for another reason.')+'</div>':'<p>The earlier exports have no separate clock field. An absent value cannot establish agreement. '+btn('signalset:3','See the local comparison')+'</p>'
 return head('03 / Sentry SDK · Offline filter test','Which wrong bookings would you find?','Replay a filter on recorded agent roots. Only observation runs are included so that holds cannot hide a write.')+
 panel('<div id="signals">'+row(eyebrow('Pick a signal'),btn('cloud:Guard','Back to Sentry screenshot'))+'<div class="flex">'+rules.map((name,i)=>btn('signal:'+i,name,sel(i===signalPick))).join('')+'</div><p><code>'+esc(fields[signalPick])+'</code></p>'+
 '<div aria-live="polite">'+eyebrow('Wrong bookings found / all wrong bookings')+'<div class="signalcards">'+cards+'</div><p>'+[
 'Every wrong booking in these four observation sets had zero call errors and a valid receipt.',
 'This broad filter also captures other warnings. In the later set, twelve verified turns also raised a warning.',
 'The minute filter looks perfect on known messages. It misses all four later errors because intent or unsupported_clock was recorded first.',
 'Recording the gap independently recovers two errors hidden under intent in the local runs. Earlier traces cannot be rescored with this field.'][signalPick]+'</p></div></div>')+
 panel(eyebrow('Follow a recorded turn')+'<h2>'+titles[signalSet]+'</h2><p>'+esc(notes[signalSet])+'</p>'+examples+'<p class="muted">Each button identifies an arm, case and block. The independent scoreboard labels the result after the write. It supplies no inputs to these filters.</p>')+
 panel(eyebrow('Limits')+'<p>These are retrospective comparisons on selected cohorts. Inputs, parsers and policies differ. Counts describe turns, including repeats. No Sentry alert was deployed. The first three sets use SDK records with intake receipts. The last is local only.</p><code>node review/signals.cjs evidence</code>')
}
