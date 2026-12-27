'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const E=require('../lifeclaw/environment'),R=require('../lifeclaw/recommend')
const clock=Date.parse('2026-12-20T08:00:00Z')
test('synthetic current state has its own expiration and never fills an hourly forecast gap',async()=>{
  let calls=0
  const body={current:{time:clock/1000,wind_speed_10m:6,temperature_2m:8,interval:900,precipitation:0}}
  const req=async url=>{
    calls++
    const q=new URL(url)
    assert.equal(q.hostname,'api.open-meteo.com')
    assert.deepEqual([...q.searchParams.keys()].sort(),['current','latitude','longitude','timeformat'])
    return {ok:true,json:async()=>body}
  }
  const c=await E.requestCurrent('Marseille',clock,req)
  assert.equal(c.published,null)
  assert.equal(R.forecast([c],{place:'Marseille'},clock,clock+60000),null)
  await E.requestCurrent('Marseille',clock+240000,req)
  assert.equal(calls,1)
  await E.requestCurrent('Marseille',clock+310000,req)
  assert.equal(calls,2)
  await assert.rejects(E.requestCurrent('Marseille',clock+901000,req),/stale/)
  await assert.rejects(E.requestCurrent('unsupported',clock,req),/city/)
})
test('synthetic forecasts are city scoped and expire even when fetch subsequently fails',async()=>{
  let calls=0
  const req=async()=>({ok:true,json:async()=>({hourly:{time:[clock/1000+3600],temperature_2m:[10],precipitation_probability:[++calls===1?80:5],wind_speed_10m:[15]}})})
  const rows=await E.requestWeather('Marseille',clock,req)
  assert.equal((await E.requestWeather('Marseille',clock+1000,req))[0].rain,80)
  assert.equal((await E.requestWeather('Lille',clock,req))[0].rain,5)
  assert.equal(calls,2)
  const risk=R.forecast(rows,{place:'Marseille'},clock+3600000,clock+5400000)
  assert.equal(risk.risk,true)
  assert.equal(R.forecast(rows,{place:'Lille'},clock+3600000,clock+5400000),null)
  await assert.rejects(E.requestWeather('Marseille',clock+3601000,async()=>({ok:false,status:503})),/503/)
  assert.equal(R.validFacts({mode:'live',environment:rows},clock+3601000).length,0)
})
