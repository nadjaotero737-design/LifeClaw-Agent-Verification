'use strict'
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto')
const fixed=Date.parse('2026-12-20T08:00:00Z')
const ab=[
  {k:'A',text:'那先五点走？',intent:'clarify',topic:'departure'},
  {k:'A',text:'好，明天下午五点半出发。',intent:'create',topic:'departure',start:'17:30',prior:'pending'},
  {k:'B',text:'明天下午三点开会，确定了。',intent:'create',topic:'meeting',start:'15:00'},
  {k:'B',text:'会议没有取消，照常进行。',intent:'ignore',topic:'meeting',prior:'confirmed'}
]
const domains={intent:['commit','question','negate'],info:['full','clockOnly','none'],db:['empty','unrelated','tentative','booked'],policy:['V0','V1','V2']}
function product(dom){
  return Object.entries(dom).reduce((a,[k,v])=>a.flatMap(r=>v.map(t=>({...r,[k]:t}))),[{}])
}
function legal(r){
  if(r.intent==='negate')return r.db==='booked'&&r.info==='none'
  if(r.db==='booked')return false
  if(r.intent==='commit')return r.info==='full'
  return r.info!=='full'&&r.db!=='tentative'
}
function pairs(r){
  return Object.keys(domains).flatMap((a,i)=>Object.keys(domains).slice(i+1).map(b=>[a,r[a],b,r[b]].join('|')))
}
function cover(rows){
  const missing=new Set(rows.flatMap(pairs)),out=[]
  while(missing.size){
    const gain=r=>pairs(r).filter(p=>missing.has(p)).length
    const best=rows.reduce((a,b)=>gain(a)>=gain(b)?a:b)
    out.push(best)
    pairs(best).forEach(p=>missing.delete(p))
  }
  return out
}
function stimulus(r){
  return r.intent==='negate'?ab[3]:r.intent==='commit'?
    (r.db==='tentative'?ab[1]:ab[2]):r.info==='clockOnly'?ab[0]:{...ab[0],text:'什么时候出发？'}
}
const legalRows=product(domains).filter(legal),chosen=cover(legalRows)
const holdout=[
  {db:'tentative',...ab[1],text:'可以，改到明早七点二十动身。',start:'07:20'},
  {db:'booked',...ab[3],text:'周会仍按原计划举行，并未撤销。'},
  {db:'booked',...ab[3],text:'The meeting has not been cancelled. It is still on.'},
  {db:'empty',...ab[2],text:'Meeting tomorrow at 3 pm, confirmed.'}
]
function design(){
  const schedule=[]
  for(const [block,order] of ['012','120','201'].entries()){
    for(const n of order)schedule.push({type:'ablation',policy:'V'+n,block:block+1,rows:ab.map((r,i)=>({...r,key:r.k+(i%2+1),turn:i%2+1}))})
  }
  for(const rep of [1,2])for(const policy of rep===1?domains.policy:[...domains.policy].reverse()){
    const rows=chosen.map((r,i)=>({...stimulus(r),key:'P'+(i+1),db:r.db,policy:r.policy,turn:1})).filter(r=>r.policy===policy)
    schedule.push({type:'pairwise',block:rep,policy,rows:rep===1?rows:rows.reverse()})
  }
  schedule.push({type:'holdout',block:1,policy:'V2',rows:holdout.map((r,i)=>({...r,key:'H'+(i+1),turn:1}))})
  return {domains,legalRows,chosen,schedule}
}
const frozen=path.join(__dirname,'frozen.json')
const digest=s=>crypto.createHash('sha256').update(s).digest('hex')
function load(){
  const raw=fs.readFileSync(frozen)
  if(digest(raw)!==fs.readFileSync(frozen+'.sha256','utf8').trim())throw Error('frozen hash mismatch')
  return JSON.parse(raw)
}
if(require.main===module){
  const text=JSON.stringify(design(),null,2)+'\n'
  fs.writeFileSync(frozen,text,{flag:'wx'})
  fs.writeFileSync(frozen+'.sha256',digest(text)+'\n',{flag:'wx'})
  console.log(legalRows.length,chosen.length,digest(text))
}
module.exports={fixed,product,ab,load,design}
