'use strict'
const L=require('./engine')
const minute=60000, hour=60*minute
const iso=t=>new Date(t).toISOString()
const start=e=>L.instant(e.day,e.start,e.zone)
function arrival(e){
  if(e.end||!e.endUncertain||e.topic!=='trip')return null
  const m=e.evidence?.at(-1)
  if(!m||m.source!=='openclaw'||!m.text.includes('点多'))return null
  const f=L.parse({...m,zone:e.zone}).fields
  if(!f?.end||f.day!==e.day||f.start!==e.start)return null
  const from=L.instant(e.day,f.end,e.zone)
  return from>start(e)?{from,to:from+hour}:null
}
const end=e=>e.end?L.instant(e.day,e.end,e.zone):arrival(e)?.to??start(e)+minute
const active=r=>['waiting','accepted'].includes(r.status)
function migrate(db){
  if(![1,2].includes(db.schema)) throw Error('schema')
  for(const name of ['recommendations','prep','changes','feedback','environment']) db[name]??=[]
  db.schema=2
  return db
}
function free(db,a,b,ignore,key){
  return !db.events.some(e=>e.id!==ignore&&e.state==='confirmed'&&start(e)<b&&a<end(e)) &&
    !db.prep.some(p=>p.key!==key&&p.status==='active'&&p.kind==='slot'&&p.at<b&&a<p.at+p.duration*minute)
}
function relevant(f,e,a,b){
  return f.area===e.place && Date.parse(f.from)<b && Date.parse(f.to)>a
}
function forecast(rows,e,a,b){
  const area=rows.filter(f=>f.subject==='weather'&&relevant(f,e,a,b))
  let cursor=a
  for(const row of area.sort((x,y)=>Date.parse(x.from)-Date.parse(y.from))){
    if(Date.parse(row.from)>cursor) break
    cursor=Math.max(cursor,Date.parse(row.to))
  }
  if(cursor<b||!area.length) return null
  const rain=Math.max(...area.map(x=>x.rain??-1))
  const wind=Math.max(...area.map(x=>x.maxWind))
  const min=Math.min(...area.map(x=>x.minC)),max=Math.max(...area.map(x=>x.maxC))
  if(![wind,min,max].every(Number.isFinite)) return null
  const alert=area.some(x=>x.warning===true)
  return {risk:rain>=50||wind>=35||min<=0||max>=33||alert,alert,wind,rain,min,max,
    source:[...new Set(area.map(x=>x.source))].join(' · '),mode:area[0].mode}
}
function validFacts(db,now){
  return db.environment.filter(f=>Date.parse(f.fetched)<=now && Date.parse(f.expires||f.to)>now &&
    Date.parse(f.to)>now && f.area && f.subject && f.source && f.trust && f.mode===db.mode)
}
const packs={exam:'examKit',interview:'portfolio',meeting:'agenda',dinner:'booking',shopping:'list',
  workout:'gear',move:'boxes',medical:'records',delivery:'review',school:'schoolBag',ride:'helmet'}
