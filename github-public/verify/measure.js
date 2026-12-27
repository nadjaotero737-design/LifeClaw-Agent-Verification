'use strict'
// Sweep actual endpoints. A nested interval contributes exactly once even on overlap.
function breakdown(t){
  const spans=[],add=(name,start,end)=>{if(Number.isFinite(start)&&Number.isFinite(end)&&end>start)
    spans.push({name,start:Math.max(t.start,start),end:Math.min(t.start+t.elapsed,end)})}
  for(const e of t.events)add(e.kind==='chat'?'modelHTTP':'mcpHandler',e.start,e.end)
  for(const e of t.roundtrips)add('mcpTransport',e.start,e.end)
  add('oracle',t.oracle.start,t.oracle.end)
  for(const p of t.timings.filter(p=>p.phase!=='receipt')){
    const life=t.lifecycle.find(l=>l.initial>=p.start&&l.initial<=p.end)
    if(!life)continue
    add('spawnToPreload',p.start,life.initial)
    const s=life.sockets[0]
    if(s){
      add('cliBeforeConnect',life.initial,s.start)
      for(const x of life.sockets)add('gatewayConnect',x.start,x.connected)
      const end=life.sockets.at(-1).end
      if(end)add('cliAfterClose',end,p.end)
    }
  }
  const ends=Array.from(new Set([t.start,t.start+t.elapsed,...spans.filter(s=>s.end>s.start).flatMap(s=>[s.start,s.end])])).sort((a,b)=>a-b)
  const out={modelHTTP:0,mcpHandler:0,mcpTransport:0,oracle:0,spawnToPreload:0,cliBeforeConnect:0,gatewayConnect:0,cliAfterClose:0,unattributed:0}
  for(let i=1;i<ends.length;i++){
    const left=ends[i-1],right=ends[i]
    const key=spans.find(s=>s.start<=left&&s.end>=right)?.name||'unattributed'
    out[key]+=right-left
  }
  return out
}
module.exports={breakdown}
