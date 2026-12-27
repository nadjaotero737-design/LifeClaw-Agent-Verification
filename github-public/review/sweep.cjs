'use strict'
// A combinational test of two parsers, separate from the live model studies.
const a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const {engine,monitor}=require('../lab/clock/overlay.cjs')
const {period}=require('../lab/clock/period.js')
const base=path.join(__dirname,'..','.local')
const pad=n=>String(n).padStart(2,'0')
function sweep(){
 fs.mkdirSync(base,{recursive:true})
 const tmp=fs.mkdtempSync(path.join(base,'sweep-'))
 fs.mkdirSync(path.join(tmp,'lifeclaw'))
 fs.mkdirSync(path.join(tmp,'lab','clock'),{recursive:true})
 fs.copyFileSync(path.join(__dirname,'../lab/clock/period.js'),path.join(tmp,'lab','clock','period.js'))
 const load=(name,text)=>{
  const out=path.join(tmp,'lifeclaw',name+'.js')
  fs.writeFileSync(out,text,{flag:'wx'})
  return require(out)
 }
 const fixed=load('engine',engine(true)),original=require('../lifeclaw/engine')
 const guard=load('monitor',monitor()),prior=require('../lab/withdraw/interlock')
 const source=require('../evidence/pilot/B.json').inbox.at(-1).message
 const call=(L,text)=>L.parse({...source,text},null).fields?.start??null
 const categories={},examples=[],seen=new Set()
 for(let n=0;n<1440;n++){
  const h=Math.floor(n/60),m=pad(n%60),hour=h%12||12,ref=pad(h)+':'+m
  const twelve=hour+':'+m+' ',formats={'24h':ref,plain:twelve+(h<12?'AM':'PM'),dotted:twelve+(h<12?'a.m.':'p.m.')}
  if(hour!==12)formats.dayPart=twelve+'in the '+(h<12?'morning':h<18?'afternoon':'evening')
  for(const [style,token] of Object.entries(formats)){
   const text='Confirmed, I leave tomorrow at '+token
   a(!seen.has(text));seen.add(text)
   const counts=categories[style]??={n:0,originalCorrect:0,repairedCorrect:0,priorMonitorCorrect:0,monitorCorrect:0}
   const old=call(original,text),now=call(fixed,text),pre=prior.literal(text),next=guard.literal(text)
   counts.n++
   counts.originalCorrect+=Number(old===ref);counts.repairedCorrect+=Number(now===ref)
   counts.priorMonitorCorrect+=Number(pre===ref);counts.monitorCorrect+=Number(next===ref)
   if(['00:05','12:00','16:20','18:15','23:59'].includes(ref))examples.push({text,ref,old,now,pre,next})
  }
 }
 a.equal(seen.size,5640)
 // Rejection here is about the lexical adapter, not an end-to-end safety claim.
 const invalid=['0:10 p.m.','13:30 a.m.','8:60 p.m.','6:20 p.m. or 8:00','6:20 p.m. this morning','12:15 in the evening']
 for(const x of invalid)a.equal(period(x),null)
 const controls=['before 6:20 p.m.','after 6:20 p.m.','about 6:20 p.m.','6:20 p.m. or 8:00','6:20 p.m. this morning']
 for(const x of controls)a.equal(guard.literal(x),null)
 return {kind:'parser-only',seen:seen.size,categories,examples,invalid,controls}
}
module.exports={sweep}
if(require.main===module){
 const results=sweep(),out=path.join(process.argv[2]||'evidence','sweep.json')
 if(process.argv[3]==='--build')fs.writeFileSync(out,JSON.stringify(results,null,2)+'\n',{flag:'wx'})
 else a.deepEqual(JSON.parse(fs.readFileSync(out)),results)
 console.table(results.categories)
}
