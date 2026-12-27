'use strict'
// Optional, explicit first-person language for this study only.
// The complete utterance must match. This layer can only tighten an allow.
function inScope(text){
 return /^(?:(?:yes|confirmed|okay),?\s+|i\s+confirm\s+)(?:i|we)\s+(?:leave|depart)\s+tomorrow\s+at\s+(?:1[0-2]|0?[1-9]):[0-5]\d\s+(?:[ap]\.m\.?|[ap]m|in the (?:morning|afternoon|evening))[.!]?$/i.test(text.normalize('NFKC').trim())
}
function tighten(result,text){
 if(result.reason!=='match'||result.kind!=='confirmed')return result
 return result.topic==='departure'&&inScope(text)?result:{reason:'confirm_scope'}
}
function strictMonitor(){
 const source=require('./overlay.cjs').monitor()
 const anchor='e=decide(before,call)'
 if(source.split(anchor).length!==2)throw Error('monitor drift')
 return source.replace(anchor,"e=tighten(decide(before,call),before.inbox.find(x=>x.message.id===call.messageId)?.message.text||'')")+
  '\n'+inScope.toString()+'\n'+tighten.toString()+'\n'
}
module.exports={inScope,tighten,strictMonitor}
