'use strict'
// Fresh database, profile and Gateway on a dedicated port. The production database is never opened here.
const {runtime,write}=require('./runtime'),{run}=require('./workflow')
const S=require('../lifeclaw/store'),E=require('../lifeclaw/environment')
const fs=require('node:fs'),assert=require('node:assert/strict')
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms))
async function main(){
  const id=process.env.LIFECLAW_LAB=crypto.randomUUID().replaceAll('-','')
  const label=id.slice(0,8),r=runtime('verify'),name='acceptance-'+label
  assert(r.dbFile&&!fs.existsSync(r.dbFile))
  const report={at:new Date(),label,port:r.port,model:r.model,profiles:'isolated test',feeds:{},checks:{}}
  const ping=()=>fetch('http://127.0.0.1:'+r.port+'/health',{signal:AbortSignal.timeout(1500)}).then(resp=>resp.ok).catch(()=>false)
  assert(!await ping())
  const db=S.open(r.dbFile)
  let child
  try{
    report.weatherMode=process.argv.includes('--offline')?'no external lookup':'online attempt'
    for(const city of process.argv.includes('--offline')?[]:['Marseille','Lille']){
      try{
        const rows=await E.requestWeather(city),status={city,count:rows.length,expires:rows[0].expires,at:Date.now(),ok:true}
        db.execute('test',{type:'refresh',rows,status})
        report.feeds[city]=status
      }catch{report.feeds[city]={ok:false}}
    }
    const probe=r.call(['mcp','probe','lifeclaw','--json'])
    assert.equal(probe.status,0)
    report.discovered=JSON.parse(probe.stdout).tools
    assert.deepEqual(report.discovered.slice().sort(),r.expected.map(t=>'lifeclaw__'+t).sort())
    write(name,report)
    child=r.gateway()
    console.log(name)
    for(let i=0;i<60&&!await ping();i++)await delay(1000)
    report.health=await ping()
    assert(report.health)
    for(const k of 'ABCD'){
      const key='lab-verify-'+label+'-'+k
      try{
        await run(['verify',k,label])
        const t=require('../artifacts/rc2/'+key+'.json')
        const turns=t.turns,calendarOK=turns.length===require('./workflow').cases[k].length&&turns.every(x=>x.check)
        const forecast=turns.at(-1)?.steps.find(x=>x.name==='get_context')?.weather?.forecast
        report.checks[k]={file:key+'.json',turns:turns.length,calendarOK,
          ...(k==='D'?{liveForecast:forecast?.mode==='live',offlineOnly:!forecast}:{}),
          ...(k==='C'?{ideas:turns.at(-1)?.after[0]?.ideas.length||0}:{}),
          ok:calendarOK&&(k!=='D'||forecast?.mode==='live')}
      }catch(err){report.checks[k]={error:err.name}}
      write(name,report)
    }
    const d=db.read('test')
    report.events=d.events.map(e=>({id:e.id,topic:e.topic,start:e.start,version:e.version,day:e.day,end:e.end,approximate:e.endUncertain,state:e.state}))
    report.atEnd=new Date()
    write(name,report)
    console.log(report.checks)
  }finally{db.close();if(child&&child.exitCode===null)child.kill()}
}
main().catch(e=>{console.error(e.message.slice(0,280));process.exitCode=1})
