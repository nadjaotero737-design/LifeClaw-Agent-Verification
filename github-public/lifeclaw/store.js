'use strict'
const {DatabaseSync}=require('node:sqlite')
const path=require('node:path'),fs=require('node:fs')
const L=require('./engine'),R=require('./recommend'),D=require('./demo')
const folder=path.join(__dirname,'..','.local')
const zone='Europe/Paris'
// Private verification stores may replay a historical clock. It is never taken from HTTP or MCP fields.
const clocks=new WeakMap()
function time(db){return clocks.has(db)?clocks.get(db)():db.mode!=='live'?D.clock+(db.tick||0)*1000:Date.now()}
function view(db,date){
  const now=time(db),today=L.local(now,zone).slice(0,10)
  const day=date||today
  if(!/^\d{4}-\d\d-\d\d$/.test(day)||L.add(day,0)!==day) throw Error('date')
  const week=L.add(day,-((new Date(day+'T12:00Z').getUTCDay()+6)%7))
  const plans=Array.from({length:7},(_,i)=>L.add(week,i)).map(d=>({day:d,...L.plan(db,d,zone,null,now)}))
  return {now,today,day,rev:db.rev,mode:db.mode,events:db.events,preferences:db.preferences,
    pending:L.pending(db,now),groups:R.groups(db,now),plans,prep:db.prep.filter(p=>p.status==='active'),
    history:db.history.slice(-60).reverse(),sources:db.sources,sync:db.sync,changes:db.changes.slice(-60).reverse(),
    nextCheck:db.events.filter(e=>e.state==='confirmed').map(e=>R.nextCheck(e,now)).filter(Boolean).sort((a,b)=>a-b)[0]||null,
    feeds:db.feeds||{},transit:db.transit||null,weather:db.weather||null,sourceInfo:db.environment.slice(0,1)}
}
function replay(){
  const db=R.migrate(L.blank())
  db.mode='snapshot'
  db.tick=9*3600+35*60
  const source=require('../samples/marseille-snapshot.json')
  // The competition bundle includes derived Open-Meteo values with attribution.
  // Keep the original single-range snapshot readable for earlier installations.
  const series=Array.isArray(source.observations)
  db.environment=L.copy(series?source.observations:[source])
  if(series)db.tick=Math.floor((Date.parse(db.environment[0].fetched)-D.clock)/1000)+10
  L.ingest(db,{id:'Marseille-forecast',at:D.iso(time(db)),source:'file',speaker:'me',
    text:series?'Bike ride tomorrow 08:15–09:00 confirmed @Marseille':'Bike ride tomorrow 12:00–18:00 confirmed @Marseille'})
  return db
}
function purge(db,source,op,days,now){
  L.policy(db,source,op,days,now)
  if(source==='openclaw')db.inbox=[]
  db.ideas=(db.ideas||[]).filter(x=>L.get(db,x.parent))
  const keep=x=>db.events.some(e=>x.key.startsWith(e.id+'/'))
  for(const k of ['changes','recommendations','prep','feedback']) db[k]=db[k].filter(keep)
  if(op==='erase'&&(source==='phone'||source==='file'))db.preferences={}
}
function action(db,a,now){
  const e=L.get(db,a.id)
  if(a.type==='message'){
    // Explicit owner input only. Never treat channel content as preference edits.
    if(!a.source&&!a.id&&(!a.speaker||a.speaker==='me')&&typeof a.text==='string'){
      const input=a.text.trim()
      if(db.sources.manual?.paused)return {skip:'denied'}
      if(/^(?:我)?(?:考完试了|考试结束了|考试已结束)[。！!]?$/u.test(input)||/^(my exam is over|i finished my exam|j.ai fini mon examen)[.!]?$/i.test(input)){
        const matches=db.events.filter(e=>e.state==='waiting'&&e.kind==='conditional'&&e.topic==='resume')
        if(matches.length===1){
          const p=matches[0]
          return L.save(db,p,{...p,state:'suggest',latest:now,evidence:[...p.evidence,{source:'manual',id:crypto.randomUUID(),speaker:'me',text:input,at:new Date(now).toISOString()}]},'condition-met',new Date(now).toISOString())
        }
      }
      if(/^(?:我)?(?:行李(?:已经|已)?(?:收拾|整理)好了|已经收拾好行李了|i.ve packed|i packed my bag|ma valise est prête)[。！.!]?$/iu.test(input)){
        const items=R.groups(db,now).flatMap(g=>g.items).filter(i=>i.code==='pack')
        if(items.length===1){
          R.decide(db,[items[0].key],'done',now)
          return {state:'done',key:items[0].key}
        }
      }
      const m=input.match(/^(以后|仅这次|今天|from now on|just today)[ ,，]*(早餐|洗衣|睡眠|晚餐|breakfast|laundry|sleep|dinner)[ ,，]*(?:改到|改为|at )?([01]\d|2[0-3]):([0-5]\d)$/i)
      if(m){
        const topic=({早餐:'breakfast',洗衣:'laundry',睡眠:'sleep',晚餐:'dinner'})[m[2]]||m[2].toLowerCase()
        const previous=db.preferences[topic]||{mode:'auto'}
        const once=!/^(以后|from now on)$/i.test(m[1])
        const value=m[3]+':'+m[4]
        db.preferences[topic]=once?{...previous,once:{day:L.local(now,zone).slice(0,10),start:value}}:{...previous,start:value,once:null}
        db.changes.push({key:'habit/'+topic,action:once?'today':'preference',at:now,before:previous})
        db.rev++
        return {topic,start:value,once}
      }
    }
    if(a.id && (!e||e.version!==a.version)) throw Error('version')
    return L.ingest(db,{id:a.uid||crypto.randomUUID(),source:a.source||'manual',text:a.text,at:new Date(now).toISOString(),
      ref:a.ref,thread:a.thread,target:a.id,version:a.version,speaker:a.speaker||'me'})
  }
  if(a.type==='route'){
    if(!e||e.version!==a.version||e.locked||e.state!=='confirmed')throw Error('version')
    if(!Number.isInteger(a.minutes)||a.minutes<1||a.minutes>480||!Number.isInteger(a.buffer)||a.buffer<0||a.buffer>180||
      typeof a.line!=='string'||!/^[\p{L}\p{N} .:_-]{1,96}$/u.test(a.line)||!['Marseille','Lille'].includes(a.area))throw Error('route')
    const route={area:a.area,line:a.line,minutes:a.minutes,buffer:a.buffer,options:[],network:a.network==='sncf'?'sncf':'local'}
    return L.save(db,e,{...e,route,latest:now},'route',new Date(now).toISOString())
  }
  if(a.type==='event') return L.act(db,a.id,a.version,a.op,new Date(now).toISOString())
  if(a.type==='decide') return R.decide(db,a.keys,a.op,now,a.edit)
  if(a.type==='move'){
    const r=db.recommendations.find(r=>r.key===a.key&&r.status==='waiting'&&r.parent===a.id)
    const alt=r?.alternatives[a.index]
    if(!alt?.day||e.version!==a.version||e.locked||!R.free(db,L.instant(alt.day,alt.start,e.zone),L.instant(alt.day,alt.end,e.zone),e.id)) throw Error('conflict')
    if(e.person && !a.coordinated) throw Error('coordination')
    return L.save(db,e,{...e,day:alt.day,latest:now},'reschedule',new Date(now).toISOString())
  }
  if(a.type==='policy'){
    purge(db,a.source,a.op,a.days,now)
    if(a.op==='retain')db.sources[a.source].retentionEnabled=true
    return
  }
  if(a.type==='habit'){
    if(!/^[a-z]{2,20}$/.test(a.topic)||!['auto','off','lock'].includes(a.mode)) throw Error('preference')
    if(a.start&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(a.start)) throw Error('time')
    db.preferences[a.topic]={mode:a.mode,start:a.start}
    db.rev++
    return
  }
  if(a.type==='ics')return require('./ics').importCalendar(db,a.text,now)
  if(a.type==='import'){
    if(!Array.isArray(a.rows)||a.rows.length>500) throw Error('rows')
    return a.rows.map(row=>row.origin?L.observe(db,{...row,source:'file'}):
      L.ingest(db,{source:'file',text:row.text,id:row.id,at:row.at,zone:row.zone||zone,ref:row.ref,speaker:row.speaker||'other'}))
  }
  if(a.type==='scenario' && db.mode==='synthetic'){
    if(a.option==='clear') db.environment=db.environment.filter(f=>f.subject!=='M2').map(x=>({...x,rain:5}))
    else if(a.option==='outage') db.environment=[]
    else if(a.option==='strike') db.environment=[...db.environment.filter(f=>f.subject!=='M2'),D.transit('suspended','operator')]
    else if(a.option==='rain'){
      db.environment=L.copy(D.seed().environment)
      db.mode='synthetic'
    }
    else throw Error('scenario')
    db.rev++
    return
  }
  if(a.type==='refresh' && db.mode==='live'){
    db.feeds??={}
    db.feeds[a.status.city]=a.status
    db.weather=a.status
    db.environment=[...db.environment.filter(f=>f.area!==a.status.city||f.subject!=='weather'),...(a.rows||[])]
    db.rev++
    return
  }
  if(a.type==='transitResult'&&db.mode==='live'){
    db.feeds??={}
    db.feeds[a.status.network||'sncf']=a.status
    db.transit=a.status
    db.environment=[...db.environment.filter(f=>f.network!==(a.status.network||'sncf')),...(a.rows||[])]
    db.rev++
    return
  }
  if(a.type==='check'){
    if(db.inbox)db.inbox=db.inbox.filter(x=>x.expires>now)
    for(const [source,p] of Object.entries(db.sources)){
      if(!p.retentionEnabled)continue
      const expired=x=>x.source===source&&Date.parse(x.at)<now-p.days*86400000
      if(db.history.some(h=>h.after.evidence.some(expired))||db.observations.some(expired))purge(db,source,'retain',p.days,now)
    }
    return
  }
  throw Error('action')
}
function open(file=path.join(folder,'lifeclaw.sqlite'),clock){
  if(clock&&!/^verification-[a-f0-9]{32}\.sqlite$/.test(path.basename(file)))throw Error('clock scope')
  if(file!==':memory:') fs.mkdirSync(path.dirname(file),{recursive:true})
  const sql=new DatabaseSync(file)
  sql.exec('PRAGMA busy_timeout=3500; PRAGMA secure_delete=ON; CREATE TABLE IF NOT EXISTS calendars (name TEXT PRIMARY KEY, rev INTEGER NOT NULL, data TEXT NOT NULL)')
  const query=sql.prepare('SELECT * FROM calendars WHERE name=?')
  const put=sql.prepare('INSERT OR REPLACE INTO calendars VALUES(?,?,?)')
  function transaction(name,fn,expected,inspect){
    if(!['demo','test','replay'].includes(name)) throw Error('calendar')
    sql.exec('BEGIN IMMEDIATE')
    try{
      const row=query.get(name)
      const db=R.migrate(row?JSON.parse(row.data):name==='demo'?D.seed():name==='replay'?replay():{...L.blank(),mode:'live'})
      if(clock&&name==='test')clocks.set(db,clock)
      if(expected!=null && db.rev!==expected) throw Error('version')
      R.reconcile(db,time(db))
      if(expected!=null&&db.rev!==expected)throw Error('version')
      const result=fn(db)
      R.reconcile(db,time(db))
      if(inspect)inspect(db)
      const serialized=JSON.stringify(db)
      if(!row||row.data!==serialized){
        put.run(name,db.rev,serialized)
        if(query.get(name).data!==serialized) throw Error('readback')
      }
      sql.exec('COMMIT')
      return {db,result}
    }catch(error){sql.exec('ROLLBACK');throw error}
  }
  return {transaction,time:clock||Date.now,revision:name=>query.get(name)?.rev??null,read:(name)=>transaction(name,()=>{}).db,
    execute(name,a,rev){return transaction(name,db=>{
      if(a.type!=='check'&&name!=='test') db.tick=(db.tick||0)+1
      return action(db,a,time(db))
    },rev)},close:()=>sql.close()}
}
function filmClock(anchor){
  if(!anchor)return undefined
  if(!/^\d{13}$/.test(anchor))throw Error('invalid film anchor')
  return ()=>Date.parse('2026-12-21T17:00:00Z')+(Date.now()-Number(anchor))
}
module.exports={open,action,time,view,filmClock}
