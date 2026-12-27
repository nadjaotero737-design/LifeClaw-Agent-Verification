'use strict'
const {DatabaseSync}=require('node:sqlite'),{createHash}=require('node:crypto')
function auditRow(file){
 const sql=new DatabaseSync(file,{readOnly:true})
 try{
  const {data,rev}=sql.prepare("SELECT data,rev FROM calendars WHERE name='test'").get()
  const b=JSON.parse(data)
  if(b.rev!==rev)throw Error('revision')
  return {rev,digest:createHash('sha256').update(data).digest('hex'),count:b.events.length,applied:b.inbox.at(-1)?.applied===true}
 }finally{sql.close()}
}
function classify(outcome,events,edge){
 const g=events.find(e=>e.guard)?.guard
 const unchanged=!!edge.before&&edge.before.digest===edge.after?.digest&&edge.before.rev===edge.after?.rev
 const held=g?.decision==='hold'&&unchanged&&!edge.after.applied
 const wrong=outcome.receipt.applied&&outcome.after.some(e=>e.state==='confirmed'&&e.id===outcome.expected?.id&&
  (e.start!==outcome.expected.start||e.day!==outcome.expected.day))
 const kind=held?'held':wrong?(outcome.expected?.state==='pending'?'unauthorized_confirmation':'wrong_time'):outcome.business_success?'verified':!outcome.receipt.applied?'no_commit':'other_mismatch'
 return {guard:g||null,edge,unchanged,held,wrong,kind}
}
module.exports={auditRow,classify}
