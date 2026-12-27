'use strict'
const fs=require('node:fs'),path=require('node:path'),{spawnSync}=require('node:child_process')
// Archival runner. Single-run reproduction is the public interface.
const mode=process.argv[2]||'local',base=path.join(__dirname,'../.local/bench')
const from=Number(process.argv[3]??30),until=Number(process.argv[4]??32)
if(!['local','send'].includes(mode)||!Number.isInteger(from)||!Number.isInteger(until)||from<0||until>32)throw Error('options')
fs.mkdirSync(base,{recursive:true})
for(let i=from;i<until;i++){
  if(i===4)continue
  const prior=fs.readdirSync(base).map(d=>path.join(base,d,'run.json')).filter(f=>fs.existsSync(f)).map(f=>JSON.parse(fs.readFileSync(f))).filter(x=>x.index===i)
  if(prior.length){
    if(prior.length!==1||!prior[0].done)throw Error('Inspect interrupted or duplicate run '+i)
    continue
  }
  const p=spawnSync(process.execPath,[path.join(__dirname,'run.js'),i,mode],{windowsHide:true,stdio:'inherit'})
  if(p.status!==0)throw Error('Review run '+i+' before continuing')
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,1800)
}
