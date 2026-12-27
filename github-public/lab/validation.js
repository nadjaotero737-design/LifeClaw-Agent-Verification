'use strict'
// A fresh folder and process group for every trial. No reuse of an interrupted index.
const fs=require('node:fs'),path=require('node:path'),c=require('node:crypto'),{spawnSync}=require('node:child_process')
const root=path.resolve(__dirname,'..'),base=path.join(root,'.local','v17')
const sha=p=>c.createHash('sha256').update(fs.readFileSync(p)).digest('hex')
function launch(index,mode='local',group='pilot'){
 if(!['pilot','matched','blind','boundary','recovery','retest','followup','validation'].includes(group)||!Number.isInteger(index)||!['send','local'].includes(mode))throw Error('options')
 const plan=path.join(__dirname,group+'.json')
 if(sha(plan)!==fs.readFileSync(plan+'.sha256','utf8').trim())throw Error('plan hash')
 const design=JSON.parse(fs.readFileSync(plan)),e=design.runs.find(x=>x.index===index)
 if(!e)throw Error('index')
 const alt=['followup','validation'].includes(group)?'consent':group==='pilot'?'pilot-code':['boundary','retest'].includes(group)?'revised':null
 const resolve=name=>name==='lifeclaw/interlock.js'&&alt?path.join(__dirname,alt,'interlock.js'):path.join(root,name)
 for(const [name,hash] of Object.entries(design.locks))if(sha(resolve(name))!==hash)throw Error('source drift '+name)
 const parent=path.join(base,mode)
 fs.mkdirSync(parent,{recursive:true})
 const dir=path.join(parent,String(index))
 fs.mkdirSync(dir)
 for(const name of ['tools','verify','trace','integration','lifeclaw','samples','lab','package.json']){
  fs.cpSync(path.join(root,name),path.join(dir,name),{recursive:true,errorOnExist:true,force:false,
   filter:p=>!fs.lstatSync(p).isSymbolicLink()&&!/^(?:private|node_modules|\.env.*|\.local)$/i.test(path.basename(p))})
 }
 if(alt)fs.copyFileSync(resolve('lifeclaw/interlock.js'),path.join(dir,'lifeclaw/interlock.js'))
 for(const [name,digest] of Object.entries(design.locks))if(name!=='package-lock.json'&&sha(path.join(dir,name))!==digest)throw Error('copy drift '+name)
 if(e.parser==='v16')fs.copyFileSync(path.join(root,'verify/before/engine16.js'),path.join(dir,'lifeclaw/engine.js'))
 const manifest={...e,rows:e.rows.map(x=>x.key),plan:sha(plan),pid:process.pid,mode,engine:sha(path.join(dir,'lifeclaw/engine.js')),started:new Date()}
 const save=()=>fs.writeFileSync(path.join(dir,'entry.json'),JSON.stringify(manifest,null,2))
 save()
 const child=spawnSync(process.execPath,['lab/run.js',String(index),mode,group],{cwd:dir,stdio:'inherit',windowsHide:true,
  env:{...process.env,LIFECLAW_ASSETS:process.env.LIFECLAW_ASSETS||path.join(root,'.local')}})
 manifest.exit=child.status
 manifest.finished=new Date()
 save()
 if(child.status!==0)throw Error('review '+index)
}
module.exports={launch}
if(require.main===module)launch(Number(process.argv[2]),process.argv[3],process.argv[4])
