'use strict'
const test=require('node:test'),a=require('node:assert/strict')
const prior=require('../verify/before/engine'),current=require('../lifeclaw/engine')
const {entry}=require('../verify/schedule')
function parse(text,engine=current){
  return engine.parse({speaker:'me',source:'openclaw',text,at:'2026-12-20T08:00:00Z',zone:'Europe/Paris'}).fields
}
test('H1 reproduces the original silent truncation on the preserved engine',()=>{
  const h=entry(15).rows[0]
  a.deepEqual(h,entry(30).rows[0])
  a.equal(parse(h.text,prior).start,'07:00')
  a.equal(parse(h.text).start,'07:20')
  a.equal(parse(h.text).topic,'departure')
})
test('minute spellings and exact topic checks in the targeted suite',()=>{
  for(const x of entry(31).rows.slice(0,5)){
    const r=parse(x.text)
    a.equal(r.start,x.start??null)
    a.equal(r.topic,x.topic)
  }
})
test('ordinary Chinese minute range, half and quarters',()=>{
  const digits='零一二三四五六七八九'
  for(let m=1;m<=59;m++){
    const raw=m<10?'零'+digits[m]:(m>=20?digits[Math.floor(m/10)]:'')+'十'+(m%10?digits[m%10]:'')
    a.equal(parse('明早七点'+raw+'分动身。').start,'07:'+String(m).padStart(2,'0'),raw)
  }
  for(const [text,start] of [['一刻','07:15'],['半','07:30'],['三刻','07:45']])a.equal(parse('明早七点'+text+'动身。').start,start)
})
test('invalid or ambiguous suffix must not silently book the hour',()=>{
  for(const raw of ['六十','二十个人','60','十2','三百','七刻','三点','半刻','二十位'])
    a.equal(parse('明早七点'+raw+'动身。').start,null,raw)
})
test('fragmentary token reports retain earlier known fields without fabricating missing cache hits',()=>{
  const m=require('../trace/relay').metrics()
  m.add('data: {"usage":{"prompt_tokens":1024}}\n')
  m.add('data: {"usage":{"completion_tokens":12}}')
  const row=m.read()
  a.equal(row.input,1024);a.equal(row.output,12);a.equal(row.cached,undefined)
})
test('wire routing is not written into the sanitized envelope',()=>{
  const {filter}=require('../trace/telemetry')
  const s=JSON.stringify(filter([{trace:{public_key:'NEVER_SAVE',trace_id:'id'}},[]]))
  a(!s.includes('NEVER_SAVE'))
})
