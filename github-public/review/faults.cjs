'use strict'
// Run real MCP processes against independent synthetic SQLite stores. No network or model.
const fs=require('node:fs'),path=require('node:path'),a=require('node:assert/strict')
const {spawnSync}=require('node:child_process'),{setup}=require('../verify/controller')
const {auditRow}=require('../lab/observation')
const tests={
 ignore:['baseline','implicit','implicit-stale','two-targets','wrong-id','old-version','other-event'],
 clarify:['baseline'],
 create:['baseline','wrong-time','soft-no','stale','side-effect','bad-ack','no-ack','no-flag','other-inbox','draft','shift','duplicate','id','version','no-proof','edit-proof','change-source','seq','revision','proposal','recommendation']
}
const records=[]
for(const [intent,list] of Object.entries(tests)){
 const ctx=setup(intent,'clear')
 ctx.db.close()
 // Each iteration uses a new copy with the same reset state for this intent.
 for(const fault of list)for(const version of ['frozen','revised']){
  const id=crypto.randomUUID().replaceAll('-',''),dest=path.join(path.dirname(ctx.file),'verification-'+id+'.sqlite')
  fs.copyFileSync(ctx.file,dest,fs.constants.COPYFILE_EXCL)
  const before=auditRow(dest)
  const rows=[{id:1,method:'initialize',params:{protocolVersion:'2025-11-25',capabilities:{},clientInfo:{name:'probes',version:'1.7.0'}}},
   {method:'notifications/initialized'},{id:2,method:'tools/call',params:{name:'apply_proposal',arguments:ctx.apply}}]
  const child=spawnSync(process.execPath,['-r',path.join(__dirname,'inject.cjs'),path.join(__dirname,'../integration/mcp.js'),'--verify='+id,'--historical','--guard=enforce'],
   {timeout:10000,windowsHide:true,env:{SystemRoot:process.env.SystemRoot,PROBE:fault,REVISED:version==='revised'?'1':'0'},encoding:'utf8',input:rows.map(r=>JSON.stringify({...r,jsonrpc:'2.0'})+'\n').join('')})
  a.equal(child.status,0,child.stderr)
  const out=child.stdout.trim().split('\n').map(l=>JSON.parse(l)).at(-1).result,g=out.structuredContent?.guard
  const after=auditRow(dest)
  if(!g){
   a(out.isError&&fault==='soft-no'&&version==='frozen','unexplained MCP failure '+intent+'/'+fault)
   a.deepEqual(before,after)
   records.push({intent,fault,version,control:false,held:false,reason:'MCP denied without guard report',stage:'unattributed',correct:null,before,after})
   continue
  }
  const control=['baseline','implicit'].includes(fault)
  const held=g.decision==='hold'
  if(held){a.equal(out.isError,true);a.deepEqual(before,after)}
  else{a(!out.isError&&after.applied&&before.digest!==after.digest)}
  records.push({intent,fault,version,control,held,reason:g.reason,stage:g.stage,correct:held!==control,before,after})
 }
}
for(const v of ['frozen','revised']){
 const rows=records.filter(r=>r.version===v)
 console.log(v,rows.length,'probes',rows.filter(r=>r.control).length,'controls, misses:',rows.filter(r=>!r.correct).map(x=>x.intent+'/'+x.fault+':'+x.reason))
}
if(process.argv[2])fs.writeFileSync(process.argv[2],JSON.stringify(records,null,2))
if(records.some(x=>x.version==='revised'&&!x.correct))process.exitCode=1
