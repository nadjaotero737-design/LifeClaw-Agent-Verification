'use strict'
const test=require('node:test'),a=require('node:assert/strict')
const g=require('../lifeclaw/interlock'),{parse}=require('../lifeclaw/engine'),old=require('../verify/before/engine16')
const message=text=>({speaker:'me',source:'openclaw',text,at:'2026-12-20T08:00:00Z',zone:'Europe/Paris'})
test('an unmodified V1.6 parser and a separate literal recognizer disagree',()=>{
 const m=message('好，明早七点过二十分动身。')
 a.equal(old.parse(m).fields.start,'07:00')
 a.equal(parse(m).fields.start,'07:20')
 a.equal(g.literal(m.text),'07:20')
})
test('minute controls, meridiem and offsets',()=>{
 for(const [text,expected] of [['明早七点差一刻','06:45'],['明早七点过五分','07:05'],['下午10点','22:00'],['12 pm','12:00'],['12 am','00:00'],['明早七点 20 分','07:20'],['七点',null],['下午123点',null],['明早七点或明早八点',null],['明早七点过六十',null],['明早七点左右',null],['19:95',null],['明早7:20 pm',null]])a.equal(g.literal(text),expected,text)
})
test('digital clock exhaustive valid minutes under exact HH:MM syntax',()=>{
 for(let i=0;i<1440;i++){
 const h=String(Math.floor(i/60)).padStart(2,'0'),m=String(i%60).padStart(2,'0')
 a.equal(g.literal('tomorrow at '+h+':'+m),h+':'+m)
 }
})
test('uncertainty in the source overrules affirmative proposal',()=>{
 const id='id',call={messageId:id,proposalId:'p'}
 for(const text of ['确定，明天下午三点开会，也可以再看看','可以，明天下午三点开会，先不定','确定，明天下午三点开会，不过看情况']){
 const args={messageId:id,intent:'create',topic:'meeting',agreed:true,day:'2026-12-21',start:'15:00'}
 const record={message:{...message(text),id,thread:'t'},proposal:{id:'p',rev:2,args},checked:{messageId:id,rev:1,day:args.day,start:args.start}}
 a.equal(g.decide({inbox:[record],rev:2,events:[]},call).reason,'intent')
 }
})
