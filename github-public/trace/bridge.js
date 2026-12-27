'use strict'
// One private mailbox per fresh verification profile. Only one CLI phase is live.
// No arguments, tool results, message identifiers or arbitrary error text cross it.
const fs=require('node:fs'),path=require('node:path')
function folder(id){
  if(!/^[a-f0-9]{32}$/.test(id))throw Error('lab id')
  return path.join(__dirname,'..','.local','bench',id)
}
function begin(id,header){
  if(!/^[0-9a-f]{32}-[0-9a-f]{16}-1$/.test(header))throw Error('invalid trace')
  fs.writeFileSync(path.join(folder(id),'active'),header,{flag:'wx'})
}
function current(id){
  try{return fs.readFileSync(path.join(folder(id),'active'),'utf8')}catch{return null}
}
function record(id,header,receipt){
  if(!header||current(id)!==header)return
  fs.appendFileSync(path.join(folder(id),'receipts.jsonl'),JSON.stringify({header,...receipt})+'\n')
}
function finish(id,header){
  const dir=folder(id),file=path.join(dir,'receipts.jsonl')
  fs.unlinkSync(path.join(dir,'active'))
  return fs.existsSync(file)?fs.readFileSync(file,'utf8').trim().split('\n').map(l=>JSON.parse(l)).filter(r=>r.header===header).sort((a,b)=>a.start-b.start):[]
}
const now=()=> (performance.timeOrigin+performance.now())/1000
function tool(id,req,allowed,invoke){
  const header=current(id),start=now()
  const name=allowed.find(t=>t.name===req.params?.name)?.name||'unknown'
  let status='error',guard
  try{
    const result=invoke()
    if(name==='apply_proposal')guard=result.structuredContent?.guard
    status=result.isError?'denied':'ok'
    return result
  }finally{
    try{record(id,header,{kind:'tool',name,status,start,end:now(),guard})}catch{/* Never retry an applied write on telemetry failure. */}
  }
}
module.exports={begin,current,finish,record,folder,now,tool}
