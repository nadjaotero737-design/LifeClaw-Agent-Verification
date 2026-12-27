'use strict'
// A narrow reader for the SNCF GTFS-RT service alerts feed. Trip identifiers
// must match exactly. Station, route and direction scopes are never widened.
const url='https://proxy.transport.data.gouv.fr/resource/sncf-gtfs-rt-service-alerts'
const iso=t=>new Date(t).toISOString()
const max=8*1024*1024
function unpack(bytes){
  if(!Buffer.isBuffer(bytes)||bytes.length>max)throw Error('invalid GTFS-RT payload')
  let pos=0
  function uint(){
    let n=0
    for(let i=0;i<8;i++){
      if(pos>=bytes.length)throw Error('truncated GTFS-RT varint')
      const b=bytes[pos++]
      n+=(b&127)*2**(7*i)
      if(!Number.isSafeInteger(n))throw Error('GTFS-RT integer')
      if(!(b&128))return n
    }
    throw Error('GTFS-RT varint overflow')
  }
  const fields=new Map()
  for(let count=0;pos<bytes.length;count++){
    if(count>50000)throw Error('too many fields')
    const tag=uint(),id=Math.floor(tag/8),wire=tag%8
    if(!id||![0,1,2,5].includes(wire))throw Error('GTFS-RT tag')
    let value
    if(wire===0)value=uint()
    else{
      const size=wire===2?uint():wire===1?8:4
      if(pos+size>bytes.length)throw Error('truncated GTFS-RT field')
      value=bytes.subarray(pos,pos+size)
      pos+=size
    }
    if(!fields.has(id))fields.set(id,[])
    fields.get(id).push(value)
  }
  return (key,all=false)=>all?(fields.get(key)||[]):fields.get(key)?.[0]
}
const localUrl='https://api-mobilite.rbgl.fr/api/v1/mamp/getServiceAlerts'
function parseAlerts(bytes,now,network='sncf'){
  if(!['sncf','local'].includes(network))throw Error('network')
  const metro=network==='local'
  const feed=unpack(bytes),header=unpack(feed(1)),published=header(3)*1000
  if(!Number.isSafeInteger(published)||now-published>15*60000||published>now+60000||header(2)===1)throw Error('stale or differential feed')
  const rows=[],unique=new Set()
  for(const entry of feed(2,true)){
    const entity=unpack(entry)
    if(entity(2)||!entity(5))continue
    const alert=unpack(entity(5))
    const periods=alert(3,true).length?alert(3,true):alert(1,true)
    for(const selector of alert(5,true)){
      const entityScope=unpack(selector)
      if(entityScope(5)||entityScope(6)!=null||entityScope(3)!=null||entityScope(1))continue
      if(metro?(!entityScope(2)||entityScope(4)):!entityScope(4))continue
      const trip=metro?()=>null:unpack(entityScope(4))
      const id=(metro?entityScope(2):trip(1))?.toString('utf8')
      if(!id||id.length>96||trip(6)!=null)continue
      for(const range of periods){
        const period=unpack(range),from=period(1)*1000,to=period(2)*1000
        if(!Number.isSafeInteger(from)||!Number.isSafeInteger(to)||from>=to||to<=now)continue
        const date=trip(3)?.toString()
        if(date && date!==require('./engine').local(from,'Europe/Paris').slice(0,10).replaceAll('-',''))continue
        const effect=alert(7)===1&&alert(3,true).length?'suspended':
          alert(6)===4?'strike':alert(6)===5?'protest':'advisory'
        const key=JSON.stringify([id,from,to,effect])
        if(unique.has(key))continue
        unique.add(key)
        rows.push({subject:id,area:metro?'Marseille':'FR',network,source:metro?localUrl:url,authority:'operator',trust:'operator-feed',
          mode:'live',published:iso(published),fetched:iso(now),expires:iso(now+5*60000),from:iso(from),to:iso(to),effect})
        if(rows.length>40000)throw Error('feed too large')
      }
    }
  }
  return rows
}
const cache=new Map()
async function fetchAlerts(request=fetch,now=Date.now(),network='sncf'){
  if(!['sncf','local'].includes(network))throw Error('network')
  const cached=cache.get(network)
  if(cached?.until>now)return cached.rows
  const response=await request(network==='local'?localUrl:url,{signal:AbortSignal.timeout(7000),redirect:'error'})
  if(!response.ok)throw Error('HTTP '+response.status)
  const chunks=[]
  let total=0
  for await(const part of response.body){
    total+=part.length
    if(total>max)throw Error('feed too large')
    chunks.push(part)
  }
  const rows=parseAlerts(Buffer.concat(chunks),now,network)
  cache.set(network,{rows,until:now+120000})
  return rows
}
module.exports={parseAlerts,fetchAlerts,localUrl}
