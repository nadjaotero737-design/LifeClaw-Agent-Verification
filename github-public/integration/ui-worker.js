'use strict'
const {parentPort,workerData}=require('node:worker_threads')
const {runtime}=require('../tools/runtime')
const {processTurn}=require('../tools/workflow')
const profile=runtime(workerData.lab?'verify':'local')
const store=require('../lifeclaw/store').open(profile.dbFile,workerData.lab?require('../lifeclaw/store').filmClock(process.env.LIFECLAW_EPOCH):undefined)
try{
  const {thread,messageId}=workerData
  const calls=processTurn(store,profile,'lc-'+thread,messageId)
  const runs=calls.filter(c=>c.status==='ok'&&c.provider==='llama-cpp'&&c.model==='lifeclaw-qwen')
    .map(({phase,runId,provider,model,usage,elapsedMs})=>({phase,runId,provider,model,usage,elapsedMs}))
  parentPort.postMessage({runs})
}finally{store.close()}
