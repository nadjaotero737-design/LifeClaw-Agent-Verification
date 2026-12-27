'use strict'
const cities={Marseille:[43.30,5.37],Lille:[50.63,3.06]}
const cache=new Map()
function parseWeather(city,data,now){
  const h=data.hourly
  if(!cities[city]||!Array.isArray(h?.time)||!h.time.length||h.time.length>192) throw Error('weather data')
  const rows=h.time.map((t,i)=>{
    const temp=h.temperature_2m[i],rain=h.precipitation_probability[i],wind=h.wind_speed_10m[i]
    if(![t,temp,rain,wind].every(Number.isFinite)||rain<0||rain>100||wind<0) throw Error('missing fields')
    return {area:city,subject:'weather',source:'Open-Meteo',trust:'forecast',published:null,mode:'live',
      fetched:new Date(now).toISOString(),expires:new Date(now+3600000).toISOString(),
      from:new Date(t*1000).toISOString(),to:new Date(t*1000+3600000).toISOString(),
      minC:temp,maxC:temp,rain,maxWind:wind,warning:null}
  })
  if(!rows.some(r=>Date.parse(r.to)>now)) throw Error('expired')
  return rows
}
function parseCurrent(city,data,now){
  const c=data.current
  if(!Object.hasOwn(cities,city)||!c||![c?.time,c?.temperature_2m,c.precipitation,c.wind_speed_10m,c.interval].every(Number.isFinite)||
    c.interval<=0||c.interval>3600||c.time*1000>now+60000||(c.time+c.interval)*1000<=now||c.precipitation<0||c.wind_speed_10m<0)throw Error('stale or invalid current')
  return {area:city,source:'Open-Meteo',subject:'weather-current',mode:'live',trust:'modelled conditions',
    published:null,fetched:new Date(now).toISOString(),from:new Date(c.time*1000).toISOString(),
    to:new Date((c.time+c.interval)*1000).toISOString(),temperatureC:c.temperature_2m,precipitationMM:c.precipitation,windKmh:c.wind_speed_10m}
}
async function requestCurrent(city,now=Date.now(),request=fetch){
  if(!Object.hasOwn(cities,city))throw Error('city')
  const key=city+'-now'
  if(cache.get(key)?.until>now)return cache.get(key).value
  const [latitude,longitude]=cities[city]
  const url='https://api.open-meteo.com/v1/forecast?'+new URLSearchParams({latitude,longitude,current:'temperature_2m,precipitation,wind_speed_10m',timeformat:'unixtime'})
  const response=await request(url,{signal:AbortSignal.timeout(6000),redirect:'error'})
  if(!response.ok)throw Error('HTTP '+response.status)
  const value=parseCurrent(city,await response.json(),now)
  cache.set(key,{value,until:Math.min(Date.parse(value.to),now+300000)})
  return value
}
async function requestWeather(city,now=Date.now(),request=fetch){
  if(!Object.hasOwn(cities,city)) throw Error('city')
  if(cache.get(city)?.until>now) return cache.get(city).rows
  const [latitude,longitude]=cities[city]
  const url='https://api.open-meteo.com/v1/forecast?'+new URLSearchParams({latitude,longitude,
    hourly:'temperature_2m,precipitation_probability,wind_speed_10m',timeformat:'unixtime',forecast_days:7})
  const response=await request(url,{signal:AbortSignal.timeout(6000),redirect:'error'})
  if(!response.ok) throw Error('HTTP '+response.status)
  const rows=parseWeather(city,await response.json(),now)
  cache.set(city,{until:now+1800000,rows})
  return rows
}
module.exports={requestWeather,parseWeather,requestCurrent,parseCurrent}
