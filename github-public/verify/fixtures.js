'use strict'
const {fixed,ab}=require('./design')
const semantic=require('../lifeclaw/semantic')
function stage(store,text,thread,offset=1){
  return store.transaction('test',data=>semantic.stage(data,{text,thread,measure:true},fixed+offset*1000)).result.messageId
}
function seed(store,db,thread){
  if(!db||db==='empty')return
  const tentative=db==='tentative',other=db==='unrelated'
  const spec=tentative?ab[0]:other?{...ab[2],text:'后天下午三点开会，确定了。',day:'2026-12-22'}:ab[2]
  const messageId=stage(store,spec.text,other?'guard':thread,0)
  return store.transaction('test',data=>{
    const args={messageId,intent:spec.intent,confidence:1,agreed:!tentative,topic:spec.topic}
    if(!tentative)Object.assign(args,{day:spec.day||'2026-12-21',start:spec.start,commitmentEvidence:spec.text})
    const {proposalId}=semantic.submit(data,args,fixed)
    const result=semantic.apply(data,{messageId,proposalId},fixed)
    if(result.state!==(tentative?'pending':'confirmed')||result.day!==(tentative?null:args.day))throw Error('fixture')
    return result
  }).result
}
module.exports={stage,seed}
