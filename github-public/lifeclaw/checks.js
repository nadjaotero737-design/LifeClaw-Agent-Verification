'use strict'
const R=require('./recommend')
const L=require('./engine')
const minute=60000
// Only the real-clock, isolated test calendar is scheduled. No model or network.
function next(db,now){
  const deadlines=[now+30*minute]
  for(const e of db.events.filter(x=>x.state==='confirmed')){
    deadlines.push(R.nextCheck(e,now),R.start(e),R.end(e))
  }
  for(const r of db.recommendations.filter(x=>x.status==='waiting'||x.status==='accepted')){
    deadlines.push(r.snooze,r.expires)
  }
  for(const f of db.environment)deadlines.push(Date.parse(f.expires||f.to))
  for(const r of L.pending(db,now))if(r.notify==='context')deadlines.push(r.latest+45000)
  return Math.min(...deadlines.filter(t=>Number.isFinite(t)&&t>now))
}
function start(store,clock=Date.now,interval=30000){
  let state={revision:null,next:0,runs:0,last:null,error:null}
  const tick=()=>{
    const now=clock()
    try{
      const rev=store.revision('test')
      if(rev===state.revision&&now<state.next)return false
      const {db}=store.execute('test',{type:'check'})
      state={revision:db.rev,next:next(db,now),runs:state.runs+1,last:now,error:null}
      return true
    }catch{state.error='local check failed';state.next=now+minute;return false}
  }
  tick()
  const timer=setInterval(tick,interval)
  timer.unref()
  return {tick,status:()=>({...state,revision:store.revision('test')}),stop:()=>clearInterval(timer)}
}
module.exports={start,next}
