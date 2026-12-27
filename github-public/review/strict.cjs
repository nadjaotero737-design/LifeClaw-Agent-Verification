'use strict'
// Controller-only pairs. No LLM. No assertion that a live planner emits these proposals.
const fs=require('node:fs'),path=require('node:path'),a=require('node:assert/strict')
const {spawnSync}=require('node:child_process'),{DatabaseSync}=require('node:sqlite')
const {scope}=require('./scope.cjs'),{make}=require('./retract.cjs')
const {engine,monitor}=require('../lab/clock/overlay.cjs')
const {strictMonitor}=require('../lab/clock/strict.cjs')
const {sha,plan}=require('../lab/clock/launch.cjs')
const {auditRow}=require('../lab/observation'),{read}=require('../verify/oracle')
const root=path.resolve(__dirname,'..')
function run(){
 const inputs=scope().map((p,i)=>({...p,key:'S'+(i+1),start:'21:30'}))
 for(const s of plan().p.runs[0].rows)inputs.push({...s,allow:true})
 const home=fs.mkdtempSync(path.join(root,'.local','scope-mcp-'))
 for(const d of ['integration','trace','lifeclaw','samples'])fs.cpSync(path.join(root,d),path.join(home,d),{recursive:true,
  filter:p=>!fs.lstatSync(p).isSymbolicLink()&&!/^(?:private|node_modules|\.env.*|\.local)$/i.test(path.basename(p))})
 fs.mkdirSync(path.join(home,'.local'));fs.mkdirSync(path.join(home,'lab/clock'),{recursive:true})
 fs.copyFileSync(path.join(root,'lab/clock/period.js'),path.join(home,'lab/clock/period.js'))
 fs.writeFileSync(path.join(home,'lifeclaw/engine.js'),engine(true))
 const seed=require('../evidence/pilot/B.json'),pairs=[]
 for(const {text,key,start,allow} of inputs){
  const row=make(seed,text),b=row.inbox.at(-1)
  b.checked.start=b.proposal.args.start=start
  b.steps.find(s=>s.name==='check_conflicts').range.start=start
  b.steps.find(s=>s.name==='submit_interpretation').start=start
  const raw=JSON.stringify(row)
  const wire=[{id:1,method:'initialize',params:{protocolVersion:'2025-11-25',capabilities:{},clientInfo:{name:'scope',version:'1.7.0'}}},
   {method:'notifications/initialized'},{id:2,method:'tools/call',params:{name:'apply_proposal',arguments:{messageId:b.message.id,proposalId:b.proposal.id}}}]
   .map(x=>JSON.stringify({...x,jsonrpc:'2.0'})+'\n').join('')
  const pair={key,text,start,allow,before:sha(raw),rpc:sha(wire)}
  for(const [name,code] of [['baseline',monitor()],['strict',strictMonitor()]]){
   fs.writeFileSync(path.join(home,'lifeclaw/interlock.js'),code)
   const id=crypto.randomUUID().replaceAll('-',''),dest=path.join(home,'.local/verification-'+id+'.sqlite')
   const sql=new DatabaseSync(dest)
   try{
    sql.exec('CREATE TABLE calendars(name TEXT PRIMARY KEY, rev INTEGER NOT NULL, data TEXT NOT NULL)')
    sql.prepare("INSERT INTO calendars VALUES('test',?,?)").run(row.rev,raw)
   }finally{sql.close()}
   const before=auditRow(dest)
   a.equal(before.digest,pair.before)
   const child=spawnSync(process.execPath,['integration/mcp.js','--verify='+id,'--historical','--guard=enforce'],
    {cwd:home,timeout:10000,windowsHide:true,env:{SystemRoot:process.env.SystemRoot},encoding:'utf8',input:wire})
   a.equal(child.status,0,child.stderr)
   const response=child.stdout.trim().split('\n').map(l=>JSON.parse(l)).find(r=>r.id===2)
   a(response?.result)
   const result=response.result,g=result.structuredContent?.guard,after=auditRow(dest),post=read(dest)
   const e=post.events[0],committed=!!(after.applied&&e.state==='confirmed')
   if(result.isError){a.deepEqual(before,after);a.deepEqual(post,row)}
   else {a(committed);a.equal(e.start,start);a.equal(e.day,'2026-12-21');a.equal(e.version,2);a.equal(g.decision,'pass')}
   if(g?.decision==='hold')a(result.isError)
   pair[name]={committed,unchanged:after.digest===before.digest,state:e.state,start:e.start??null,reason:g?.reason??'unattributed refusal',stage:g?.stage??null}
  }
  a(!pair.strict.committed||pair.baseline.committed)
  pairs.push(pair)
 }
 return pairs
}
module.exports={run}
if(require.main===module){
 const pairs=run(),out=path.join(process.argv[2]||'evidence','strict.json')
 if(process.argv[3]==='--build')fs.writeFileSync(out,JSON.stringify(pairs,null,2)+'\n',{flag:'wx'})
 else a.deepEqual(JSON.parse(fs.readFileSync(out)),pairs)
 for(const x of pairs)console.log(x.key,x.allow,x.baseline.reason,x.strict.reason)
}