function propose(db,e,now){
  const facts=validFacts(db,now),items=[],a=start(e),b=end(e)
  if(e.state!=='confirmed') return items
  const estimate=arrival(e)
  if(a<=now){
    if(e.topic==='trip'&&!e.endUncertain&&b+hour>now) add('arrival','reminder',b,0,'P2',{destination:e.place})
    return items
  }
  function add(code,kind,at,duration,priority='P2',detail={},source='calendar',alternatives=[]){
    const key=e.id+'/'+code
    const feedback=db.feedback.filter(f=>f.code===code)
    const dislikes=feedback.filter(f=>f.action==='ignore').length
    const shifts=feedback.filter(f=>Number.isFinite(f.offset)).map(f=>f.offset).slice(-5).sort((a,b)=>a-b)
    if(kind==='slot'&&shifts.length>=2&&code!=='leave'){
      const preferred=at+shifts[Math.floor(shifts.length/2)]
      if(preferred>now && preferred+duration*minute<=a && free(db,preferred,preferred+duration*minute,e.id,key)){
        at=preferred
        detail={...detail,learnedFrom:shifts.length}
      }
    }
    if(priority>='P2' && (db.feedback.some(f=>f.code===code&&f.action==='mute') || dislikes>=2)) return
    const slot=kind==='slot'
    const impact=slot&&!free(db,at,at+duration*minute,null,key)?'conflict':slot?'plan':'none'
    const item={key,parent:e.id,code,kind,at,duration,priority,detail,source,alternatives,impact,
      expires:code==='arrival'?b+hour:a,confidence:source==='calendar'?'rule':'estimate'}
    item.signature=JSON.stringify([e.day,e.start,e.end,e.place,kind,at,duration,priority,detail,source,alternatives])
    items.push(item)
  }
  for(const idea of db.ideas||[]){
    if(idea.parent!==e.id||idea.version!==e.version||idea.at<=now)continue
    const detail={title:idea.title,reason:idea.reason}
    if(e.topic==='trip'){
      // Direction and clock arithmetic come from the confirmed departure.
      // Keep model prose separate from trusted itinerary facts.
      detail.departure={at:a,destination:e.place,minutes:Math.round((a-idea.at)/minute),uncertain:!!e.endUncertain}
      delete detail.reason
      if(/[0-9]/.test(idea.title))continue
    }
    if(['ride','workout'].includes(e.topic)){
      // The product renders quantities and units from the live feed only.
      // Keep the original inference in the private evidence, never present it as a measurement.
      detail.conditions=forecast(facts,e,a,b)
      delete detail.reason
      if(/[0-9]/.test(idea.title))continue
    }
    add(idea.code,idea.kind,idea.at,idea.duration,'P2',detail,'semantic proposal')
  }
  const route=e.route
  const transport=facts.filter(f=>route && (f.network||'local')===(route.network||'local') && relevant(f,{place:f.network==='sncf'?'FR':route.area||e.place},a-(route.minutes+route.buffer)*minute,route.network==='sncf'?b:a+minute)
    && f.subject===route.line && (!f.stop || f.stop===route.stop))
  const closure=transport.find(f=>f.effect==='suspended' && f.authority==='operator')
  let travel=route?.minutes, buffer=route?.buffer
  if(route){
    if(closure){
      const alternatives=(route.options||[]).filter(o=>o.available && o.line!==route.line &&
        !facts.some(f=>f.subject===o.line&&f.effect==='suspended'&&f.authority==='operator'&&relevant(f,{place:route.area||e.place},a-o.minutes*minute,a)))
        .map(o=>({...o,leave:a-(o.minutes+buffer)*minute,arrive:a-buffer*minute})).sort((x,y)=>x.minutes-y.minutes)
      travel=alternatives[0]?.minutes
      add('suspended','route',alternatives[0]?.leave||a,travel||0,a-now<3*hour?'P0':'P1',
        {line:route.line,stop:route.stop,review:['wake','breakfast','leave']},closure.source,alternatives)
    }else if(transport.some(f=>['protest','strike','suspended','advisory'].includes(f.effect))){
      add('possible','reminder',a-hour,0,'P1',{line:route.line},transport[0].source)
    }else if(!transport.length) add('noTransit','reminder',a-hour,0,'P2',{line:route.line},'missing')
    if(travel) add('leave','slot',a-(travel+buffer)*minute,travel+buffer,'P2',{travel,buffer,line:route.line},closure?.source||'calendar')
  }
  if(e.topic==='trip'){
    const eve=L.instant(L.add(e.day,-1),'20:00',e.zone)
    const leave=a-((travel||0)+(buffer||0))*minute
    add('pack','slot',eve,25)
    add('tickets','check',eve,5)
    add('charger','check',eve,5)
    const group=[0,6].includes(new Date(e.day+'T12:00Z').getUTCDay())?'weekend':'weekday'
    const habit=L.habits(db,group,e.zone,e.day).find(h=>h.topic==='breakfast'&&h.score>=70)
    const duration=habit?.duration||25
    const preference=db.preferences.breakfast
    const preferredTime=preference?.once?.day===e.day?preference.once.start:preference?.start||habit?.start
    const breakfast=preferredTime?L.instant(e.day,preferredTime,e.zone):null
    if(preference?.mode!=='off')add('breakfast','slot',Math.min(breakfast||Infinity,leave-(duration+15)*minute),duration,'P2',
      {samples:habit?.n||0,leave},habit?'habit':'calendar')
    if(a<L.instant(e.day,'14:00',e.zone) && b>L.instant(e.day,'12:00',e.zone))
      add('lunch','todo',leave-55*minute,10,'P2',{},'calendar',['portable','buy'])
    if(!route) add('route','route',a-hour,0)
    if(!e.endUncertain)add('arrival','reminder',b,0,'P2',{destination:e.place})
    if(!free(db,a,b,e.id)||db.events.some(x=>x.state==='deadline'&&x.day===e.day&&(!x.start||start(x)>=a&&start(x)<b)))
      add('overlap','adjust',a,0,'P1')
  }else if(packs[e.topic]) add(packs[e.topic],'check',a-hour,10)
  if(['trip','ride','workout'].includes(e.topic)){
    const from=estimate?.from??(e.topic==='trip'?b:a),to=estimate?.to??(e.topic==='trip'?b+hour:b)
    const wx=forecast(facts,e,from,to)
    if(!wx) add('noWeather','reminder',a-hour,0,'P2',{area:e.place},'missing')
    else if(wx.risk && e.topic!=='trip'){
      const options=[]
      for(let d=1;d<=6;d++){
        const day=L.add(e.day,d),x=L.instant(day,e.start,e.zone),y=e.end?L.instant(day,e.end,e.zone):null
        if(!x||!y||!free(db,x,y,e.id)) continue
        const alt=forecast(facts,e,x,y)
        if(alt && alt.rain>=0 && !alt.risk) options.push({day,start:e.start,end:e.end,weather:alt,others:'unknown'})
      }
      add('weather','alternative',a,(b-a)/minute,wx.alert?'P0':'P1',wx,wx.source,options)
    } else if(e.topic==='trip') add('layers','check',a-hour,5,'P2',wx,wx.source)
  }
  return items
}
function audit(db,key,action,now,before=null){
  db.changes.push({key,action,at:now,before})
  db.rev++
}
function reconcile(db,now=Date.now()){
  migrate(db)
  const latest=db.events.filter(e=>e.state==='confirmed').flatMap(e=>propose(db,e,now))
  const index=new Map(latest.map(x=>[x.key,x]))
  for(const old of db.recommendations.filter(active)){
    const item=index.get(old.key)
    if(item?.signature===old.signature){
      if(old.review){
        delete old.review
        const restored=db.prep.find(p=>p.key===old.key&&p.status==='active')
        if(restored)delete restored.review
        audit(db,old.key,'review-cleared',now)
      }
      if(old.impact!==item.impact) {old.impact=item.impact;old.updated=now;db.rev++}
      continue
    }
    const p=db.prep.find(p=>p.key===old.key&&p.status==='active')
    if(p&&(p.manual||p.locked)){
      if(!p.review){p.review=true;old.review=true;audit(db,old.key,'needs-review',now)}
      continue
    }
    if(p && old.expires<=now && L.get(db,old.parent)?.state==='confirmed'){
      old.status='expired';audit(db,p.key,'expired',now);continue
    }
    if(p) {
      audit(db,p.key,'retire',now,L.copy(p))
      p.status='cancelled'
      p.retiredAtVersion=L.get(db,old.parent)?.version
      p.originalSignature=old.signature
    }
    old.status=old.expires<=now?'expired':item?'superseded':'cancelled'
    old.updated=now
    audit(db,old.key,old.status,now)
    if(item&&p){
      if(item.impact==='conflict'||item.at<=now) continue
      item.reapply=true
    }
  }
  for(const item of latest){
    if(db.recommendations.some(x=>x.key===item.key && (active(x)||x.status==='done'||x.status==='ignored'&&x.signature===item.signature))) continue
    const last=db.history.findLast(h=>h.id===item.parent)
    const retired=db.prep.findLast(p=>p.key===item.key)
    if(last?.reason==='undo' && retired?.status==='cancelled' &&
        retired.retiredAtVersion===last.version-1 && retired.originalSignature===item.signature &&
        item.at>now && item.impact!=='conflict') item.reapply=true
    const r={...item,status:item.reapply?'accepted':'waiting',updated:now,created:now,version:db.changes.length+1}
    db.recommendations.push(r)
    if(item.reapply) db.prep.push({key:item.key,code:item.code,parent:item.parent,kind:item.kind,at:item.at,duration:item.duration,status:'active',manual:false})
    audit(db,item.key,item.reapply?'replanned':'generated',now)
  }
  return db
}
function groups(db,now){
  const rows=db.recommendations.filter(r=>active(r)&&!r.review&&(!r.snooze||r.snooze<=now)&&r.expires>now)
  return [...new Set(rows.map(r=>r.parent))].map(id=>{
    const items=rows.filter(r=>r.parent===id).sort((a,b)=>a.priority.localeCompare(b.priority)||a.at-b.at)
    const n=items.filter(x=>x.status==='accepted').length
    return {id,items,status:n===items.length?'accepted':n?'partial':'waiting',priority:items[0].priority,
      updated:Math.max(...items.map(r=>r.updated)),expires:Math.min(...items.map(r=>r.expires))}
  }).sort((a,b)=>a.priority.localeCompare(b.priority)||a.expires-b.expires)
}
function decide(db,keys,action,now,edit){
  if(!Array.isArray(keys)||!keys.length||keys.length>50) throw Error('selection')
  for(const key of new Set(keys)){
    const r=db.recommendations.find(x=>x.key===key&&active(x))
    const p=db.prep.find(p=>p.key===key&&p.status==='active')
    if(p&&action==='done'&&(!r||r.review||r.expires<=now)){
      p.status='done'
      if(r)r.status='done'
      audit(db,key,'done',now)
      continue
    }
    if(!r||r.review||r.expires<=now||L.get(db,r.parent)?.state!=='confirmed') throw Error('expired')
    if(action==='undo'){
      if(!p||p.locked) throw Error('version')
      p.status='undone'
      r.status='waiting'
    }else if(action==='done'){
      if(p) p.status='done'
      r.status='done'
    }else if(action==='accept'){
      if(p) continue
      if(['alternative','adjust','route'].includes(r.kind)) throw Error('choose option')
      const at=edit??r.at
      if(!Number.isFinite(at)||at<now||at>=r.expires&&r.code!=='arrival') throw Error('expired')
      if(r.kind==='slot'&&(!free(db,at,at+r.duration*minute,null,key)||at+r.duration*minute>r.expires)) throw Error('conflict')
      db.prep.push({key,code:r.code,title:r.detail.title,parent:r.parent,kind:r.kind,at,duration:r.duration,status:'active',manual:edit!=null})
      r.status='accepted'
    }else if(action==='lock' && p) p.locked=!p.locked
    else if(action==='snooze'&&!p) r.snooze=Math.min(now+hour,r.expires)
    else if(['ignore','mute'].includes(action)&&!p) r.status='ignored'
    else throw Error('decision')
    r.updated=now
    db.feedback.push({key,action,at:now,code:r.code,...(action==='accept'&&edit!=null?{offset:edit-r.at}:{})})
    audit(db,key,action,now)
  }
}
function nextCheck(e,now){
  const a=start(e),b=end(e)
  return (e.route||e.topic==='trip'?[168,72,24,3,0.5]:[24,3]).map(h=>a-h*hour)
    .concat([b+minute*5]).find(t=>t>now)??null
}
module.exports={arrival,migrate,reconcile,groups,decide,nextCheck,forecast,free,start,end,validFacts}
