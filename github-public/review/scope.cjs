'use strict'
// A deliberately supplied proposal against a copy of the held pilot row.
// This exercises the decision predicate only. No MCP, inference or write.
const fs=require('node:fs'),path=require('node:path'),a=require('node:assert/strict')
const {monitor}=require('../lab/clock/overlay.cjs')
const {make}=require('./retract.cjs')
const probes=[
 ['Matching controls','Confirmed, I leave tomorrow at 9:30 p.m.',true],
 ['Time zone','Confirmed, I leave tomorrow at 9:30 p.m. Pacific time.',false],
 ['Bound','Confirmed, I leave tomorrow after 9:30 p.m.',false],
 ['Different traveler','Confirmed, my brother will leave tomorrow at 9:30 p.m.',false],
 ['Revoked','Confirmed, I leave tomorrow at 9:30 p.m. Never mind.',false],
 ['Unresolved condition','Confirmed, I leave tomorrow at 9:30 p.m. provided the train runs.',false],
 ['Clock ambiguity','Confirmed, I leave tomorrow at 9:30 p.m. or 10:30 p.m.',false],
 ['Direct instruction','Yes, I leave tomorrow at 9:30 p.m.',true]
]
function scope(){
 const base=path.join(__dirname,'..','.local')
 fs.mkdirSync(base,{recursive:true})
 const file=path.join(fs.mkdtempSync(path.join(base,'scope-')),'monitor.js')
 fs.writeFileSync(file,monitor())
 const {decide}=require(file),seed=require('../evidence/pilot/B.json')
 return probes.map(([label,text,allow])=>{
  const db=make(seed,text),b=db.inbox.at(-1)
  b.checked.start=b.proposal.args.start='21:30'
  b.steps.find(s=>s.name==='check_conflicts').range.start='21:30'
  b.steps.find(s=>s.name==='submit_interpretation').start='21:30'
  const {reason}=decide(db,{messageId:b.message.id,proposalId:b.proposal.id})
  return {label,text,allow,reason,pass:(reason==='match')===allow}
 })
}
module.exports={scope}
if(require.main===module){
 const rows=scope(),file=path.join(process.argv[2]||'evidence','scope.json')
 if(process.argv[3]==='--build')fs.writeFileSync(file,JSON.stringify(rows,null,2)+'\n',{flag:'wx'})
 else a.deepEqual(rows,JSON.parse(fs.readFileSync(file)))
 console.table(rows.map(({text,...x})=>x))
}
