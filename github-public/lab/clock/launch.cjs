'use strict'
// Local-only clock study. No transport selector. Use an empty, fresh run index.
const fs=require('node:fs'),path=require('node:path'),a=require('node:assert/strict')
const {spawnSync}=require('node:child_process'),{createHash}=require('node:crypto')
const overlay=require('./overlay.cjs')
const root=path.resolve(__dirname,'../..')
const sha=bytes=>createHash('sha256').update(bytes).digest('hex')
function files(fixed){
 return {'lifeclaw/engine.js':overlay.engine(fixed),'lifeclaw/interlock.js':overlay.monitor(),'trace/telemetry.js':overlay.telemetry()}
}
function locks(){
 const names=Object.keys(require('../validation.json').locks)
 const extra=['lab/withdraw/interlock.js','lab/clock/period.js','lab/clock/launch.cjs','lab/clock/overlay.cjs']
 return Object.fromEntries([...names,...extra].map(name=>[name,sha(fs.readFileSync(path.join(root,name)))]))
}
function plan(){
 const raw=fs.readFileSync(path.join(__dirname,'protocol.json'))
 a.equal(sha(raw),fs.readFileSync(path.join(__dirname,'protocol.json.sha256'),'utf8').trim())
 const p=JSON.parse(raw)
 a.deepEqual(locks(),p.locks)
 return {p,digest:sha(raw)}
}
function launch(index){
 const {p,digest}=plan()
 const e=p.runs.find(x=>x.index===index)
 a(e&&Number.isInteger(index))
 const parent=path.join(root,'.local','clock'),dir=path.join(parent,String(index))
 fs.mkdirSync(parent,{recursive:true})
 fs.mkdirSync(dir)
 for(const name of ['tools','verify','trace','integration','lifeclaw','samples','lab','package.json']){
  fs.cpSync(path.join(root,name),path.join(dir,name),{recursive:true,errorOnExist:true,force:false,
   filter:p=>!fs.lstatSync(p).isSymbolicLink()&&!/^(?:private|node_modules|\.env.*|\.local)$/i.test(path.basename(p))})
 }
 const changed=files(e.parser==='period')
 for(const [name,bytes] of Object.entries(changed))fs.writeFileSync(path.join(dir,name),bytes)
 for(const [name,digest] of Object.entries(p.locks))if(name!=='package-lock.json')a.equal(sha(fs.readFileSync(path.join(dir,name))),changed[name]?sha(changed[name]):digest)
 const manifest={...e,rows:e.rows.map(r=>r.key),plan:digest,pid:process.pid,mode:'local',engine:sha(changed['lifeclaw/engine.js']),started:new Date()}
 const save=()=>fs.writeFileSync(path.join(dir,'entry.json'),JSON.stringify(manifest,null,2))
 save()
 const child=spawnSync(process.execPath,['lab/run.js',String(index),'local','clock/protocol'],{cwd:dir,stdio:'inherit',windowsHide:true,
  env:{...process.env,LIFECLAW_ASSETS:process.env.LIFECLAW_ASSETS||path.join(root,'.local')}})
 manifest.exit=child.status
 manifest.finished=new Date()
 save()
 a.equal(child.status,0,'inspect local index '+index)
}
module.exports={sha,files,locks,plan,launch}
if(require.main===module){
 a.equal(process.argv.length,3)
 launch(Number(process.argv[2]))
}
