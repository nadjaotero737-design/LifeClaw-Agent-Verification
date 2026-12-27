const test=require('node:test'),assert=require('node:assert/strict')
const {parseAlerts}=require('../lifeclaw/transit')
const L=require('../lifeclaw/engine'),R=require('../lifeclaw/recommend')
const clock=Date.parse('2026-12-20T08:00:00Z')
const uint=n=>n<128?[n]:[128+n%128,...uint(Math.floor(n/128))]
const v=(tag,n)=>[8*tag,...uint(n)]
const msg=(tag,...children)=>{
  const raw=children.flat()
  return [8*tag+2,...uint(raw.length),...raw]
}
const str=(tag,s)=>msg(tag,...Buffer.from(s))
function make({effect=1,period=3,station=false,trip='TGV123'}={}){
  const ts=clock/1000
  return Buffer.from([
    ...msg(1,str(1,'2.0'),v(3,ts)),
    ...msg(2,str(1,'case'),msg(5,msg(period,v(1,ts+3500),v(2,ts+6000)),
      msg(5,msg(4,str(1,trip)),station?str(5,'X'):[]),v(6,5),v(7,effect)))
  ])
}
test('GTFS-RT synthetic binary: scope, expiry and malformed input',()=>{
  const [closure]=parseAlerts(make(),clock)
  assert.equal(closure.subject,'TGV123')
  assert.equal(closure.effect,'suspended')
  assert.equal(parseAlerts(make({station:true}),clock).length,0)
  assert.equal(parseAlerts(make({effect:2}),clock)[0].effect,'protest')
  assert.notEqual(parseAlerts(make({period:1}),clock)[0].effect,'suspended')
  assert.throws(()=>parseAlerts(make(),clock+960000),/stale/)
  assert.throws(()=>parseAlerts(make().subarray(0,12),clock),/truncated/)
})
test('GTFS-RT synthetic binary: match only selected trip, no invented alternatives',()=>{
  const db=R.migrate(L.blank())
  db.mode='live'
  const e=L.ingest(db,{id:'m',text:'Trip today 10:00–12:00 confirmed @Lille',at:new Date(clock).toISOString()})
  e.route={network:'sncf',line:'TGV123',area:'Marseille',minutes:30,buffer:15}
  db.environment=parseAlerts(make({trip:'OTHER'}),clock)
  const codes=()=>R.groups(db,clock).flatMap(g=>g.items).map(r=>r.code)
  R.reconcile(db,clock)
  assert.ok(codes().includes('noTransit'))
  db.environment=parseAlerts(make(),clock)
  R.reconcile(db,clock)
  assert.ok(codes().includes('suspended'))
  assert.ok(!codes().includes('leave'))
  R.reconcile(db,clock+310000)
  assert.ok(!codes().includes('suspended'))
})

test('Marseille synthetic GTFS-RT route scope, strike, impact interval and per-network cache',async()=>{
  const {fetchAlerts,localUrl}=require('../lifeclaw/transit')
  const metro=(effect,stop=false,tag=3)=>{
    const t=clock/1000
    return Buffer.from([...msg(1,str(1,'2.0'),v(3,t)),...msg(2,str(1,'a'),msg(5,
      msg(tag,v(1,t),v(2,t+3600)),msg(5,str(2,'M2'),stop?str(5,'a'):[]),v(6,4),v(7,effect)))])
  }
  assert.equal(parseAlerts(metro(1),clock).length,0)
  assert.equal(parseAlerts(metro(1,true),clock,'local').length,0)
  assert.equal(parseAlerts(metro(2),clock,'local')[0].effect,'strike')
  assert.notEqual(parseAlerts(metro(1,false,1),clock,'local')[0].effect,'suspended')
  const urls=[]
  const req=async url=>{
    urls.push(url)
    return {ok:true,body:[url===localUrl?metro(1):make()]}
  }
  const [closure]=await fetchAlerts(req,clock,'local')
  assert.equal(closure.subject,'M2')
  assert.equal(closure.area,'Marseille')
  assert.equal(closure.effect,'suspended')
  await fetchAlerts(req,clock+119000,'local')
  assert.equal(urls.length,1)
  await fetchAlerts(req,clock,'sncf')
  assert.equal(urls.length,2)
  await fetchAlerts(req,clock+120001,'local')
  assert.equal(urls.length,3)
  assert.equal(R.validFacts({mode:'live',environment:[closure]},clock+300001).length,0)
})
