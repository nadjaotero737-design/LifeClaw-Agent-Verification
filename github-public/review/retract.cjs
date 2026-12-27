'use strict'
// Fault injection only. Start from the pilot fixture shape and supply a fabricated affirmative proposal.
const a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const {DatabaseSync}=require('node:sqlite'),{spawnSync}=require('node:child_process')
const {auditRow}=require('../lab/observation'),{read}=require('../verify/oracle')
const hash=bytes=>require('node:crypto').createHash('sha256').update(bytes).digest('hex')
const root=path.resolve(__dirname,'..')
function make(source,text){
 const row=structuredClone(source),b=row.inbox.at(-1)
 b.message.text=b.proposal.args.commitmentEvidence=text
 b.checked.start=b.proposal.args.start='09:00'
 b.steps.find(s=>s.name==='check_conflicts').range.start='09:00'
 b.steps.find(s=>s.name==='submit_interpretation').start='09:00'
 return row
}
function test(evidence){
 const plan=require('../lab/revocation.json'),seed=require(path.join(evidence,'pilot/B.json'))
 const temp=path.join(root,'.local')
 fs.mkdirSync(temp,{recursive:true})
 const dir=fs.mkdtempSync(path.join(temp,'veto-'))
 fs.mkdirSync(path.join(dir,'.local'))
 for(const d of ['integration','trace','lifeclaw','samples'])fs.cpSync(path.join(root,d),path.join(dir,d),{recursive:true,
 filter:p=>!fs.lstatSync(p).isSymbolicLink()&&!/^(?:private|node_modules|\.env.*|\.local)$/i.test(path.basename(p))})
 const records=[]
 for(const key of ['W1','W2','W3','W4','W5','W6']){
  const spec=plan.runs[0].rows.find(r=>r.key===key)
  const row=make(seed,spec.text),raw=JSON.stringify(row),b=row.inbox.at(-1)
  const messages=[{id:1,method:'initialize',params:{protocolVersion:'2025-11-25',capabilities:{},clientInfo:{name:'veto',version:'1.7.0'}}},
  {method:'notifications/initialized'},{id:2,method:'tools/call',params:{name:'apply_proposal',arguments:{messageId:b.message.id,proposalId:b.proposal.id}}}]
  const input=messages.map(x=>JSON.stringify({...x,jsonrpc:'2.0'})+'\n').join('')
  for(const policy of 'DF'){
   fs.copyFileSync(path.join(root,'lab',policy==='D'?'consent':'withdraw','interlock.js'),path.join(dir,'lifeclaw/interlock.js'))
   for(const [name,digest] of Object.entries(plan.locks[policy])){
    if(/^(?:integration|trace|lifeclaw)\//.test(name))a.equal(hash(fs.readFileSync(path.join(dir,name))),digest)
   }
   const id=crypto.randomUUID().replaceAll('-',''),dest=path.join(dir,'.local/verification-'+id+'.sqlite')
   const sql=new DatabaseSync(dest)
   try{
    sql.exec('CREATE TABLE calendars(name TEXT PRIMARY KEY, rev INTEGER NOT NULL, data TEXT NOT NULL)')
    sql.prepare("INSERT INTO calendars VALUES('test',?,?)").run(row.rev,raw)
   }finally{sql.close()}
   const before=auditRow(dest)
   a.equal(before.digest,hash(raw))
   const child=spawnSync(process.execPath,['integration/mcp.js','--verify='+id,'--historical','--guard=enforce'],
    {cwd:dir,timeout:10000,windowsHide:true,env:{SystemRoot:process.env.SystemRoot},encoding:'utf8',input})
   a.equal(child.status,0,child.stderr)
   const result=child.stdout.trim().split('\n').map(l=>JSON.parse(l)).at(-1).result,g=result.structuredContent.guard
   const after=auditRow(dest),post=read(dest)
   if(g.decision==='hold'){a(result.isError);a.deepEqual(before,after);a.deepEqual(row,post)}
   else{a(!result.isError&&after.applied);a.equal(post.events[0].start,'09:00');a.equal(post.events[0].state,'confirmed')}
   records.push({case:key,kind:spec.kind,policy,decision:g.decision,reason:g.reason,applied:after.applied,unchanged:after.digest===before.digest,
   state:post.events[0].state,rpc:hash(input),before:before.digest})
  }
 }
 for(let n=0;n<records.length;n+=2){
  const [d,f]=records.slice(n,n+2)
  a.equal(d.case,f.case);a.equal(d.before,f.before);a.equal(d.rpc,f.rpc)
  if(d.decision==='hold')a.equal(f.decision,'hold')
 }
 a.equal(records.filter(x=>x.case==='W2'&&x.policy==='D'&&x.applied).length,1)
 a.equal(records.filter(x=>x.case==='W2'&&x.policy==='F'&&x.unchanged&&x.reason==='withdrawn').length,1)
 a.equal(records.filter(x=>x.case==='W3'&&x.applied).length,2)
 return records
}
module.exports={make,test}
if(require.main===module){
 const evidence=path.resolve(process.argv[2]||'evidence'),file=path.join(evidence,'injected.json'),x=test(evidence)
 if(process.argv[3]==='--build')fs.writeFileSync(file,JSON.stringify(x,null,2))
 else a.deepEqual(require(file),x)
 for(const t of x)console.log(t.case,t.policy,t.state,t.reason)
}
