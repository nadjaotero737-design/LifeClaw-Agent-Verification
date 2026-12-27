'use strict'
// Local OpenClaw profiles are separate from both the default user profile and the development scheduler.
const path=require('node:path'),fs=require('node:fs'),{spawnSync,spawn}=require('node:child_process')
const root=path.resolve(__dirname,'..')
const assets=process.env.LIFECLAW_ASSETS||path.join(root,'.local')
const node=path.join(assets,'node26/node.exe'),cli=path.join(assets,'runtime/node_modules/openclaw/openclaw.mjs')
const out=path.join(root,'artifacts/rc2')
const write=(name,data)=>fs.writeFileSync(path.join(out,name+'.json'),JSON.stringify(data,null,2))
function runtime(provider='local'){
  const verification=provider==='verify'?process.env.LIFECLAW_LAB:null
  if(provider==='verify'&&!/^[a-f0-9]{32}$/.test(verification))throw Error('Missing isolated test database id')
  if(!['local','deepseek','verify'].includes(provider))throw Error('profile')
  const local=provider!=='deepseek',port=verification?(process.env.LIFECLAW_FILM==='yes'?19276:19275):local?19273:19274
  const profile='lifeclaw-v16-'+provider+(verification?'-'+verification.slice(0,8):''),state=path.join(root,'.local',profile),workspace=path.join(state,'workspace')
  const folder=path.join(workspace,'skills','lifeclaw'),configPath=path.join(state,'openclaw.json')
  for(const p of [path.join(root,'.local'),state,workspace,path.dirname(folder),folder,path.dirname(out),out]){
    if(!fs.existsSync(p))fs.mkdirSync(p)
    if(fs.lstatSync(p).isSymbolicLink()||!fs.statSync(p).isDirectory())throw Error('profile path')
  }
  const config=structuredClone(require('../integration/openclaw.example.json'))
  const mcp=config.mcp.servers.lifeclaw
  mcp.command=node
  mcp.cwd=root
  mcp.args=[path.join(root,'integration','mcp.js')]
  if(verification)mcp.args.push('--verify='+verification)
  if(verification&&process.env.LIFECLAW_FILM==='yes'&&process.env.LIFECLAW_EPOCH)mcp.args.push('--film-anchor='+process.env.LIFECLAW_EPOCH)
  if(verification&&process.env.LIFECLAW_FROZEN==='yes')mcp.args.push('--historical')
  const tracing=verification&&process.env.LIFECLAW_INSTRUMENT==='yes'
  if(tracing)mcp.args.push('--instrument')
  const controllerArgs=mcp.args.slice()
  if(verification&&process.env.LIFECLAW_VARIANT==='compact'){
    mcp.toolFilter.include=['get_context','check_conflicts','submit_interpretation']
    config.tools.allow=mcp.toolFilter.include.map(n=>'lifeclaw__'+n)
    mcp.args.push('--propose-only')
  }
  if(verification&&process.env.LIFECLAW_VARIANT==='lean'){
    mcp.toolFilter.include=['get_context','check_conflicts','submit_interpretation','apply_proposal','review_event']
    config.tools.allow=mcp.toolFilter.include.map(n=>'lifeclaw__'+n)
    mcp.args.push('--lean')
  }
  config.gateway.port=port
  config.gateway.controlUi={enabled:false}
  config.gateway.auth={mode:'token'}
  config.agents.defaults.workspace=workspace
  config.agents.defaults.skipBootstrap=true
  delete config.agents.defaults.heartbeat
  config.memory={search:{enabled:false}}
  config.agents.defaults.thinkingDefault='off'
  config.logging={level:'warn',file:path.join(state,'runtime.log')}
  if(local){
    config.agents.defaults.model={primary:'llama-cpp/lifeclaw-qwen'}
    config.models={providers:{'llama-cpp':{baseUrl:tracing?'http://127.0.0.1:19435/v1':'http://127.0.0.1:19432/v1',api:'openai-completions',
      models:[{id:'lifeclaw-qwen',name:'Qwen3 4B Instruct 2507',input:['text'],reasoning:false,contextWindow:32768,maxTokens:1024,compat:{supportsTools:true}}]}}}
  }
  if(!fs.existsSync(configPath))fs.writeFileSync(configPath,JSON.stringify(config,null,2),{flag:'wx'})
  const skill=path.join(folder,'SKILL.md')
  if(!fs.existsSync(skill))fs.copyFileSync(path.join(root,'integration','SKILL.md'),skill,fs.constants.COPYFILE_EXCL)
  const env={OPENCLAW_PROFILE:profile,OPENCLAW_STATE_DIR:state,OPENCLAW_WORKSPACE_DIR:workspace,
    OPENCLAW_CONFIG_PATH:configPath,OPENCLAW_HOME:state,OPENCLAW_GATEWAY_PORT:String(port),OPENCLAW_NO_RESPAWN:'1',
    OPENCLAW_DISABLE_BONJOUR:'1',TEMP:state,TMP:state,NO_COLOR:'1',PATH:path.dirname(node)+path.delimiter+process.env.PATH}
  for(const k of ['PATHEXT','SystemRoot','COMSPEC','USERPROFILE','HOME','LOCALAPPDATA','APPDATA']){
    if(process.env[k])env[k]=process.env[k]
  }
  env.HOME=env.USERPROFILE=path.join(state,'user')
  env.LOCALAPPDATA=path.join(env.USERPROFILE,'AppData','Local')
  env.APPDATA=path.join(env.USERPROFILE,'AppData','Roaming')
  for(const p of [env.LOCALAPPDATA,env.APPDATA])fs.mkdirSync(p,{recursive:true})
  function login(){
    if(local||!process.stdin.isTTY)throw Error('Use an interactive PowerShell window for official provider sign-in.')
    const proc=spawnSync(node,[cli,'models','auth','login','--provider','deepseek','--method','api-key'],{...opts,stdio:'inherit'})
    if(proc.status!==0)throw Error('Provider login incomplete')
    console.log('Official profile saved. Do not copy the key to chat.')
  }
  const opts={env,windowsHide:true,cwd:workspace}
  const call=(args,t=90000)=>spawnSync(node,[...(tracing&&args[0]==='agent'?['--require',path.join(root,'trace','startup.cjs')]:[]),cli,...args],{...opts,timeout:t,encoding:'utf8',maxBuffer:8*1024*1024})
  function gateway(){
    const child=spawn(node,[cli,'gateway','run'],{...opts,stdio:['ignore','pipe','pipe']})
    console.log('Gateway PID',child.pid,'port',port)
    for(const pipe of [child.stdout,child.stderr])pipe.on('data',data=>{
      for(const row of String(data).split('\n')){
        if(/listening on|starting gateway|gateway ready|agent model|MCP server|^Error:|^Invalid config|^Config invalid|^Gateway failed|^\[openclaw\] Reason:|\[gateway\] listening/.test(row)&&
           !/credential|password|api.key|token|secret|authorization/i.test(row))console.log(row.slice(0,240))
      }
    })
    child.on('exit',code=>{if(code)process.exitCode=code})
    return child
  }
  return {controllerArgs,state,workspace,call,gateway,login,profile,port,local,dbFile:verification?path.join(root,'.local','verification-'+verification+'.sqlite'):undefined,model:config.agents.defaults.model.primary,expected:mcp.toolFilter.include}
}
function probe(provider){
  const r=runtime(provider)
  const result={at:new Date(),profile:r.profile,port:r.port,model:r.model,checks:{}}
  for(const [name,args] of Object.entries({version:['--version'],config:['config','validate'],skill:['skills','list','--json'],mcp:['mcp','probe','lifeclaw','--json'],health:['gateway','health','--json']})){
    const c=r.call(args)
    const row=result.checks[name]={exit:c.status}
    if(name==='version')row.version=c.stdout?.trim().slice(0,60)
    if(name==='skill')row.found=/\blifeclaw\b/i.test(c.stdout)
    if(name==='mcp'&&c.status===0){const parsed=JSON.parse(c.stdout);row.found=parsed.tools;row.exact=r.expected.every(t=>parsed.tools.includes('lifeclaw__'+t))&&parsed.tools.length===8}
    if(c.status!==0)row.error=c.error?.code||'nonzero exit'
    console.log(name,row)
    write('openclaw-'+provider,result)
    if(c.status!==0&&['version','config'].includes(name))break
  }
}
function model(stdio='ignore'){
    const dir=path.join(assets,'inference')
    return spawn(path.join(dir,'llama/llama-server.exe'),[
      '--model','Qwen3-4B-Instruct-2507-Q4_K_M.gguf','--alias','lifeclaw-qwen','--host','127.0.0.1','--port','19432',
      '--ctx-size','32768','--parallel','1','--gpu-layers','99','--flash-attn','on','--cache-type-k','q8_0','--cache-type-v','q8_0',
      '--cache-ram','256','--jinja','--no-ui','--reasoning','off','--temp','0.1','--cors-origins','localhost','--no-cors-credentials'
    ],{cwd:dir,stdio,windowsHide:true})
 }
module.exports={runtime,write,model}
if(require.main===module){
  const [cmd='probe',provider='local']=process.argv.slice(2)
  if(cmd==='probe')probe(provider)
  else if(cmd==='model')model('inherit').on('exit',status=>{if(status!==0)process.exitCode=1})
  else if(cmd==='login')runtime('deepseek').login()
  else if(cmd==='gateway')runtime(provider).gateway()
  else throw Error('command')
}
