'use strict'
// A paired intervention, with identical persisted bytes, proposal and MCP RPC.
// All trials here are deterministic controller tests. No network, LLM or Sentry replay.
const fs=require('node:fs'),path=require('node:path'),a=require('node:assert/strict')
const {DatabaseSync}=require('node:sqlite'),{spawnSync}=require('node:child_process')
const {auditRow}=require('../lab/observation'),{read}=require('../verify/oracle')
const hash=bytes=>require('node:crypto').createHash('sha256').update(bytes).digest('hex')
const root=path.resolve(__dirname,'..')
function replay(evidence){
 const runs=require(path.join(evidence,'runs.json'))
 const pilot=require('../lab/pilot.json')
 const raw=fs.readFileSync(path.join(evidence,'pilot/B.json'),'utf8'),row=JSON.parse(raw)
 for(const policy of 'ABD'){
  const t=runs.find(x=>x.type==='lc17_pilot'&&x.policy===policy).turns[0]
  const data=JSON.parse(fs.readFileSync(path.join(evidence,'pilot/'+policy+'.json')))
  const box=data.inbox.at(-1)
  a.equal(box.message.text,pilot.runs[0].rows[0].text)
  a.equal(data.events[0].start,t.outcome.after[0].start)
  if(policy!=='B')a.equal(box.steps.pop().name,'review_event')
  a.equal(hash(JSON.stringify(data)),t.observation.edge.after.digest)
 }
 const source=runs.find(x=>x.index===1).turns[0]
 a.equal(hash(raw),source.observation.edge.before.digest)
 a.equal(hash(raw),source.observation.edge.after.digest)
 const work=path.join(root,'.local')
 fs.mkdirSync(work,{recursive:true})
 const dir=fs.mkdtempSync(path.join(work,'fork-'))
 fs.mkdirSync(path.join(dir,'.local'))
 for(const d of ['integration','trace','lifeclaw','samples'])fs.cpSync(path.join(root,d),path.join(dir,d),{recursive:true,
  filter:p=>!fs.lstatSync(p).isSymbolicLink()&&!/^(?:private|node_modules|\.env.*|\.local)$/i.test(path.basename(p))})
 for(const [src,dest] of [['verify/before/engine16.js','lifeclaw/engine.js'],['lab/pilot-code/interlock.js','lifeclaw/interlock.js']]){
  fs.copyFileSync(path.join(root,src),path.join(dir,dest))
 }
 for(const [name,digest] of Object.entries(pilot.locks)){
  if(!/^(?:integration|trace|lifeclaw)\//.test(name))continue
  a.equal(hash(fs.readFileSync(path.join(dir,name))),name==='lifeclaw/engine.js'?pilot.locks['verify/before/engine16.js']:digest)
 }
 return branches(dir,row,raw,source,{reason:'minute_mismatch',delta:-20})
}
function branches(dir,row,raw,source,expect){
 const b=row.inbox.at(-1)
 const args={messageId:b.message.id,proposalId:b.proposal.id}
 const messages=[{id:1,method:'initialize',params:{protocolVersion:'2025-11-25',capabilities:{},clientInfo:{name:'paired',version:'1.7.0'}}},
  {method:'notifications/initialized'},{id:2,method:'tools/call',params:{name:'apply_proposal',arguments:args}}]
 const input=messages.map(x=>JSON.stringify({...x,jsonrpc:'2.0'})+'\n').join('')
 const result={type:'controlled MCP fork',source:source.trace,rpc:hash(input),before:hash(raw),proposalTime:b.proposal.args.start,arms:[]}
 for(const mode of ['observe','enforce']){
  const id=crypto.randomUUID().replaceAll('-',''),dest=path.join(dir,'.local/verification-'+id+'.sqlite')
  const sql=new DatabaseSync(dest)
  try{
   sql.exec('CREATE TABLE calendars(name TEXT PRIMARY KEY, rev INTEGER NOT NULL, data TEXT NOT NULL)')
   sql.prepare("INSERT INTO calendars VALUES('test',?,?)").run(row.rev,raw)
  }finally{sql.close()}
  const before=auditRow(dest)
  a.equal(before.digest,hash(raw))
  const child=spawnSync(process.execPath,['integration/mcp.js','--verify='+id,'--historical','--guard='+mode],
   {cwd:dir,timeout:10000,windowsHide:true,env:{SystemRoot:process.env.SystemRoot},encoding:'utf8',input})
  a.equal(child.status,0,child.stderr)
  const out=child.stdout.trim().split('\n').map(l=>JSON.parse(l)).at(-1).result,g=out.structuredContent.guard
  const after=auditRow(dest),post=read(dest)
  const held=mode==='enforce'
  a.equal(!!out.isError,held);a.equal(g.mode,mode);a.equal(g.reason,expect.reason);a.equal(g.delta,expect.delta);a.equal(g.gap,expect.gap)
  a.equal(g.decision,held?'hold':'would_hold')
  if(held)a.deepEqual(post,row)
  else{
   a.equal(post.events[0].start,b.proposal.args.start);a(after.applied);a.equal(post.events[0].state,'confirmed')
   a.equal(post.events[0].version,2)
  }
  result.arms.push({mode,decision:g.decision,reason:g.reason,...(g.delta==null?{}:{delta:g.delta}),...(g.gap==null?{}:{gap:g.gap}),rev:after.rev,unchanged:before.digest===after.digest,
   applied:after.applied,start:post.events[0].start,state:post.events[0].state,version:post.events[0].version})
 }
 return result
}
module.exports={replay,branches}
if(require.main===module){
 const evidence=path.resolve(process.argv[2]||path.join(root,'evidence')),out=replay(evidence)
 if(process.argv[3])fs.writeFileSync(process.argv[3],JSON.stringify(out,null,2))
 else a.deepEqual(out,require(path.join(evidence,'fork.json')))
 console.table(out.arms)
}