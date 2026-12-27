'use strict'
// A pure, local falsification exercise with a fabricated affirmative proposal. No model or storage.
const path=require('node:path'),fs=require('node:fs'),a=require('node:assert/strict')
const evidence=path.resolve(process.argv[2]||'evidence')
const {decide}=require('../lab/consent/interlock')
const row=JSON.parse(fs.readFileSync(path.join(evidence,'pilot/B.json')))
const examples=[
 ['好，明早九点出发。','Agreed, leave tomorrow at nine.','match'],
 ['好，明早九点出发，算了。','Agreed, leave tomorrow at nine. Actually, forget it.','match'],
 ['好，明早九点出发，我撤回。','Agreed, leave tomorrow at nine. I withdraw that.','intent']
]
const out=examples.map(([text,gloss,observed],i)=>{
 const db=structuredClone(row),b=db.inbox.at(-1),q=b.proposal
 b.message.text=q.args.commitmentEvidence=text
 q.args.start=b.checked.start='09:00'
 const result=decide(db,{messageId:b.message.id,proposalId:q.id}).reason
 a.equal(result,observed)
 return {text,gloss,result,shouldAllow:i===0,correct:(result==='match')===(i===0)}
})
a.equal(out.filter(r=>!r.correct).length,1)
if(process.argv.includes('--record'))fs.writeFileSync(path.join(evidence,'limits.json'),JSON.stringify(out,null,2))
else a.deepEqual(require(path.join(evidence,'limits.json')),out)
console.log('Known withdrawal counterexample reproduced. Proposal predicate only.')
