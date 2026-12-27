'use strict'
// A second, post-freeze test of the checker itself. No reclassification of measured runs.
const {setup}=require('./controller'),{read,score}=require('./oracle')
const {DatabaseSync}=require('node:sqlite'),{isDeepStrictEqual:eq}=require('node:util')
const assert=require('node:assert/strict')
function supplemental(before,after,id){
  const flags=[]
  const others=x=>x.inbox.filter(b=>b.message.id!==id)
  if(!eq(others(before),others(after)))flags.push('other_message')
  if(after.seq-before.seq!==after.events.length-before.events.length)flags.push('identity_counter')
  const box=after.inbox.find(x=>x.message.id===id)
  const p=box?.proposal?.args
  if(p?.intent==='create'&&p.topic!==after.events.find(x=>x.id===box.event)?.topic)flags.push('proposal_topic')
  if(box?.steps.some(s=>s.name==='apply_proposal'&&s.before!==before.rev+1))flags.push('proposal_revision')
  return flags
}
function run(){
  const {file,db,tools,call,messageId,spec,initial,apply}=setup('create','clear')
  try{call('apply_proposal',apply)}finally{db.close()}
  const gold=read(file),sql=new DatabaseSync(file)
  const edits={
    control:()=>{},
    sequence:x=>x.seq++,
    other_message:x=>x.inbox[0].applied=false,
    proposal_topic:x=>x.inbox.at(-1).proposal.args.topic='departure',
    shifted_revision:x=>{x.inbox.at(-1).proposal.rev++;let s=x.inbox.at(-1).steps.at(-1);s.before++;s.after++;x.rev++}
  }
  try{
    const out=[]
    for(const [name,edit] of Object.entries(edits)){
      const x=structuredClone(gold);edit(x)
      assert.equal(eq(x,gold),name==='control')
      sql.prepare("UPDATE calendars SET data=?,rev=? WHERE name='test'").run(JSON.stringify(x),x.rev)
      const after=read(file)
      const frozen=score(initial,after,spec,messageId,{model:null,tools}).errors
      const extra=supplemental(initial,after,messageId)
      out.push({name,frozen,extra})
      assert.equal(frozen.length+extra.length>0,name!=='control')
    }
    return out
  }finally{sql.close()}
}
module.exports={run,supplemental}
if(require.main===module)console.log(JSON.stringify(run(),null,2))