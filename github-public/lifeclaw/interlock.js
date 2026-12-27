'use strict'
// Runtime monitor for a bounded calendar protocol. No planner, benchmark, case IDs or gold labels.
const equal=require('node:util').isDeepStrictEqual
const tick=()=>(performance.timeOrigin+performance.now())/1000
const pad=x=>String(x).padStart(2,'0')
const digits='零一二三四五六七八九'
const spell=new Map()
for(let n=0;n<60;n++){
 const tens=Math.floor(n/10),units=n%10
 const cn=n<10?digits[n]:(tens===1?'':digits[tens])+'十'+(units?digits[units]:'')
 for(const word of [cn,String(n),pad(n),...(n<10?['零'+cn]:[])])spell.set(word,n)
}
for(const [k,n] of [['两',2],['半',30],['一刻',15],['三刻',45],['整',0]])spell.set(k,n)
function literal(input){
 const text=input.normalize('NFKC').toLowerCase().replaceAll('〇','零')
 if(/左右|大约|差不多|之前|之后|附近|前后|多钟|点多|可能|或者|改成.*改成|\bor\b|\babout\b|around|between|approx|[~～±]|[?？]/i.test(text))return null
 const times=[...text.matchAll(/([零一二两三四五六七八九十\d]+)\s*(点|:)\s*(过|差)?\s*([零一二两三四五六七八九十百半刻整\d]*)\s*(分(?:钟)?)?\s*([ap]\.?m\.?)?|(\d{1,2})\s*([ap]\.?m\.?)\b/g)]
 if(times.length!==1)return null
 const t=times[0],prefix=text.slice(0,t.index),tail=text.slice(t.index+t[0].length)
 const raw=t[4],op=t[3],period=t[6]||t[8]||''
 if(t[2]===':'&&!/^\d\d$/.test(raw)||!raw&&(op||t[5])||/^(?:个|位|名|分|刻|秒|过|差|点|[:\d]|[零一二两三四五六七八九十])/u.test(tail))return null
 let h=spell.get(t[1]||t[7]),m=raw?spell.get(raw):0
 if(h==null||h>23||m==null||/整|半|刻/.test(t[1]))return null
 const am=/明早|早上|上午|凌晨|清晨|早晨|in the morning/.test(text)||period.startsWith('a')
 const pm=/明晚|下午|晚上|傍晚|in the (?:afternoon|evening)/.test(text)||period.startsWith('p')
 if((am&&pm)||period&&(h<1||h>12)||pm&&h===0||am&&h>12||/中午|午夜|点钟过|点钟差|差.*刻/.test(prefix))return null
 if(t[2]==='点'&&!am&&!pm&&h<=12)return null
 if(pm&&h<12)h+=12
 if(am&&h===12)h=0
 const minutes=h*60+(op==='差'?-m:m)
 if(minutes<0||minutes>=1440)return null
 return pad(Math.floor(minutes/60))+':'+pad(minutes%60)
}
function nextDay(iso){
 const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Paris',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(iso))
 return new Date(Date.parse(day+'T12:00Z')+86400000).toISOString().slice(0,10)
}
const minutes=x=>Number(x.slice(0,2))*60+Number(x.slice(-2))
function decide(db,call){
 const items=db.inbox.filter(x=>x.message.id===call.messageId)
 const b=items[0],p=b?.proposal,m=b?.message,a=p?.args
 if(items.length!==1||!a||p.id!==call.proposalId||a.messageId!==m.id||m.zone!=='Europe/Paris'||m.speaker!=='me')return {reason:'binding'}
 if(b.applied||db.rev!==p.rev)return {reason:'revision'}
 const peers=db.events.filter(x=>x.threads.includes('openclaw:'+m.thread))
 const target=peers[0]
 if(peers.length>1||target?.locked||target?.draft||target&&
   (a.eventId!==target.id||a.version!==target.version)||!target&&(a.eventId||a.version!=null))return {reason:'identity'}
 const text=m.text.normalize('NFKC').toLowerCase()
 const topic=/出发|动身|启程|走|leave|depart|set off|head out/.test(text)?'departure':/会议|开会|周会|meeting/.test(text)?'meeting':target?.topic
 if(!topic||a.topic!==topic||target&&target.topic!==topic)return {reason:'topic'}
 if(a.intent==='ignore'){
   const negated=/没有取消|并未撤销|没有被取消|未取消|not (?:been )?cancelled|not (?:been )?canceled/.test(text)
   return !a.agreed&&target?.state==='confirmed'&&negated&&!/改到|推迟|reschedule|instead|但是|but |[?？]/.test(text)?
     {reason:'match',kind:'ignore'}:{reason:'intent'}
 }
 if(a.intent==='clarify')return !target&&!a.agreed&&!a.start&&!a.day&&/[?？]/.test(text)?
    {reason:'match',kind:'pending',topic,id:'LC-'+(db.seq+1),version:1}:{reason:'intent'}
 if(a.intent!=='create'||!a.agreed||target&&target.state!=='pending'||!/好|确认|确定|可以|同意|没问题|行[，,。!]|说定|confirm|agreed|yes|okay|let['’]s|sounds good/.test(text)||
  /取消|不要|别|不确定|不行|不出发|不想|再看看|先不定|再说|看情况|暂缓|考虑一下|待定|不一定|未必|不动身|否|别走|\b(?:no|not|never|cancel|maybe|don't)\b/.test(text))return {reason:'intent'}
 if(!/明早|明晚|明天|tomorrow/.test(text)||/后天|今天|yesterday|today|after tomorrow|下周/.test(text)||a.day!==nextDay(m.at)||a.end)return {reason:'date'}
 const time=literal(text)
 if(!time||!a.start)return {reason:'unsupported_clock'}
 if(time!==a.start)return {reason:'minute_mismatch',delta:minutes(a.start)-minutes(time)}
 const c=b.checked
 if(!c||c.rev!==p.rev-1||c.messageId!==m.id||c.day!==a.day||c.start!==time||c.end||
   (c.eventId??null)!==(a.eventId??null)||(c.version??null)!==(a.version??null))return {reason:'conflict_check'}
 return {reason:'match',kind:'confirmed',time,topic,day:a.day,id:target?.id||'LC-'+(db.seq+1),version:target?target.version+1:1}
}
function verifyImage(before,db,call,intent){
 const b=db.inbox.find(x=>x.message.id===call.messageId)
 const others=x=>x.inbox.filter(q=>q.message.id!==call.messageId)
 if(db.inbox.filter(x=>x.message.id===call.messageId).length!==1||!b?.applied||!equal(others(before),others(db))||!equal(b.message,before.inbox.find(x=>x.message.id===call.messageId).message))return 'receipt'
 const omit=x=>x.events.filter(e=>e.id!==intent.id)
 if(!equal(omit(before),omit(db))||new Set(db.events.map(e=>e.id)).size!==db.events.length)return 'collateral'
 if(db.seq!==before.seq+db.events.length-before.events.length||!['preferences','sources','environment','prep','ideas'].every(k=>equal(before[k],db[k])))return 'side_effect'
 if(!Number.isSafeInteger(db.rev)||db.rev<=before.rev)return 'revision'
 if(intent.kind==='ignore')return b.event==null&&db.rev===before.rev+1?'match':'binding'
 const e=db.events.find(e=>e.id===intent.id)
 if(!e||b.event!==intent.id||e.version!==intent.version||e.topic!==intent.topic||e.state!==intent.kind||e.draft||e.end||
  (e.start??null)!==(intent.time??null)||(e.day??null)!==(intent.day??null)||e.zone!=='Europe/Paris'||
  e.evidence.filter(x=>x.id===call.messageId&&x.source==='openclaw').length!==1||!e.threads.includes('openclaw:'+b.message.thread))return 'candidate'
 return 'match'
}
function arm(db,call,mode){
 if(!['observe','enforce'].includes(mode))throw Error('interlock mode')
 const start=tick(),before=structuredClone(db),e=decide(before,call)
 const report={mode,start,reason:e.reason,delta:e.delta}
 const result=(reason,stage)=>{
   Object.assign(report,{reason,stage,end:tick(),decision:reason==='match'?'pass':mode==='observe'?'would_hold':'hold'})
   if(report.decision==='hold')throw Object.assign(Error('interlocked'),{guard:report})
 }
 if(e.reason!=='match')result(e.reason,'proposal')
 return {report,finish(after){if(e.reason==='match')result(verifyImage(before,after,call,e),'candidate')}}
}
module.exports={literal,decide,verifyImage,arm}
