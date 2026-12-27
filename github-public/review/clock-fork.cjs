'use strict'
// Replay the two surviving held U7 rows from the reversed block.
// Only the policy mode differs WITHIN each pair. The two proposals differ.
const fs=require('node:fs'),path=require('node:path'),a=require('node:assert/strict')
const {sha,files,plan}=require('../lab/clock/launch.cjs')
const {branches}=require('./fork.cjs')
const root=path.resolve(__dirname,'..')
function replay(evidence,records){
 const {p,digest}=plan()
 const home=path.join(root,'.local')
 fs.mkdirSync(home,{recursive:true})
 return [66,64].map(index=>{
  const run=records.find(r=>r.index===index),source=run.turns.at(-1)
  a.equal(run.plan,digest);a.equal(run.mode,'local');a.equal(run.block,2)
  a.equal(source.key,'U7');a(source.observation.held)
  const raw=fs.readFileSync(path.join(evidence,'pilot/U7-'+run.policy+'.json'),'utf8'),row=JSON.parse(raw)
  for(const key of ['before','after'])a.equal(sha(raw),source.observation.edge[key].digest)
  const box=row.inbox.at(-1),start=box.proposal.args.start
  a.equal(box.message.text,p.runs.find(x=>x.index===index).rows.at(-1).text)
  a.equal(start,index===66?'06:15':'18:15');a.equal(start,box.checked.start)
  const dir=fs.mkdtempSync(path.join(home,'clock-fork-'))
  for(const d of ['integration','trace','lifeclaw','samples','lab'])fs.cpSync(path.join(root,d),path.join(dir,d),{recursive:true,
   filter:p=>!fs.lstatSync(p).isSymbolicLink()&&!/^(?:private|node_modules|\.env.*|\.local)$/i.test(path.basename(p))})
  fs.mkdirSync(path.join(dir,'.local'))
  const overlay=files(index===64)
  for(const [name,text] of Object.entries(overlay))fs.writeFileSync(path.join(dir,name),text)
  a.equal(sha(overlay['lifeclaw/engine.js']),run.engine)
  const gap=index===66?-720:0
  a.equal(source.observation.guard.gap,gap)
  const out=branches(dir,row,raw,source,{reason:'intent',gap})
  a.equal(out.arms[1].unchanged,true);a.equal(out.arms[0].rev,6);a.equal(out.arms[1].rev,5)
  return {...out,policy:run.policy}
 })
}
module.exports={replay}
if(require.main===module){
 const evidence=path.resolve(process.argv[2]||'evidence')
 const file=path.join(evidence,'clock-fork.json')
 const result=replay(evidence,require(path.join(evidence,'clock.json')))
 if(process.argv[3]==='--build')fs.writeFileSync(file,JSON.stringify(result,null,2)+'\n',{flag:'wx'})
 else a.deepEqual(result,JSON.parse(fs.readFileSync(file)))
 for(const x of result)console.log(x.policy,x.proposalTime,x.arms.map(y=>[y.reason,y.gap,y.state,y.start]))
}
