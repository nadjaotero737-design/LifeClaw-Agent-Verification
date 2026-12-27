'use strict'
const http=require('node:http'),fs=require('node:fs'),path=require('node:path')
const {open,view}=require('./lifeclaw/store')
const {calendar}=require('./lifeclaw/ics')
const {requestWeather}=require('./lifeclaw/environment')
// The browser can only invoke the local product profile on the test database.
const {Worker}=require('node:worker_threads')
async function forecastAction(city,rev){
  try{
    const [hourly,current]=await Promise.allSettled([requestWeather(city),require('./lifeclaw/environment').requestCurrent(city)])
    if(hourly.status==='rejected')throw hourly.reason
    const rows=hourly.value
    return {type:'refresh',rev,rows,status:{city,count:rows.length,expires:rows[0]?.expires,current:current.value||null,ok:true,at:Date.now()}}
  }catch(e){return {type:'refresh',rev,status:{city,ok:false,error:e.cause?.code||e.name,at:Date.now()}}}
}
async function runLocal(store,request,lab){
  if(typeof request.text!=='string'||!request.text.trim()||request.text.length>1000||
    typeof request.conversation!=='string'||!/^[a-f0-9]{24}$/.test(request.conversation))throw Error('input')
  const ready=await Promise.all([lab?.port||19273,19432].map(port=>fetch('http://127.0.0.1:'+port+'/health',
    {signal:AbortSignal.timeout(2500),redirect:'error'}).then(r=>r.ok).catch(()=>false)))
  if(!ready.every(Boolean))throw Error('agent offline')
  const thread='lab-ui-'+request.conversation
  const {messageId}=store.transaction('test',db=>require('./lifeclaw/semantic').stage(db,{text:request.text,thread,measure:true},store.time()),request.rev).result
  const staged=store.read('test')
  const ctx=require('./lifeclaw/semantic').context(staged,messageId,store.time())
  const city=ctx.constraints.place
  if(!lab&&ctx.weather&&!ctx.weather.forecast&&['Marseille','Lille'].includes(city)){
    const update=await forecastAction(city,staged.rev)
    store.execute('test',update,staged.rev)
  }
  const receipt=await new Promise((resolve,reject)=>{
    const w=new Worker(path.join(__dirname,'integration/ui-worker.js'),{workerData:{thread,messageId,lab:!!lab}})
    w.once('message',resolve)
    w.once('error',()=>reject(Error('missing receipt')))
    w.once('exit',()=>reject(Error('missing receipt')))
  })
  const db=store.read('test'),box=db.inbox?.find(b=>b.message.id===messageId)
  if(!box?.applied||!box.steps?.some(t=>t.name==='get_context')||!receipt?.runs?.length)throw Error('missing receipt')
  const action=box.steps.find(t=>t.name==='apply_proposal')
  if(!action)throw Error('missing receipt')
  const event=db.events.find(e=>e.id===box.event)
  const weather=box.steps.find(t=>t.name==='get_context')?.weather
  return {db,result:{mode:action.mode,id:event?.id,state:event?.state,day:event?.day,start:event?.start,end:event?.end,
    version:event?.version,weather:weather?.forecast&&Date.parse(weather.expires)>Date.now()?weather:null,
    calls:box.steps.map(t=>t.name),...receipt}}
}
function serve(port=4317,file,film=false){
  // Only a server launched by the recording harness can bind a separate synthetic test store.
  const lab=film&&process.env.LIFECLAW_FILM==='yes'?require('./tools/runtime').runtime('verify'):null
  if(film&&(!lab||lab.dbFile!==file||lab.port!==19276))throw Error('wrong recording profile')
  const store=open(file,lab?require('./lifeclaw/store').filmClock(process.env.LIFECLAW_EPOCH):undefined)
  let busy=false
  const checks=require('./lifeclaw/checks').start(store,store.time)
  const assets={'/':['index.html','text/html'],'/style.css':['style.css','text/css'],'/app.js':['app.js','application/javascript']}
  let announced=false
  const server=http.createServer(async(req,res)=>{
    const send=(code,body,mime='application/json')=>{
      res.writeHead(code,{'Content-Type':mime+'; charset=utf-8','Cache-Control':'no-store',
        'Content-Security-Policy':"default-src 'self'; style-src 'self'; base-uri 'none'; frame-ancestors 'none'; object-src 'none'; form-action 'self'",
        'Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'})
      res.end(typeof body==='string'?body:JSON.stringify(body))
    }
    try{
      const host=req.headers.host,p=server.address().port
      if(!['127.0.0.1:'+p,'localhost:'+p].includes(host)||req.headers.origin&&req.headers.origin!=='http://'+host||
        req.headers['sec-fetch-site']==='cross-site') return send(403,{error:'origin'})
      const url=new URL(req.url,'http://'+host),name=url.searchParams.get('calendar')||'demo',day=url.searchParams.get('day')
      if(day&&!/^\d{4}-\d\d-\d\d$/.test(day)) return send(400,{error:'date'})
      if(req.method==='GET'){
        if(Object.hasOwn(assets,url.pathname)){
          const [asset,mime]=assets[url.pathname]
          if(asset==='app.js'&&!announced&&process.connected&&process.env.LIFECLAW_INSTANCE){
            announced=true
            process.send({uiRequested:true},()=>{})
          }
          return send(200,fs.readFileSync(path.join(__dirname,'web',asset),'utf8'),mime)
        }
        if(url.pathname==='/favicon.ico'){
          res.writeHead(200,{'Content-Type':'image/svg+xml; charset=utf-8','Cache-Control':'max-age=3600','X-Content-Type-Options':'nosniff'})
          return res.end('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect width="40" height="40" rx="13" fill="#1a2f86"/><g fill="#fff"><path d="M10 26c0-5 6-10 10-10s10 5 10 10c0 7-6 3-10 3s-10 4-10-3"/><ellipse cx="10" cy="15" rx="3" ry="4" transform="rotate(-27 10 15)"/><ellipse cx="19" cy="10" rx="3" ry="4"/><ellipse cx="29" cy="13" rx="3" ry="4" transform="rotate(25 29 13)"/></g></svg>')
        }
        if(url.pathname==='/assistant.png'){
          res.writeHead(200,{'Content-Type':'image/png','Cache-Control':'max-age=3600','X-Content-Type-Options':'nosniff'})
          return res.end(fs.readFileSync(path.join(__dirname,'web','assistant.png')))
        }
        if(url.pathname==='/api/health')return send(200,{app:'LifeClaw',version:'1.7.0',instance:process.env.LIFECLAW_INSTANCE||'manual'})
        if(url.pathname==='/api/checks') return send(200,checks.status())
        if(url.pathname==='/api/state') return send(200,view(store.read(name),day))
        if(url.pathname==='/test.ics'){
          res.setHeader('Content-Disposition','attachment; filename="LifeClaw-test.ics"')
          return send(200,calendar(store.read(name)),'text/calendar')
        }
        return send(404,{error:'missing'})
      }
      if(req.method!=='POST'||url.pathname!=='/api/action'||req.headers['content-type']!=='application/json') return send(403,{error:'denied'})
      let size=0,parts=[]
      for await(const part of req){
        size+=part.length
        if(size>262144) return send(413,{error:'size'})
        parts.push(part)
      }
      let a=JSON.parse(Buffer.concat(parts).toString('utf8'))
      if(!Number.isInteger(a.rev)||['refresh','transitResult'].includes(a.type)||a.type==='message'&&a.source) return send(400,{error:'request'})
      if(a.type==='agent'){
        if(name!=='test'||file!==undefined&&!lab||req.headers.origin!=='http://'+host||
          Object.keys(a).some(k=>!['type','text','conversation','rev'].includes(k)))return send(403,{error:'denied'})
        if(busy)return send(409,{error:'busy'})
        busy=true
        try{
          const {db,result}=await runLocal(store,a,lab)
          return send(200,{...view(db,day),result})
        }finally{busy=false}
      }
      if(a.type==='weather'&&name==='test'){
        a=await forecastAction(a.city,a.rev)
      }
      if(a.type==='transit'&&name==='test'){
        const rev=a.rev,network=a.network==='local'?'local':'sncf'
        try{
          const rows=await require('./lifeclaw/transit').fetchAlerts(fetch,Date.now(),network)
          const trips=network==='sncf'?new Set(store.read(name).events.filter(e=>e.route?.network==='sncf').map(e=>e.route.line)):null
          a={type:'transitResult',rev,rows:trips?rows.filter(x=>trips.has(x.subject)):rows,
            status:{network,ok:true,count:rows.length,at:Date.now(),expires:rows[0]?.expires||new Date(Date.now()+300000).toISOString()}}
        }catch(e){a={type:'transitResult',rev,status:{network,ok:false,error:e.cause?.code||e.name,at:Date.now()}}}
      }
      const {db,result}=store.execute(name,a,a.rev)
      return send(200,{...view(db,day),result})
    }catch(error){
      const reason=['missing receipt','agent offline','conflict','version','clarify first','expired','coordination','denied','date','state','selection','operation','undo unavailable','decision','choose option'].includes(error.message)?error.message:'invalid input'
      send(reason==='version'?409:400,{error:reason})
    }
  })
  server.on('close',()=>{checks.stop();store.close()})
  server.listen(port,'127.0.0.1',()=>console.log('LifeClaw  http://127.0.0.1:'+server.address().port+'/'))
  return server
}
if(require.main===module) serve()
module.exports={serve}
