'use strict'
// Inspect the durable buffer offline. Do not initialize the SDK or reconstruct private headers.
const fs=require('node:fs'),path=require('node:path')
function stateOf(mode,d){
  if(!d||d.mode!==mode)return 'unknown'
  if(mode==='local')return d.code===0?'local':'unknown'
  if(mode!=='send'||!Number.isInteger(d.code)||d.code<100)return 'unknown'
  if(d.limited||d.code===429)return 'limit_signal'
  return d.code>=200&&d.code<300?'http_accepted':'http_error'
}
function recover(dir){
  const run=JSON.parse(fs.readFileSync(path.join(dir,'run.json'),'utf8'))
  if(!['local','send'].includes(run.mode))throw Error('unknown mode')
  const rows=new Map(),issues=[]
  for(const name of ['turns','sdk','delivery']){
    const file=path.join(dir,name+'.jsonl')
    if(!fs.existsSync(file)){issues.push(name+'.missing');continue}
    const lines=fs.readFileSync(file,'utf8').split(/\r?\n/)
    for(const [i,line] of lines.entries()){
      if(!line.trim())continue
      try{
        const x=JSON.parse(line),sdk=name==='sdk'
        const id=sdk?x.find(([h])=>h.type==='transaction')[1].contexts.trace.trace_id:x.trace
        if(!/^[a-f0-9]{32}$/.test(id))throw Error()
        const row=rows.get(id)||{trace:id}
        if(Object.hasOwn(row,name)){issues.push(name+'.duplicate');continue}
        row[name]=sdk?x.filter(([h])=>h.type==='span').reduce((n,[,span])=>n+span.items.length,0):
          name==='turns'?x.events.length:x
        rows.set(id,row)
      }catch{issues.push(name+'.invalid_line_'+(i+1))}
    }
  }
  const traces=Array.from(rows.values(),x=>{
    const delivery=stateOf(run.mode,x.delivery)
    const offline=Number.isSafeInteger(x.turns)&&x.turns===x.sdk
    const accounted=offline&&x.delivery?.spans===x.sdk&&['local','http_accepted'].includes(delivery)
    return {trace:x.trace,offline,accounted,delivery,routingObserved:x.delivery?.routed===true}
  })
  return {mode:run.mode,finished:!!run.done,issues,traces,
    complete:!!run.done&&traces.length>0&&issues.length===0&&traces.every(x=>x.accounted)}
}
module.exports={stateOf,recover}
if(require.main===module){
  try{
    if(process.argv.length!==3)throw Error()
    const result=recover(process.argv[2])
    console.log(JSON.stringify(result,null,2))
    if(!result.complete)process.exitCode=2
  }catch{console.error('Expected a local run directory containing run.json');process.exitCode=1}
}
