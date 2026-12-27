'use strict'
// Verification CLI only. Timestamp socket lifecycle without touching payloads.
const initial=(performance.timeOrigin+performance.now())/1000
const fs=require('node:fs'),path=require('node:path')
const now=()=>(performance.timeOrigin+performance.now())/1000
const record={initial,sockets:[]}
require('node:diagnostics_channel').channel('net.client.socket').subscribe(({socket})=>{
  const start=now()
  socket.once('connect',()=>{
    if(socket.remotePort!==Number(process.env.OPENCLAW_GATEWAY_PORT))return
    const row={start,connected:now()}
    record.sockets.push(row)
    // Count I/O notifications only. Ignore all buffers and their sizes.
    const emit=socket.emit
    socket.emit=function(type,...args){if(type==='data'){row.firstData??=now();row.lastData=now();row.notifications=(row.notifications||0)+1}return emit.call(this,type,...args)}
    socket.once('close',()=>row.end=now())
  })
})
process.once('exit',()=>{
  try{fs.appendFileSync(path.join(process.env.OPENCLAW_STATE_DIR,'lifecycle.jsonl'),JSON.stringify({...record,exit:now()})+'\n')}catch{}
})
