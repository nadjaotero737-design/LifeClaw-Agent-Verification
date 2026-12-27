'use strict'
// A local-only reproducer. Never modify the installed calendar or overwrite evidence.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto')
const {spawnSync}=require('node:child_process'),{entry}=require('./schedule')
const root=path.resolve(__dirname,'..'),plan=require('./repair.json')
function prepare(index){
  if(!Number.isInteger(index)||index<0||index>31||index===4)throw Error('Pick one completed run index 0..31, excluding 4')
  entry(index)
  const file=index<30?path.join(__dirname,'before/engine.js'):path.join(__dirname,'before/engine16.js')
  if(crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')!==(index<30?plan.before:plan.after))throw Error('parser changed')
  const base=path.join(root,'.local')
  fs.mkdirSync(base,{recursive:true})
  if(fs.lstatSync(base).isSymbolicLink())throw Error('profile path')
  const dir=fs.mkdtempSync(path.join(base,'repeat-'))
  for(const name of ['tools','verify','trace','integration','lifeclaw','samples','package.json']){
    fs.cpSync(path.join(root,name),path.join(dir,name),{recursive:true,errorOnExist:true,force:false,
      filter:p=>!fs.lstatSync(p).isSymbolicLink()&&!/^(?:private|node_modules|\.env.*|\.local)$/i.test(path.basename(p))})
  }
  fs.copyFileSync(file,path.join(dir,'lifeclaw/engine.js'))
  return dir
}
module.exports={prepare}
if(require.main===module){
  const index=Number(process.argv[2])
  if(process.argv.length!==3||!/^\d+$/.test(process.argv[2]))throw Error('Pick one completed run index 0..31, excluding 4')
  const dir=prepare(index)
  console.log('Fresh local copy',path.basename(dir),'case',index,index<30?'original parser':'repaired parser')
  const child=spawnSync(process.execPath,['verify/run.js',String(index),'local'],{
    cwd:dir,stdio:'inherit',windowsHide:true,env:{...process.env,LIFECLAW_ASSETS:path.join(root,'.local')}})
  process.exitCode=child.status??1
}
