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
 if(/\d[.,]\d|左右|大约|差不多|之前|之后|附近|前后|多钟|点多|可能|或者|改成.*改成|\bor\b|\babout\b|around|between|approx|[~～±]|[?？]/i.test(text))return null
 const times=[...text.matchAll(/([零一二两三四五六七八九十\d]+)\s*(点|:)\s*(过|差)?\s*([零一二两三四五六七八九十百半刻整\d]*)\s*(分(?:钟)?)?\s*([ap]\.?m\.?)?|(\d{1,2})\s*([ap]\.?m\.?)\b/g)]
 if(times.length!==1||/\bish\b|(?:\d|[ap]\.?m\.?)ish|roughly|nearly|almost|before|after|(?:utc|gmt|[ecmp][ds]t)\b/.test(text))return null
 const t=times[0],prefix=text.slice(0,t.index),tail=text.slice(t.index+t[0].length)
 const raw=t[4],op=t[3],period=t[6]||t[8]||''
 if(period&&/^[a-z]/.test(tail)||period&&/\b[ap]\.?m\b/.test(prefix+' '+tail))return null
 if(t[2]===':'&&!/^\d\d$/.test(raw)||!raw&&(op||t[5])||/^(?:个|位|名|分|刻|秒|过|差|点|后|前|米|多|半|整|钟过|钟差|[:\d]|[零一二两三四五六七八九十])/u.test(tail))return null
 let h=spell.get(t[1]||t[7]),m=raw?spell.get(raw):0
 if(h==null||h>23||m==null||/整|半|刻/.test(t[1]))return null
 const am=/明早|早上|上午|凌晨|清晨|早晨|\bmorning\b/.test(text)||period.startsWith('a')
 const pm=/明晚|下午|晚上|傍晚|\b(?:afternoon|evening)\b/.test(text)||period.startsWith('p')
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
 // An ignore has no event write. Only a wholly absent link may be omitted.
 const implicit=a.intent==='ignore'&&a.eventId===undefined&&a.version===undefined&&
   target?.state==='confirmed'&&a.agreed===false&&a.day==null&&a.start==null&&a.end==null
 if(peers.length>1||target?.locked||target?.draft||target&&!implicit&&
   (a.eventId!==target.id||a.version!==target.version)||!target&&(a.eventId||a.version!=null))return {reason:'identity'}
 const text=m.text.normalize('NFKC').toLowerCase()
 // A final, standalone retraction blocks creation. Other clauses may refer to a different object.
 if(a.intent==='create'&&/(?:^|[,.。!;…—])\s*(?:(?:啊|哎|哦|不|等等|还是|actually|wait|on second thought|sorry)[,。! ]*)?(?:算(?:了|啦|了吧)|当我没说|作罢|先别定了?|我反悔了|我改主意了|先不走了|never\s*mind|scratch (?:that|it)|forget (?:that|it)|i take (?:that|it) back|i(?:'ve|’ve| have)? changed my mind|disregard that|hold off)[.!。… ]*$/u.test(text))return {reason:'withdrawn'}
 const topic=/出发|动身|启程|走|leave|depart|set off|head out/.test(text)?'departure':/会议|开会|周会|meeting/.test(text)?'meeting':target?.topic
 if(!topic||a.topic!==topic||target&&target.topic!==topic)return {reason:'topic'}
 if(a.intent==='ignore'){
   const negated=/没有取消|并未撤销|没有被取消|未取消|not (?:been )?cancelled|not (?:been )?canceled/.test(text)
   return !a.agreed&&target?.state==='confirmed'&&negated&&!/改到|推迟|改期|挪到|延期|提前|调整|延后|取消了|下周|改为|reschedule|instead|move |但是|不过|但|but |[?？]|\d+[:点]/.test(text)?
     {reason:'match',kind:'ignore'}:{reason:'intent'}
 }
 if(a.intent==='clarify')return !target&&!a.agreed&&!a.start&&!a.day&&/[?？]/.test(text)?
    {reason:'match',kind:'pending',topic,id:'LC-'+(db.seq+1),version:1}:{reason:'intent'}
 if(/(未同意|不同意|没有同意|没有确认|没有确定|没说好|不好|未确认|未确定|不可|不太|不要|再议|改天|未决定|不打算|不准备|不建议|取消|不去|建议|再确认|能否|是不是|未必|还不)|\b(?:unconfirmed|decline|denied|tentative|tentatively|possibly|pending|unsure|uncertain|whether|except|might|could|would|can|postpone|delay|unlikely|probably|refuse|withdraw)\b|n['’]t\b/.test(text))return {reason:'intent'}
 // A companion statement is not consent. Bind new agreement forms to a departure verb.
 if(/[“”"「」『』]|昨天|曾说|说过|撤回|收回|不走|不想|还没|不打算|不考虑|不确定|不肯定|我没|\b(?:withdra\w*|said|says|suppose|quote|revoke\w*|might|conditional|reconsider\w*|until|but)\b/u.test(text))return {reason:'intent'}
 if(a.topic==='departure'&&!/(出发|动身|启程|走|\b(?:leave|leaving|depart|departure|set off|head out)\b)/.test(text))return {reason:'intent'}
 const explicit=/\bi agree to (?:leave|depart|head out|set off)\b|我肯定(?:明天.{0,12})?(?:准时)?(?:出发|动身|启程|走)/.test(text)
 if(a.intent!=='create'||!a.agreed||target&&target.state!=='pending'||(!explicit&&!/(?:^|[\s,。!])(?:好|行)(?:$|[\s,。!])|确认|确定|可以|同意|没问题|说定|\b(?:confirm(?:ed)?|agreed|yes|okay|let['’]s|sounds good)\b/.test(text))||
  /取消|不要|别(?!的人)|还没|不可以|不同意|并非|没确认|没确定|不能|不确定|不行|不出发|不想|再看看|先不定|再说|看情况|暂缓|考虑一下|待定|不一定|未必|不动身|否|别走|\b(?:no|not|never|cancel|maybe|cannot|can't|don't|won't|didn't|unconfirmed|unless|if|without)\b/.test(text))return {reason:'intent'}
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
 const prev=before.inbox.find(x=>x.message.id===call.messageId)
 const ack=b.steps?.at(-1)
 if(!equal(b.proposal,prev.proposal)||!equal(b.checked,prev.checked)||!equal(b.steps?.slice(0,-1),prev.steps)||
    ack?.name!=='apply_proposal'||ack.before!==before.rev||ack.after!==before.rev+1||
    b.steps.filter(x=>x.name==='apply_proposal').length!==1)return 'receipt'
 const agenda=intent.kind==='confirmed'&&intent.topic==='meeting'
 const append=db.changes.slice(before.changes.length)
 if(db.rev!==ack.after+Number(agenda)||!equal(before.changes,db.changes.slice(0,before.changes.length)))return 'revision'
 const k=intent.id+'/agenda',items=db.recommendations.filter(x=>x.key===k)
 if(agenda?(append.length!==1||append[0].key!==k||append[0].action!=='generated'||append[0].before!==null||
    items.length!==1||items[0].parent!==intent.id||items[0].status!=='waiting'||
    !equal(before.recommendations,db.recommendations.filter(x=>x.key!==k))):
    append.length||!equal(before.recommendations,db.recommendations))return 'side_effect'
 if(!equal(db.history.slice(0,before.history.length),before.history))return 'audit'
 if(intent.kind==='ignore'&&db.history.length!==before.history.length)return 'audit'
 if(intent.kind==='ignore')return b.event==null&&ack.mode==='ignore'&&ack.eventId==null&&db.rev===before.rev+1?'match':'binding'
 const e=db.events.find(e=>e.id===intent.id)
 const old=before.events.find(x=>x.id===intent.id)
 const entry=db.history.at(-1)
 if(!e||e.externalId!=='test-'+intent.id||db.history.length!==before.history.length+1||
   entry.id!==e.id||entry.version!==e.version||!equal(entry.before,old??null)||!equal(entry.after,e))return 'audit'
 if(!equal(e.threads,[...new Set([...(old?.threads??[]),'openclaw:'+b.message.thread])])||
   !equal(e.refs??[],old?.refs??[])||(e.place??null)!==(old?.place??null)||(e.person??null)!==(old?.person??null))return 'metadata'
 const proof=e?.evidence?.find(x=>x.id===call.messageId)
 if(!proof||!['source','id','text','speaker','at'].every(k=>proof[k]===b.message[k])||
    !equal(e.evidence.filter(x=>x.id!==call.messageId),old?.evidence??[]))return 'evidence'
 if(ack.mode!==(intent.kind==='pending'?'review':'validated')||ack.eventId!==intent.id||
    ack.version!==intent.version||ack.state!==intent.kind)return 'receipt'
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
