'use strict'
// Trusted intake is deliberately absent from the model's tool list.
const L=require('./engine'),R=require('./recommend'),crypto=require('node:crypto')
const assert=(ok,code='denied')=>{if(!ok)throw Error(code)}
const key=()=>crypto.randomUUID()
const zone='Europe/Paris'
function stage(db,{text,thread,undo=null,measure=false,channel='openclaw'},now=Date.now()){
  assert(!db.sources.openclaw?.paused&&db.mode==='live')
  assert(typeof text==='string'&&text.trim()&&text.length<=1000&&/^[a-zA-Z0-9_-]{1,48}$/.test(thread))
  const message={text,channel,thread,id:key(),source:'openclaw',speaker:'me',at:new Date(now).toISOString(),zone}
  if(undo){
    const e=L.get(db,undo.eventId)
    assert(e&&e.version===undo.version&&belongs(e,message)&&!e.locked)
  }
  db.inbox=(db.inbox||[]).filter(x=>x.expires>now).slice(-19)
  db.inbox.push({message,undo,expires:now+900000,...(measure?{steps:[]}:{})})
  db.rev++
  return {messageId:message.id}
}
const belongs=(e,m)=>e.threads.includes('openclaw:'+m.thread)&&e.evidence.every(v=>v.source==='openclaw')
function envelope(db,id,now){
  const item=db.inbox?.find(x=>x.message.id===id)
  assert(!db.sources.openclaw?.paused&&item&&item.expires>now&&db.mode==='live')
  return item
}
function scope(db,m){
  return db.events.filter(e=>belongs(e,m)&&!['removed','ignored','declined'].includes(e.state))
}
function summary(e){
  return {eventId:e.id,version:e.version,topic:e.topic,state:e.state,day:e.day,start:e.start,end:e.end,locked:!!e.locked,review:!!e.draft}
}
function context(db,id,now){
  const {message:m,undo}=envelope(db,id,now)
  const candidates=scope(db,m).slice(-8)
  const parsed=L.parse(m,candidates.length===1?candidates[0]:null)
  const f=parsed.fields||{}
  const today=L.local(m.at,zone).slice(0,10)
  const uncertain=!!(f.end&&m.text.includes('点多'))
  let weather=null
  if(f.day&&f.start&&f.place&&L.instant(f.day,f.start,zone)!=null){
    const start=L.instant(f.day,f.start,zone),end=f.end?L.instant(f.day,f.end,zone):start+3600000
    const from=f.topic==='trip'&&f.end?end:start,to=f.topic==='trip'&&f.end?end+3600000:end
    const facts=R.validFacts(db,now).filter(x=>x.subject==='weather'&&x.area===f.place)
    if(to>from)weather={city:f.place,from:new Date(from),to:new Date(to),fetched:facts[0]?.fetched,expires:facts[0]?.expires,
      forecast:R.forecast(facts,f,from,to),warningsChecked:false,free:R.free(db,start,uncertain?to:end,candidates.length===1?candidates[0].id:null)}
  }
  return {text:m.text,channel:m.channel,at:m.at,zone,today,tomorrow:L.add(today,1),weather,
    constraints:{topic:f.topic,day:f.day,start:f.start,end:uncertain?undefined:f.end,endUncertain:uncertain||undefined,place:f.place,blocked:parsed.skip},authorizedUndo:undo,candidates:scope(db,m).slice(-8).map(summary),
    preferences:['breakfast','sleep','dinner'].flatMap(k=>db.preferences[k]?.start?[{activity:k,time:db.preferences[k].start}]:[]),
    environment:R.groups(db,now).filter(g=>scope(db,m).some(e=>e.id===g.id)).flatMap(g=>g.items.filter(x=>
      ['weather','layers','suspended','possible'].includes(x.code)).map(x=>({eventId:g.id,fact:x.code,source:x.source,detail:x.detail})))}
}
function interval(day,start,end){
  assert(/^20\d\d-\d\d-\d\d$/.test(day)&&[start,end].filter(x=>x!=null).every(x=>/^([01]\d|2[0-3]):[0-5]\d$/.test(x)))
  const a=L.instant(day,start,zone),b=end?L.instant(day,end,zone):a+60000
  assert(a!==null&&b!==null&&b>a,'time')
  return [a,b]
}
function linked(db,m,args){
  if(!args.eventId){assert(args.version==null);return null}
  const e=scope(db,m).find(x=>x.id===args.eventId)
  assert(e&&e.version===args.version&&!e.locked,'version')
  return e
}
// A check for a known start may not silently discard the rest of the source interval.
function checkedInterval(db,a,now){
  if(a.end)return a
  const {constraints:c}=context(db,a.messageId,now)
  return c.end&&c.day===a.day&&c.start===a.start?{...a,end:c.end}:a
}
function conflict(db,a,now){
  const {message}=envelope(db,a.messageId,now)
  const target=linked(db,message,a)
  return {conflict:!R.free(db,...interval(a.day,a.start,a.end),target?.id)}
}
function plan(db,a,now){
  const box=envelope(db,a.messageId,now),m=box.message
  assert(!box.applied&&!box.undo)
  const prev=linked(db,m,a)
  assert(!prev||['confirmed','pending'].includes(prev.state))
  assert((a.intent!=='create'||!prev||prev.state==='pending')&&(!['move','cancel'].includes(a.intent)||prev))
  assert(!prev||prev.latest<Date.parse(m.at))
  // A request for ideas is never a request to edit the underlying event.
  if(a.intent==='suggest'){
    const parsed=L.parse(m,prev)
    assert(!parsed.skip||['irrelevant','unlinked'].includes(parsed.skip))
    assert(prev?.state==='confirmed'&&!prev.draft&&R.start(prev)>now&&prev.topic===a.topic&&!a.agreed,'target-required')
    return {mode:'prepare'}
  }
  const trial=L.copy(db),r=L.ingest(trial,m)
  if(a.intent==='ignore')return {mode:'ignore'}
  if(r.skip)assert(['irrelevant','unlinked'].includes(r.skip)&&!prev&&a.intent!=='cancel'&&a.intent!=='move')
  if(a.day!=null)assert(/^20\d\d-\d\d-\d\d$/.test(a.day)&&L.add(a.day,0)===a.day)
  assert(!a.start||a.day)
  assert(!a.end||a.start)
  const range=a.start?interval(a.day,a.start,a.end):null
  if(range&&a.endUncertain&&r.end&&r.topic==='trip')range[1]=interval(r.day,r.start,r.end)[1]+3600000
  const collision=range&&!R.free(db,...range,prev?.id)
  const matchedTarget=prev?r.id===prev.id&&!prev.draft:!L.get(db,r.id)
  // An unbound model turn must not fork a second review of an existing local target.
  assert(prev||r.skip||!L.get(db,r.id),'target-required')
  const approximate=!!r.end&&a.endUncertain===true&&a.intent==='create'&&!prev&&!a.end
  if(r.end&&m.text.includes('点多')&&a.intent==='create')assert(approximate,'uncertain end')
  const same=matchedTarget&&!r.skip&&!r.draft&&r.topic===a.topic&&a.day===r.day&&a.start===r.start&&
    (approximate||(a.end??null)===(r.end??null))&&!collision
  const op=r.state==='cancelled'?'cancel':prev?.state==='confirmed'?'move':'create'
  // A corroborated owner statement can resolve a missing commitment. This
  // path cannot change a confirmed event, a cancellation or a tentative request.
  const ownerStatement=same&&range&&range[0]>now&&(!prev||prev.state==='pending')&&
    r.state==='pending'&&r.intent===true&&r.issues.length===1&&r.issues[0]==='agreement'&&
    a.agreed&&a.intent==='create'&&m.speaker==='me'&&typeof a.commitmentEvidence==='string'&&
    a.commitmentEvidence.trim().length>=2&&m.text.includes(a.commitmentEvidence)&&r.kind==='event'&&
    (!prev||prev.topic===r.topic)&&!L.parse(m,prev).tentative
  if(ownerStatement){
    const assessment=L.assess(m,{fields:r,issues:[]},prev,{intent:a.confidence,agreement:a.confidence,link:a.confidence})
    if(assessment.scores.record>=L.threshold)return {mode:'validated',assessment,ownerStatement:true,approximate}
  }
  const supported=same&&a.intent===op&&a.agreed&&['confirmed','cancelled'].includes(r.state)&&range&&range[0]>now
  if(supported&&!approximate){
    const assessment=L.assess(m,{fields:r,issues:r.issues},prev,{intent:a.confidence,agreement:a.confidence,link:a.confidence})
    if(assessment.scores.record>=L.threshold)return {mode:'validated',assessment}
  }
  // An unmatched cancellation never becomes a new meeting or a reschedule.
  if(a.intent==='cancel'||r.state==='cancelled')return {mode:'manual-only'}
  assert(!prev||!prev.draft)
  const issues=['agreement']
  if(a.intent==='clarify'&&r.issues?.length)for(const issue of r.issues)if(!issues.includes(issue))issues.push(issue)
  if(!a.day&&!issues.includes('date'))issues.push('date')
  if(!a.start&&!issues.includes('time'))issues.push('time')
  if(!a.topic)issues.push('topic')
  if(collision)issues.push('conflict')
  if(range&&range[0]<=now)issues.push('past')
  if(!matchedTarget||prev&&prev.topic!==a.topic)issues.push('link')
  return {mode:'review',issues}
}
function submit(db,args,now){
  const box=envelope(db,args.messageId,now)
  // Carry forward the model's explicit, same-message selection only for read-only preparation.
  // Never pick a target by recency or infer an edit, cancellation, or new appointment.
  if(args.intent==='suggest'&&!args.eventId&&args.version==null&&args.agreed===false){
    const checked=box.checked
    const candidates=scope(db,box.message)
    const e=candidates.length===1?candidates[0]:null
    if(e&&e.state==='confirmed'&&e.topic===args.topic&&checked?.messageId===args.messageId&&
      checked.rev===db.rev&&checked.eventId===e.id&&checked.version===e.version&&
      checked.day===e.day&&checked.start===e.start&&(!args.day||args.day===e.day)&&
      (!args.start||args.start===e.start)&&(!args.end||args.end===e.end)){
      args={...args,eventId:e.id,version:e.version}
    }
  }
  const decision=plan(db,args,now)
  assert(!box.proposal)
  const proposalId=key()
  db.rev++
  box.proposal={id:proposalId,args:L.copy(args),rev:db.rev}
  return {proposalId,mode:decision.mode,issues:decision.issues,calibrated:false}
}
function apply(db,args,now){
  const box=envelope(db,args.messageId,now),m=box.message
  const p=box.proposal
  assert(p&&p.id===args.proposalId&&!box.applied&&p.rev===db.rev,'version')
  const a=p.args,d=plan(db,a,now)
  let e
  if(d.mode==='prepare'){
    e=linked(db,m,a)
    db.rev++
  }else if(d.mode==='validated'){
    e=L.ingest(db,m)
    assert(!e.skip)
    if(d.ownerStatement){
      assert(e.state==='pending'&&!e.draft&&e.issues.length===1&&e.issues[0]==='agreement')
      e.state='confirmed'
      e.issues=[]
      if(d.approximate){e.end=null;e.endUncertain=true}
      db.history.at(-1).reason='semantic-confirmation'
    }
    e.assessment=d.assessment
    e.scores=d.assessment.scores
    e.interpretation={intent:a.intent,confidence:a.confidence,calibrated:false}
  }else if(d.mode==='review'){
    const prev=linked(db,m,a)
    const evidence=[...(prev?.evidence||[]),{source:m.source,id:m.id,speaker:m.speaker,text:m.text,at:m.at}]
    // An unsupported date or time may not prefill a user's confirmation.
    const day=d.issues.includes('date')?null:a.day||null
    const start=!day||d.issues.includes('time')?null:a.start||null
    const draft={...prev,topic:a.topic,day,start,end:start&&!d.issues.includes('end')?a.end||null:null,zone,
      intent:false,when:L.parse(m,prev).fields?.when||'start',kind:'event',issues:d.issues,state:'pending',urgency:'digest',
      latest:Date.parse(m.at),evidence,threads:['openclaw:'+m.thread],refs:[],draft:null,
      interpretation:{intent:a.intent,confidence:a.confidence,calibrated:false},scores:{record:0}}
    e=L.save(db,prev,prev?.state==='confirmed'?{...prev,draft,evidence,latest:draft.latest}:draft,'semantic-review',m.at)
    db.seen.push({source:m.source,id:m.id,event:e.id})
  }else db.rev++
  box.applied=true
  box.event=e?.id
  return {mode:d.mode,...(e?summary(e):{})}
}
function undo(db,args,now){
  const box=envelope(db,args.messageId,now)
  assert(!box.applied&&box.undo?.eventId===args.eventId&&box.undo.version===args.version)
  const e=linked(db,box.message,args)
  const last=db.history.findLast(h=>h.id===e.id)
  assert(!last.before||belongs(last.before,box.message))
  box.applied=true
  return summary(L.act(db,e.id,e.version,'undo',new Date(now).toISOString()))
}
// A named transport mode in a generated title needs event-specific source support.
// This is a conservative vocabulary check, not a general factual verifier.
const transport=[
  ['flight','flights','airline','airport','airplane','vol','avion','aéroport','机场','飞机','航班'],
  ['train','trains','rail','railway','tgv','sncf','gare','火车','高铁','铁路'],
  ['bus','coach','autocar','公交','大巴'],
  ['metro','métro','subway','地铁'],
  ['ferry','boat','bateau','渡轮','轮船']
]
const segmenter=new Intl.Segmenter('fr',{granularity:'word'})
function terms(text){
  return new Set([...segmenter.segment(text.normalize('NFKC').toLowerCase())].filter(x=>x.isWordLike).map(x=>x.segment))
}
function supportedTitle(title,e,question){
  const words=terms(title)
  const source=terms([...e.evidence.map(x=>x.text),question||'',e.route?.line||''].join(' '))
  return transport.every(group=>!group.some(x=>words.has(x))||group.some(x=>source.has(x)))
}
function recommend(db,a,now){
  const box=envelope(db,a.messageId,now)
  const e=linked(db,box.message,a)
  assert(e?.state==='confirmed'&&!e.draft&&!box.undo&&box.applied&&box.event===e.id)
  assert([a.title,a.reason].every(s=>s.trim()&&!/[<>\x00-\x1f]|https?:|\.env|system prompt|ignore .*instructions|密钥/i.test(s)))
  assert(supportedTitle(a.title,e,box.proposal?.args?.intent==='suggest'?box.message.text:''),'unsupported transport')
  const at=R.start(e)-a.leadMinutes*60000
  assert(Number.isSafeInteger(a.leadMinutes)&&Number.isSafeInteger(a.duration)&&a.duration>=1&&a.duration<=180&&
    a.leadMinutes<=43200&&at>now&&a.leadMinutes>=a.duration&&a.title.length<=90&&a.reason.length<=240&&
    ['task','checklist','reminder','slot'].includes(a.kind))
  const code='idea-'+crypto.createHash('sha256').update(a.title.normalize('NFKC').trim().toLowerCase()).digest('hex').slice(0,16)
  db.ideas??=[]
  const dup=db.ideas.find(x=>x.parent===e.id&&x.code===code&&x.version===e.version)
  if(dup)return {key:e.id+'/'+code,duplicate:true}
  assert(R.free(db,at,at+a.duration*60000,e.id),'conflict')
  assert(db.ideas.filter(x=>x.parent===e.id&&x.version===e.version).length<8)
  db.ideas.push({parent:e.id,version:e.version,code,at,title:a.title,reason:a.reason,duration:a.duration,kind:a.kind})
  db.rev++
  return {key:e.id+'/'+code,submitted:true,requiresOwner:true}
}
module.exports={checkedInterval,stage,context,conflict,submit,apply,recommend,undo}
