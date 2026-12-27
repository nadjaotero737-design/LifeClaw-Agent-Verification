'use strict'
const {test}=require('node:test'),a=require('node:assert/strict')
const {literal,decide}=require('../lab/revised/interlock')
test('protected digital clock is invariant across exact 24h, meridiem and full-width numerals',()=>{
 const pad=n=>String(n).padStart(2,'0')
 for(let n=0;n<1440;n++){
  const h=Math.floor(n/60),m=pad(n%60),z=pad(h)+':'+m
  for(const s of [z,(h%12||12)+':'+m+(h>=12?' pm':' am'),z.replace(/[0-9:]/g,x=>String.fromCharCode(x.charCodeAt(0)+65248))]){
   a.equal(literal('tomorrow at '+s),z,s)
  }
 }
})
test('do not accept a prefix, a contradictory period or ambiguous range',()=>{
 for(const s of ['3:00pmish','morning 9:30pm','9:00 AM PM','7:45pm EST','about 9:00','明早七点差','明天上午三点或五点','明早7点20分30秒','7:30-8:30','明早七点过二十分左右'])a.equal(literal(s),null,s)
})
test('one committed phrase is insufficient when consent is withdrawn',()=>{
 const src=require(require('node:path').resolve(__dirname,require('node:fs').existsSync(require('node:path').resolve(__dirname,'../evidence/pilot/B.json'))?'../evidence/pilot/B.json':'../../pack/evidence/pilot/B.json'))
 const m=src.inbox.at(-1),id=m.message.id
 for(const tail of ['没说好。','我还没有确认。','暂缓。',' I don’t agree.',' Possibly.',' Tentative.']){
  const x=structuredClone(src);x.inbox.at(-1).message.text+=tail
  a.equal(decide(x,{messageId:id,proposalId:m.proposal.id}).reason,'intent',tail)
 }
})
