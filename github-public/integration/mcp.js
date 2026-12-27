'use strict'
// Test-calendar-only, newline-delimited MCP stdio. No general file, URL or process access.
const {createInterface}=require('node:readline')
const S=require('../lifeclaw/store'),L=require('../lifeclaw/engine'),R=require('../lifeclaw/recommend')
const semantic=require('../lifeclaw/semantic')
const memory=process.argv.includes('--memory')
const verification=process.argv.find(a=>a.startsWith('--verify='))?.slice(9)??process.env.LIFECLAW_VERIFICATION
if(verification==='')throw Error('verification')
if(verification&&!/^[a-f0-9]{32}$/.test(verification))throw Error('verification')
const anchor=verification&&process.argv.find(x=>x.startsWith('--film-anchor='))?.split('=')[1]
const historical=verification&&process.argv.includes('--historical')
const store=S.open(memory?':memory:':verification?require('node:path').join(__dirname,'..','.local','verification-'+verification+'.sqlite'):undefined,historical?()=>Date.parse('2026-12-20T08:00:00Z'):S.filmClock(anchor))
const input=(properties,required=[])=>({type:'object',properties,required,additionalProperties:false})
const id={type:'string',pattern:'^[a-zA-Z0-9._:-]{1,96}$'}
const message={messageId:id},target={eventId:id,version:{type:'integer',minimum:1,maximum:10000000}}
const wall={type:'string',pattern:'^[0-2][0-9]:[0-5][0-9]$'}
const date={day:{type:'string',pattern:'^20[0-9]{2}-[0-9]{2}-[0-9]{2}$'},start:wall,end:wall}
const named=(name,description,props,required)=>({name,description,inputSchema:input({...message,...props},['messageId',...required])})
const actions={
  get_context:(db,a,t)=>semantic.context(db,a.messageId,t),
  check_conflicts:semantic.conflict,
  submit_interpretation:semantic.submit,
  apply_proposal:semantic.apply,
  suggest_preparation:semantic.recommend,
  undo_authorized:semantic.undo
}
const tools=[
  named('get_context','Fetch a staged synthetic turn, candidate events, selected time preferences and sourced risk facts.',{},[]),
  named('check_conflicts','Query a Paris wall time without exposing unrelated events.',{...target,...date},['day','start']),
  named('submit_interpretation','Propose a structured semantic decision. Provide exact candidate and version when linked. No mutation yet.',{
    ...target,...date,commitmentEvidence:{type:'string',minLength:2,maxLength:160},endUncertain:{type:'boolean'},topic:{type:'string',minLength:1,maxLength:64,pattern:'^[^<>\\x00-\\x1f]+$'},
    intent:{type:'string',enum:['create','move','cancel','clarify','ignore','suggest']},agreed:{type:'boolean'},confidence:{type:'number',minimum:0,maximum:1}
  },['topic','intent','agreed','confidence']),
  named('apply_proposal','Recheck a specific single-use proposal against local evidence, scope, revision and conflicts.',{proposalId:id},['proposalId']),
  named('suggest_preparation','Suggest one preparation. No calendar write. Never invent outside facts or send messages.',{
    ...target,title:{type:'string',minLength:1,maxLength:90},reason:{type:'string',minLength:1,maxLength:240},
    kind:{type:'string',enum:['task','checklist','reminder','slot']},
    leadMinutes:{type:'integer',minimum:1,maximum:43200},duration:{type:'integer',minimum:1,maximum:180}
  },['eventId','version','title','reason','kind','leadMinutes','duration']),
  named('undo_authorized','Use only an explicit one-time authorizedUndo from context.',target,['eventId','version']),
  ...(memory?[{name:'observe_message',description:'Record one synthetic message for the isolated local calendar. Never forward a command. Return facts or missing fields.',inputSchema:input({
    messageId:id,ref:id,text:{type:'string',maxLength:2000},at:{type:'string'},zone:{type:'string'},speaker:{type:'string',enum:['me','other','organizer']}
  },['messageId','ref','text','at','speaker'])}]:[]),
  {name:'check_upcoming',description:'Recheck upcoming test events, dependent preparation, uncertainties, risks and due review times. No outbound delivery.',inputSchema:input({})},
  {name:'review_event',description:'Read the current state and uncertainty for one local test calendar event.',inputSchema:input({eventId:id},['eventId'])}
]
if(verification&&process.argv.includes('--propose-only'))tools.splice(3)
if(verification&&process.argv.includes('--lean')){
  const keep=['apply_proposal','review_event']
  for(let i=tools.length-1;i>=3;i--)if(!keep.includes(tools[i].name))tools.splice(i,1)
}
function summary(e){
  if(e?.skip)return {reason:e.skip,eventId:e.id}
  if(!e)throw Error('missing event')
  return {eventId:e.id,version:e.version,topic:e.topic,state:e.state,day:e.day,start:e.start,end:e.end,
    meaning:e.when,issues:(e.draft||e).issues,review:!!e.draft}
}
function call(name,args){
  const schema=tools.find(t=>t.name===name)?.inputSchema
  if(!schema||!args||typeof args!=='object'||Array.isArray(args)||schema.required.some(k=>!Object.hasOwn(args,k))||
    Object.keys(args).some(k=>!Object.hasOwn(schema.properties,k))) throw Error('denied')
  for(const [k,v] of Object.entries(args)){
    const rule=schema.properties[k]
    if(rule.type==='integer'?!Number.isSafeInteger(v):typeof v!==rule.type)throw Error('type')
    if(rule.enum&&!rule.enum.includes(v)||rule.pattern&&!new RegExp(rule.pattern).test(v)||
       v.length>rule.maxLength||v.length<rule.minLength||v<rule.minimum||v>rule.maximum||
       typeof v==='number'&&!Number.isFinite(v))throw Error('value')
  }
  let gate
  const mode=verification&&name==='apply_proposal'&&process.argv.find(s=>s.startsWith('--guard='))?.slice(8)
  if(Object.hasOwn(actions,name))return store.transaction('test',db=>{
    if(mode)gate=require('../lifeclaw/interlock').arm(db,args,mode)
    if(verification&&process.argv.includes('--propose-only')&&name==='submit_interpretation'){
      const c=semantic.context(db,args.messageId,S.time(db)).constraints
      if(c.blocked&&(args.intent!=='ignore'||args.agreed))throw Error('blocked')
      if(!c.blocked&&!c.day&&(args.agreed||args.intent==='create'||args.day||args.start||args.end))throw Error('ungrounded')
    }
    const item=db.inbox?.find(b=>b.message.id===args.messageId),before=db.rev
    if(name==='submit_interpretation'&&args.intent==='create'&&args.agreed){
      const ctx=semantic.context(db,args.messageId,S.time(db))
      const {day,start,end,endUncertain}=ctx.constraints
      // Only a matching conflict query made by this same agent for the same
      // staged message may supply omitted fields. Never infer a destructive target.
      const prior=item?.checked
      if(prior&&prior.rev===db.rev&&prior.day===day&&prior.start===start&&(prior.end??null)===(end??null)&&
        (!args.day||args.day===day)&&(!args.start||args.start===start)&&(!args.end||args.end===end)){
        args={...args,day,start,...(end?{end}:{}),...(endUncertain?{endUncertain:true}:{})}
        const pending=ctx.candidates.find(e=>e.eventId===prior.eventId&&e.version===prior.version&&e.state==='pending'&&e.topic===args.topic)
        if(pending&&!args.eventId&&args.version==null)args={...args,eventId:prior.eventId,version:prior.version}
      }
      if(day&&start&&endUncertain&&(!args.commitmentEvidence||!ctx.text.includes(args.commitmentEvidence)))throw Error('missing quote')
      if(day&&!args.day||start&&!args.start||end&&!args.end&&!args.endUncertain||endUncertain&&!args.endUncertain)
        throw Error('missing known fields')
    }
    if(name==='check_conflicts')args=semantic.checkedInterval(db,args,S.time(db))
    const payload=actions[name](db,args,S.time(db))
    if(name==='check_conflicts'&&item&&!payload.conflict)item.checked={...args,rev:db.rev}
    if(item?.steps)item.steps.push({name,at:new Date(),before,after:db.rev,
      mode:payload.mode,eventId:payload.eventId,version:payload.version,state:payload.state,
      conflict:payload.conflict,...(name==='check_conflicts'?{range:{day:args.day,start:args.start,end:args.end,eventId:args.eventId,version:args.version}}:{}),submitted:payload.submitted,key:payload.key,
      ...(name==='get_context'?{weather:payload.weather,candidates:payload.candidates}:{}),
      ...(name==='submit_interpretation'?{intent:args.intent,day:args.day,start:args.start,end:args.end,agreed:args.agreed,confidence:args.confidence}:{})})
    return gate?{...payload,guard:gate.report}:payload
  },undefined,db=>gate?.finish(db)).result
  if(name==='observe_message'){
    const {result}=store.transaction('test',db=>L.ingest(db,{id:args.messageId,ref:args.ref,source:'openclaw',text:args.text,
      speaker:args.speaker,at:args.at,zone:args.zone||'Europe/Paris'}))
    return summary(result)
  }
  const db=store.read('test'),now=S.time(db)
  if(db.sources.openclaw?.paused)throw Error('disabled')
  const visible=e=>memory||e?.evidence?.length&&e.evidence.every(v=>v.source==='openclaw')
  if(name==='review_event'){
    const e=L.get(db,args.eventId)
    if(!visible(e))throw Error('forbidden')
    if(!memory)store.transaction('test',data=>{
      const b=data.inbox?.findLast(x=>x.event===e.id&&x.steps&&x.expires>S.time(data))
      if(b)b.steps.push({name,at:new Date(),before:data.rev,after:data.rev,eventId:e.id,version:e.version,state:e.state})
    })
    return summary(e)
  }
  const upcoming={revision:db.rev,review:L.pending(db,now).filter(visible).filter(e=>e.notify!=='wait'&&e.notify!=='context').map(summary),
    groups:R.groups(db,now).filter(g=>visible(L.get(db,g.id))).map(g=>({id:g.id,priority:g.priority,
      items:g.items.filter(i=>i.status==='waiting').map(i=>({code:i.code,time:i.at,source:i.source,impact:i.impact}))})),
    upcoming:db.events.filter(visible).filter(e=>e.state==='confirmed'&&R.end(e)>now).map(e=>({...summary(e),next:R.nextCheck(e,now)}))}
  if(!memory&&upcoming.upcoming.length)store.transaction('test',data=>{
    data.agentChecks=[...(data.agentChecks||[]).slice(-9),{at:new Date(),revision:upcoming.revision,
      upcoming:upcoming.upcoming.length,groups:upcoming.groups.length,review:upcoming.review.length}]
  })
  return upcoming
}
function handle(req){
  if(req.method==='initialize'){
    const versions=['2025-11-25','2025-06-18','2025-03-26','2024-11-05']
    return {protocolVersion:versions.includes(req.params?.protocolVersion)?req.params.protocolVersion:versions[0],
      capabilities:{tools:{listChanged:false}},serverInfo:{name:'lifeclaw',version:'1.7.0'}}
  }
  if(req.method==='ping')return {}
  if(req.method==='tools/list')return {tools}
  if(req.method==='tools/call'){
    try{
      const payload=call(req.params.name,req.params.arguments||{})
      return {content:[{type:'text',text:JSON.stringify(payload)}],structuredContent:payload}
    }catch(e){
      if(e.guard)return {isError:true,structuredContent:{guard:e.guard},content:[{type:'text',text:'Write held by calendar monitor.'}]}
      const a=req.params?.arguments
      if(!memory&&a&&typeof a.messageId==='string'&&req.params?.name==='submit_interpretation'){
        store.transaction('test',db=>{
          const item=db.inbox?.find(b=>b.message.id===a.messageId)
          if(item?.steps&&item.steps.length<40)item.steps.push({name:'rejected',at:new Date(),
            fields:Object.keys(a).filter(k=>Object.hasOwn(tools[2].inputSchema.properties,k)),
            cause:['missing quote','target-required','missing known fields','blocked','ungrounded','uncertain end','time','version','value','type'].includes(e.message)?e.message:'denied'})
        })
      }
      const text=e.message==='missing quote'?'No proposal saved. Use commitmentEvidence copied verbatim from the source if agreed.':e.message==='missing known fields'?'No proposal saved. Include all supported day, start, end or endUncertain fields from get_context.':
        e.message==='target-required'?'No proposal saved. Include the matching eventId and version from get_context.':'Denied or invalid input. No external actions.'
      return {isError:true,content:[{type:'text',text}]}
    }
  }
  throw Error('method')
}
const rl=createInterface({input:process.stdin,crlfDelay:Infinity})
rl.on('line',line=>{
  let req
  try{
    if(line.length>16384) throw Error()
    req=JSON.parse(line)
    if(req.id==null)return
    const result=verification&&process.argv.includes('--instrument')&&req.method==='tools/call'
      ?require('../trace/bridge').tool(verification,req,tools,()=>handle(req)):handle(req)
    process.stdout.write(JSON.stringify({jsonrpc:'2.0',id:req.id,result})+'\n')
  }catch{
    process.stdout.write(JSON.stringify({jsonrpc:'2.0',id:req?.id??null,error:{code:req?-32601:-32700,message:'Unsupported request'}})+'\n')
  }
})
rl.on('close',()=>store.close())
