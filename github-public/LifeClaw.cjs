'use strict'
// A foreground supervisor owns only its own child handles. Never stop by port, process name or a saved PID.
const fs=require('node:fs'),path=require('node:path'),net=require('node:net'),crypto=require('node:crypto')
const {spawn,spawnSync}=require('node:child_process'),{once}=require('node:events')
const root=fs.realpathSync(__dirname)
const pipe='\\\\.\\pipe\\lifeclaw-'+crypto.createHash('sha256').update(root.toLowerCase()).digest('hex').slice(0,32)
const ports={http:4317,model:19432,gateway:19273},identity=crypto.randomUUID()
const wait=n=>new Promise(r=>setTimeout(r,n))
const owned=new Map()
const files=['node26/node.exe','runtime/node_modules/openclaw/openclaw.mjs','inference/llama/llama-server.exe','inference/Qwen3-4B-Instruct-2507-Q4_K_M.gguf']
let listener,stopping=false,busy=true
function missing(){
  for(const name of files){
    let p=root
    for(const dir of ['.local',...name.split('/')]){
      p=path.join(p,dir)
      if(!fs.existsSync(p))break
      if(fs.lstatSync(p).isSymbolicLink())throw Error('Linked installation path. Use a clean project directory.')
    }
  }
  return files.some(f=>!fs.existsSync(path.join(root,'.local',f)))
}
async function install(){
  if(process.platform!=='win32'||process.arch!=='x64')throw Error('Use Windows x64 and a 64-bit Node.js 26 installation for Agent mode.')
  if(!missing()){
    const pkg=require(path.join(root,'.local/runtime/node_modules/openclaw/package.json'))
    if(pkg.name!=='openclaw'||pkg.version!=='2026.12.17')throw Error('Unexpected OpenClaw version. Extract a clean copy.')
    return
  }
  console.log('First setup downloads Node, OpenClaw, llama.cpp and the local Qwen3 model (~2.5 GB model plus dependencies).')
  console.log('Estimated download 3-5 GB in total. Allow 8 GB of free space under .local. No paid API is needed. DEMO_ONLY.cmd skips the model.')
  if(spawnSync('where.exe',['npm.cmd'],{windowsHide:true,stdio:'ignore'}).status!==0)throw Error('Install Node.js 26 with npm from https://nodejs.org/ and retry.')
  const disk=fs.statfsSync(root)
  if(disk.bavail*disk.bsize<8e9)throw Error('Free at least 8 GB on this drive, then retry.')
  const rl=require('node:readline/promises').createInterface({input:process.stdin,output:process.stdout})
  try{
    if(!/^y(es)?$/i.test((await rl.question('Download and verify the project dependencies? [y/N] ')).trim()))throw Error('Setup cancelled. Use DEMO_ONLY.cmd for the offline calendar.')
  }finally{rl.close()}
  if(stopping)throw Error('Stopped.')
  const c=spawn(process.execPath,['tools/setup.js'],{cwd:root,stdio:'inherit',windowsHide:true})
  const [code]=await once(c,'exit')
  if(code||missing())throw Error('Setup incomplete. Check your connection, npm and free space. Retry here or extract a fresh copy. DEMO_ONLY.cmd works offline.')
}
async function free(port){
  const check=net.createServer()
  await new Promise((ok,no)=>{
    check.once('error',()=>no(Error('Port '+port+' is occupied outside this launcher. No external process was stopped. Use the existing service or close it yourself and retry.')))
    check.listen(port,'127.0.0.1',()=>check.close(ok))
  })
}
async function health(name){
  const child=owned.get(name)
  if(!child||child.exitCode!==null||child.signalCode)return false
  try{
    const options={signal:AbortSignal.timeout(1600),redirect:'error'}
    const res=await fetch('http://127.0.0.1:'+ports[name]+(name==='http'?'/api/health':'/health'),options)
    if(!res.ok)return false
    const b=await res.json()
    if(name==='http')return b.app==='LifeClaw'&&b.instance===identity
    if(name==='gateway')return b.ok===true||b.status==='ok'
    if(b.status!=='ok')return false
    const r=await fetch('http://127.0.0.1:19432/v1/models',options)
    return (await r.json()).data.some(m=>m.id==='lifeclaw-qwen')
  }catch{return false}
}
async function start(name){
  if(await health(name))return
  if(owned.has(name))throw Error('Health check failed for '+name+'. Run STOP_LIFECLAW.cmd and retry.')
  await free(ports[name])
  if(stopping)throw Error('Stopped.')
  const r=require('./tools/runtime')
  const child=name==='model'?r.model():name==='gateway'?r.runtime('local').gateway():
    spawn(process.execPath,['server.js'],{cwd:root,env:{...process.env,LIFECLAW_INSTANCE:identity},stdio:['ignore','ignore','ignore','ipc'],windowsHide:true})
  if(name==='http')child.on('message',m=>{if(m?.uiRequested)console.log('Browser requested LifeClaw UI.')})
  owned.set(name,child)
  const forget=()=>{if(owned.get(name)===child)owned.delete(name)}
  child.once('error',forget)
  child.once('exit',forget)
  console.log('Owned '+name+' process '+child.pid)
  const until=Date.now()+(name==='http'?15000:150000)
  while(owned.has(name)&&!stopping&&Date.now()<until){
    if(await health(name)){console.log(name+' ready on 127.0.0.1:'+ports[name]);return}
    await wait(500)
  }
  throw Error('Could not start '+name+'. Check port '+ports[name]+', installed files and memory. Try DEMO_ONLY.cmd.')
}
async function release(keep=new Set()){
  for(const n of ['http','gateway','model']){
    const c=owned.get(n)
    if(keep.has(n)||!c||!c.pid||c.exitCode!==null||c.signalCode)continue
    const ended=once(c,'exit').catch(()=>{})
    if(c.kill())await ended
    if(owned.has(n))throw Error('Could not stop owned '+n+'. Inspect the original console.')
  }
}
async function run(mode){
  if(mode==='stop'){
    stopping=true
    await release()
    listener.close()
    return 'Stopped only launcher-owned services.'
  }
  if(stopping)throw Error('The previous session is stopping. Retry in a few seconds.')
  const keep=new Set(owned.keys())
  try{
    if(!owned.has('http'))await free(4317)
    if(mode==='agent'){
      for(const name of ['model','gateway'])if(!owned.has(name))await free(ports[name])
      await install()
      for(const name of ['model','gateway'])await start(name)
    }
    await start('http')
    if(mode==='agent'&&!(await health('model')&&await health('gateway')))throw Error('Agent health changed. Stop and restart LifeClaw.')
    return 'Ready'
  }catch(e){await release(keep);throw e}
}
function display(mode){
  const url='http://127.0.0.1:4317/?mode='+mode
  console.log(mode==='agent'?'AGENT | Local Qwen3 + OpenClaw. Choose OpenClaw.':'DEMO | Synthetic calendar, no agent required.')
  console.log(url)
  if(process.env.LIFECLAW_NO_BROWSER!=='1'){
    // Let Windows resolve the HTTP association. Only the two constant loopback URLs reach the shell.
    const shell=path.join(process.env.SystemRoot||'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe')
    const c=spawn(shell,['-NoProfile','-NonInteractive','-Command',"$ErrorActionPreference='Stop'; Start-Process -FilePath '"+url+"'"],{windowsHide:true,stdio:'ignore'})
    const help=()=>console.error('Could not open a browser. Open the address above manually.')
    const fallback=()=>{
      // Some Windows installations have no usable HTTP association. Do not reuse personal profiles.
      const bin=['C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(p=>fs.existsSync(p))
      if(!bin)return help()
      try{
        const profile=path.join(root,'.local','launcher-browser')
        for(const p of [path.dirname(profile),profile]){
          if(!fs.existsSync(p))fs.mkdirSync(p)
          if(fs.lstatSync(p).isSymbolicLink()||!fs.statSync(p).isDirectory())return help()
        }
        console.log('Default browser unavailable. Trying a separate local browser profile.')
        const ui=spawn(bin,['--user-data-dir='+profile,'--no-first-run','--no-default-browser-check','--disable-sync','--disable-background-networking','--disable-gpu','--app='+url],{stdio:'ignore',detached:true})
        ui.once('error',help)
        ui.once('exit',code=>{if(code)help()})
        ui.unref()
      }catch{help()}
    }
    c.once('error',fallback)
    c.once('exit',code=>{if(code)fallback()})
  }
}
function contact(mode){
  return new Promise((resolve,reject)=>{
    const client=net.connect(pipe,()=>client.write(mode+'\n'))
    let data=''
    client.on('data',d=>data+=d)
    client.setTimeout(330000,()=>client.destroy(Error('Launcher busy. Inspect the first console.')))
    client.on('error',e=>e.code==='ENOENT'?resolve(null):reject(e))
    client.on('end',()=>{try{resolve(JSON.parse(data))}catch{reject(Error('Launcher not responding. Check its window.'))}})
  })
}
async function main(mode){
  const modes=['demo','agent','stop']
  if(!modes.includes(mode))throw Error('Use START_LIFECLAW.cmd, DEMO_ONLY.cmd or STOP_LIFECLAW.cmd.')
  const reply=await contact(mode)
  if(reply){
    if(reply.error)throw Error(reply.error)
    if(mode!=='stop')display(mode)
    console.log(reply.status)
    return
  }
  if(mode==='stop'){console.log('No active LifeClaw launcher. No external processes changed.');return}
  listener=net.createServer(c=>{
    c.setTimeout(3000,()=>c.destroy())
    c.on('error',()=>{})
    c.once('data',async data=>{
      c.setTimeout(0)
      const op=data.toString().trim()
      if(!modes.includes(op)||busy)return c.end(JSON.stringify({error:'A launcher operation is in progress. Wait for the first window.'}))
      busy=true
      try{
        if(op==='agent'&&missing())throw Error('First setup is interactive. Stop the demo using STOP_LIFECLAW.cmd, then start again.')
        const status=await run(op)
        c.end(JSON.stringify({status:op==='stop'?status:'Reused this launcher. No duplicate services.'}))
      }catch(e){c.end(JSON.stringify({error:e.message}))}
      finally{busy=false}
    })
  })
  listener.listen(pipe)
  await once(listener,'listening')
  for(const sig of ['SIGINT','SIGTERM','SIGHUP'])process.once(sig,()=>run('stop').catch(e=>console.error(e.message)))
  try{
    await run(mode);display(mode)
    console.log('Keep this window open. Use STOP_LIFECLAW.cmd to end this session.')
  }catch(e){listener.close();throw e}finally{busy=false}
}
module.exports={health,pipe,free,missing}
if(require.main===module)main(process.argv[2]).catch(e=>{console.error('LifeClaw | '+e.message);process.exitCode=1})
