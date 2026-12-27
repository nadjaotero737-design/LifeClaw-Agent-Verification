'use strict'
const L=require('./engine'),R=require('./recommend')
const zone='Europe/Paris',day='2026-12-20',tomorrow=L.add(day,1)
const clock=L.instant(day,'09:00',zone)
const at=(d,time)=>L.instant(d,time,zone)
const iso=n=>new Date(n).toISOString()
const route={line:'M2',stop:'Joliette',minutes:22,buffer:15,
  options:[{line:'Bus 82',available:true,minutes:41,cost:2},{line:'Tram T2',available:true,minutes:47,cost:2}]}
function transit(effect='protest',authority='city'){
  return {subject:'M2',area:'Marseille',stop:'Joliette',effect,authority,mode:'synthetic',
    published:iso(clock-3600000),fetched:iso(clock),from:iso(clock),to:iso(clock+36*3600000),
    trust:'synthetic',source:authority==='operator'?'Demo operator':'Demo bulletin'}
}
function weather(d,rain,area='Marseille',maxWind=14){
  return {subject:'weather',area,mode:'synthetic',source:'Demo forecast',trust:'synthetic',
    published:iso(clock-3600000),fetched:iso(clock),from:iso(at(d,'00:00')),to:iso(at(L.add(d,1),'00:00')),
    maxWind,rain,minC:8,maxC:14}
}
function seed(){
  const db=R.migrate(L.blank())
  db.mode='synthetic'
  const note=(id,text,options={})=>L.ingest(db,{id,ref:id,text,source:'chat',at:iso(clock-60000),...options})
  note('train','Trip to Lille tomorrow 10:00–14:20 confirmed')
  const trip=db.events.at(-1)
  L.save(db,trip,{...trip,route:{line:'T1',area:'Marseille',minutes:30,buffer:20,options:[]}},'route',iso(clock))
  note('ride','Bike ride with Lou today 15:00–18:00 confirmed @Marseille')
  note('school','School tomorrow 08:10–08:35 confirmed @Marseille')
  const school=db.events.at(-1)
  L.save(db,school,{...school,route,locked:true},'route',iso(clock))
  note('meeting','Design meeting today 10:00–11:00 confirmed @Studio')
  note('dinner','Dinner: shall we leave at 5 pm?')
  note('circuit','Send circuit diagram to Vini by Friday',{source:'mail'})
  note('cv','Update résumé after exam')
  note('laundry','Dinner today 18:30–20:00 confirmed @Port')
  note('near','Urgent meeting today 09:30?')
  for(let i=1;i<=28;i++){
    const d=L.add(day,-i)
    for(const [topic,t,duration] of [['breakfast','06:40',25],['laundry','18:45',30],['dinner','19:00',45],['sleep','23:00',455]]){
      L.observe(db,{id:topic+i,topic,at:iso(at(d,t)),duration,source:'phone',origin:topic==='sleep'?'health':'reported'})
    }
  }
  L.observe(db,{id:'today',topic:'breakfast',at:iso(at(day,'07:20')),duration:20,source:'phone',origin:'reported'})
  db.environment=[weather(day,85),weather(tomorrow,10),weather(L.add(day,2),5),weather(tomorrow,65,'Lille'),transit()]
  return R.reconcile(db,clock)
}
module.exports={seed,clock,day,at,iso,route,transit,weather}
