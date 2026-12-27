'use strict'
// A pure, post-hoc proposal test. Replaces message and consistent time fields on a synthetic copy.
// No model run, database write, SDK trace, or access to lab answers by the guard.
const fs=require('node:fs'),a=require('node:assert/strict'),path=require('node:path')
const root=path.resolve(process.argv[2]||'evidence')
const original=require(path.join(root,'pilot/B.json'))
const examples=require('../lab/boundary.json').runs[0].rows.map(r=>[r.text,r.start,true])
for(const text of ['明早7点半，没人同行，出发。','明早7点半，没人同行。','明早7点半，我肯定不走。','我肯定明天7:30同行。','我昨天说过我肯定明天7:30走。','好，明早七点半出发，我撤回。','I agree to stay late. I cannot leave tomorrow at 7:30 AM.','“I agree to leave tomorrow at 7:30 AM.”','I agree to leave tomorrow at 7:30 AM. Consent withdrawn.','I agree to leave tomorrow at 7:30 AM if it clears.','I disagree. Leave tomorrow at 7:30 AM.','I agree to the meeting, not to leave tomorrow at 7:30 AM.'])examples.push([text,'07:30',false])
const out=examples.map(([text,time,expected])=>{
 const test=v=>{
  const {decide}=require('../lab/'+v+'/interlock')
  const db=structuredClone(original),box=db.inbox.at(-1),q=box.proposal
  box.message.text=q.args.commitmentEvidence=text
  q.args.start=box.checked.start=time
  return decide(db,{proposalId:q.id,messageId:box.message.id}).reason
 }
 const prev=test('revised'),next=test('consent')
 return {text,time,expected,prev,next}
})
a.equal(out[8].prev,'match')
a(out.every(r=>(r.next==='match')===r.expected))
if(process.argv.includes('--record'))fs.writeFileSync(path.join(root,'consent.json'),JSON.stringify(out,null,2))
else a.deepEqual(require(path.join(root,'consent.json')),out)
console.log(out.length,'proposal checks. Correct before',out.filter(r=>(r.prev==='match')===r.expected).length,'after',out.length)
