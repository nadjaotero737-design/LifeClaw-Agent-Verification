'use strict'
// Restore pinned Windows dependencies without changing system-wide Node, PATH or OpenClaw.
const path=require('node:path'),fs=require('node:fs'),crypto=require('node:crypto')
const {pipeline}=require('node:stream/promises'),{spawnSync}=require('node:child_process')
const root=path.resolve(__dirname,'..'),local=path.join(root,'.local')
function folder(...names){
  let p=root
  for(const name of ['.local',...names]){
    p=path.join(p,name)
    if(!fs.existsSync(p))fs.mkdirSync(p)
    const stat=fs.lstatSync(p)
    if(stat.isSymbolicLink()||!stat.isDirectory())throw Error('Unsafe installation path')
  }
  return p
}
async function download(dir,name,url,digest){
  const final=path.join(dir,name),partial=final+'.'+crypto.randomUUID()+'.part'
  const existing=fs.existsSync(final)
  if(existing&&fs.lstatSync(final).isSymbolicLink())throw Error('Unsafe download path')
  if(!existing){
    const res=await fetch(url,{signal:AbortSignal.timeout(2400000)})
    if(!res.ok)throw Error('HTTP '+res.status)
    await pipeline(res.body,fs.createWriteStream(partial,{flags:'wx'}))
  }
  const h=crypto.createHash('sha256')
  for await(const part of fs.createReadStream(existing?final:partial))h.update(part)
  if(h.digest('hex')!==digest)throw Error('Digest mismatch for '+name)
  if(!existing)fs.renameSync(partial,final)
  console.log(name,'SHA-256 verified')
}
function command(bin,args,cwd){
  const p=spawnSync(bin,args,{cwd,windowsHide:true,stdio:'inherit',env:{...process.env,
    TEMP:local,TMP:local,PATH:folder('node26')+path.delimiter+process.env.PATH,npm_config_cache:folder('npm-cache')}})
  if(p.status!==0)throw Error(bin+' failed')
}
async function install(){
  if(process.platform!=='win32'||process.arch!=='x64')throw Error('Requires Windows x64')
  await download(folder('node26'),'node.exe','https://nodejs.org/dist/v26.15.1/win-x64/node.exe','b1ace379282a421fdd144e7b4b6870bec23daba268f8919e3405b307d7c5500e')
  const dir=folder('runtime')
  for(const [a,b] of [['runtime.json','package.json'],['runtime-lock.json','package-lock.json']]){
    const target=path.join(dir,b),source=path.join(root,'integration',a)
    if(!fs.existsSync(target))fs.copyFileSync(source,target,fs.constants.COPYFILE_EXCL)
    if(!fs.readFileSync(target).equals(fs.readFileSync(source)))throw Error('Existing manifest differs: '+b)
  }
  if(!fs.existsSync(path.join(dir,'node_modules')))command('cmd.exe',['/d','/c','npm.cmd ci --no-fund --no-audit'],dir)
  if(!fs.existsSync(path.join(dir,'node_modules/openclaw/openclaw.mjs')))throw Error('Existing install incomplete')
  if(process.argv.includes('--deepseek')){
    const r=require('./runtime').runtime('deepseek')
    if(r.call(['plugins','inspect','deepseek']).status!==0){
      const c=r.call(['plugins','install','npm:@openclaw/deepseek-provider@2026.12.17'],300000)
      if(c.status!==0)throw Error('Official provider installation failed')
    }
    return
  }
  const infer=folder('inference')
  await download(infer,'llama-b13581.zip','https://github.com/ggml-org/llama.cpp/releases/download/b13581/llama-b13581-bin-win-vulkan-x64.zip','da43d4ff72e94c50e95e4f3289d83373345602b4fa243a5792e20483c4ce5109')
  if(!fs.existsSync(path.join(infer,'llama')))command('powershell.exe',['-NoProfile','-NonInteractive','-Command','Expand-Archive -LiteralPath llama-b13581.zip -DestinationPath llama'],infer)
  if(!fs.existsSync(path.join(folder('inference','llama'),'llama-server.exe')))throw Error('Check extracted llama.cpp path')
  const name='Qwen3-4B-Instruct-2507-Q4_K_M.gguf'
  await download(infer,name,'https://huggingface.co/unsloth/Qwen3-4B-Instruct-2507-GGUF/resolve/a06e946bb6b655725eafa393f4a9745d460374c9/'+name,'3605803b982cb64aead44f6c1b2ae36e3acdb41d8e46c8a94c6533bc4c67e597')
}
install().catch(e=>{console.error(e.message.split('https:')[0].slice(0,160));process.exitCode=1})
