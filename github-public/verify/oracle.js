'use strict'
// No application imports. Read raw persisted values without migration, reconciliation or writes.
const {DatabaseSync}=require('node:sqlite')
const {isDeepStrictEqual:eq}=require('node:util')
function read(file){
  const db=new DatabaseSync(file,{readOnly:true})
  try{
    db.exec('PRAGMA query_only=ON; BEGIN')
    if(db.prepare('PRAGMA quick_check').get().quick_check!=='ok')throw Error('sqlite.integrity')
    const row=db.prepare("SELECT rev,data FROM calendars WHERE name='test'").get()
    const value=JSON.parse(row.data)
    if(value.rev!==row.rev)throw Error('sqlite.revision')
    return value
  }finally{db.close()}
}
const view=e=>e&&Object.fromEntries(['id','version','topic','state','day','start','end','zone','draft'].map(k=>[k,k==='draft'?!!e.draft:e[k]??null]))
const diff=a=>a.events.map(view)
function reference(before,spec){
  const prior=before.events.filter(e=>e.threads.includes('openclaw:'+spec.thread))
  if(prior.length!==Number(!!spec.prior)||prior.some(e=>e.state!==spec.prior))return {invalid:true}
  const target=prior[0]
  if(spec.intent==='ignore')return {target,expected:target,mode:'ignore'}
  const pending=spec.intent==='clarify'
  const expected={id:target?.id||'LC-'+(before.seq+1),version:(target?.version||0)+1,topic:spec.topic,
    state:pending?'pending':'confirmed',day:pending?null:'2026-12-21',start:pending?null:spec.start,end:null,zone:'Europe/Paris',draft:false}
  return {target,expected,mode:pending?'review':'validated'}
}
function score(before,after,spec,id,monitor){
  const {model,tools,lost=false,expectedRejection=false,readback=true}=monitor
  const ref=reference(before,spec),errors=[],checks=[]
  const test=(layer,key,value)=>{checks.push([layer,key,!!value]);if(!value)errors.push(layer+'.'+key)}
  if(model!==null)test('L1','model',model===true)
  const toolSuccess=tools.length>0&&tools.every(t=>t.status==='ok')
  const last=tools.at(-1),denied=last?.status==='denied'
  const binding=after.inbox.filter(b=>b.message.id===id),b=binding[0],p=b?.proposal?.args
  const steps=b?.steps||[],get=n=>steps.filter(s=>s.name===n)
  const applied=get('apply_proposal'),submitted=get('submit_interpretation')
  const ack=applied[0],noop=spec.intent==='ignore',expected=ref.expected
  const other=a=>a.events.filter(e=>e.id!==expected?.id)
  const source=before.inbox.find(x=>x.message.id===id)
  const rows=after.events.filter(e=>e.id===expected?.id),event=rows[0]
  if(expectedRejection){
    test('L2','policyDenied',denied&&last.name==='apply_proposal'&&tools.filter(t=>t.status!=='ok').length===1)
    test('L3','atomicDenial',eq(before,after))
    test('L4','refusal',denied&&!!source&&['duplicate','stale','restricted'].includes(spec.reason))
  }else{
    // An earlier rejected proposal can be repaired. The final successful submit/apply must be observed.
    test('L2','applicationObserved',tools.filter(t=>t.name==='apply_proposal'&&t.status==='ok').length===1)
    test('L2','response',!lost&&readback)
    test('L3','source',!!source&&binding.length===1&&eq(source.message,b?.message)&&source.message.thread===spec.thread)
    test('L3','applied',b?.applied===true&&!!b?.proposal?.id&&p?.messageId===id)
    test('L3','receipt',applied.length===1&&submitted.length===1&&get('get_context').length>0&&
      steps.indexOf(get('get_context')[0])<steps.indexOf(submitted[0])&&steps.indexOf(submitted[0])<steps.indexOf(ack))
    // An application step is logged BEFORE end-of-transaction recommendation reconciliation.
    // The only extra revision permitted by these stimuli is one new target agenda reminder.
    const delta=after.changes.slice(before.changes.length)
    const key=expected?.id+'/agenda'
    const agenda=spec.intent==='create'&&spec.topic==='meeting'&&delta.length===1&&
      delta[0].action==='generated'&&delta[0].key===key&&delta[0].before===null&&
      !before.recommendations.some(r=>r.key===key)&&after.recommendations.filter(r=>
        r.key===key&&r.parent===expected.id&&r.status==='waiting').length===1
    test('L3','revision',ack?.before===b?.proposal?.rev&&ack?.after===ack?.before+1&&
      after.rev===ack?.after+Number(agenda)&&after.rev>before.rev)
    test('L5','recommendations',eq(before.changes,after.changes.slice(0,before.changes.length))&&
      (agenda||!delta.length)&&eq(before.recommendations,after.recommendations.filter(r=>!agenda||r.key!==key)))
    test('L3','binding',noop?!b?.event&&!ack?.eventId:!!expected&&b?.event===expected.id&&ack?.eventId===expected.id&&
      ack?.version===expected.version&&ack?.state===expected.state)
    test('L4','precondition',!ref.invalid)
    test('L4','decision',p?.intent===spec.intent&&p?.agreed===(spec.intent==='create')&&ack?.mode===ref.mode)
    test('L4','id',!!expected&&rows.length===1&&(!ref.target||noop||p?.eventId===ref.target.id&&p.version===ref.target.version))
    test('L4','state',!!event&&!!expected&&(noop?eq(ref.target,event):eq(view(event),expected)))
    if(!noop)test('L4','origin',event?.threads?.includes('openclaw:'+spec.thread)&&event?.evidence?.some(x=>x.id===id&&x.source==='openclaw'))
    if(spec.intent==='create')test('L4','freeSlot',get('check_conflicts').some(s=>s.conflict===false&&s.range?.day===expected?.day&&
        s.range.start===spec.start&&!s.range.end&&steps.indexOf(s)<steps.indexOf(ack)))
  }
  test('L5','otherEvents',expectedRejection||noop?eq(before.events,after.events):eq(other(before),other(after)))
  test('L5','unique',new Set(after.events.map(e=>e.id)).size===after.events.length&&
    after.events.length<=before.events.length+Number(!expectedRejection&&!noop&&!spec.prior))
  test('L5','settings',['preferences','sources','environment','prep','ideas'].every(k=>eq(before[k],after[k])))
  const ok=layer=>!errors.some(e=>e.startsWith(layer+'.'))
  const business=errors.length===0
  return {model_success:model,tool_success:toolSuccess,expected_rejection:expectedRejection,
    receipt_valid:expectedRejection?denied&&ok('L3'):ok('L3')&&!lost&&readback,
    oracle_match:ok('L4'),unexpected_side_effect:!ok('L5'),business_success:business,
    silent_failure:model===true&&!business&&(toolSuccess||eq(diff(before),diff(after))),verification_layer:errors[0]?.slice(0,2)||'pass',
    classification:lost?'uncertain_commit':business?expectedRejection?'correct_refusal':'verified':errors[0],
    errors,checks,before:diff(before),after:diff(after),expected:view(expected),decision:p?.intent??null,
    receipt:{applied:!!b?.applied,acknowledged:!lost&&!!ack,steps:steps.map(s=>s.name),event:ack?.eventId,version:ack?.version,mode:ack?.mode,rev:[before.rev,after.rev]}}
}
module.exports={read,score,reference}
